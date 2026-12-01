import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { canUseDnetHeartbleed } from "./dnet-heartbleed-policy.js";
import {
  getFactoriOsSingleDigitCandidates,
  getFactoriOsPrimeCandidates,
  parseFactoriOsDivisibility,
} from "./factori-os-policy.js";

export async function solveFactoriOs(
  ns: NS,
  host: string,
  details: any,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  logger?.info(`⚙️ Starte Krypto-Sieb für Factori-Os auf ${host}...`);

  if (details.passwordFormat !== "numeric") {
    logger?.warn(`Factori-Os erwartet ein numerisches Passwort, erhielt ${details.passwordFormat}.`);
    return null;
  }

  const singleDigitCandidates = getFactoriOsSingleDigitCandidates(
    details.passwordLength,
  );
  if (singleDigitCandidates.length > 0) {
    for (const candidate of singleDigitCandidates) {
      const result = await authenticateDnet(
        ns,
        host,
        candidate,
        authAttemptState,
      );
      if (result.success) {
        logger?.success(`Factori-Os-Passwort ${candidate} gefunden.`);
        return candidate;
      }
      if (result.code !== 401) {
        logger?.warn(
          `Factori-Os: Ein-Ziffern-Suche wegen Authentifizierungscode ${result.code} abgebrochen.`,
        );
        return null;
      }
    }

    logger?.warn(
      "Factori-Os: Keines der zehn einstelligen Passwörter wurde akzeptiert.",
    );
    return null;
  }

  if (
    !canUseDnetHeartbleed(
      ns,
      host,
      details.requiredCharismaSkill,
      logger,
    )
  ) return null;

  const queryDivisibility = async (
    divisor: number,
  ): Promise<{ password?: string; divisible: boolean | null }> => {
    const result = await authenticateDnet(
      ns,
      host,
      String(divisor),
      authAttemptState,
    );
    if (result.success) return { password: String(divisor), divisible: true };

    const directResult = parseFactoriOsDivisibility(
      [{
        passwordAttempted: String(divisor),
        data: result.data,
        message: result.message,
      }],
      divisor,
    );
    if (directResult !== null) return { divisible: directResult };

    const heartbeat = await ns.dnet.heartbleed(host, {
      logsToCapture: 10,
      peek: true,
    });
    return {
      divisible: parseFactoriOsDivisibility(heartbeat.logs, divisor),
    };
  };

  const initial = await queryDivisibility(1);
  if (initial.password) return initial.password;
  if (initial.divisible === null) {
    logger?.warn("Factori-Os: kein Divisibilitätsfeedback für den Startwert erhalten.");
    return null;
  }

  let product = 1;
  let attempts = 1;
  for (const prime of getFactoriOsPrimeCandidates(details.difficulty)) {
    if (product * prime > Number.MAX_SAFE_INTEGER) continue;

    const firstTest = await queryDivisibility(prime);
    attempts++;
    if (firstTest.password) return firstTest.password;
    if (firstTest.divisible === null) {
      logger?.warn(`Factori-Os: fehlendes Feedback für Teiler ${prime}.`);
      return null;
    }
    if (!firstTest.divisible) {
      if (attempts % 10 === 0) await ns.sleep(1);
      continue;
    }

    let power = prime;
    while (Number.isSafeInteger(power * prime)) {
      const nextPower = power * prime;
      const powerTest = await queryDivisibility(nextPower);
      attempts++;
      if (powerTest.password) return powerTest.password;
      if (powerTest.divisible === null) {
        logger?.warn(`Factori-Os: fehlendes Feedback für Teiler ${nextPower}.`);
        return null;
      }
      if (!powerTest.divisible) break;
      power = nextPower;
    }

    product *= power;
    if (attempts % 10 === 0) await ns.sleep(1);
  }

  const verified = await authenticateDnet(
    ns,
    host,
    String(product),
    authAttemptState,
  );
  if (verified.success) {
    logger?.success(`Factori-Os-Passwort nach ${attempts + 1} Tests gefunden.`);
    return String(product);
  }

  logger?.warn(`Factori-Os konnte den rekonstruierten Kandidaten ${product} nicht bestätigen.`);
  return null;
}