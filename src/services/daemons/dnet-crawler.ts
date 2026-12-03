import { NS } from "@ns";
import {
  COOLDOWN_MS,
  LOOT_INTERVAL_MS,
} from "../../shared/constants/darknet.js";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { PATHS } from "../../infrastructure/runtime/paths.js";
import {
  loadDnetCooldowns,
  loadDnetMutationEpoch,
  loadDnetHostObservations,
  loadDnetPasswords,
  recordDnetHostObservation,
  recordDnetSuccessfulLogin,
} from "../../infrastructure/runtime/dnet-state.js";
import type { DnetHostObservation } from "../../shared/types/network.js";
import {
  chooseDnetStasisAction,
  hasDnetStasisOpportunity,
} from "../../domain/strategy/dnet-stasis-policy.js";
import { getDeskMemoCandidates } from "../../domain/solvers/desk-memo-policy.js";
import { getDnetHintCandidates } from "../../domain/solvers/dnet-hint-policy.js";
import { getDnetModelPasswordCandidates } from "../../domain/solvers/dnet-model-password-candidates.js";
import { getMathMLPasswordCandidate } from "../../domain/solvers/mathml-policy.js";
import { isValidDnetCachedPassword } from "../../domain/solvers/dnet-cached-password-policy.js";
import {
  getDnetModelSolverWorkerPath,
  isDnetModelSolverSkipped,
} from "../../domain/tasks/dnet-solver-worker-policy.js";
import { isMercilessLabyrinthHost } from "../../domain/tasks/dnet-labyrinth-policy.js";
import { getDnetCrawlerIdleDelayMs } from "../../domain/tasks/dnet-crawler-policy.js";

let lastLootTime = 0;
const SESSION_RECOVERY_RETRY_MS = 30_000;
const STASIS_CHECK_INTERVAL_MS = 30_000;
const LABYRINTH_RETRY_MS = 60_000;
const FILE_SYNC_CHECK_INTERVAL_MS = 30_000;
const SLOW_CYCLE_THRESHOLD_MS = 500;
const SLOW_CYCLE_WARN_COOLDOWN_MS = 60_000;
const lastDeploymentWarningAt = new Map<string, number>();
const lastLabyrinthWorkerStartAt = new Map<string, number>();
const lastSolverSkipNoticeAt = new Map<string, number>();
const lastSessionRecoveryAttempt = new Map<
  string,
  { signature: string; attemptedAt: number }
>();
const syncedFileMetadata = new Map<
  string,
  { sourceMtime: number; targetMtime: number }
>();
const lastFileSyncCheckAt = new Map<string, number>();

function warnDeploymentBlocked(
  logger: LoggerClient,
  hostname: string,
  reason: string,
): void {
  const now = Date.now();
  if (now - (lastDeploymentWarningAt.get(hostname) ?? 0) < 60_000) return;
  lastDeploymentWarningAt.set(hostname, now);
  logger.warn(`Wurm-Ausbreitung auf ${hostname} wartet: ${reason}`);
}

/** Hilfsfunktion zum Prüfen laufender Skripte ohne ns.scriptRunning (spart 1.00 GB) */
function isScriptRunningOnHost(
  ns: NS,
  targetHost: string,
  scriptName: string,
): boolean {
  return ns.ps(targetHost).some((proc) => proc.filename === scriptName);
}

function isFileSyncCheckDue(
  source: string,
  targetHost: string,
  now: number,
): boolean {
  if (source === targetHost) return true;

  const checkKey = `${source}:${targetHost}`;
  return (
    now - (lastFileSyncCheckAt.get(checkKey) ?? 0) >=
    FILE_SYNC_CHECK_INTERVAL_MS
  );
}

