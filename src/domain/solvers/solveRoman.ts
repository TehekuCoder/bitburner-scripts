import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { canUseDnetHeartbleed } from "./dnet-heartbleed-policy.js";
import {
  decodeRomanNumeral,
  parseRomanFeedback,
  parseRomanPasswordRange,
  resolveBellaCuoreData,
} from "./roman-policy.js";

export async function solveRoman(
  ns: NS,
  host: string,
  details: any,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  const data = String(details?.data ?? "");
  const passwordHint = String(details?.passwordHint ?? "");
  const rawData = resolveBellaCuoreData(
    data,
    passwordHint,
  );
  if (!rawData) {
    if (data.trim() || passwordHint.trim()) {
      logger?.error(
        `🔴 Ungültiger BellaCuore-Hinweis: "${data.trim() || passwordHint.trim()}"`,
      );
      return null;
    }
    logger?.error(`🔴 Kein Text/Hint auf ${host} übergeben.`);
    return null;
  }

  logger?.debug(`BellaCuore-Daten erkannt: ${rawData}.`);
  const passwordRange = parseRomanPasswordRange(rawData);
  if (!passwordRange) {
    const arabicValue = decodeRomanNumeral(rawData);
    if (arabicValue === null) {
      logger?.error(`🔴 Ungültiger BellaCuore-Hinweis: "${rawData}"`);
      return null;
    }
    const guess = String(arabicValue);
    const res = await authenticateDnet(ns, host, guess, authAttemptState);
    if (res.success) {
      logger?.success("🎉 Römische Zahl erfolgreich authentifiziert.");
      return guess;
    }
    logger?.error("🔴 Die dekodierte römische Zahl wurde abgelehnt.");
    return null;
  }

  if (
    !canUseDnetHeartbleed(
      ns,
      host,
      details.requiredCharismaSkill,
      logger,
    )
  ) return null;

  let minimum = passwordRange.minimum;
  let maximum = passwordRange.maximum;
  logger?.info(`🔢 BellaCuore-Suche im Bereich ${minimum}-${maximum}...`);

  while (minimum <= maximum) {
    const guess = String(Math.floor((minimum + maximum) / 2));
    const result = await authenticateDnet(ns, host, guess, authAttemptState);
    if (result.success) {
      logger?.success("🎉 Römische Zahl erfolgreich authentifiziert.");
      return guess;
    }

    const directFeedback = `${String(result.message ?? "")} ${String(result.data ?? "")}`;
    let feedback: "too-high" | "too-low" | null = null;
    if (/ALTUS NIMIS/i.test(directFeedback)) feedback = "too-high";
    if (/PARUM BREVIS/i.test(directFeedback)) feedback = "too-low";
    if (!feedback) {
      const heartbeat = await ns.dnet.heartbleed(host, {
        logsToCapture: 10,
        peek: true,
      });
      feedback = parseRomanFeedback(heartbeat.logs, guess);
    }

    if (feedback === "too-high") {
      maximum = Number(guess) - 1;
    } else if (feedback === "too-low") {
      minimum = Number(guess) + 1;
    } else {
      logger?.warn(`BellaCuore erhielt kein passendes Feedback für ${guess}.`);
      return null;
    }
    await ns.sleep(1);
  }

  logger?.error("🔴 BellaCuore-Suchbereich erschöpft, ohne Passwort zu finden.");
  return null;
}