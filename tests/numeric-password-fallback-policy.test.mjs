import assert from "node:assert/strict";
import test from "node:test";
import {
  getNumericPasswordFallbackRange,
} from "../src/domain/solvers/numeric-password-fallback-policy.ts";

test("numeric fallback returns the complete one-to-four-digit range within the cap", () => {
  assert.deepEqual(getNumericPasswordFallbackRange(1, 10_000), {
    minimum: 0,
    maximum: 9,
    count: 10,
  });
  assert.deepEqual(getNumericPasswordFallbackRange(4, 10_000), {
    minimum: 1_000,
    maximum: 9_999,
    count: 9_000,
  });
});

test("numeric fallback rejects incomplete or invalid search ranges", () => {
  assert.deepEqual(
    getNumericPasswordFallbackRange(5, 10_000),
    { reason: "exceeds-attempt-limit" },
  );
  assert.deepEqual(
    getNumericPasswordFallbackRange(0, 10_000),
    { reason: "invalid-length" },
  );
});
