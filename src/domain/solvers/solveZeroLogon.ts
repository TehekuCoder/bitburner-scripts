import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { getDnetModelPasswordCandidates } from "./dnet-model-password-candidates.js";

export async function solveZeroLogon(
  ns: NS,
  host: string,
  details: any,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  const candidates = getDnetModelPasswordCandidates("ZeroLogon");
  logger?.info(`Teste ${candidates.length} ZeroLogon-Modellpasswort...`);

  for (const guess of candidates) {
    const result = await authenticateDnet(ns, host, guess, authAttemptState);
    if (result?.success) {
      logger?.success("🎉 Bypass erfolgreich.");
      return guess;
    }
  }

  logger?.error(`🔴 Bypass auf ${host} fehlgeschlagen.`);
  return null;
}