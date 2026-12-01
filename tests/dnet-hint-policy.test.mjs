import assert from "node:assert/strict";
import test from "node:test";
import { getDnetHintCandidates } from "../src/domain/solvers/dnet-hint-policy.ts";

const details = {
  passwordHint: "",
  data: "",
  passwordLength: 3,
  passwordFormat: "numeric",
};

test("CloudBlare extracts the numeric code from noisy data", () => {
  assert.deepEqual(
    getDnetHintCandidates({
      ...details,
      modelId: "CloudBlare(tm)",
      data: "5╬\\-1*╬9",
    }),
    ["519"],
  );
});

test("PHP 5.4 returns unique permutations and preserves leading zeroes", () => {
  assert.deepEqual(
    getDnetHintCandidates({
      ...details,
      modelId: "PHP 5.4",
      data: "088",
    }),
    ["088", "808", "880"],
  );
  assert.deepEqual(
    getDnetHintCandidates({
      ...details,
      modelId: "PHP 5.4",
      data: "236",
    }),
    ["236", "263", "326", "362", "623", "632"],
  );
});

test("hint candidates are limited to supported model and password format", () => {
  assert.deepEqual(
    getDnetHintCandidates({
      ...details,
      modelId: "PHP 5.4",
      data: "088",
      passwordFormat: "alphabetic",
    }),
    [],
  );
});
