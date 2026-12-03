import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState, ServerAuthDetails } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { getPrimeTime2PasswordCandidate } from "./prime-time-2-policy.js";

export async function solvePrimeTime2(
  ns: NS,
  host: string,
  details: ServerAuthDetails,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  const candidate = getPrimeTime2PasswordCandidate(
    details.data,
    details.passwordLength,
    details.passwordFormat,
  );
  if (candidate === null) {
    logger?.warn(
      `PrimeTime 2 konnte aus den Serverdaten kein numerisches Passwort der Länge ${details.passwordLength} bestimmen.`,
    );
    return null;
  }

  logger?.info("PrimeTime 2: prüfe den größten Primfaktor als Passwort.");
  const result = await authenticateDnet(
    ns,
    host,
    candidate,
    authAttemptState,
  );
  if (result.success) {
    logger?.success("PrimeTime 2-Passwort erfolgreich authentifiziert.");
    return candidate;
  }

  logger?.warn(
    `PrimeTime 2-Kandidat wurde mit Code ${result.code} abgelehnt.`,
  );
  return null;
}
