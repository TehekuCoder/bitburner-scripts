import type { DnetHostObservation } from "../../shared/types/network.js";

const BASE_SLEEP_MS = 10_000;
const MAX_IDLE_SLEEP_MS = 60_000;
const MAX_IDLE_BACKOFF_LEVEL = 3;

export function getCurrentLabyrinthTarget(
  observations: Record<string, DnetHostObservation>,
  mutationEpoch: number,
): DnetHostObservation | null {
  return (
    Object.values(observations)
      .filter(
        (observation) =>
          observation.isOnline &&
          observation.observedMutationEpoch === mutationEpoch &&
          observation.modelId.toLowerCase().includes("labyrinth"),
      )
      .sort(
        (left, right) =>
          right.depth - left.depth ||
          left.hostname.localeCompare(right.hostname),
      )[0] ?? null
  );
}

export function getDnetCrawlerIdleDelayMs(idleCycles: number): number {
  const backoffLevel = Number.isFinite(idleCycles)
    ? Math.max(
        0,
        Math.min(MAX_IDLE_BACKOFF_LEVEL, Math.floor(idleCycles)),
      )
    : 0;

  return Math.min(BASE_SLEEP_MS * 2 ** backoffLevel, MAX_IDLE_SLEEP_MS);
}
