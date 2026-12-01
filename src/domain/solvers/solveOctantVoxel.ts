import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState } from "/shared/types/network.js";
import { authenticateDnet } from "/infrastructure/runtime/dnet-state.js";
import { decodeOctantVoxelData } from "./octant-voxel-policy.js";

export async function solveOctantVoxel(
  ns: NS,
  host: string,
  details: any,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
): Promise<string | null> {
  const rawData = String(details?.data || "").trim();
  if (!rawData) {
    logger?.error("🔴 Keine Daten übergeben.");
    return null;
  }

  const decimalValue = decodeOctantVoxelData(rawData);
  if (decimalValue === null) {
    logger?.error(`🔴 Ungültiger OctantVoxel-Datenwert: "${rawData}"`);
    return null;
  }

  const guess = decimalValue.toString();
  logger?.info("🔢 Serverwert in Basis 10 konvertiert.");

  const result = await authenticateDnet(ns, host, guess, authAttemptState);
  if (result?.success) {
    logger?.success("🎉 Kandidat erfolgreich authentifiziert.");
    return guess;
  }

  logger?.error("🔴 Berechneter Kandidat wurde abgelehnt.");
  return null;
}