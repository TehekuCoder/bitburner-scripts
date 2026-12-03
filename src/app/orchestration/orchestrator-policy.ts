export interface OrchestratorPolicyState {
  disabledModules?: unknown;
  manualMode?: unknown;
  strategy?: unknown;
}

export const DARKNET_ONLY_MODE_KEY = "darknet-only";
export const DARKNET_ONLY_DISABLED_MODULES = [
  DARKNET_ONLY_MODE_KEY,
  "cct",
  "backdoor",
  "finance",
  "hacknet",
  "ipvgo",
  "dispatcher",
  "ui",
  "gang",
  "sleeve",
  "corporation",
  "bladeburner",
  "stanek",
  "batcher",
  "hacking",
  "share",
] as const;

export function shouldRunDaemonInBitNode(
  currentNode: number,
  enabledInBn8MinimalMode: boolean,
): boolean {
  return currentNode !== 8 || enabledInBn8MinimalMode;
}

export function shouldStartBn8GraftingManager(
  currentNode: number,
  sourceFile10Level: number,
  hasFourSigmaTixApi: boolean,
  hasRedPillOwned = false,
): boolean {
  return (
    currentNode === 8 &&
    sourceFile10Level > 0 &&
    hasFourSigmaTixApi &&
    !hasRedPillOwned
  );
}

export function isModuleDisabled(
  state: OrchestratorPolicyState | null | undefined,
  moduleName: string | readonly string[],
): boolean {
  const disabledModules = state?.disabledModules;
  if (!Array.isArray(disabledModules)) return false;
  const names = typeof moduleName === "string" ? [moduleName] : moduleName;
  return names.some((name) => disabledModules.includes(name));
}

export function isManualMode(
  state: OrchestratorPolicyState | null | undefined,
): boolean {
  return Boolean(state?.manualMode || state?.strategy === "MANUAL");
}

export function shouldRunSleeveManager(
  currentNode: number,
): boolean {
  return currentNode !== 8;
}

export function shouldRunSingularityDispatcher(
  currentNode: number,
  strategy: unknown,
  pauseForVioletGrafting = false,
): boolean {
  return (
    !pauseForVioletGrafting &&
    (currentNode !== 8 || strategy === "REP")
  );
}

export function shouldReserveBn8StockEvaluatorRam(
  currentNode: number,
  financeEnabled: boolean,
): boolean {
  return currentNode === 8 && financeEnabled;
}

export function shouldReserveStockEvaluatorRam(
  financeEnabled: boolean,
  stockViable: boolean,
): boolean {
  return financeEnabled && stockViable;
}
