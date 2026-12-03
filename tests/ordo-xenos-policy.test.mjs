import assert from "node:assert/strict";
import test from "node:test";
import { getOrdoXenosPasswordCandidate } from "../src/domain/solvers/ordo-xenos-policy.ts";

test("OrdoXenos decodes each character with its binary XOR mask", () => {
  assert.equal(
    getOrdoXenosPasswordCandidate(
      "zJdjF;00010110 00011100 00010001 00001100 00001011",
      5,
      "alphabetic",
    ),
    "lVufM",
  );
});

test("OrdoXenos rejects malformed masks, format, length, and nonalphabetic output", () => {
  assert.equal(getOrdoXenosPasswordCandidate("zJdjF;00010110", 5, "alphabetic"), null);
  assert.equal(
    getOrdoXenosPasswordCandidate(
      "zJdjF;0001011x 00011100 00010001 00001100 00001011",
      5,
      "alphabetic",
    ),
    null,
  );
  assert.equal(
    getOrdoXenosPasswordCandidate(
      "zJdjF;00010110 00011100 00010001 00001100 00001011",
      4,
      "alphabetic",
    ),
    null,
  );
  assert.equal(
    getOrdoXenosPasswordCandidate(
      "zJdjF;00010110 00011100 00010001 00001100 00001011",
      5,
      "numeric",
    ),
    null,
  );
});
