import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState, ServerAuthDetails } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { getDeskMemoCandidates } from "./desk-memo-policy.js";

export async function solveDeskMemo(
  ns: NS,
  host: string,
  details: ServerAuthDetails,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  const hint = details.passwordHint.trim() || details.data.trim();

  if (!hint) {
    logger?.error("🔴 Fehler: Kein passwordHint oder data vorhanden.");
    return null;
  }

  const uniqueCandidates = getDeskMemoCandidates(details);

  logger?.info(`📝 Teste ${uniqueCandidates.length} Kandidaten aus Hint/Data.`);

  for (const guess of uniqueCandidates) {
    // ⚡ Direktes Authentifizieren ohne Wrapper
    const res = await authenticateDnet(ns, host, guess, authAttemptState);

    if (res.success) {
      logger?.success("🎉 Erfolgreich authentifiziert.");
      return guess;
    }
  }

  logger?.error("🔴 Fehlgeschlagen. Kein Kandidat war korrekt.");
  return null;
}