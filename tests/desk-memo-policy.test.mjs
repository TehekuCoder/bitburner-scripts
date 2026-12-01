import assert from "node:assert/strict";
import test from "node:test";
import { getDeskMemoCandidates } from "../src/domain/solvers/desk-memo-policy.ts";

test("DeskMemo tries the direct hint before derived guesses", () => {
  const candidates = getDeskMemoCandidates({
    passwordHint: "orbit-42",
    data: "backup phrase",
    passwordLength: 8,
  });

  assert.equal(candidates[0], "orbit-42");
  assert.ok(candidates.includes("backup phrase"));
  assert.ok(candidates.includes("42"));
});

test("DeskMemo prefers derived candidates matching the password length", () => {
  const candidates = getDeskMemoCandidates({
    passwordHint: "Remember to use 628",
    data: "",
    passwordLength: 3,
  });

  assert.equal(candidates[0], "628");
});
