import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState, ServerAuthDetails } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { getBinaryPasswordCandidate } from "./binary-password-policy.js";

export async function solveBinaryPassword(
  ns: NS,
  host: string,
  details: ServerAuthDetails,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  const password = getBinaryPasswordCandidate(
    details.data,
    details.passwordLength,
    details.passwordFormat,
  );
  if (password === null) {
    logger?.warn(
      `110100100 konnte aus den Serverdaten kein alphabetisches Passwort der Länge ${details.passwordLength} dekodieren.`,
    );
    return null;
  }

  logger?.info("110100100: Binärdaten als ASCII dekodiert; prüfe Passwort.");
  const result = await authenticateDnet(
    ns,
    host,
    password,
    authAttemptState,
  );
  if (result.success) {
    logger?.success("110100100-Passwort erfolgreich authentifiziert.");
    return password;
  }

  logger?.warn(`110100100-Kandidat wurde mit Code ${result.code} abgelehnt.`);
  return null;
}