/** Schlanker Dateitransfer ohne schwere Hacking-/Share-Abhängigkeiten */
async function syncRequiredFiles(
  ns: NS,
  targetHost: string,
  files: string[],
  source = "home",
): Promise<void> {
  if (files.length === 0) return;

  const now = Date.now();
  const checkKey = `${source}:${targetHost}`;
  if (!isFileSyncCheckDue(source, targetHost, now)) return;

  const filesToSync: string[] = [];
  for (const file of files) {
    const sourceMetadata = ns.getFileMetadata(file, source);
    if (!sourceMetadata) {
      throw new Error(`Quelldatei ${file} fehlt auf ${source}.`);
    }

    const targetMetadata = ns.getFileMetadata(file, targetHost);
    const snapshotKey = `${source}:${targetHost}:${file}`;
    const previousSnapshot = syncedFileMetadata.get(snapshotKey);
    if (
      source !== targetHost &&
      (!targetMetadata ||
        !previousSnapshot ||
        previousSnapshot.sourceMtime !== sourceMetadata.mtime ||
        previousSnapshot.targetMtime !== targetMetadata.mtime)
    ) {
      filesToSync.push(file);
    }
  }

  if (filesToSync.length === 0) {
    lastFileSyncCheckAt.set(checkKey, now);
    return;
  }

  const copied = ns.scp(filesToSync, targetHost, source);
  if (!copied) {
    throw new Error(
      `ns.scp meldete einen Fehler für: ${filesToSync.join(", ")}`,
    );
  }

  const failedFiles = filesToSync.filter((file) => {
    if (!ns.fileExists(file, targetHost)) return true;

    const sourceMetadata = ns.getFileMetadata(file, source);
    const targetMetadata = ns.getFileMetadata(file, targetHost);
    if (!sourceMetadata || !targetMetadata) return true;

    const snapshotKey = `${source}:${targetHost}:${file}`;
    syncedFileMetadata.set(snapshotKey, {
      sourceMtime: sourceMetadata.mtime,
      targetMtime: targetMetadata.mtime,
    });
    return false;
  });
  if (failedFiles.length > 0) {
    throw new Error(
      `Dateien konnten nicht aktuell nach ${targetHost} übertragen werden: ${failedFiles.join(", ")}`,
    );
  }
  lastFileSyncCheckAt.set(checkKey, now);
}

function loadMasterDb(ns: NS): Record<string, string> {
  return loadDnetPasswords(ns);
}

