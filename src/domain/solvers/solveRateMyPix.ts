import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState, ServerAuthDetails } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { canUseDnetHeartbleed } from "./dnet-heartbleed-policy.js";
import {
  getRateMyPixAlphabet,
  parseRateMyPixScore,
  recoverPasswordByPositionScore,
} from "./rate-my-pix-policy.js";

export async function solveRateMyPix(
  ns: NS,
  hostname: string,
  details: ServerAuthDetails,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  const alphabet = getRateMyPixAlphabet(details.passwordFormat);
  const length = Math.floor(details.passwordLength);
  if (!alphabet || !Number.isFinite(length) || length < 1) {
    logger?.warn(
      `RateMyPix unterstützt das Passwortformat ${details.passwordFormat} oder die Länge ${details.passwordLength} nicht.`,
    );
    return null;
  }

  logger?.info(
    `RateMyPix: ermittle ${length} Zeichen anhand der positionsgenauen Pepper-Rückmeldung.`,
  );
  let canReadHeartbleed: boolean | null = null;

  const getScore = async (guess: string): Promise<number | null> => {
    const result = await authenticateDnet(
      ns,
      hostname,
      guess,
      authAttemptState,
    );
    if (result.success) return length;

    const responseScore = parseRateMyPixScore(
      [{ passwordAttempted: guess, data: result.data }],
      guess,
      length,
    );
    if (responseScore !== null) return responseScore;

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
    const heartbeatScore = parseRateMyPixScore(
      heartbeat.logs,
      guess,
      length,
    );
    if (heartbeatScore !== null) return heartbeatScore;

    logger?.warn(`RateMyPix erhielt kein passendes Heartbleed-Feedback für ${guess}.`);
    return null;
  };

  let scoreAttempts = 0;
  const candidate = await recoverPasswordByPositionScore(
    alphabet,
    length,
    async (guess) => {
      scoreAttempts++;
      const score = await getScore(guess);
      if (score !== null) {
        logger?.debug(`RateMyPix: ${score}/${length} Chilis für Versuch ermittelt.`);
      }
      if (scoreAttempts % 20 === 0) await ns.sleep(1);
      return score;
    },
  );
  if (candidate === null) {
    logger?.warn(
      "RateMyPix konnte nicht für jeden Versuch passendes Chili-Feedback ermitteln.",
    );
    return null;
  }

  const finalResult = await authenticateDnet(
    ns,
    hostname,
    candidate,
    authAttemptState,
  );
  if (finalResult.success) {
    logger?.success(`RateMyPix-Passwort gefunden: ${candidate}`);
    return candidate;
  }

  logger?.warn("RateMyPix-Kandidat wurde nicht akzeptiert.");
  return null;
}
