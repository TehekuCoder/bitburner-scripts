import assert from "node:assert/strict";
import test from "node:test";
import {
  parseNILFeedback,
  parseNILHeartbleedFeedback,
} from "../src/domain/solvers/nil-policy.ts";

test("NIL treats yesn't as a negative position result", () => {
  assert.deepEqual(
    parseNILFeedback("yesn't,yesn't,yes", 3),
    [false, false, true],
  );
  assert.equal(parseNILFeedback("yesn't,maybe,yes", 3), null);
});

test("NIL parses plain Heartbleed output for the matching attempt", () => {
  const logs = [
    "message: that wasn't rightdata: yesn't,yesn't,yesn'tpasswordAttempted: 608code: 401",
  ];
  assert.deepEqual(
    parseNILHeartbleedFeedback(logs, "608", 3),
    [false, false, false],
  );
  assert.equal(parseNILHeartbleedFeedback(logs, "609", 3), null);
});
