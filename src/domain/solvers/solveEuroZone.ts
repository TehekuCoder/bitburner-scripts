import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { getDnetModelPasswordCandidates } from "./dnet-model-password-candidates.js";

export async function solveEuroZone(
  ns: NS,
  host: string,
  details: ReturnType<NS["dnet"]["getServerDetails"]>,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  const candidates = getDnetModelPasswordCandidates(
    details.modelId,
    details.passwordLength,
  );
  if (candidates.length === 0) {
    logger?.warn(
      `EuroZone hat keine bekannten Ländernamen mit Passwortlänge ${details.passwordLength}.`,
    );
    return null;
  }

  logger?.info(
    `EuroZone prüft ${candidates.length} EU-Ländernamen mit korrekter Groß-/Kleinschreibung.`,
  );
  for (const [index, password] of candidates.entries()) {
    const result = await authenticateDnet(
      ns,
      host,
      password,
      authAttemptState,
    );
    if (result.success) {
      logger?.success(
        `EuroZone-Passwort nach ${index + 1} Länder-Versuchen gefunden.`,
      );
      return password;
    }
    if (result.code !== 401) {
      logger?.warn(
        `EuroZone-Suche wegen Authentifizierungscode ${result.code} abgebrochen.`,
      );
      return null;
    }
  }

  logger?.warn(
    `Keiner der ${candidates.length} passenden EU-Ländernamen wurde akzeptiert.`,
  );
  return null;
}
