import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { canUseDnetHeartbleed } from "./dnet-heartbleed-policy.js";
import {
  parseNILFeedback,
  parseNILHeartbleedFeedback,
} from "./nil-policy.js";

export async function solveNIL(
  ns: NS,
  hostname: string,
  details: ReturnType<NS["dnet"]["getServerDetails"]>,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  const len = details.passwordLength;
  if (!Number.isSafeInteger(len) || len < 1) {
    logger?.warn(`NIL: ungültige Passwortlänge ${len}.`);
    return null;
  }
  const digits = new Array(len).fill(0);
  const locked = new Array(len).fill(false);
  let canReadHeartbleed: boolean | null = null;

  let attempts = 0;
  const maxAttempts = len * 10;

  logger?.info(`Starte iterative Digits-Suche für Länge ${len}...`);

  while (locked.includes(false) && attempts < maxAttempts) {
    attempts++;
    const guess = digits.join("");

    const result = await authenticateDnet(
      ns,
      hostname,
      guess,
      authAttemptState,
    );
    if (result?.success) {
      logger?.success("🎉 Direkt-Authentifizierung erfolgreich.");
      return guess;
    }
    if (result.code !== 401) {
      logger?.warn(`NIL: Authentifizierung lieferte Code ${result.code}; Abbruch.`);
      return null;
    }

    let feedback = parseNILFeedback(result.data, len);
    if (!feedback) {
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
      feedback = parseNILHeartbleedFeedback(
        heartbeat.logs,
        guess,
        len,
      );
    }
    if (!feedback) {
      logger?.warn(
        `NIL: kein passendes Positionsfeedback für ${guess}; Suche abgebrochen.`,
      );
      return null;
    }

    for (let i = 0; i < len; i++) {
      if (feedback[i]) {
        locked[i] = true;
      } else if (!locked[i]) {
        digits[i] = (digits[i] + 1) % 10;
      }
    }
  }

  const finalGuess = digits.join("");
  const finalResult = await authenticateDnet(
    ns,
    hostname,
    finalGuess,
    authAttemptState,
  );
  
  if (finalResult?.success) {
    logger?.success("🎉 Authentifizierung erfolgreich.");
    return finalGuess;
  }

  logger?.error(`🔴 Iteration abgebrochen oder Limit überschritten.`);
  return null;
}