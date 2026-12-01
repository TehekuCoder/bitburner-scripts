import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { canUseDnetHeartbleed } from "./dnet-heartbleed-policy.js";
import { getOpenWebAccessPointCandidates } from "./open-web-access-point-policy.js";

export async function solveOpenWebAccessPoint(
  ns: NS,
  hostname: string,
  details: any,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  const length = details.passwordLength;
  if (!Number.isInteger(length) || length < 1) {
    logger?.warn(`OpenWebAccessPoint: ungültige Passwortlänge ${length}.`);
    return null;
  }

  const probe =
    details.passwordFormat === "numeric"
      ? "0".repeat(length)
      : "a".repeat(length);
  const probeResult = await authenticateDnet(
    ns,
    hostname,
    probe,
    authAttemptState,
  );
  if (probeResult.success) return probe;

  let candidates = getOpenWebAccessPointCandidates(
    [{ passwordAttempted: probe, data: probeResult.data }],
    hostname,
    probe,
    length,
    details.passwordFormat,
  );
  if (candidates.length === 0) {
    if (
      !canUseDnetHeartbleed(
        ns,
        hostname,
        details.requiredCharismaSkill,
        logger,
      )
    ) return null;

    const heartbeat = await ns.dnet.heartbleed(hostname, {
      logsToCapture: 10,
      peek: true,
    });
    candidates = getOpenWebAccessPointCandidates(
      heartbeat.logs,
      hostname,
      probe,
      length,
      details.passwordFormat,
    );
  }

  let attempts = 0;
  for (const candidate of new Set(candidates)) {
    if (candidate === probe) continue;

    const result = await authenticateDnet(
      ns,
      hostname,
      candidate,
      authAttemptState,
    );
    attempts++;
    if (result.success) {
      logger?.success(`🎉 OpenWebAccessPoint-Passwort nach ${attempts} Kandidaten gefunden.`);
      return candidate;
    }
    if (attempts % 20 === 0) await ns.sleep(1);
  }

  logger?.warn(`OpenWebAccessPoint: kein Passwort in ${attempts} Paket-Kandidaten gefunden.`);
  return null;
}