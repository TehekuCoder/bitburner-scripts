import { NS } from "@ns";
import { LoggerClient as Logger } from "/infrastructure/logging/logger-client.js";
import {
  DnetAuthAttemptState,
  ServerAuthDetails,
} from "/shared/types/network.js";
import {
  getDnetModelSolverWorkerPath,
  isDnetModelSolverSkipped,
} from "./dnet-solver-worker-policy.js";
import {
  COOLDOWN_MS,
  COOLDOWN_FILE,
  DNET_MASTER_PORT,
} from "/shared/constants/darknet";
import { DnetMasterMessage } from "/shared/types/network";
import {
  loadDnetCooldowns,
  loadDnetPasswords,
  authenticateDnet,
  recordDnetCooldown,
  recordDnetPassword,
  recordDnetSuccessfulLogin,
} from "/infrastructure/runtime/dnet-state.js";
import { getNumericPasswordFallbackRange } from "../solvers/numeric-password-fallback-policy.js";
import { isValidDnetCachedPassword } from "../solvers/dnet-cached-password-policy.js";
import {
  flushDnetPerformance,
  instrumentDnetApi,
} from "/infrastructure/runtime/dnet-performance.js";

const NUMERIC_FALLBACK_MAX_ATTEMPTS = 10_000;

export async function main(ns: NS): Promise<void> {
  ns = instrumentDnetApi(ns);
  try {
    await runSolver(ns);
  } finally {
    flushDnetPerformance(ns);
  }
}

