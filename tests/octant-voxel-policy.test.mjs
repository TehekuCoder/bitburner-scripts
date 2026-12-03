import assert from "node:assert/strict";
import test from "node:test";
import { decodeOctantVoxelData } from "../src/domain/solvers/octant-voxel-policy.ts";

test("OctantVoxel decodes integer bases", () => {
  assert.equal(decodeOctantVoxelData("16,1A"), 26);
  assert.equal(decodeOctantVoxelData("2,1010"), 10);
  assert.equal(decodeOctantVoxelData("13,495"), 798);
  assert.equal(decodeOctantVoxelData("16,1A.0"), 26);
  assert.equal(decodeOctantVoxelData("16,1G"), null);
});

test("OctantVoxel supports fractional bases and rejects invalid data", () => {
  assert.equal(decodeOctantVoxelData("2.5,10.1"), 3);
  assert.equal(decodeOctantVoxelData("10.1,A"), 10);
  assert.equal(decodeOctantVoxelData("17.6,70"), 123);
  assert.equal(decodeOctantVoxelData("16,Z"), null);
  assert.equal(decodeOctantVoxelData("bad,42"), null);
});
