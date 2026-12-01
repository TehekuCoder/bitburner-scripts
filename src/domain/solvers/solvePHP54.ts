import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { getDnetHintCandidates } from "./dnet-hint-policy.js";

export async function solvePHP54(
  ns: NS,
  hostname: string,
  details: ReturnType<NS["dnet"]["getServerDetails"]>,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  const rawData = String(details.data || "").trim();
  if (!rawData) {
    logger?.error("🔴 Fehler: Keine Daten in Serverdetails gefunden.");
    return null;
  }
  if (rawData.length > 8) {
    logger?.warn(`⚠️ Zahlenfolge '${rawData}' ist zu lang (${rawData.length} Zeichen). Abbruch.`);
    return null;
  }

  const candidates = getDnetHintCandidates(details);
  if (candidates.length === 0) {
    logger?.error("🔴 PHP 5.4 hat keine gültigen numerischen Passwortdaten.");
    return null;
  }

  logger?.info(
    `🔢 Teste ${candidates.length} eindeutige Permutationen der Zahlenfolge '${rawData}'.`,
  );

  for (let index = 0; index < candidates.length; index++) {
    const guess = candidates[index];
    if ((index + 1) % 100 === 0) {
      await ns.asleep(1);
    }

    const result = await authenticateDnet(
      ns,
      hostname,
      guess,
      authAttemptState,
    );
    if (result?.success) {
      logger?.success(
        `🎉 Authentifizierung nach ${index + 1} von ${candidates.length} Versuchen erfolgreich.`,
      );
      return guess;
    }
  }

  logger?.error(
    `🔴 Fehlgeschlagen. Keine der ${candidates.length} Permutationen war korrekt.`,
  );
  return null;
}