async function runSolver(ns: NS): Promise<void> {
  ns.disableLog("ALL");

  if (ns.args.length < 1) return;
  const host = String(ns.args[0]);
  const currentHost = ns.getHostname();
  const logger = new Logger(ns, `SOLVER-${host}`, undefined, "INFO");
  const authAttemptState: DnetAuthAttemptState = { inconclusive: false };

  if (isServerInCooldown(ns, host)) return;

  let details: ReturnType<NS["dnet"]["getServerDetails"]> | null = null;
  try {
    details = ns.dnet.getServerDetails(host);
  } catch (error: unknown) {
    logger.error(
      `❌ Konnte ServerDetails für '${host}' auf '${currentHost}' nicht abrufen: ${String(error)}`,
    );
    return;
  }

  if (!details) {
    logger.error(`❌ Konnte ServerDetails für '${host}' nicht abrufen.`);
    return;
  }
  if (details.isOnline === false) {
    logger.warn(`Darknet-Server ${host} ist offline; kein Cooldown gesetzt.`);
    return;
  }

  // 🚨 CRITICAL FIX: Wenn bereits eine Session besteht, abgebrochen & direkt als Erfolg werten
  if (details.hasSession) {
    logger.info(
      `ℹ️ Session auf ${host} ist bereits aktiv. Kein neuer Angriff nötig.`,
    );
    return;
  }
  if (isDnetModelSolverSkipped(details.modelId)) {
    logger.info(
      `Solver für Modell ${details.modelId} ist übersprungen; keine Passwortversuche gestartet.`,
    );
    return;
  }

  // 1. Bekannte Passwörter aus Cache prüfen
  const cachedPw = loadDnetPasswords(ns)[host];
  const normalizedModelId = details.modelId.toLowerCase().replace(/[^a-z0-9]/g, "");
  const isPhp54 = normalizedModelId === "php54";
  const isFactoriOs = normalizedModelId.includes("factorios");
  const isMathML = normalizedModelId.includes("mathml");
  const isEuroZone = normalizedModelId.includes("eurozone");
  const cachedPasswordIsValid =
    typeof cachedPw === "string" &&
    isValidDnetCachedPassword(cachedPw, details);
  const isZeroLogon = normalizedModelId === "zerologon";
  if (
    !isPhp54 &&
    !isFactoriOs &&
    !isMathML &&
    !isEuroZone &&
    cachedPasswordIsValid &&
    (await measureStage(logger, "cached-password-auth", () =>
      tryAuthenticate(ns, host, cachedPw, logger, authAttemptState),
    ))
  ) {
    handleSuccess(ns, host, cachedPw, logger);
    return;
  }

  logger.info(
    `🔨 Krypto-Angriff auf Modell [${details.modelId || "Unknown"}] gestartet...`,
  );

  // 2. Krypto-Solver ausführen
  let password = await measureStage(logger, "model-worker-wait", () =>
    runModelSolverWorker(
      ns,
      host,
      details.modelId || "Unknown",
      logger,
      authAttemptState,
    ),
  );

  // 3. Fallback: Loot-Dateien; optionally scan a small, complete numeric range.
  let numericFallbackReason = `kein Zahlen-Fallback für Format ${details.passwordFormat}`;
  if (
    password === null &&
    (isPhp54 || isFactoriOs || isMathML || isEuroZone || isZeroLogon)
  ) {
    const modelName = isPhp54
      ? "PHP 5.4"
      : isFactoriOs
        ? "Factori-Os"
        : isMathML
          ? "MathML"
          : isEuroZone
            ? "EuroZone"
            : "ZeroLogon";
    logger.error(
      `${modelName}: Der modellspezifische Suchlauf war erfolglos; generische Fallbacks sind deaktiviert.`,
    );
  } else if (password === null) {
    logger.warn(
      `Kein Passwort durch den Modell-Solver für '${details.modelId}' auf ${host}; Wörterbuch-Attacke ist deaktiviert.`,
    );
    password = await measureStage(logger, "file-loot-fallback", () =>
      fileLootAttack(
        ns,
        host,
        details,
        logger,
        authAttemptState,
      ),
    );
    if (password === null) {
      if (details.passwordFormat === "numeric") {
        const numericResult = await measureStage(logger, "numeric-fallback", () =>
          numericPasswordAttack(
            ns,
            host,
            details,
            logger,
            authAttemptState,
          ),
        );
        password = numericResult.password;
        numericFallbackReason = numericResult.reason;
      } else {
        logger.warn(
          `Kein numerischer Fallback für ${host}: Passwortformat ist ${details.passwordFormat}.`,
        );
      }
    }
    if (password === null) {
      const failureReason = authAttemptState.inconclusive
        ? "Authentifizierungsantwort war nicht aussagekräftig"
        : `Modell-Solver ohne Passwort; Datei-Loot erfolglos; ${numericFallbackReason}`;
      logger.error(
        `Keine Lösung für ${host} (Modell ${details.modelId}, Format ${details.passwordFormat}, Länge ${details.passwordLength}): ${failureReason}.`,
      );
    }
  }

  // 4. Passwort verifizieren & Anmelden
  if (password !== null) {
    if (
      await measureStage(logger, "final-auth", () =>
        tryAuthenticate(ns, host, password, logger, authAttemptState),
      )
    ) {
      handleSuccess(ns, host, password, logger);
    } else if (!authAttemptState.inconclusive) {
      logger.error(`❌ Ermitteltes Passwort für ${host} wurde abgelehnt. Setze Cooldown.`);
      await setServerCooldown(ns, host, logger);
    } else {
      logger.warn(`Authentifizierung bei ${host} war nicht aussagekräftig; kein Cooldown gesetzt.`);
    }
  } else if (!authAttemptState.inconclusive) {
    logger.warn(`⏳ Aktiviere Cooldown für ${host}, da alle zulässigen Versuche erfolglos waren.`);
    await setServerCooldown(ns, host, logger);
  } else {
    logger.warn(`Authentifizierung bei ${host} war nicht aussagekräftig; kein Cooldown gesetzt.`);
  }
}

async function measureStage<T>(
  logger: Logger,
  label: string,
  operation: () => Promise<T>,
): Promise<T> {
  logger.time(label);
  try {
    return await operation();
  } finally {
    logger.timeEnd(label, "INFO");
  }
}

