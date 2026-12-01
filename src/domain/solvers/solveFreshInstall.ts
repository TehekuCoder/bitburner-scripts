import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { getDnetModelPasswordCandidates } from "./dnet-model-password-candidates.js";

export async function solveFreshInstall(
  ns: NS,
  host: string,
  details: any,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  const candidates = getDnetModelPasswordCandidates("FreshInstall_1.0");

  logger?.info(`Teste ${candidates.length} FreshInstall-Modellpasswörter auf ${host}...`);

  for (const guess of candidates) {
    const res = await authenticateDnet(ns, host, guess, authAttemptState);
    if (res.success) {
      logger?.success(
        `🎉 Erfolgreich authentifiziert auf ${host}.`,
      );
      return guess;
    }
  }

  logger?.error(`🔴 Alle Standard-Passwörter auf ${host} fehlgeschlagen.`);
  return null;
}
