import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client";
import { ServerAuthDetails } from "/shared/types/network.js";
import { getDnetHintCandidates } from "./dnet-hint-policy.js";

export function solveCloudBlare(
  ns: NS,
  host: string,
  details: ServerAuthDetails,
  logger?: LoggerClient
): string | null {
  const [candidate] = getDnetHintCandidates(details);
  if (candidate) {
    logger?.success(`Numerischer Hint für ${host} ausgewertet.`);
    return candidate;
  }

  logger?.warn("CloudBlare-Hint enthält keinen passenden numerischen Code.");
  return null;
}