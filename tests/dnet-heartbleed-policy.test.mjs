import assert from "node:assert/strict";
import test from "node:test";
import { hasRequiredCharisma } from "../src/domain/solvers/dnet-heartbleed-policy.ts";

test("heartbleed charisma gate accepts the exact requirement", () => {
  assert.equal(hasRequiredCharisma(69, 69), true);
});

test("heartbleed charisma gate rejects insufficient and invalid skill values", () => {
  assert.equal(hasRequiredCharisma(69, 68), false);
  assert.equal(hasRequiredCharisma(Number.NaN, 100), false);
});
