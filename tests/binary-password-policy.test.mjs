import assert from "node:assert/strict";
import test from "node:test";
import { getBinaryPasswordCandidate } from "../src/domain/solvers/binary-password-policy.ts";

test("binary password policy decodes 8-bit ASCII alphabetic passwords", () => {
  assert.equal(
    getBinaryPasswordCandidate(
      "01011000 01010101 01100100 01000110 01010001 01010110",
      6,
      "alphabetic",
    ),
    "XUdFQV",
  );
});

test("binary password policy rejects invalid bytes, characters, lengths, and formats", () => {
  assert.equal(getBinaryPasswordCandidate("0101100", 1, "alphabetic"), null);
  assert.equal(getBinaryPasswordCandidate("01011000", 2, "alphabetic"), null);
  assert.equal(getBinaryPasswordCandidate("00110001", 1, "alphabetic"), null);
  assert.equal(getBinaryPasswordCandidate("01011000", 1, "numeric"), null);
});