async function runModelSolverWorker(
  ns: NS,
  host: string,
  modelId: string,
  logger: Logger,
  authAttemptState: DnetAuthAttemptState,
): Promise<string | null> {
  const workerPath = getDnetModelSolverWorkerPath(modelId);
  if (!workerPath) {
    logger.warn(`Kein passender Solver für Modell '${modelId}' registriert.`);
    return null;
  }
  const currentHost = ns.getHostname();
  if (!ns.fileExists(workerPath, currentHost)) {
    logger.warn(`Modell-Solver-Worker ${workerPath} fehlt auf ${currentHost}.`);
    return null;
  }

  const resultFile = `/dnet-solver-result-${ns.pid}.txt`;
  ns.rm(resultFile, currentHost);

  const workerPid = ns.exec(
    workerPath,
    currentHost,
    1,
    host,
    ns.pid,
    modelId,
  );
  if (workerPid === 0) {
    const requiredRam = ns.getScriptRam(workerPath, currentHost);
    const freeRam = Math.max(
      0,
      ns.getServerMaxRam(currentHost) - ns.getServerUsedRam(currentHost),
    );
    logger.warn(
      `Modell-Solver-Worker ${workerPath} konnte nicht gestartet werden ` +
        `(benötigt ${requiredRam.toFixed(2)} GB, frei ${freeRam.toFixed(2)} GB).`,
    );
    return null;
  }

  while (ns.isRunning(workerPid)) {
    await ns.sleep(20);
  }

  if (!ns.fileExists(resultFile, currentHost)) {
    authAttemptState.inconclusive = true;
    logger.warn(
      `Modell-Solver-Worker ${workerPath} endete ohne Ergebnisdatei; Fallbacks werden begrenzt.`,
    );
    return null;
  }

  const rawResult = ns.read(resultFile);
  ns.rm(resultFile, currentHost);
  let parsedResult: unknown;
  try {
    parsedResult = JSON.parse(rawResult);
  } catch (error: unknown) {
    authAttemptState.inconclusive = true;
    logger.error(`Ungültige Solver-Worker-Antwort von ${workerPath}: ${String(error)}`);
    return null;
  }

  if (
    !parsedResult ||
    typeof parsedResult !== "object" ||
    !("password" in parsedResult) ||
    !("inconclusive" in parsedResult) ||
    (parsedResult.password !== null && typeof parsedResult.password !== "string") ||
    typeof parsedResult.inconclusive !== "boolean"
  ) {
    authAttemptState.inconclusive = true;
    logger.error(`Solver-Worker ${workerPath} lieferte ein ungültiges Ergebnis.`);
    return null;
  }

  authAttemptState.inconclusive ||= parsedResult.inconclusive;
  return parsedResult.password;
}

function handleSuccess(ns: NS, host: string, pw: string, logger: Logger): void {
  recordDnetSuccessfulLogin(ns, host, pw);
  const message: DnetMasterMessage = { type: "password", host, password: pw };
  if (!ns.port.tryWrite(DNET_MASTER_PORT, JSON.stringify(message))) {
    logger.error(`Passwort für ${host} konnte nicht an den DNet-Master übermittelt werden.`);
  }
  logger.success(`🎉 [SUCCESS] Server gebrochen: ${host}.`);
}

function isServerInCooldown(ns: NS, host: string): boolean {
  const timestamp = loadDnetCooldowns(ns).get(host) ?? -Infinity;
  return Date.now() - timestamp < COOLDOWN_MS;
}

async function setServerCooldown(
  ns: NS,
  host: string,
  logger: Logger,
): Promise<void> {
  const timestamp = Date.now();
  recordDnetCooldown(ns, host, timestamp);
  await ns.write(COOLDOWN_FILE, `${host},${timestamp}\n`, "a");
  const message: DnetMasterMessage = { type: "cooldown", host, timestamp };
  if (!ns.port.tryWrite(DNET_MASTER_PORT, JSON.stringify(message))) {
    logger.warn(`Cooldown für ${host} konnte nicht an den DNet-Master übermittelt werden.`);
  }
}

