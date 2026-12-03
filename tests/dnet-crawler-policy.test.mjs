import assert from "node:assert/strict";
import test from "node:test";
import { getDnetCrawlerIdleDelayMs } from "../src/domain/tasks/dnet-crawler-policy.ts";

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
