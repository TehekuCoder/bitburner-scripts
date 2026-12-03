const BASE_SLEEP_MS = 10_000;
const MAX_IDLE_SLEEP_MS = 60_000;
const MAX_IDLE_BACKOFF_LEVEL = 3;

export function getDnetCrawlerIdleDelayMs(idleCycles: number): number {
  const backoffLevel = Number.isFinite(idleCycles)
    ? Math.max(
        0,
        Math.min(MAX_IDLE_BACKOFF_LEVEL, Math.floor(idleCycles)),
      )
    : 0;

  return Math.min(BASE_SLEEP_MS * 2 ** backoffLevel, MAX_IDLE_SLEEP_MS);
}
