import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateMathExpression,
  getMathMLPasswordCandidate,
} from "../src/domain/solvers/mathml-policy.ts";

test("MathML evaluates arithmetic with standard precedence", () => {
  assert.equal(evaluateMathExpression("69 - 7 * 48"), -267);
  assert.equal(evaluateMathExpression("(69 - 7) * 4"), 248);
  assert.equal(evaluateMathExpression("2 ^ 3 ^ 2"), 512);
  assert.equal(evaluateMathExpression("8 ÷ 2 + 3 × 4"), 16);
});

test("MathML returns the evaluated ASCII password only at the advertised length", () => {
  assert.equal(getMathMLPasswordCandidate("69 - 7 * 48", 4), "-267");
  assert.equal(getMathMLPasswordCandidate("69 - 7 * 48", 3), null);
});

test("MathML decodes emoji operators and numeric password formats", () => {
  const expression = "94 ➕ 9 ҳ 92 ҳ 7 ➖ 85";
  assert.equal(evaluateMathExpression(expression), 5805);
  assert.equal(getMathMLPasswordCandidate(expression, 4, "numeric"), "5805");
  assert.equal(getMathMLPasswordCandidate("1 - 2", 2, "numeric"), null);
});

test("MathML rejects malformed expressions and non-finite results", () => {
  assert.equal(evaluateMathExpression("2 + process.exit()"), null);
  assert.equal(evaluateMathExpression("1 / 0"), null);
  assert.equal(evaluateMathExpression("(2 + 3"), null);
});
