import assert from "node:assert/strict";
import test from "node:test";
import {
  BIG_MOOD_MODULI,
  filterBigMoodCandidates,
  getBigMoodFeedback,
  parseBigMoodFeedback,
  parseBigMoodHeartbleedFeedback,
} from "../src/domain/solvers/big-mood-policy.ts";

test("BigMo%od computes the advertised nested-modulo feedback", () => {
  assert.equal(getBigMoodFeedback(12345, 2), 1);
  assert.equal(getBigMoodFeedback(12345, 7), 4);
  assert.equal(getBigMoodFeedback(12345, 1000), 1);
  assert.equal(getBigMoodFeedback(12345, 32), null);
});

test("BigMo%od exclusion retains only candidates matching a modulus result", () => {
  const candidates = [12344, 12345, 12346];
  assert.deepEqual(filterBigMoodCandidates(candidates, 7, 4), [12345]);
});

test("BigMo%od parses direct numeric feedback", () => {
  assert.equal(parseBigMoodFeedback(0), 0);
  assert.equal(parseBigMoodFeedback("2"), 2);
  assert.equal(parseBigMoodFeedback({ data: "2" }), 2);
  assert.equal(parseBigMoodFeedback("32"), null);
});

test("BigMo%od Heartbleed feedback must match the queried modulus", () => {
  const logs = [
    "message: (Password % 7) % (7 % 32) = 4data: 4passwordAttempted: 7code: 401",
    "message: (Password % 11) % (11 % 32) = 2data: 2passwordAttempted: 11code: 401",
  ];
  assert.equal(parseBigMoodHeartbleedFeedback(logs, "7"), 4);
  assert.equal(parseBigMoodHeartbleedFeedback(logs, "13"), null);
});

test("BigMo%od uses informative moduli that avoid the zero divisor", () => {
  assert.ok(BIG_MOOD_MODULI.every((modulus) => modulus % 32 !== 0));
});