async function ensureSession(
  ns: NS,
  hostname: string,
  details: ReturnType<NS["dnet"]["getServerDetails"]>,
  masterDb: Record<string, string>,
  mutationEpoch: number,
  logger: LoggerClient,
): Promise<boolean> {
  if (!details || details.isOnline === false) {
    warnDeploymentBlocked(logger, hostname, "Server ist offline oder nicht erreichbar.");
    return false;
  }
  if (details.hasSession) {
    lastSessionRecoveryAttempt.delete(hostname);
    return true;
  }

  const hostLogger = logger.forTarget(hostname);
  const passwordCandidates = new Set<string>();
  const normalizedModelId = details.modelId.toLowerCase().replace(/[^a-z0-9]/g, "");
  const isPhp54 = normalizedModelId === "php54";
  const isFactoriOs = normalizedModelId.includes("factorios");
  const isMathML = normalizedModelId.includes("mathml");
  const isEuroZone = normalizedModelId.includes("eurozone");
  let hintedCandidates: string[];
  if (isMathML) {
    const candidate = getMathMLPasswordCandidate(
      details.data,
      details.passwordLength,
      details.passwordFormat,
    );
    hintedCandidates = candidate === null ? [] : [candidate];
  } else if (isEuroZone) {
    hintedCandidates = getDnetModelPasswordCandidates(
      details.modelId,
      details.passwordLength,
    );
  } else if (normalizedModelId.includes("deskmemo")) {
    hintedCandidates = getDeskMemoCandidates(details);
  } else {
    hintedCandidates = getDnetHintCandidates(details);
  }
  const cachedPassword = masterDb[hostname];
  if (
    typeof cachedPassword === "string" &&
    (!isPhp54 || hintedCandidates.includes(cachedPassword)) &&
    (!isMathML || hintedCandidates.includes(cachedPassword)) &&
    (!isEuroZone || hintedCandidates.includes(cachedPassword)) &&
    isValidDnetCachedPassword(cachedPassword, details) &&
    (!isFactoriOs ||
      (/^\d+$/.test(cachedPassword) &&
        cachedPassword.length === details.passwordLength))
  ) {
    passwordCandidates.add(cachedPassword);
  }
  for (const candidate of hintedCandidates) {
    passwordCandidates.add(candidate);
  }
  if (!isPhp54 && !isFactoriOs && !isMathML && !isEuroZone) {
    for (const candidate of getDnetModelPasswordCandidates(details.modelId)) {
      passwordCandidates.add(candidate);
    }
  }

  const signature = JSON.stringify({
    mutationEpoch,
    modelId: details.modelId,
    data: details.data,
    passwordLength: details.passwordLength,
    passwordFormat: details.passwordFormat,
    isConnectedToCurrentServer: details.isConnectedToCurrentServer,
    candidates: [...passwordCandidates],
  });
  const previousAttempt = lastSessionRecoveryAttempt.get(hostname);
  if (
    previousAttempt?.signature === signature &&
    Date.now() - previousAttempt.attemptedAt < SESSION_RECOVERY_RETRY_MS
  ) return false;
  lastSessionRecoveryAttempt.set(hostname, {
    signature,
    attemptedAt: Date.now(),
  });

  for (const candidate of passwordCandidates) {
    try {
      const sessionResult = ns.dnet.connectToSession(hostname, candidate);
      if (sessionResult.success) {
        lastSessionRecoveryAttempt.delete(hostname);
        recordDnetSuccessfulLogin(ns, hostname, candidate);
        hostLogger.success(
          `Session auf ${hostname} nach Mutation wiederhergestellt.`,
          undefined,
          { tags: ["darknet", "session"] },
        );
        return true;
      }

      if (!details.isConnectedToCurrentServer) continue;
      const authResult = await ns.dnet.authenticate(hostname, candidate);

      if (authResult.success) {
        lastSessionRecoveryAttempt.delete(hostname);
        recordDnetSuccessfulLogin(ns, hostname, candidate);
        hostLogger.success(
          `✅ Authentifizierung erfolgreich auf ${hostname}.`,
          undefined,
          {
            tags: ["darknet", "auth"],
          },
        );
        return true;
      }
      hostLogger.debug(
        `Authentifizierung abgelehnt (Code ${authResult.code}).`,
      );
    } catch {
      hostLogger.warn("Authentifizierungsanfrage ist fehlgeschlagen.");
    }
  }
  hostLogger.debug(
    `Session-Recovery ohne Erfolg; ${passwordCandidates.size} gespeicherte oder modellspezifische Kandidaten geprüft.`,
  );
  return false;
}

interface WormDeploymentResult {
  details: ReturnType<NS["dnet"]["getServerDetails"]> | null;
  started: boolean;
}

