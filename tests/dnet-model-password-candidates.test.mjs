import assert from "node:assert/strict";
import test from "node:test";
import {
  getDnetModelPasswordCandidates,
} from "../src/domain/solvers/dnet-model-password-candidates.ts";

test("known small-password models share their exact candidate lists", () => {
  assert.deepEqual(
    getDnetModelPasswordCandidates("FreshInstall_1.0"),
    ["admin", "password", "0000", "12345"],
  );
  assert.deepEqual(
    getDnetModelPasswordCandidates("Laika4"),
    ["fido", "spot", "rover", "max"],
  );
  assert.deepEqual(getDnetModelPasswordCandidates("ZeroLogon"), [""]);
});

test("unknown models do not receive generic password guesses", () => {
  assert.deepEqual(
    getDnetModelPasswordCandidates("Factori-Os"),
    [],
  );
});
