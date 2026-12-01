import assert from "node:assert/strict";
import test from "node:test";
import {
  getPr0verFl0Payload,
  isValidPr0verFl0Payload,
} from "../src/domain/solvers/pr0verfl0-policy.ts";

test("Pr0verFl0 payload is exactly twice the buffer length", () => {
  assert.equal(getPr0verFl0Payload(7), "A".repeat(14));
  assert.equal(getPr0verFl0Payload(0), null);
});

test("Pr0verFl0 rejects ordinary-length cached guesses", () => {
  assert.equal(isValidPr0verFl0Payload("446____", 7), false);
  assert.equal(isValidPr0verFl0Payload("A".repeat(14), 7), true);
});
