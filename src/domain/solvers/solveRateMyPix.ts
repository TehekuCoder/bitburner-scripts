import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState, ServerAuthDetails } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { canUseDnetHeartbleed } from "./dnet-heartbleed-policy.js";
import {
  getRateMyPixAlphabet,
  parseRateMyPixScore,
} from "./rate-my-pix-policy.js";

export async function solveRateMyPix(
  ns: NS,
  hostname: string,
  details: ServerAuthDetails,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  if (
    !canUseDnetHeartbleed(
      ns,
      hostname,
      details.requiredCharismaSkill,
      logger,
    )
  ) return null;

  const alphabet = getRateMyPixAlphabet(details.passwordFormat);
  const length = Math.floor(details.passwordLength);
  if (!alphabet || !Number.isFinite(length) || length < 1) {
    logger?.warn(
      `RateMyPix unterstützt das Passwortformat ${details.passwordFormat} oder die Länge ${details.passwordLength} nicht.`,
    );
    return null;
  }

  const baseline = alphabet[0].repeat(length);
  logger?.info(
    `RateMyPix: ermittle ${length} Zeichen anhand der positionsgenauen Pepper-Rückmeldung.`,
  );

  const getScore = async (guess: string): Promise<number | null> => {
    const result = await authenticateDnet(
      ns,
      hostname,
      guess,
      authAttemptState,
    );
    if (result.success) return length;

    for (let retry = 0; retry < 3; retry++) {
      const heartbeat = await ns.dnet.heartbleed(hostname, { peek: true });
      const score = parseRateMyPixScore(
        heartbeat.logs,
        guess,
        length,
      );
      if (score !== null) return score;
      await ns.sleep(10);
    }

    const responseScore = parseRateMyPixScore(
      [{ passwordAttempted: guess, data: result.data }],
      guess,
      length,
    );
    if (responseScore !== null) return responseScore;

    logger?.warn(`RateMyPix erhielt kein passendes Heartbleed-Feedback für ${guess}.`);
    return null;
  };

  const baselineScore = await getScore(baseline);
  if (baselineScore === null) return null;
  if (baselineScore === length) return baseline;

  const password = baseline.split("");
  let attempts = 1;

  for (let position = 0; position < length; position++) {
    let resolvedCharacter: string | null = null;

    for (const character of alphabet) {
      if (character === baseline[position]) continue;

      const guess = `${baseline.slice(0, position)}${character}${baseline.slice(position + 1)}`;
      const score = await getScore(guess);
      attempts++;
      if (score === null) return null;

      if (score === baselineScore - 1) {
        resolvedCharacter = baseline[position];
        break;
      }
      if (score === baselineScore + 1) {
        resolvedCharacter = character;
        break;
      }

      if (attempts % 20 === 0) await ns.sleep(1);
    }

    if (resolvedCharacter === null) {
      logger?.warn(`RateMyPix konnte Position ${position + 1} nicht auflösen.`);
      return null;
    }
    password[position] = resolvedCharacter;
    logger?.debug(`RateMyPix: Position ${position + 1}/${length} bestimmt.`);
  }

  const candidate = password.join("");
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