async function deployWorm(
  ns: NS,
  hostname: string,
  scriptName: string,
  masterDb: Record<string, string>,
  logger: LoggerClient,
  requiredFiles: string[],
  mutationEpoch: number,
): Promise<WormDeploymentResult> {
  const currentHost = ns.getHostname();

  if (hostname === "home" || !ns.serverExists(hostname)) {
    return { details: null, started: false };
  }

  const crawlerAlreadyRunning = isScriptRunningOnHost(
    ns,
    hostname,
    scriptName,
  );
  if (
    crawlerAlreadyRunning &&
    !isFileSyncCheckDue("home", hostname, Date.now())
  ) {
    return { details: null, started: false };
  }

  const hostLogger = logger.forTarget(hostname);
  let details: ReturnType<NS["dnet"]["getServerDetails"]> | null = null;

  try {
    details = ns.dnet.getServerDetails(hostname);
  } catch (error) {
    logger.forTarget(hostname).warn(
      `Darknet-Serverdetails konnten nicht geladen werden: ${String(error)}`,
    );
    return { details: null, started: false };
  }

  const sessionReady = await ensureSession(
    ns,
    hostname,
    details,
    masterDb,
    mutationEpoch,
    logger,
  );
  if (!sessionReady) {
    warnDeploymentBlocked(
      logger,
      hostname,
      `keine Session verfügbar (Passwort ${masterDb[hostname] === undefined ? "unbekannt" : "bekannt"}, direkt verbunden ${details.isConnectedToCurrentServer}).`,
    );
    return { details, started: false };
  }

  try {
    await syncRequiredFiles(ns, hostname, requiredFiles, "home");
  } catch (error) {
    warnDeploymentBlocked(
      hostLogger,
      hostname,
      `Abhängigkeiten konnten nicht aktualisiert werden: ${String(error)}`,
    );
    return { details, started: false };
  }

  if (
    crawlerAlreadyRunning ||
    isScriptRunningOnHost(ns, hostname, scriptName)
  ) {
    return { details, started: false };
  }

  const requiredRam = ns.getScriptRam(scriptName, hostname);
  if (!Number.isFinite(requiredRam) || requiredRam <= 0) {
    warnDeploymentBlocked(
      hostLogger,
      hostname,
      `Crawler-RAM auf dem Zielserver ist ungültig (${requiredRam}); möglicherweise fehlen transitive Importe.`,
    );
    return { details, started: false };
  }
  const maxRam = ns.getServerMaxRam(hostname);
  if (maxRam < requiredRam) {
    warnDeploymentBlocked(
      hostLogger,
      hostname,
      `zu wenig Gesamtspeicher (${maxRam} GB verfügbar, ${requiredRam} GB benötigt).`,
    );
    return { details, started: false };
  }

  const freeRam = ns.getServerMaxRam(hostname) - ns.getServerUsedRam(hostname);
  if (freeRam < requiredRam) {
    warnDeploymentBlocked(
      hostLogger,
      hostname,
      `zu wenig freier Speicher (${freeRam} GB frei, ${requiredRam} GB benötigt).`,
    );
    return { details, started: false };
  }

  const pid = ns.exec(scriptName, hostname, 1);
  if (pid > 0) {
    hostLogger.info(
      `🚀 Wurm-Ausbreitung: Infiziere ${hostname} (PID: ${pid}).`,
      undefined,
      {
        tags: ["darknet", "worm"],
      },
    );
    return { details, started: true };
  }
  warnDeploymentBlocked(
    hostLogger,
    hostname,
    "ns.exec konnte den Crawler nicht starten (PID 0).",
  );
  return { details, started: false };
}

async function startLabyrinthWorker(
  ns: NS,
  hostname: string,
  details: ReturnType<NS["dnet"]["getServerDetails"]>,
  logger: LoggerClient,
): Promise<void> {
  const currentHost = ns.getHostname();
  if (
    currentHost === "home" ||
    details.isOnline === false ||
    !details.isConnectedToCurrentServer ||
    details.hasSession
  ) return;

  const workerPath = PATHS.domain.tasks.dnetLabyrinth;
  const policyPath = PATHS.domain.tasks.dnetLabyrinthPolicy;
  if (isScriptRunningOnHost(ns, currentHost, workerPath)) return;

  const now = Date.now();
  if (
    now - (lastLabyrinthWorkerStartAt.get(hostname) ?? 0) <
    LABYRINTH_RETRY_MS
  ) return;
  lastLabyrinthWorkerStartAt.set(hostname, now);

  const charisma = ns.getPlayer().skills.charisma;
  if (charisma < details.requiredCharismaSkill) {
    warnDeploymentBlocked(
      logger,
      hostname,
      `Labyrinth benötigt Charisma ${details.requiredCharismaSkill}; aktuell ${charisma}.`,
    );
    return;
  }

  try {
    await syncRequiredFiles(
      ns,
      currentHost,
      [
        workerPath,
        policyPath,
        PATHS.infrastructure.runtime.dnetState,
        PATHS.infrastructure.runtime.dnetMutationState,
        PATHS.shared.constants.darknet,
      ],
      "home",
    );
  } catch (error) {
    warnDeploymentBlocked(
      logger,
      hostname,
      `Labyrinth-Worker-Abhängigkeiten konnten nicht übertragen werden: ${String(error)}`,
    );
    return;
  }

  const requiredRam = ns.getScriptRam(workerPath, currentHost);
  const freeRam =
    ns.getServerMaxRam(currentHost) - ns.getServerUsedRam(currentHost);
  if (
    !Number.isFinite(requiredRam) ||
    requiredRam <= 0 ||
    freeRam < requiredRam
  ) {
    warnDeploymentBlocked(
      logger,
      hostname,
      `Labyrinth-Worker benötigt ${requiredRam} GB; auf ${currentHost} sind ${freeRam.toFixed(2)} GB frei.`,
    );
    return;
  }

  const pid = ns.exec(workerPath, currentHost, 1, hostname);
  if (pid === 0) {
    warnDeploymentBlocked(
      logger,
      hostname,
      `Labyrinth-Worker konnte auf ${currentHost} nicht gestartet werden.`,
    );
    return;
  }
  logger.forTarget(hostname).info(
    `Labyrinth-Worker gestartet (PID ${pid}) auf ${currentHost}.`,
    undefined,
    { tags: ["darknet", "labyrinth"] },
  );
}

