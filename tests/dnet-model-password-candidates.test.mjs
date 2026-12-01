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

test("EuroZone uses capitalized EU country names filtered by password length", () => {
  const sevenCharacterCandidates = getDnetModelPasswordCandidates(
    "EuroZone",
    7,
  );
  assert.ok(sevenCharacterCandidates.includes("Austria"));
  assert.ok(sevenCharacterCandidates.includes("Belgium"));
  assert.ok(!sevenCharacterCandidates.includes("austria"));
  assert.ok(sevenCharacterCandidates.every((candidate) => candidate.length === 7));
});
