import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { getDnetModelPasswordCandidates } from "./dnet-model-password-candidates.js";

export async function solveLaika4(
  ns: NS,
  host: string,
  details: any,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  const candidates = getDnetModelPasswordCandidates("Laika4");

  logger?.info(`🐕 Teste ${candidates.length} Laika4-Modellpasswörter...`);

  for (const guess of candidates) {
    const result = await authenticateDnet(ns, host, guess, authAttemptState);
    if (result?.success) {
      logger?.success("🎉 Wörterbuch-Kandidat erfolgreich authentifiziert.");
      return guess;
    }
  }

  logger?.error(`❌ Keiner der ${candidates.length} Kandidaten hat funktioniert.`);
  return null;
}