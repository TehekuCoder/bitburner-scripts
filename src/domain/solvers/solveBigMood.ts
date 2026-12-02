import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState, ServerAuthDetails } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { canUseDnetHeartbleed } from "./dnet-heartbleed-policy.js";
import {
  BIG_MOOD_MODULI,
  filterBigMoodCandidates,
  parseBigMoodFeedback,
  parseBigMoodHeartbleedFeedback,
} from "./big-mood-policy.js";

const MAX_PASSWORD_LENGTH = 6;

export async function solveBigMood(
  ns: NS,
  hostname: string,
  details: ServerAuthDetails,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  const length = details.passwordLength;
  if (
    details.passwordFormat !== "numeric" ||
    !Number.isSafeInteger(length) ||
    length < 1 ||
    length > MAX_PASSWORD_LENGTH
  ) {
    logger?.warn(
      `BigMo%od unterstützt nur numerische Passwörter mit Länge 1-${MAX_PASSWORD_LENGTH}; erhalten ${details.passwordFormat}/${length}.`,
    );
    return null;
  }

  const minimum = length === 1 ? 0 : 10 ** (length - 1);
  const maximum = 10 ** length - 1;
  let candidates = Array.from(
    { length: maximum - minimum + 1 },
    (_, index) => minimum + index,
  );
  let canReadHeartbleed: boolean | null = null;
  let lastRejectedCandidate: number | null = null;

  logger?.info(
    `BigMo%od: starte Ausschlussverfahren für ${candidates.length} numerische Kandidaten.`,
  );

  for (const modulus of BIG_MOOD_MODULI) {
    const guess = String(modulus);
    const result = await authenticateDnet(
      ns,
      hostname,
      guess,
      authAttemptState,
    );
    if (result.success) return guess;
    if (result.code !== 401) {
      logger?.warn(`BigMo%od: Authentifizierung lieferte Code ${result.code}; Abbruch.`);
      return null;
    }

    let feedback = parseBigMoodFeedback(result.data);
    if (feedback === null) {
      if (canReadHeartbleed === null) {
        canReadHeartbleed = canUseDnetHeartbleed(
          ns,
          hostname,
          details.requiredCharismaSkill,
          logger,
        );
      }
      if (!canReadHeartbleed) return null;

      const heartbeat = await ns.dnet.heartbleed(hostname, {
        logsToCapture: 10,
        peek: true,
      });
      feedback = parseBigMoodHeartbleedFeedback(
        heartbeat.logs,
        guess,
      );
    }
    if (feedback === null) {
      logger?.warn(
        `BigMo%od: kein passendes Feedback für Modulus ${modulus}; Ausschlussverfahren abgebrochen.`,
      );
      return null;
    }

    candidates = filterBigMoodCandidates(candidates, modulus, feedback);
    logger?.debug(
      `BigMo%od: Modulus ${modulus} lässt ${candidates.length} Kandidaten übrig.`,
    );
    if (candidates.length === 0) {
      logger?.warn(`BigMo%od: Feedback für Modulus ${modulus} widerspricht allen Kandidaten.`);
      return null;
    }

    if (candidates.length === 1 && candidates[0] !== lastRejectedCandidate) {
      const candidate = String(candidates[0]);
      const verification = await authenticateDnet(
        ns,
        hostname,
        candidate,
        authAttemptState,
      );
      if (verification.success) {
        logger?.success("BigMo%od-Passwort durch Modulus-Feedback ermittelt.");
        return candidate;
      }
      if (verification.code !== 401) {
        logger?.warn(
          `BigMo%od: Kandidatenprüfung lieferte Code ${verification.code}; Abbruch.`,
        );
        return null;
      }
      lastRejectedCandidate = candidates[0];
    }
  }

  logger?.warn(
    `BigMo%od: Ausschlussverfahren endete mit ${candidates.length} Kandidaten; kein Passwort bestätigt.`,
  );
  return null;
}
