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

test("DNet solver skip policy skips only the selected expensive models", () => {
  for (const model of [
    "NIL",
    "DeepGreen",
    "KingOfTheHill",
    "RateMyPix.Auth",
  ]) {
    assert.equal(isDnetModelSolverSkipped(model), true);
  }
  assert.equal(isDnetModelSolverSkipped("AccountManager_4.2"), false);
  assert.equal(isDnetModelSolverSkipped("MathML"), false);
});

test("automatic DNet solver activation allows mapped models except expensive skips", () => {
  assert.equal(isDnetAutoSolverAllowed("ZeroLogon"), true);
  assert.equal(isDnetAutoSolverAllowed("ZERO-LOGON"), true);
  assert.equal(isDnetAutoSolverAllowed("Anagram"), true);
  assert.equal(isDnetAutoSolverAllowed("AccountManager_4.2"), true);
  assert.equal(isDnetAutoSolverAllowed("DeskMemo_3.1"), true);
  assert.equal(isDnetAutoSolverAllowed("Eurozone Free"), true);
  assert.equal(isDnetAutoSolverAllowed("FreshInstall_1.0"), true);
  assert.equal(isDnetAutoSolverAllowed("DeepGreen"), false);
  assert.equal(isDnetAutoSolverAllowed("ZeroLogonPlus"), false);
  assert.equal(isDnetAutoSolverAllowed("TopPass"), false);
});

test("DNet worker paths contain one entrypoint per distinct solver", () => {
  const paths = getDnetModelSolverWorkerPaths();
  assert.equal(paths.length, 23);
  assert.equal(new Set(paths).size, paths.length);
});
