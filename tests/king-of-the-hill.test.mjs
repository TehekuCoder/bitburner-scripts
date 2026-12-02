import assert from "node:assert/strict";
import test from "node:test";
import {
  getKingOfTheHillCandidateRange,
  parseKingOfTheHillAltitude,
} from "../src/domain/solvers/king-of-the-hill-policy.ts";

test("KingOfTheHill parses altitude and attempted password from logs", () => {
  const feedback = parseKingOfTheHillAltitude([
    JSON.stringify({
      message: "current altitude: 9000.5 m; highest peak: 10,000 m",
      data: 9000.5,
      passwordAttempted: 96,
      code: 401,
    }),
    JSON.stringify({
      message: "current altitude: 7788.00783 m; highest peak: 10,000 m",
      data: 7788.007830714048,
      passwordAttempted: 95,
      code: 401,
    }),
  ], "95");

  assert.equal(feedback?.altitude, 7788.007830714048);
  assert.equal(feedback?.passwordAttempted, 95);
});

test("KingOfTheHill prefers precise scientific-notation data over rounded altitude text", () => {
  const feedback = parseKingOfTheHillAltitude([
    "message: current altitude: 0.00000 m; highest peak: 10,000 mdata: 8.277657269336976e-7passwordAttempted: 116code: 401",
  ], "116");

  assert.equal(feedback?.altitude, 8.277657269336976e-7);
});

test("KingOfTheHill builds bounded numeric password ranges", () => {
  assert.deepEqual(
    getKingOfTheHillCandidateRange(2, "numeric"),
    { minimum: 10, maximum: 99 },
  );
  assert.throws(
    () => getKingOfTheHillCandidateRange(2, "alphanumeric"),
    /nur numerische Passwörter/,
  );
});
