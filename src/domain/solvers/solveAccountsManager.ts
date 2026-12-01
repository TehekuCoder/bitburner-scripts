import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client";
import { DnetAuthAttemptState } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { canUseDnetHeartbleed } from "./dnet-heartbleed-policy.js";
import {
  getAccountsManagerRange,
  parseAccountsManagerFeedback,
} from "./accounts-manager-policy.js";

/**
 * Solver für AccountsManager - Nutzt eine binäre Suche basierend auf Feedback.
 */
export async function solveAccountsManager(
  ns: NS,
  host: string,
  details: any,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  const canReadHeartbleed = canUseDnetHeartbleed(
    ns,
    host,
    details.requiredCharismaSkill,
    logger,
  );

  const range = getAccountsManagerRange(
    String(details.passwordHint ?? ""),
    String(details.data ?? ""),
    details.passwordLength,
  );
  if (!range) {
    logger?.error(
      `AccountsManager: Ungültiger Zahlenbereich oder Passwortlänge (${details.passwordLength}).`,
    );
    return null;
  }

  let low = range.minimum;
  let high = range.maximum;
  logger?.info(
    `🔢 AccountsManager-Suche im Bereich ${low}-${high} mit Passwortlänge ${details.passwordLength}.`,
  );

  while (low <= high) {
    const guess = Math.floor((low + high) / 2);
    const password = String(guess).padStart(details.passwordLength, "0");
    logger?.debug(`Teste Kandidat im Bereich [${low}-${high}].`);

    const result = await authenticateDnet(
      ns,
      host,
      password,
      authAttemptState,
    );

    if (result?.code === 351) {
      logger?.error(`❌ Fehler auf ${host}: Direct Connection Required!`);
      return null;
    }

    if (result?.success) {
      logger?.success("🎉 Kandidat erfolgreich authentifiziert.");
      return password;
    }

    let feedback = parseAccountsManagerFeedback(
      result?.message,
      result?.data,
      [],
      password,
    );
    if (!feedback && canReadHeartbleed) {
      try {
        const heartbeat = await ns.dnet.heartbleed(host, {
          logsToCapture: 1,
          peek: true,
        });
        feedback = parseAccountsManagerFeedback(
          "",
          "",
          heartbeat.logs ?? [],
          password,
        );
      } catch (error) {
        logger?.debug(
          `Heartbleed-Feedback für ${host} nicht verfügbar: ${String(error)}`,
        );
      }
    }

    if (feedback === "higher") {
      low = guess + 1;
    } else if (feedback === "lower") {
      high = guess - 1;
    } else {
      logger?.warn(
        `AccountsManager erhielt kein zu Kandidat ${password} passendes Höher/Niedriger-Feedback.`,
      );
      return null;
    }

    await ns.sleep(1);
  }

  logger?.error(
    `AccountsManager-Suchbereich ${range.minimum}-${range.maximum} erschöpft.`,
  );
  return null;
}