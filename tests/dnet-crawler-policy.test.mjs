import assert from "node:assert/strict";
import test from "node:test";
import {
  getCurrentLabyrinthTarget,
  getDnetCrawlerIdleDelayMs,
} from "../src/domain/tasks/dnet-crawler-policy.ts";

function observation(hostname, depth, observedMutationEpoch, overrides = {}) {
  return {
    hostname,
    depth,
    observedMutationEpoch,
    isOnline: true,
    modelId: "Labyrinth",
    requiredCharismaSkill: 300,
    ...overrides,
  };
}

test("crawler idle delay backs off and stays capped", () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4].map(getDnetCrawlerIdleDelayMs),
    [10_000, 20_000, 40_000, 60_000, 60_000],
  );
});

test("invalid idle counters use the base delay", () => {
  assert.equal(getDnetCrawlerIdleDelayMs(-1), 10_000);
  assert.equal(getDnetCrawlerIdleDelayMs(Number.NaN), 10_000);
});

test("labyrinth target selects the deepest online observation from the current mutation", () => {
  const target = getCurrentLabyrinthTarget(
    {
      shallow: observation("shallow", 4, 3),
      deep: observation("deep", 12, 3),
      stale: observation("stale", 99, 2),
      offline: observation("offline", 100, 3, { isOnline: false }),
      other: observation("other", 120, 3, { modelId: "ZeroLogon" }),
    },
    3,
  );

  assert.equal(target?.hostname, "deep");
  assert.equal(target?.requiredCharismaSkill, 300);
});
