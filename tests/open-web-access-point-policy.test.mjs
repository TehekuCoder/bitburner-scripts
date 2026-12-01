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
