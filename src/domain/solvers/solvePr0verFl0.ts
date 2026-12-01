import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";

export async function solvePr0verFl0(
  ns: NS,
  host: string,
  details: any,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  const hintedLength = String(details?.passwordHint ?? "").match(
    /password buffer is\s+(\d+)\s+bytes/i,
  );
  const reportedLength = Number(details?.passwordLength);
  const length =
    Number.isSafeInteger(reportedLength) && reportedLength > 0
      ? reportedLength
      : Number(hintedLength?.[1]);
  if (!Number.isSafeInteger(length) || length < 1) {
    logger?.error(`🔴 Ungültige Buffer-Länge für Pr0verFl0 auf ${host}.`);
    return null;
  }

  const payload = "A".repeat(length * 2);
  logger?.info(
    `🌊 Sende Pr0verFl0-Overflow-Payload (${payload.length} Bytes) an ${host}...`,
  );

  const result = await authenticateDnet(
    ns,
    host,
    payload,
    authAttemptState,
  );
  if (result.success) {
    logger?.success(
      `🎉 Overflow erfolgreich mit Payload-Länge ${payload.length}!`,
    );
    return payload;
  }

  logger?.error(`🔴 Pr0verFl0-Overflow mit Buffer-Länge ${length} wurde abgelehnt.`);
  return null;
}