import assert from "node:assert/strict";
import test from "node:test";
import {
  DARKNET_ONLY_DISABLED_MODULES,
  DARKNET_ONLY_MODE_KEY,
  isManualMode,
  isModuleDisabled,
  shouldRunDaemonInBitNode,
  shouldReserveBn8StockEvaluatorRam,
  shouldReserveStockEvaluatorRam,
  shouldStartBn8GraftingManager,
  shouldRunSingularityDispatcher,
  shouldRunSleeveManager,
} from "../src/app/orchestration/orchestrator-policy.ts";

test("darknet-only disables gameplay daemons without disabling Darknet", () => {
  const state = { disabledModules: DARKNET_ONLY_DISABLED_MODULES };

  assert.equal(isModuleDisabled(state, ["cct", "solver"]), true);
  assert.equal(isModuleDisabled(state, ["batcher", "hacking"]), true);
  assert.equal(isModuleDisabled(state, ["finance", "stock"]), true);
  assert.equal(isModuleDisabled(state, ["dnet", "darknet", "stock"]), false);
  assert.equal(isModuleDisabled(state, DARKNET_ONLY_MODE_KEY), true);
});

test("module disable policy supports aliases and ignores malformed state", () => {
  assert.equal(
    isModuleDisabled({ disabledModules: ["stock", "sleeve"] }, ["finance", "stock"]),
    true,
  );
  assert.equal(isModuleDisabled({ disabledModules: ["sleeve"] }, "finance"), false);
  assert.equal(isModuleDisabled({ disabledModules: "finance" }, "finance"), false);
  assert.equal(isModuleDisabled(null, "finance"), false);
});

test("manual mode is enabled by its flag or strategy", () => {
  assert.equal(isManualMode({ manualMode: true }), true);
  assert.equal(isManualMode({ strategy: "MANUAL" }), true);
  assert.equal(isManualMode({ strategy: "MONEY" }), false);
  assert.equal(isManualMode(undefined), false);
});

test("BN8 keeps the sleeve manager off regardless of sleeve shock", () => {
  assert.equal(shouldRunSleeveManager(8), false);
  assert.equal(shouldRunSleeveManager(7), true);
});

test("BN8 reserves RAM for the stock evaluator only while finance is enabled", () => {
  assert.equal(shouldReserveBn8StockEvaluatorRam(8, true), true);
  assert.equal(shouldReserveBn8StockEvaluatorRam(8, false), false);
  assert.equal(shouldReserveBn8StockEvaluatorRam(7, true), false);
});

test("stock evaluator RAM is reserved whenever finance and stock trading are viable", () => {
  assert.equal(shouldReserveStockEvaluatorRam(true, true), true);
  assert.equal(shouldReserveStockEvaluatorRam(true, false), false);
  assert.equal(shouldReserveStockEvaluatorRam(false, true), false);
});

test("BN8 minimal mode only starts explicitly allowed daemons", () => {
  assert.equal(shouldRunDaemonInBitNode(8, true), true);
  assert.equal(shouldRunDaemonInBitNode(8, false), false);
  assert.equal(shouldRunDaemonInBitNode(7, false), true);
});

test("BN8 grafting manager waits for SF10 and 4S TIX API access", () => {
  assert.equal(shouldStartBn8GraftingManager(8, 0, false), false);
  assert.equal(shouldStartBn8GraftingManager(8, 1, false), false);
  assert.equal(shouldStartBn8GraftingManager(8, 1, true), true);
  assert.equal(shouldStartBn8GraftingManager(8, 1, true, true), false);
  assert.equal(shouldStartBn8GraftingManager(8, 1, true, false), true);
  assert.equal(shouldStartBn8GraftingManager(7, 1, true), false);
});

test("BN8 only starts the Singularity dispatcher for reputation farming", () => {
  assert.equal(shouldRunSingularityDispatcher(8, "REP"), true);
  assert.equal(shouldRunSingularityDispatcher(8, "REP", true), false);
  assert.equal(shouldRunSingularityDispatcher(8, "REP", false), true);
  assert.equal(shouldRunSingularityDispatcher(8, "STOCK"), false);
  assert.equal(shouldRunSingularityDispatcher(8, undefined), false);
  assert.equal(shouldRunSingularityDispatcher(7, "STOCK"), true);
});
