import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState, ServerAuthDetails } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { getOrdoXenosPasswordCandidate } from "./ordo-xenos-policy.js";

export async function solveOrdoXenos(
  ns: NS,
  host: string,
  details: ServerAuthDetails,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  const password = getOrdoXenosPasswordCandidate(
    details.data,
    details.passwordLength,
    details.passwordFormat,
  );
  if (password === null) {
    logger?.warn(
      `OrdoXenos konnte aus den Serverdaten kein alphabetisches Passwort der Länge ${details.passwordLength} entschlüsseln.`,
    );
    return null;
  }

  logger?.info("OrdoXenos: XOR-Maske entschlüsselt; prüfe Passwort.");
  const result = await authenticateDnet(
    ns,
    host,
    password,
    authAttemptState,
  );
  if (result.success) {
    logger?.success("OrdoXenos-Passwort erfolgreich authentifiziert.");
    return password;
  }

  logger?.warn(`OrdoXenos-Kandidat wurde mit Code ${result.code} abgelehnt.`);
  return null;
}
