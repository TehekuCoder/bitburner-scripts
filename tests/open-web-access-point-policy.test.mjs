import assert from "node:assert/strict";
import test from "node:test";
import { getOpenWebAccessPointCandidates } from "../src/domain/solvers/open-web-access-point-policy.ts";

test("OpenWebAccessPoint extracts direct and embedded packet passwords", () => {
  const candidates = getOpenWebAccessPointCandidates(
    [
      {
        message: "capture complete",
        data: "prefix12345suffix",
        passwordAttempted: "00000",
      },
      {
        message: "Connecting to target-server:67890 ...",
        data: "",
        passwordAttempted: "00000",
      },
    ],
    "target-server",
    "00000",
    5,
    "numeric",
  );

  assert.ok(candidates.includes("12345"));
  assert.ok(candidates.includes("67890"));
});

test("OpenWebAccessPoint ignores unrelated transaction chatter", () => {
  assert.deepEqual(
    getOpenWebAccessPointCandidates(
      ["[sending transaction details to n0t_a_s3rv3r.]"],
      "target-server",
      "00000",
      5,
      "numeric",
    ),
    [],
  );
});

test("OpenWebAccessPoint extracts the exact-length passcode from a server log", () => {
  assert.deepEqual(
    getOpenWebAccessPointCandidates(
      [
        "Logging in with passcode: 842085 ...",
        "I need to remember 8 'n 5.",
        "No characters are in the right place.",
      ],
      "target-server",
      "000000",
      6,
      "numeric",
    ),
    ["842085"],
  );
});

test("OpenWebAccessPoint extracts note-filtered guesses from mismatched cached attempts", () => {
  const candidates = getOpenWebAccessPointCandidates(
    [
      "message: (I'm busy browsing social media at the cafe)data: My real name ...:6310 is not important. access987962566699 OrangeTV 8109123321 Note to self: 1 and 0 are important.passwordAttempted: 915code: 401",
    ],
    "target-server",
    "0000",
    4,
    "numeric",
  );
  assert.ok(!candidates.includes("6310"));
  assert.ok(candidates.includes("8109"));
  assert.ok(candidates.includes("1091"));
  assert.ok(candidates.every((candidate) => candidate.includes("1") && candidate.includes("0")));
});