function saveHostObservation(
  ns: NS,
  hostname: string,
  details: ReturnType<NS["dnet"]["getServerDetails"]>,
  now: number,
  mutationEpoch: number,
  linkedHosts: ReadonlySet<string>,
  stasisEligible?: boolean,
): void {
  const observation: DnetHostObservation = {
    hostname,
    depth: details.depth,
    requiredCharismaSkill: details.requiredCharismaSkill,
    hasSession: details.hasSession,
    isOnline: details.isOnline !== false,
    isStationary: details.isStationary,
    modelId: details.modelId,
    passwordFormat: details.passwordFormat,
    passwordLength: details.passwordLength,
    difficulty: details.difficulty,
    blockedRam: details.blockedRam,
    isConnectedToCurrentServer: details.isConnectedToCurrentServer,
    observedAt: now,
    observedMutationEpoch: mutationEpoch,
    lastSuccessfulLoginAt: 0,
    isStasisLinked: linkedHosts.has(hostname),
    ...(stasisEligible === undefined ? {} : { stasisEligible }),
  };
  recordDnetHostObservation(ns, observation);
}

function hasValuableNextServer(
  ns: NS,
  currentDepth: number,
  nearbyServers: readonly string[],
  logger: LoggerClient,
): boolean {
  const neighbors = [];
  for (const hostname of nearbyServers) {
    if (hostname === "home" || !ns.serverExists(hostname)) continue;

    let details: ReturnType<NS["dnet"]["getServerDetails"]>;
    try {
      details = ns.dnet.getServerDetails(hostname);
    } catch (error) {
      logger.debug(
        `Stasis-Prüfung für Nachbar ${hostname} fehlgeschlagen: ${String(error)}`,
      );
      continue;
    }
    if (details.isOnline === false) continue;

    const files = ns.ls(hostname);
    neighbors.push({
      modelId: details.modelId,
      depth: details.depth,
      hasUsefulFile: files.some(
        (file) =>
          file.endsWith(".cache") ||
          file.endsWith(".txt") ||
          file.endsWith(".cct"),
      ),
    });
  }
  return hasDnetStasisOpportunity(currentDepth, neighbors);
}

function getStasisCandidates(
  ns: NS,
  scriptName: string,
): Array<{
  hostname: string;
  depth: number;
  isOnline: boolean;
  isStationary: boolean;
  hasCrawler: boolean;
  stasisEligible: boolean;
}> {
  const linkedHosts = ns.dnet.getStasisLinkedServers();
  const knownHosts = loadDnetHostObservations(ns);
  const hosts = new Set([...Object.keys(knownHosts), ...linkedHosts]);
  const candidates = [];

  for (const hostname of hosts) {
    if (hostname === "home") continue;
    let details: ReturnType<NS["dnet"]["getServerDetails"]>;
    try {
      details = ns.dnet.getServerDetails(hostname);
    } catch {
      continue;
    }
    if (details.isOnline === false || !ns.serverExists(hostname)) continue;

    candidates.push({
      hostname,
      depth: details.depth,
      isOnline: details.isOnline,
      isStationary: details.isStationary,
      hasCrawler:
        hostname !== "home" &&
        ns.ps(hostname).some((process) => process.filename === scriptName),
      stasisEligible: knownHosts[hostname]?.stasisEligible === true,
    });
  }
  return candidates;
}

