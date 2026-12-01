import assert from "node:assert/strict";
import test from "node:test";
import {
  parseDeepGreenFeedback,
  parseDeepGreenHeartbleedFeedback,
} from "../src/domain/solvers/deep-green-policy.ts";

test("DeepGreen accepts an exact in-range positional score", () => {
  assert.equal(parseDeepGreenFeedback("2", 5), 2);
  assert.equal(parseDeepGreenFeedback("5/5", 5), 5);
  assert.equal(parseDeepGreenFeedback("6/5", 5), null);
});

test("DeepGreen counts positional yes/no feedback", () => {
  assert.equal(parseDeepGreenFeedback("yesn't,yes,yesn't", 3), 1);
  assert.equal(parseDeepGreenFeedback(["yes", "no", "true"], 3), 2);
  assert.equal(parseDeepGreenFeedback("yes,maybe,yes", 3), null);
  assert.equal(parseDeepGreenFeedback("yes,yes", 3), null);
});

test("DeepGreen parses Heartbleed counts only for the current guess", () => {
  const logs = [
    "message: that wasn't rightdata: 2passwordAttempted: 314code: 401",
  ];
  assert.equal(parseDeepGreenHeartbleedFeedback(logs, "314", 5), 2);
  assert.equal(parseDeepGreenHeartbleedFeedback(logs, "315", 5), null);
});
