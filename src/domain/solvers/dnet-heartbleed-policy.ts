import type { NS } from "@ns";
import type { LoggerClient } from "/infrastructure/logging/logger-client.js";

export function hasRequiredCharisma(
  requiredCharisma: number,
  currentCharisma: number,
): boolean {
  return (
    Number.isFinite(requiredCharisma) &&
    Number.isFinite(currentCharisma) &&
    requiredCharisma >= 0 &&
    currentCharisma >= requiredCharisma
  );
}

export function canUseDnetHeartbleed(
  ns: NS,
  hostname: string,
  requiredCharisma: number,
  logger?: LoggerClient,
): boolean {
  const currentCharisma = ns.getPlayer().skills.charisma;
  if (hasRequiredCharisma(requiredCharisma, currentCharisma)) return true;

  logger?.warn(
    `Heartbleed auf ${hostname} übersprungen: Charisma ${currentCharisma}/${requiredCharisma} erforderlich.`,
  );
  return false;
}
