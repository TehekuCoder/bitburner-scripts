import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { getDnetHintCandidates } from "./dnet-hint-policy.js";

function* permute(str: string): Generator<string> {
  if (str.length <= 1) {
    yield str;
    return;
  }
  const used = new Set<string>();
  for (let i = 0; i < str.length; i++) {
    const char = str[i];
    if (used.has(char)) continue;
    used.add(char);

    const remaining = str.slice(0, i) + str.slice(i + 1);
    for (const p of permute(remaining)) {
      yield char + p;
    }
  }
}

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

  const hintCandidates = getDnetHintCandidates(details);
  const testedCandidates = new Set(hintCandidates);
  for (const candidate of hintCandidates) {
    const result = await authenticateDnet(
      ns,
      hostname,
      candidate,
      authAttemptState,
    );
    if (result.success) {
      logger?.success("🎉 Direkt-Hint erfolgreich authentifiziert.");
      return candidate;
    }
  }

  if (rawData.length > 8) {
    logger?.warn(`⚠️ Zahlenfolge '${rawData}' ist zu lang (${rawData.length} Zeichen). Abbruch.`);
    return null;
  }

  logger?.info(`🔢 Teste Permutationen einer ${rawData.length}-stelligen Zahl.`);

  let count = 0;
  for (const guess of permute(rawData)) {
    if (testedCandidates.has(guess)) continue;
    testedCandidates.add(guess);
    count++;

    if (count % 100 === 0) {
      await ns.asleep(1);
    }

    const result = await authenticateDnet(
      ns,
      hostname,
      guess,
      authAttemptState,
    );
    if (result?.success) {
      logger?.success(`🎉 Authentifizierung nach ${count} Versuchen erfolgreich.`);
      return guess;
    }
  }

  logger?.error(`🔴 Fehlgeschlagen. Keine der Permutationen war korrekt.`);
  return null;
}