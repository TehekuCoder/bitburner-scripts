import assert from "node:assert/strict";
import test from "node:test";
import {
  getLargestPrimeFactor,
  getPrimeTime2PasswordCandidate,
} from "../src/domain/solvers/prime-time-2-policy.ts";

test("PrimeTime 2 finds the largest prime factor", () => {
  assert.equal(getLargestPrimeFactor("1952874334873"), 7867);
  assert.equal(getLargestPrimeFactor("2"), 2);
  assert.equal(getLargestPrimeFactor("97"), 97);
});

test("PrimeTime 2 rejects invalid or unsafe input", () => {
  assert.equal(getLargestPrimeFactor("1"), null);
  assert.equal(getLargestPrimeFactor("12.5"), null);
  assert.equal(getLargestPrimeFactor("9007199254740992"), null);
});

test("PrimeTime 2 candidate must match the advertised numeric format and length", () => {
  assert.equal(
    getPrimeTime2PasswordCandidate("1952874334873", 4, "numeric"),
    "7867",
  );
  assert.equal(
    getPrimeTime2PasswordCandidate("1952874334873", 3, "numeric"),
    null,
  );
  assert.equal(
    getPrimeTime2PasswordCandidate("1952874334873", 4, "alphanumeric"),
    null,
  );
});