async function numericPasswordAttack(
  ns: NS,
  host: string,
  details: ServerAuthDetails,
  logger: Logger,
  authAttemptState: DnetAuthAttemptState,
): Promise<{ password: string | null; reason: string }> {
  const range = getNumericPasswordFallbackRange(
    details.passwordLength,
    NUMERIC_FALLBACK_MAX_ATTEMPTS,
  );
  if ("reason" in range) {
    const reason = range.reason === "exceeds-attempt-limit"
      ? `vollständiger Zahlenraum überschreitet das Limit von ${NUMERIC_FALLBACK_MAX_ATTEMPTS} Versuchen`
      : `ungültige Passwortlänge ${details.passwordLength}`;
    logger.warn(`Numerischer Fallback für ${host} übersprungen: ${reason}.`);
    return { password: null, reason };
  }

  if (authAttemptState.inconclusive) {
    const reason = "vorherige Authentifizierungsantwort war nicht aussagekräftig";
    logger.warn(`Numerischer Fallback für ${host} übersprungen: ${reason}.`);
    return { password: null, reason };
  }

  logger.info(
    `Teste den vollständigen Zahlenraum ${range.minimum}-${range.maximum} (${range.count} Kandidaten) für ${host}.`,
  );
  for (let candidate = range.minimum; candidate <= range.maximum; candidate++) {
    const password = String(candidate);
    const result = await authenticateDnet(
      ns,
      host,
      password,
      authAttemptState,
    );
    if (result.success) {
      logger.success(`Numerisches Passwort für ${host} nach ${candidate - range.minimum + 1} Versuchen gefunden.`);
      return { password, reason: "erfolgreich" };
    }
    if (result.code !== 401) {
      const reason = `Authentifizierung lieferte Code ${result.code}, Versuch abgebrochen`;
      logger.warn(`Numerischer Fallback für ${host} abgebrochen: ${reason}.`);
      return { password: null, reason };
    }
    if ((candidate - range.minimum + 1) % 100 === 0) {
      await ns.sleep(1);
    }
  }

  return {
    password: null,
    reason: `vollständiger Zahlenraum ${range.minimum}-${range.maximum} erfolglos`,
  };
}

async function fileLootAttack(
  ns: NS,
  host: string,
  details: ServerAuthDetails,
  logger: Logger,
  authAttemptState: DnetAuthAttemptState,
): Promise<string | null> {
  try {
    const currentHost = ns.getHostname();
    const files = ns.ls(host, ".txt");
    const maxLen = details.passwordLength ?? 30;

    for (const file of files) {
      if (authAttemptState.inconclusive) return null;
      if (!ns.scp(file, currentHost, host) || !ns.fileExists(file, currentHost)) {
        logger.warn(`Loot-Datei ${file} konnte nicht von ${host} übertragen werden.`);
        continue;
      }
      const content = ns.read(file).replace(/\r?\n$/, "");
      ns.rm(file, currentHost);

      if (
        (content.length <= maxLen || content === "") &&
        (await tryAuthenticate(ns, host, content, logger, authAttemptState))
      ) {
        return content;
      }
      if (authAttemptState.inconclusive) return null;
    }
  } catch (error) {
    logger.warn(`Loot-Angriff auf ${host} fehlgeschlagen: ${String(error)}`);
  }
  return null;
}

async function tryAuthenticate(
  ns: NS,
  host: string,
  pw: string,
  logger: Logger,
  authAttemptState: DnetAuthAttemptState,
): Promise<boolean> {
  try {
    const sessionResult = ns.dnet.connectToSession(host, pw);
    if (sessionResult.success) return true;

    const authResult = await authenticateDnet(ns, host, pw, authAttemptState);
    if (authResult.success) return true;
    logger.debug(`Authentifizierung auf ${host} abgelehnt (Code ${authResult.code}).`);
    return false;
  } catch (error) {
    logger.warn(`Authentifizierungsanfrage an ${host} fehlgeschlagen: ${String(error)}`);
    return false;
  }
}
