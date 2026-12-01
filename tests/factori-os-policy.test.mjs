import assert from "node:assert/strict";
import test from "node:test";
import {
  getFactoriOsPrimeCandidates,
  parseFactoriOsDivisibility,
} from "../src/domain/solvers/factori-os-policy.ts";

test("Factori-Os limits factor candidates to the server's generated prime sets", () => {
  assert.equal(getFactoriOsPrimeCandidates(12).length, 25);
  assert.equal(getFactoriOsPrimeCandidates(13).length, 108);
});

test("Factori-Os reads divisibility feedback for the attempted divisor", () => {
  const logs = [
    JSON.stringify({
      message: "Password is not divisible by '3'",
      data: "false",
      passwordAttempted: "3",
      code: 401,
    }),
    JSON.stringify({
      message: "Password IS divisible by '5'",
      data: "true",
      passwordAttempted: "5",
      code: 401,
    }),
  ];

  assert.equal(parseFactoriOsDivisibility(logs, 3), false);
  assert.equal(parseFactoriOsDivisibility(logs, 5), true);
  assert.equal(parseFactoriOsDivisibility(logs, 7), null);
});
