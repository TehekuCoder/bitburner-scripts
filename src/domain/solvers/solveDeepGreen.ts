import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { canUseDnetHeartbleed } from "./dnet-heartbleed-policy.js";
import {
  parseDeepGreenFeedback,
  parseDeepGreenHeartbleedFeedback,
} from "./deep-green-policy.js";
import { recoverPasswordByPositionScore } from "./rate-my-pix-policy.js";

export async function solveDeepGreen(
  ns: NS,
  hostname: string,
  details: ReturnType<NS["dnet"]["getServerDetails"]>,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  const length = details.passwordLength;
  if (details.passwordFormat !== "numeric" || !Number.isSafeInteger(length) || length < 1) {
    logger?.warn(
      `DeepGreen unterstützt Länge ${length} im Format ${details.passwordFormat} nicht.`,
    );
    return null;
  }

  let canReadHeartbleed: boolean | null = null;
  let attempts = 0;
  logger?.info(`DeepGreen: ermittle ${length} Ziffern anhand der Positionswertung.`);
  const candidate = await recoverPasswordByPositionScore(
    "0123456789",
    length,
    async (guess) => {
      attempts++;
      const result = await authenticateDnet(
        ns,
        hostname,
        guess,
        authAttemptState,
      );
      if (result.success) return length;
      if (result.code !== 401) {
        logger?.warn(
          `DeepGreen: Authentifizierung lieferte Code ${result.code}; Abbruch.`,
        );
        return null;
      }

      let correctCount = parseDeepGreenFeedback(result.data, length);

      if (correctCount === null) {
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
          logsToCapture: 1,
          peek: true,
        });
        correctCount = parseDeepGreenHeartbleedFeedback(
          heartbeat.logs,
          guess,
          length,
        );
      }

      if (correctCount !== null) {
        logger?.debug(`DeepGreen: ${correctCount}/${length} Stellen korrekt.`);
      }
      if (attempts % 20 === 0) await ns.sleep(1);
      return correctCount;
    },
  );
  if (candidate === null) {
    logger?.warn("DeepGreen: kein vollständiges, passendes Positionsfeedback erhalten.");
    return null;
  }

  const finalResult = await authenticateDnet(
    ns,
    hostname,
    candidate,
    authAttemptState,
  );
  
  if (finalResult?.success) {
    logger?.success("🎉 Authentifizierung erfolgreich.");
    return candidate;
  }

  logger?.error(`DeepGreen-Kandidat nach ${attempts} Proben wurde abgelehnt.`);
  return null;
}