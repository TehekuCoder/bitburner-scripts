import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { getMathMLPasswordCandidate } from "./mathml-policy.js";

export async function solveMathML(
  ns: NS,
  host: string,
  details: ReturnType<NS["dnet"]["getServerDetails"]>,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  if (details.passwordFormat !== "ASCII" && details.passwordFormat !== "numeric") {
    logger?.warn(
      `MathML unterstützt kein Passwortformat ${details.passwordFormat}.`,
    );
    return null;
  }

  const password = getMathMLPasswordCandidate(
    details.data,
    details.passwordLength,
    details.passwordFormat,
  );
  if (password === null) {
    logger?.warn(
      `MathML-Ausdruck konnte nicht zu einem Passwort der Länge ${details.passwordLength} im Format ${details.passwordFormat} ausgewertet werden.`,
    );
    return null;
  }

  logger?.info(
    `MathML-Ausdruck ausgewertet; prüfe ein Passwort der Länge ${password.length}.`,
  );
  const result = await authenticateDnet(
    ns,
    host,
    password,
    authAttemptState,
  );
  if (result.success) {
    logger?.success("MathML-Passwort erfolgreich authentifiziert.");
    return password;
  }

  logger?.warn(
    `MathML-Passwort ${password} wurde mit Code ${result.code} abgelehnt.`,
  );
  return null;
}
