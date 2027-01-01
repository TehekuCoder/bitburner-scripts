import assert from "node:assert/strict";
import test from "node:test";
import {
  getDnetModelSolverWorkerPath,
  getDnetModelSolverWorkerPaths,
  isDnetAutoSolverAllowed,
  isDnetModelSolverSkipped,
} from "../src/domain/tasks/dnet-solver-worker-policy.ts";

test("DNet worker policy maps model IDs to isolated solver entrypoints", () => {
  assert.equal(
    getDnetModelSolverWorkerPath("DeepGreen"),
    "domain/tasks/dnet-solver-workers/deepgreen.js",
  );
  assert.equal(
    getDnetModelSolverWorkerPath("BellaCuore"),
    "domain/tasks/dnet-solver-workers/roman.js",
  );
  assert.equal(
    getDnetModelSolverWorkerPath("CloudBlareTM"),
    "domain/tasks/dnet-solver-workers/cloudblare.js",
  );
  assert.equal(
    getDnetModelSolverWorkerPath("AccountManager_4.2"),
    "domain/tasks/dnet-solver-workers/accountsmanager.js",
  );
  assert.equal(
    getDnetModelSolverWorkerPath("OrdoXenos"),
    "domain/tasks/dnet-solver-workers/ordoxenos.js",
  );
  assert.equal(
    getDnetModelSolverWorkerPath("110100100"),
    "domain/tasks/dnet-solver-workers/binary110100100.js",
  );
});

test("DNet worker policy rejects unregistered model IDs", () => {
  assert.equal(getDnetModelSolverWorkerPath("UnknownModel"), null);
});

test("DNet solver skip policy excludes every Heartbleed-based solver", () => {
  for (const model of [
    "NIL",
    "DeepGreen",
    "KingOfTheHill",
    "RateMyPix.Auth",
    "AccountManager_4.2",
    "BigMood",
    "Factori-Os",
    "OpenWebAccessPoint",
    "BellaCuore",
  ]) {
    assert.equal(isDnetModelSolverSkipped(model), true);
  }
  assert.equal(isDnetModelSolverSkipped("Anagram"), false);
  assert.equal(isDnetModelSolverSkipped("MathML"), false);
});

test("automatic DNet solving allows all registered non-Heartbleed workers", () => {
  for (const model of [
    "Anagram",
    "OctantVoxel",
    "CloudBlareTM",
    "DeskMemo_3.1",
    "FreshInstall_1.0",
    "Laika4",
    "Pr0verfl0",
    "ZeroLogon",
    "PHP54",
    "MathML",
    "Eurozone Free",
    "PrimeTime2",
    "OrdoXenos",
    "110100100",
  ]) {
    assert.equal(isDnetAutoSolverAllowed(model), true, model);
  }
  assert.equal(isDnetAutoSolverAllowed("AccountManager_4.2"), false);
  assert.equal(isDnetAutoSolverAllowed("DeepGreen"), false);
  assert.equal(isDnetAutoSolverAllowed("ZeroLogonPlus"), false);
  assert.equal(isDnetAutoSolverAllowed("TopPass"), false);
});

test("DNet worker paths contain one entrypoint per distinct solver", () => {
  const paths = getDnetModelSolverWorkerPaths();
  assert.equal(paths.length, 23);
  assert.equal(new Set(paths).size, paths.length);
});
