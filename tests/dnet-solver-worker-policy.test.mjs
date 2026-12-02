import assert from "node:assert/strict";
import test from "node:test";
import {
  getDnetModelSolverWorkerPath,
  getDnetModelSolverWorkerPaths,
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
});

test("DNet worker policy rejects unregistered model IDs", () => {
  assert.equal(getDnetModelSolverWorkerPath("UnknownModel"), null);
});

test("DNet worker paths contain one entrypoint per distinct solver", () => {
  const paths = getDnetModelSolverWorkerPaths();
  assert.equal(paths.length, 20);
  assert.equal(new Set(paths).size, paths.length);
});