function startStasisAction(
  ns: NS,
  action: "link" | "unlink",
  logger: LoggerClient,
): void {
  const currentHost = ns.getHostname();
  const script = PATHS.domain.tasks.dnetStasisLink;
  if (
    currentHost === "home" ||
    isScriptRunningOnHost(ns, currentHost, script) ||
    !ns.fileExists(script, currentHost)
  ) return;

  const requiredRam = ns.getScriptRam(script, currentHost);
  const freeRam =
    ns.getServerMaxRam(currentHost) - ns.getServerUsedRam(currentHost);
  if (requiredRam <= 0 || freeRam < requiredRam) {
    logger.debug(
      `Stasis-Link-Worker benötigt ${requiredRam} GB; auf ${currentHost} sind ${freeRam} GB frei.`,
    );
    return;
  }

  const pid = ns.exec(script, currentHost, 1, action);
  if (pid === 0) {
    logger.warn(`Stasis-Link-Worker für ${action} auf ${currentHost} konnte nicht starten.`);
  }
}

export async function main(ns: NS): Promise<void> {
  const scriptName = ns.getScriptName();
  const currentHost = ns.getHostname();

  ns.disableLog("ALL");

  const logger = new LoggerClient(
    ns,
    `CRAWLER-${currentHost}`,
    undefined,
    "WARN",
  );
  const requiredFiles = [
    scriptName,
    PATHS.services.daemons.crawler,
    PATHS.domain.tasks.dnetCrawlerPolicy,
    PATHS.domain.tasks.dnetSolver,
    PATHS.domain.tasks.dnetSolverWorker,
    PATHS.domain.tasks.dnetSolverWorkerPolicy,
    ...Object.values(PATHS.domain.tasks.dnetSolverWorkers),
    PATHS.domain.tasks.dnetLabyrinth,
    PATHS.domain.tasks.dnetLabyrinthPolicy,
    PATHS.domain.tasks.loot,
    PATHS.domain.tasks.phish,

    // Utilities & Logging
    PATHS.domain.hacking.provision,
    PATHS.infrastructure.logging.loggerClient,
    PATHS.infrastructure.logging.loggerClientPolicy,
    PATHS.shared.constants.logger,
    PATHS.shared.types.logger,

    // Runtime & Constants
    PATHS.shared.constants.darknet,
    PATHS.shared.constants.payloads,
    PATHS.shared.constants.colors,
    PATHS.infrastructure.runtime.paths,
    PATHS.infrastructure.runtime.system,
    PATHS.infrastructure.runtime.dnetState,
    PATHS.infrastructure.runtime.dnetMutationState,
    PATHS.domain.tasks.dnetStasisLink,
    PATHS.domain.strategy.dnetStasisPolicy,

    // Alle Solver-Dateien einzeln entpacken!
    ...Object.values(PATHS.domain.solvers),
  ];
  let lastKnownConnections: string[] = [];
  let lastHeartbeat = 0;
  let lastStasisCheckAt = 0;
  let lastStasisMutationEpoch = -1;
  let lastSlowCycleWarningAt = 0;
  let lastObservedMutationEpoch = -1;
  let idleCycles = 0;
  const HEARTBEAT_INTERVAL_MS = 60_000;

  while (true) {
    const cycleStart = performance.now();
    let nearbyCount = 0;
    let deploymentChecks = 0;
    let crawlerStarts = 0;
    let solverStarts = 0;
    let topologyChanged = false;
    let mutationChanged = false;
    let stasisActionStarted = false;
    let phishingStarted = false;
    let cycleFailed = false;
    try {
      const now = Date.now();

      if (now - lastHeartbeat > HEARTBEAT_INTERVAL_MS) {
        logger.info(`💓 Crawler aktiv auf ${currentHost}`, undefined, {
          tags: ["darknet", "heartbeat"],
        });
        lastHeartbeat = now;
      }

      const lootScript = PATHS.domain.tasks.loot;
      const phishScript = PATHS.domain.tasks.phish;
      const solverScript = PATHS.domain.tasks.dnetSolver;

      const masterDb = loadMasterDb(ns);
      const cooldowns = loadDnetCooldowns(ns);

      if (!ns.dnet || typeof ns.dnet.probe !== "function") {
        await ns.sleep(10000);
        continue;
      }

      const nearbyServers: string[] = ns.dnet.probe() || [];
      nearbyCount = nearbyServers.length;
      const sortedConnections = [...nearbyServers].sort();
      topologyChanged =
        sortedConnections.length !== lastKnownConnections.length ||
        sortedConnections.some(
          (hostname, index) => hostname !== lastKnownConnections[index],
        );
      lastKnownConnections = sortedConnections;
      const stasisLinkedHosts = new Set(ns.dnet.getStasisLinkedServers());
      const mutationEpoch = loadDnetMutationEpoch(ns);
      mutationChanged = mutationEpoch !== lastObservedMutationEpoch;
      lastObservedMutationEpoch = mutationEpoch;
      const shouldCheckStasis =
        now - lastStasisCheckAt >= STASIS_CHECK_INTERVAL_MS ||
        mutationEpoch !== lastStasisMutationEpoch;

      if (shouldCheckStasis && currentHost !== "home") {
        try {
          const currentDetails = ns.dnet.getServerDetails(currentHost);
          if (currentDetails.depth >= 0) {
            saveHostObservation(
              ns,
              currentHost,
              currentDetails,
              now,
              mutationEpoch,
              stasisLinkedHosts,
              hasValuableNextServer(
                ns,
                currentDetails.depth,
                nearbyServers,
                logger,
              ),
            );
          }
        } catch (error) {
          logger.warn(`Eigener Darknet-Status konnte nicht gespeichert werden: ${String(error)}`);
        }
      }

      for (const hostname of nearbyServers) {
        if (hostname === "home" || !ns.serverExists(hostname)) continue;
        deploymentChecks++;

        const deployment = await deployWorm(
          ns,
          hostname,
          scriptName,
          masterDb,
          logger,
          requiredFiles,
          mutationEpoch,
        );
        if (deployment.started) crawlerStarts++;

        let details = deployment.details;
        if (!details) {
          try {
            details = ns.dnet.getServerDetails(hostname);
          } catch (error) {
            logger.forTarget(hostname).warn(
              `Serverdetails konnten nicht geladen werden: ${String(error)}`,
            );
            continue;
          }
        }

        if (details) {
          saveHostObservation(
            ns,
            hostname,
            details,
            now,
            mutationEpoch,
            stasisLinkedHosts,
          );
        }

        if (isMercilessLabyrinthHost(hostname)) {
          if (details) {
            await startLabyrinthWorker(ns, hostname, details, logger);
          }
          continue;
        }

        const cooldownTime = cooldowns.get(hostname) ?? 0;
        const inCooldown = now - cooldownTime < COOLDOWN_MS;

        if (
          details &&
          details.isOnline !== false &&
          details.isConnectedToCurrentServer &&
          !details.hasSession &&
          !inCooldown
        ) {
          if (isDnetModelSolverSkipped(details.modelId)) {
            const lastNotice = lastSolverSkipNoticeAt.get(hostname) ?? 0;
            if (now - lastNotice >= 60_000) {
              logger.forTarget(hostname).info(
                `Modell ${details.modelId} wird übersprungen; der Crawler konzentriert sich auf andere erreichbare Knoten.`,
                undefined,
                { tags: ["darknet", "solver", "skipped"] },
              );
              lastSolverSkipNoticeAt.set(hostname, now);
            }
            continue;
          }

          const isAnySolverRunning = isScriptRunningOnHost(
            ns,
            currentHost,
            solverScript,
          );

          if (isAnySolverRunning) continue;

          const SUB_SOLVER_BUFFER_RAM = 2.6;
          const solverRam = ns.getScriptRam(solverScript, currentHost);
          const workerPath = getDnetModelSolverWorkerPath(details.modelId);
          const workerRam = workerPath
            ? ns.getScriptRam(workerPath, currentHost)
            : 0;
          const freeRam =
            ns.getServerMaxRam(currentHost) - ns.getServerUsedRam(currentHost);

          if (
            !Number.isFinite(solverRam) ||
            solverRam <= 0 ||
            !Number.isFinite(workerRam) ||
            workerRam < 0 ||
            (workerPath !== null && workerRam === 0)
          ) {
            warnDeploymentBlocked(
              logger,
              hostname,
              `Solver-RAM auf ${currentHost} ist ungültig (Dispatcher ${solverRam}, Modell-Worker ${workerRam}); Dateien oder Imports fehlen möglicherweise.`,
            );
          } else {
            const totalRequiredRam =
              solverRam + workerRam + SUB_SOLVER_BUFFER_RAM;
            if (freeRam < totalRequiredRam) {
              warnDeploymentBlocked(
                logger,
                hostname,
                `Solver kann auf ${currentHost} nicht starten: ${freeRam.toFixed(2)} GB frei, ${totalRequiredRam.toFixed(2)} GB benötigt.`,
              );
              continue;
            }

            const solverPid = ns.exec(solverScript, currentHost, 1, hostname);
            if (solverPid === 0) {
              warnDeploymentBlocked(
                logger,
                hostname,
                `Solver ${solverScript} konnte auf ${currentHost} trotz ausreichendem RAM nicht starten.`,
              );
            } else {
              solverStarts++;
            }
          }
        }
      }

      if (shouldCheckStasis) {
        const stasisAction = chooseDnetStasisAction(
          currentHost,
          getStasisCandidates(ns, scriptName),
          ns.dnet.getStasisLinkedServers(),
          ns.dnet.getStasisLinkLimit(),
        );
        if (stasisAction) {
          stasisActionStarted = true;
          startStasisAction(ns, stasisAction, logger);
        }
        lastStasisCheckAt = now;
        lastStasisMutationEpoch = mutationEpoch;
      }

      // Phishing / Loot Wartungszyklus
      if (
        currentHost !== "home" &&
        !isScriptRunningOnHost(ns, currentHost, lootScript) &&
        !isScriptRunningOnHost(ns, currentHost, phishScript) &&
        now - lastLootTime > LOOT_INTERVAL_MS
      ) {
        await syncRequiredFiles(ns, currentHost, [phishScript, lootScript]);

        const freeRam =
          ns.getServerMaxRam(currentHost) - ns.getServerUsedRam(currentHost);
        const phishRam = ns.getScriptRam(phishScript, currentHost);
        const lootRam = ns.getScriptRam(lootScript, currentHost);
        const requiredRam = Math.max(phishRam, lootRam);

        if (freeRam >= requiredRam) {
          lastLootTime = now;
          if (ns.exec(phishScript, currentHost, 1) === 0) {
            logger.warn(`Phishing-Worker konnte auf ${currentHost} nicht gestartet werden.`);
          } else {
            phishingStarted = true;
          }
        }
      }
    } catch (err: unknown) {
      cycleFailed = true;
      logger.error(
        `🚨 Fehler im Crawler-Loop auf ${currentHost}: ${String(err)}`,
      );
    }

    const cycleDurationMs = performance.now() - cycleStart;
    const warningNow = Date.now();
    const madeProgress =
      topologyChanged ||
      mutationChanged ||
      crawlerStarts > 0 ||
      solverStarts > 0 ||
      stasisActionStarted ||
      phishingStarted;
    idleCycles =
      cycleFailed || madeProgress ? 0 : Math.min(idleCycles + 1, 3);
    const nextSleepMs = getDnetCrawlerIdleDelayMs(idleCycles);
    if (
      cycleDurationMs >= SLOW_CYCLE_THRESHOLD_MS &&
      warningNow - lastSlowCycleWarningAt >= SLOW_CYCLE_WARN_COOLDOWN_MS
    ) {
      lastSlowCycleWarningAt = warningNow;
      logger.warn(
        `Langsamer Darknet-Zyklus auf ${currentHost}: ${cycleDurationMs.toFixed(1)}ms; ` +
          `${nearbyCount} Nachbarn, ${deploymentChecks} Deployment-Prüfungen, ` +
          `${crawlerStarts} Crawler, ${solverStarts} Solver gestartet; ` +
          `nächster Lauf in ${nextSleepMs}ms.`,
        undefined,
        {
          context: {
            durationMs: Math.round(cycleDurationMs),
            nearbyCount,
            deploymentChecks,
            crawlerStarts,
            solverStarts,
            nextSleepMs,
          },
        },
      );
    }

    await ns.sleep(nextSleepMs);
  }
}
