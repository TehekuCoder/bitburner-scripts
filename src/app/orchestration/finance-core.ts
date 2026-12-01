import { NS } from "@ns";
import {
  PurchaseRequest,
  PurchasePriority,
  PurchaseCategory,
  StockDashboardSnapshot,
} from "/shared/types/finance.js";
import { drawFinanceDashboard, FinanceDashboardData } from "/ui/finance-ui.js";

import { hasSingularity, loadBnMults } from "/lib/utils.js";
import { LoggerClient } from "/infrastructure/logging/logger-client";
import { FINANCE_PORT } from "../../domain/evaluators/evaluator-runner";
import { PATHS } from "/infrastructure/runtime/paths";
import {
  BITNODE_8_CASH_BUFFER,
  BASE_CATEGORY_MARGINS,
  AUG_PURCHASE_PLAN_FILE,
  CASH_BUFFER,
  CATEGORY_TO_EVALUATOR,
  CATEGORY_WEIGHTS,
  FINANCE_REQUEST_ARG_PREFIX,
  FINANCE_RESULT_PORT,
  STOCK_DASHBOARD_FILE,
} from "/shared/constants/finance";
import {
  loadAugmentState,
  loadFinanceState,
} from "/infrastructure/state/state";
import {
  getPurchasedUninstalledAugs,
  hasInstalledRedPill,
} from "/domain/strategy/player.js";
import {
  BN8_VIOLET_CONGRUITY_AUGMENTATION,
  BN8_VIOLET_CONGRUITY_GRAFT_PRICE,
  canPurchaseBn8RedPill,
  getDaedalusAugmentationRequirement,
  hasBothFourSigmaLicenses,
  hasGraftingUnlock,
  hasHackingAugmentationBenefit,
} from "/domain/evaluators/purchase/bn8-augmentation.js";
import {
  getSingularityActionRam,
  getSingularityRamMultiplier,
} from "/app/actions/singularity-action-ram.js";
import {
  canAffordFinanceRequest,
  compareFinanceRequests,
  findCachedFinanceRequest,
  findRunningFinanceAction,
  getAffordableAugmentationShortlist,
  getCompletedAugmentationPurchaseOutcome,
  hasPendingFinanceCategory,
  isDarkWebFinanceActionAllowed,
  isStockFinanceActionAllowed,
  isFinanceCategoryAllowedInBitNode,
  isFinanceCategoryAllowedDuringAugmentation,
  shouldPrepareBn8GraftingCapacity,
  isAugmentationPurchasePriceStale,
  isFinanceRequestRecentlyCompleted,
  isFinanceActionTimedOut,
  pruneExpiredFinanceRetries,
  getBn8VioletGraftingReserve,
  getBn8PostRedPillRamRequirement,
  isBn8PostRedPillRamReady,
  shouldPrepareBn8PostRedPillCapacity,
  shouldPrepareBn8SleeveCapacity,
} from "./finance-runtime.js";

interface EvaluatorCacheEntry {
  timestamp: number;
  requests: Map<string, PurchaseRequest>;
}

const evaluatorRequestCache = new Map<string, EvaluatorCacheEntry>();
interface PendingAction {
  category: PurchaseCategory;
  requestId: string;
  description: string;
  augmentation?: string;
  pid: number;
  actionScript: string;
  requestCost: number;
  reservedCost: number;
  startedAt: number;
}

const pendingActions = new Map<string, PendingAction>();
const retryAfter = new Map<string, number>();
const completedRequests = new Map<string, number>();
const CACHE_TTL_MS = 45000; // 45s TTL für Anfragen
const ACTION_TIMEOUT_MS = 60000;
const AUGMENTATION_FAILURE_RETRY_MS = 30000;
const AUGMENTATION_SHORTLIST_SIZE = 5;
let lastInvalidStockDashboard = "";
const PURCHASE_CATEGORIES: readonly PurchaseCategory[] = [
  "HOME_SERVER",
  "PURCHASED_SERVER",
  "DARKNET_PROGRAM",
  "PLAYER_AUG",
  "SLEEVE_AUG",
  "GANG_EQUIPMENT",
  "HACKNET",
  "COMPANY",
  "STOCK_LICENSE",
  "STOCK_TRADE",
];

const CATEGORY_ACTION_SCRIPTS: Record<PurchaseCategory, string> = {
  HOME_SERVER: PATHS.app.actions.singularity,
  PURCHASED_SERVER: PATHS.app.actions.cloud,
  DARKNET_PROGRAM: PATHS.app.actions.singularity,
  PLAYER_AUG: PATHS.app.actions.singularity,
  SLEEVE_AUG: PATHS.app.actions.sleeve,
  GANG_EQUIPMENT: PATHS.app.actions.gang,
  HACKNET: PATHS.app.actions.hacknet,
  COMPANY: PATHS.app.actions.corporation,
  STOCK_LICENSE: PATHS.app.actions.stock,
  STOCK_TRADE: PATHS.app.actions.stock,
};

const STOCK_ACTION_ROUTES = {
  tixLicense: PATHS.app.actions.stockTixLicense,
  fourSigmaDataLicense: PATHS.app.actions.stock4sDataLicense,
  fourSigmaLicense: PATHS.app.actions.stockFourSigmaLicense,
  buyLong: PATHS.app.actions.stockBuyLong,
  buyShort: PATHS.app.actions.stockBuyShort,
  sellLong: PATHS.app.actions.stockSellLong,
  sellShort: PATHS.app.actions.stockSellShort,
};

function isAllowedActionScript(
  category: PurchaseCategory,
  args: readonly unknown[],
  script: string,
): boolean {
  if (
    category === "PLAYER_AUG" &&
    args[0] === "player-donate-faction"
  ) {
    return script === PATHS.app.actions.bn8FactionDonation;
  }
  if (category === "DARKNET_PROGRAM") {
    return isDarkWebFinanceActionAllowed(
      args,
      script,
      PATHS.app.actions.darkWebProgram,
    );
  }
  if (category === "STOCK_LICENSE" || category === "STOCK_TRADE") {
    return isStockFinanceActionAllowed(
      category,
      args,
      script,
      STOCK_ACTION_ROUTES,
    );
  }
  return script === CATEGORY_ACTION_SCRIPTS[category];
}

function isPurchaseCategory(value: unknown): value is PurchaseCategory {
  return (
    typeof value === "string" &&
    PURCHASE_CATEGORIES.includes(value as PurchaseCategory)
  );
}

function parsePurchaseRequest(
  value: unknown,
  batchCategory?: PurchaseCategory,
): PurchaseRequest | null {
  if (typeof value !== "object" || value === null) return null;
  const request = value as Partial<PurchaseRequest>;
  const category = request.category ?? batchCategory;
  if (
    !request.id ||
    typeof request.id !== "string" ||
    request.id.length > 200 ||
    !isPurchaseCategory(category) ||
    (batchCategory !== undefined && category !== batchCategory) ||
    !Number.isFinite(request.cost) ||
    (request.cost ?? -1) < 0 ||
    typeof request.priority !== "number" ||
    !Object.values(PurchasePriority).some(
      (priority) => typeof priority === "number" && priority === request.priority,
    ) ||
    typeof request.description !== "string" ||
    typeof request.action?.script !== "string" ||
    !Array.isArray(request.action.args) ||
    !request.action.args.every(
      (arg) =>
        typeof arg === "string" ||
        (typeof arg === "number" && Number.isFinite(arg)),
    ) ||
    (request.score !== undefined && !Number.isFinite(request.score))
  ) {
    return null;
  }
  if (
    !isAllowedActionScript(
      category,
      request.action.args,
      request.action.script,
    )
  ) {
    return null;
  }
  return { ...request, category } as PurchaseRequest;
}

function trackingId(category: PurchaseCategory, requestId: string): string {
  return `${category}:${requestId}`;
}

function getAugmentationName(request: PurchaseRequest): string | undefined {
  return request.category === "PLAYER_AUG" &&
    request.action.args[0] === "player-purchase-aug" &&
    typeof request.action.args[2] === "string"
    ? request.action.args[2]
    : undefined;
}

function removeCompletedRequest(
  category: PurchaseCategory | undefined,
  requestId: string | undefined,
): void {
  if (!category || requestId === undefined) return;

  const requests = evaluatorRequestCache.get(category)?.requests;
  if (!requests) return;

  if (category === "PLAYER_AUG") {
    requests.clear();
  } else {
    requests.delete(requestId);
  }
}

function pushBounded<T>(array: T[], item: T, maxSize: number = 6): void {
  array.push(item);
  while (array.length > maxSize) {
    array.shift();
  }
}

function loadStockDashboard(
  ns: NS,
  logger: LoggerClient,
): StockDashboardSnapshot | undefined {
  const raw = ns.read(STOCK_DASHBOARD_FILE);
  if (!raw) {
    lastInvalidStockDashboard = "";
    return undefined;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      throw new Error("Dashboard muss ein Objekt sein.");
    }
    const snapshot = parsed as Partial<StockDashboardSnapshot>;
    if (
      !Number.isFinite(snapshot.updatedAt) ||
      (snapshot.mode !== "LOCKED" &&
        snapshot.mode !== "ESTIMATE" &&
        snapshot.mode !== "4S") ||
      typeof snapshot.status !== "string" ||
      !Number.isFinite(snapshot.tradingBudget) ||
      (snapshot.tradingBudget ?? -1) < 0 ||
      !Number.isFinite(snapshot.samplesRequired) ||
      (snapshot.samplesRequired ?? 0) <= 0 ||
      !Array.isArray(snapshot.symbols) ||
      !snapshot.symbols.every(
        (symbol) =>
          typeof symbol === "object" &&
          symbol !== null &&
          typeof symbol.symbol === "string" &&
          (symbol.forecast === null ||
            (typeof symbol.forecast === "number" &&
              Number.isFinite(symbol.forecast))) &&
          Number.isFinite(symbol.samples) &&
          Number.isFinite(symbol.longShares) &&
          Number.isFinite(symbol.shortShares) &&
          typeof symbol.decision === "string",
      )
    ) {
      throw new Error("Dashboard enthält ungültige Daten.");
    }
    lastInvalidStockDashboard = "";
    return snapshot as StockDashboardSnapshot;
  } catch (error) {
    if (lastInvalidStockDashboard !== raw) {
      logger.warn(`Aktien-Dashboard nicht lesbar: ${String(error)}`);
      lastInvalidStockDashboard = raw;
    }
    return undefined;
  }
}

export async function main(ns: NS): Promise<void> {
  ns.disableLog("ALL");
  const logger = new LoggerClient(ns, "FINANCE");
  ns.ui.openTail();

  ns.ui.setTailTitle("Finance-Core");
  ns.ui.resizeTail(618, 535);

  const lastPurchases: string[] = [];
  const lastWarnings: string[] = [];
  const evaluatorLastSeen: Record<string, number> = {};
  let singularityRamMultiplier: number | null = null;
  let criticalAugPurchaseNotified = false;

  while (true) {
    const now = Date.now();
    const bnMults = loadBnMults(ns);

    // 1. BitNode-Multiplikatoren auswerten
    const augCostMult = bnMults.AugmentationMoneyCost ?? 1.0;
    const CloudCostMult = bnMults.CloudServerCost ?? 1.0;

    const dynamicMargins: Partial<Record<PurchaseCategory, number>> = {
      ...BASE_CATEGORY_MARGINS,
      PLAYER_AUG: augCostMult > 2.0 ? 1.2 : 1.0,
      SLEEVE_AUG: augCostMult > 2.0 ? 1.2 : 1.0,
      PURCHASED_SERVER: CloudCostMult > 3.0 ? 1.15 : 1.0,
    };

    const pocketChangeRatio = augCostMult > 3.0 ? 0.002 : 0.01;

    // 2. Anfragen aus dem Port verarbeiten & in den Cache einspeisen
    const port = ns.port.getHandle(FINANCE_PORT);
    while (!port.isEmpty()) {
      const reqData = port.read() as string;
      if (reqData !== "NULL PORT DATA") {
        try {
          const parsed = JSON.parse(reqData);

          if (
            parsed &&
            typeof parsed === "object" &&
            Array.isArray(parsed.requests)
          ) {
            if (!isPurchaseCategory(parsed.category)) {
              ns.print("[ERROR] Ungültige Kategorie im Finance-Batch.");
              continue;
            }
            const requests = parsed.requests.map((request: unknown) =>
              parsePurchaseRequest(request, parsed.category),
            );
            if (requests.some((request: PurchaseRequest | null) => !request)) {
              ns.print(
                `[ERROR] Ungültiger Request im Finance-Batch (${parsed.category}); Batch verworfen.`,
              );
              continue;
            }
            const category = parsed.category as PurchaseCategory;
            const requestMap = new Map<string, PurchaseRequest>();
            for (const request of requests as PurchaseRequest[]) {
              requestMap.set(request.id, request);
            }
            evaluatorRequestCache.set(category, { timestamp: now, requests: requestMap });
            const evalName = CATEGORY_TO_EVALUATOR[category];
            if (evalName) evaluatorLastSeen[evalName] = now;
          } else if (Array.isArray(parsed)) {
            const requests = parsed.map((request: unknown) =>
              parsePurchaseRequest(request),
            );
            if (requests.some((request: PurchaseRequest | null) => !request)) {
              ns.print("[ERROR] Ungültiger Legacy-Request im Finance-Port.");
              continue;
            }
            const byCategory = new Map<PurchaseCategory, PurchaseRequest[]>();
            for (const request of requests as PurchaseRequest[]) {
              const categoryRequests = byCategory.get(request.category) ?? [];
              categoryRequests.push(request);
              byCategory.set(request.category, categoryRequests);
            }
            for (const [category, categoryRequests] of byCategory) {
              evaluatorRequestCache.set(category, {
                timestamp: now,
                requests: new Map(categoryRequests.map((request) => [request.id, request])),
              });
              const evalName = CATEGORY_TO_EVALUATOR[category];
              if (evalName) evaluatorLastSeen[evalName] = now;
            }
          } else if (parsed && typeof parsed === "object") {
            const request = parsePurchaseRequest(parsed);
            if (!request) {
              ns.print("[ERROR] Ungültiger Request im Finance-Port.");
              continue;
            }
            const existing = evaluatorRequestCache.get(request.category);
            const requests = existing?.requests ?? new Map<string, PurchaseRequest>();
            requests.set(request.id, request);
            evaluatorRequestCache.set(request.category, { timestamp: now, requests });
            const evalName = CATEGORY_TO_EVALUATOR[request.category];
            if (evalName) evaluatorLastSeen[evalName] = now;
          }
        } catch (e) {
          ns.print(`[ERROR] Ungültiges JSON im Finance-Port: ${e}`);
        }
      }
    }

    const resultPort = ns.port.getHandle(FINANCE_RESULT_PORT);
    while (!resultPort.isEmpty()) {
      const resultData = resultPort.read();
      if (typeof resultData !== "string" || resultData === "NULL PORT DATA") {
        continue;
      }
      try {
        const result = JSON.parse(resultData) as {
          requestId?: unknown;
          success?: unknown;
          actualCost?: unknown;
        };
        if (
          typeof result.requestId !== "string" ||
          typeof result.success !== "boolean" ||
          typeof result.actualCost !== "number" ||
          !Number.isFinite(result.actualCost) ||
          result.actualCost < 0
        ) {
          ns.print("[ERROR] Ungültiges Action-Ergebnis auf dem Finance-Result-Port.");
          continue;
        }

        const pending = pendingActions.get(result.requestId);
        const cachedRequest = pending
          ? undefined
          : findCachedFinanceRequest(
              evaluatorRequestCache.values(),
              result.requestId,
            );
        const category = pending?.category ?? cachedRequest?.category;
        if (!pending && !cachedRequest) {
          if (result.success) {
            completedRequests.set(
              result.requestId,
              now + CACHE_TTL_MS,
            );
          } else {
            retryAfter.set(
              result.requestId,
              now +
                (category === "PLAYER_AUG"
                  ? AUGMENTATION_FAILURE_RETRY_MS
                  : 5000),
            );
          }
          continue;
        }
        pendingActions.delete(result.requestId);
        const requestId = pending?.requestId ?? cachedRequest?.id;
        const description = pending?.description ?? cachedRequest?.description;
        if (result.success) {
          if (description !== undefined) {
            const isStockExit =
              category === "STOCK_TRADE" &&
              description.startsWith("Aktien-Ausstieg:");
            const purchaseMsg = isStockExit
              ? `✅ ${description}`
              : `🛒 [$${ns.format.number(result.actualCost)}] ${description}`;
            logger.success(purchaseMsg);
            pushBounded(lastPurchases, purchaseMsg, 6);
            if (requestId?.startsWith("player-aug-")) {
              ns.toast(
                `Augmentation erfolgreich gekauft: ${description}`,
                "success",
                5000,
              );
            }
          }
          removeCompletedRequest(category, requestId);
          retryAfter.delete(result.requestId);
          completedRequests.set(result.requestId, now + CACHE_TTL_MS);
        } else {
          const augmentationRequestCost =
            pending?.requestCost ?? cachedRequest?.cost;
          const augmentationMaximumPrice = cachedRequest
            ? Number(cachedRequest.action.args[3])
            : augmentationRequestCost;
          const augmentationName =
            pending?.augmentation ??
            (cachedRequest ? getAugmentationName(cachedRequest) : undefined);
          if (
            category === "PLAYER_AUG" &&
            augmentationName &&
            augmentationRequestCost !== undefined &&
            hasSingularity(ns) &&
            isAugmentationPurchasePriceStale(
              augmentationRequestCost,
              augmentationMaximumPrice ?? Number.NaN,
              ns.singularity.getAugmentationPrice(augmentationName),
            )
          ) {
            removeCompletedRequest(category, requestId);
            retryAfter.delete(result.requestId);
            continue;
          }
          removeCompletedRequest(category, requestId);
          if (description !== undefined) {
            const errorMsg = `⚠️ Kauf fehlgeschlagen: ${description}`;
            logger.warn(errorMsg);
            pushBounded(lastWarnings, errorMsg, 6);
            if (requestId?.startsWith("player-aug-")) {
              ns.toast(
                `Augmentationskauf fehlgeschlagen: ${description}`,
                "error",
                7000,
              );
            }
          }
          retryAfter.set(result.requestId, now + 5000);
        }
      } catch (e) {
        ns.print(`[ERROR] Ungültiges JSON auf dem Finance-Result-Port: ${e}`);
      }
    }

    for (const [id, pending] of pendingActions) {
      if (pending.category !== "PLAYER_AUG" || !pending.augmentation) continue;

      const isRunning = ns.isRunning(pending.pid, "home");
      const purchaseOutcome = getCompletedAugmentationPurchaseOutcome(
        isRunning,
        !isRunning && hasSingularity(ns)
          ? ns.singularity.getOwnedAugmentations(true)
          : [],
        pending.augmentation,
      );
      if (purchaseOutcome === undefined) continue;

      pendingActions.delete(id);
      if (purchaseOutcome) {
        const purchaseMsg = `🛒 [$${ns.format.number(pending.requestCost)}] ${pending.description}`;
        logger.success(purchaseMsg);
        pushBounded(lastPurchases, purchaseMsg, 6);
        ns.toast(
          `Augmentation erfolgreich gekauft: ${pending.description}`,
          "success",
          5000,
        );
        removeCompletedRequest(pending.category, pending.requestId);
        retryAfter.delete(id);
        completedRequests.set(id, now + CACHE_TTL_MS);
      } else {
        const errorMsg = `⚠️ Kauf fehlgeschlagen: ${pending.description}`;
        logger.warn(errorMsg);
        pushBounded(lastWarnings, errorMsg, 6);
        ns.toast(
          `Augmentationskauf fehlgeschlagen: ${pending.description}`,
          "error",
          7000,
        );
        removeCompletedRequest(pending.category, pending.requestId);
        retryAfter.set(id, now + AUGMENTATION_FAILURE_RETRY_MS);
      }
    }

    for (const [id, pending] of pendingActions) {
      if (
        isFinanceActionTimedOut(now, pending.startedAt, ACTION_TIMEOUT_MS)
      ) {
        const runningScript = ns.getRunningScript(pending.pid, "home");
        const isPendingActionRunning =
          runningScript?.filename === pending.actionScript &&
          runningScript.args[runningScript.args.length - 1] ===
            `${FINANCE_REQUEST_ARG_PREFIX}${id}`;
        const stopped = isPendingActionRunning && ns.kill(pending.pid);
        if (isPendingActionRunning && !stopped) {
          const warning = `⚠️ Kauf-Action konnte nach Timeout nicht beendet werden; Budget bleibt reserviert: ${pending.description}`;
          logger.warn(warning);
          pushBounded(lastWarnings, warning, 6);
          continue;
        }
        pendingActions.delete(id);
        retryAfter.set(id, now + 5000);
        const warning = isPendingActionRunning
          ? `⚠️ Kauf-Action nach Timeout beendet; Budget-Reservierung freigegeben: ${pending.description}`
          : `⚠️ Keine Rückmeldung von beendeter Kauf-Action erhalten: ${pending.description}`;
        logger.warn(warning);
        pushBounded(lastWarnings, warning, 6);
        if (pending.requestId.startsWith("player-aug-")) {
          ns.toast(
            `Keine Rückmeldung zum Augmentationskauf: ${pending.description}`,
            "warning",
            7000,
          );
        }
      }
    }
    pruneExpiredFinanceRetries(retryAfter, now);
    pruneExpiredFinanceRetries(completedRequests, now);

    const rawMoney = ns.getServerMoneyAvailable("home");
    const currentBitNode = ns.getResetInfo().currentNode;
    const financeState = loadFinanceState(ns);
    const sleeveAugPurchasesUnlocked =
      financeState?.bn8SleeveAugPurchasesUnlocked === true;
    const hasUninstalledRedPill =
      currentBitNode === 8 &&
      hasSingularity(ns) &&
      getPurchasedUninstalledAugs(ns).includes("The Red Pill");
    const postRedPillRamRequirement =
      currentBitNode === 8 ? getBn8PostRedPillRamRequirement(ns) : 0;
    const postRedPillRamReady = isBn8PostRedPillRamReady(
      currentBitNode,
      ns.getServerMaxRam("home"),
      postRedPillRamRequirement,
    );
    const violetCongruityOwned =
      hasSingularity(ns) &&
      ns.singularity
        .getOwnedAugmentations(true)
        .includes(BN8_VIOLET_CONGRUITY_AUGMENTATION);
    const shouldReserveViolet =
      currentBitNode === 8 &&
      hasGraftingUnlock(ns) &&
      ns.getPlayer().factions.includes("Daedalus");
    const violetGraftPrice =
      shouldReserveViolet &&
      !violetCongruityOwned &&
      ns.grafting
      ? ns.grafting.getAugmentationGraftPrice(
          BN8_VIOLET_CONGRUITY_AUGMENTATION,
        )
      : BN8_VIOLET_CONGRUITY_GRAFT_PRICE;
    const violetReserve = getBn8VioletGraftingReserve(
      shouldReserveViolet,
      violetCongruityOwned,
      violetGraftPrice,
    );
    const stateReserve = financeState?.moneyReserve ?? 0;
    const baseCashReserve =
      currentBitNode === 8 ? BITNODE_8_CASH_BUFFER : CASH_BUFFER;
    const reserve = Math.max(
      baseCashReserve,
      Number.isFinite(stateReserve) && stateReserve > 0 ? stateReserve : 0,
      violetReserve,
    );
    let availableMoney = Math.max(0, rawMoney - reserve);
    for (const pending of pendingActions.values()) {
      availableMoney = Math.max(0, availableMoney - pending.reservedCost);
    }

    // Veraltete Kategorien entfernen
    for (const [cat, cache] of evaluatorRequestCache.entries()) {
      if (now - cache.timestamp > CACHE_TTL_MS) {
        evaluatorRequestCache.delete(cat);
      }
    }

    // Aktive Anfragen aggregieren
    const allRequests: PurchaseRequest[] = [];
    for (const cache of evaluatorRequestCache.values()) {
      allRequests.push(...cache.requests.values());
    }
    let preparePostRedPillCapacity = false;
    if (currentBitNode === 8) {
      const resetInfo = ns.getResetInfo();
      const hasFourSigmaLicenses = hasBothFourSigmaLicenses(ns);
      const redPillInstalled = hasInstalledRedPill(ns);
      const sleeveEvaluator = PATHS.domain.evaluators.purchase.sleeve;
      const prepareSleeveCapacity = shouldPrepareBn8SleeveCapacity(
        currentBitNode,
        hasFourSigmaLicenses,
        sleeveAugPurchasesUnlocked,
        Boolean(ns.sleeve),
        ns.isRunning(sleeveEvaluator, "home"),
        ns.getScriptRam(sleeveEvaluator, "home"),
        ns.getServerMaxRam("home") - ns.getServerUsedRam("home"),
      );
      preparePostRedPillCapacity = shouldPrepareBn8PostRedPillCapacity(
        currentBitNode,
        hasUninstalledRedPill,
        ns.getServerMaxRam("home"),
        postRedPillRamRequirement,
      );
      const graftingManager = PATHS.services.managers.bn8Grafting;
      const prepareGraftingCapacity = shouldPrepareBn8GraftingCapacity(
        currentBitNode,
        resetInfo.ownedSF.get(10) ?? 0,
        Boolean(ns.stock?.has4SDataTixApi()),
        ns.isRunning(graftingManager, "home"),
        ns.getScriptRam(graftingManager, "home"),
        ns.getServerMaxRam("home") - ns.getServerUsedRam("home"),
      );
      const allowedRequests = allRequests
        .filter((request) =>
          isFinanceCategoryAllowedInBitNode(
            request.category,
            currentBitNode,
            hasFourSigmaLicenses,
            redPillInstalled,
            prepareGraftingCapacity ||
              prepareSleeveCapacity ||
              preparePostRedPillCapacity,
            sleeveAugPurchasesUnlocked,
          ),
        )
        .filter(
          (request) =>
            request.category !== "PLAYER_AUG" ||
            (!redPillInstalled && !hasUninstalledRedPill),
        )
        .filter(
          (request) =>
            request.category !== "HOME_SERVER" ||
            ((prepareGraftingCapacity ||
              prepareSleeveCapacity ||
              preparePostRedPillCapacity) &&
              request.action.args[0] === "home-upgrade-ram"),
        )
        .map((request) =>
          (prepareGraftingCapacity ||
            prepareSleeveCapacity ||
            preparePostRedPillCapacity) &&
            request.category === "HOME_SERVER"
            ? { ...request, priority: PurchasePriority.CRITICAL }
            : request,
        );
      allRequests.splice(0, allRequests.length, ...allowedRequests);
    }
    const uninstalledAugs = getPurchasedUninstalledAugs(ns);
    const isAugmentationMode = uninstalledAugs.length > 0;

    const augPurchasePlan = loadAugmentState(ns)?.augPurchasePlan;
    if (augPurchasePlan && Array.isArray(augPurchasePlan.items)) {
      const plan = [
        "Fester Augmentierungs-Kaufplan",
        `Erstellt: ${new Date(augPurchasePlan.createdAt).toISOString()}`,
        ...augPurchasePlan.items.map(
          (item, index) =>
            `${index + 1}. ${item.name} — Rep ${ns.format.number(item.repReq)} — $${ns.format.number(item.basePrice)} — ${item.factions.join(", ")}`,
        ),
        "",
      ].join("\n");
      if (ns.read(AUG_PURCHASE_PLAN_FILE) !== plan) {
        await ns.write(AUG_PURCHASE_PLAN_FILE, plan, "w");
      }
    }
    if (isAugmentationMode) {
      const maintenanceRequests = allRequests.filter((request) =>
        isFinanceCategoryAllowedDuringAugmentation(
          request.category,
          currentBitNode,
          currentBitNode === 8 &&
            preparePostRedPillCapacity &&
            request.action.args[0] === "home-upgrade-ram",
        ),
      );
      allRequests.splice(
        0,
        allRequests.length,
        ...maintenanceRequests,
      );
    }

    const criticalAugPurchase = allRequests.find(
      (request) =>
        request.category === "PLAYER_AUG" &&
        request.priority === PurchasePriority.CRITICAL &&
        request.action.args[0] === "player-purchase-aug",
    );
    if (criticalAugPurchase && !criticalAugPurchaseNotified) {
      ns.toast(
        `Kritische Augmentation erkannt: ${criticalAugPurchase.description}. Sie wird priorisiert; falls sie noch nicht bezahlbar ist, können günstigere Augs gekauft werden.`,
        "warning",
        7000,
      );
      criticalAugPurchaseNotified = true;
    } else if (!criticalAugPurchase) {
      criticalAugPurchaseNotified = false;
    }

    // Status der System-Komponenten abfragen
    const homeServer = ns.getServer("home");
    const homeRamTotal = ns.getServerMaxRam("home");
    const homeRamUsed = ns.getServerUsedRam("home");
    const homeCores = homeServer.cpuCores ?? 1;

    const purchasedServerNames = ns.cloud.getServerNames();
    const purchasedServerCount = purchasedServerNames.length;
    const purchasedServerLimit = ns.cloud.getServerLimit();
    let largestPurchasedServerName = "–";
    let largestPurchasedServerRam = 0;

    for (const server of purchasedServerNames) {
      const serverRam = ns.getServerMaxRam(server);
      if (serverRam > largestPurchasedServerRam) {
        largestPurchasedServerRam = serverRam;
        largestPurchasedServerName = server;
      }
    }

    const hacknetCount = ns.hacknet.numNodes();
    const hacknetLimit = ns.hacknet.maxNumNodes();
    const isHacknetServer =
      typeof (ns.hacknet as any).hashCapacity === "function";

    const financeManagerActive = ns.isRunning(
      PATHS.services.daemons.financeDispatcher,
      "home",
    );
    const sysOrchestratorActive = ns.isRunning(
      PATHS.app.orchestration.orchestrator,
      "home",
    );

    const evaluators = Object.keys(PATHS.domain.evaluators.purchase);
    const activeEvaluators: string[] = [];
    const inactiveEvaluators: string[] = [];

    for (const name of evaluators) {
      const evaluatorPath =
        PATHS.domain.evaluators.purchase[
          name as keyof typeof PATHS.domain.evaluators.purchase
        ];
      const lastSeen = evaluatorLastSeen[name] ?? 0;
      if (
        now - lastSeen < 30000 ||
        (evaluatorPath && ns.isRunning(evaluatorPath, "home"))
      ) {
        activeEvaluators.push(name);
      } else {
        inactiveEvaluators.push(name);
      }
    }

    // 3. Sortierung der Anfragen
    if (allRequests.length > 0) {
      allRequests.sort((a, b) =>
        compareFinanceRequests(
          a,
          b,
          currentBitNode === 8
            ? {
                ...CATEGORY_WEIGHTS,
                    HOME_SERVER: Number.MAX_SAFE_INTEGER,
                    STOCK_LICENSE: Number.MAX_SAFE_INTEGER - 1,
                    STOCK_TRADE: Number.MAX_SAFE_INTEGER - 2,
              }
            : CATEGORY_WEIGHTS,
        ),
      );
      const augmentationShortlist = new Set(
        getAffordableAugmentationShortlist(
          allRequests,
          availableMoney,
          dynamicMargins.PLAYER_AUG ?? 1.0,
          AUGMENTATION_SHORTLIST_SIZE,
        ),
      );
      const dispatchRequests = allRequests.filter(
        (request) =>
          request.category !== "PLAYER_AUG" ||
          request.action.args[0] !== "player-purchase-aug" ||
          augmentationShortlist.has(request),
      );

      // 4. Käufe verarbeiten
      const blockedCategories = new Set<PurchaseCategory>();
      let highestUnsatisfiedPriority = Number.MAX_SAFE_INTEGER;
      const runningProcesses = ns.ps("home");
      const canAffordCriticalAug =
        criticalAugPurchase !== undefined &&
        canAffordFinanceRequest(
          availableMoney,
          criticalAugPurchase.cost,
          dynamicMargins.PLAYER_AUG ?? 1.0,
        );

      for (const req of dispatchRequests) {
        const requestTrackingId = trackingId(req.category, req.id);
        const isPlayerAugAlreadyPending =
          req.category === "PLAYER_AUG" &&
          hasPendingFinanceCategory(pendingActions.values(), "PLAYER_AUG");
        if (
          pendingActions.has(requestTrackingId) ||
          isPlayerAugAlreadyPending ||
          (retryAfter.get(requestTrackingId) ?? 0) > now ||
          isFinanceRequestRecentlyCompleted(
            completedRequests,
            requestTrackingId,
            now,
          )
        ) {
          continue;
        }
        const runningAction = findRunningFinanceAction(
          runningProcesses,
          req.action.script,
          requestTrackingId,
          FINANCE_REQUEST_ARG_PREFIX,
        );
        if (runningAction) {
          const margin =
            req.category === "PLAYER_AUG" &&
            req.action.args[0] === "player-donate-faction"
              ? 1.0
              : dynamicMargins[req.category] ?? 1.0;
          const reservedCost = req.cost * margin;
          pendingActions.set(requestTrackingId, {
            category: req.category,
            requestId: req.id,
            description: req.description,
            augmentation: getAugmentationName(req),
            pid: runningAction.pid,
            actionScript: req.action.script,
            requestCost: req.cost,
            reservedCost,
            startedAt: now,
          });
          availableMoney = Math.max(0, availableMoney - reservedCost);
          continue;
        }
        if (
          req.category === "PLAYER_AUG" &&
          req.action.args[0] === "player-purchase-aug"
        ) {
          const augmentation = getAugmentationName(req);
          const maximumPrice = Number(req.action.args[3]);
          if (
            augmentation &&
            hasSingularity(ns) &&
            isAugmentationPurchasePriceStale(
              req.cost,
              maximumPrice,
              ns.singularity.getAugmentationPrice(augmentation),
            )
          ) {
            evaluatorRequestCache.get("PLAYER_AUG")?.requests.clear();
            break;
          }
        }
        if (
          canAffordCriticalAug &&
          criticalAugPurchase &&
          req !== criticalAugPurchase
        ) {
          continue;
        }
        const margin =
          req.category === "PLAYER_AUG" &&
          req.action.args[0] === "player-donate-faction"
            ? 1.0
            : dynamicMargins[req.category] ?? 1.0;
        const requiredBudget = req.cost * margin;

        const canAffordEasily = canAffordFinanceRequest(
          availableMoney,
          req.cost,
          margin,
        );
        const isPocketChange = req.cost <= rawMoney * pocketChangeRatio;

        if (blockedCategories.has(req.category) && !canAffordEasily) {
          continue;
        }

        if (req.priority > highestUnsatisfiedPriority && !isPocketChange) {
          continue;
        }

        if (canAffordEasily) {
          const ramOverride =
            req.action.script === PATHS.app.actions.singularity
              ? getSingularityActionRam(
                  req.action.args,
                  singularityRamMultiplier ??
                    (singularityRamMultiplier = getSingularityRamMultiplier(ns)),
                )
              : undefined;
          const pid = ns.exec(
            req.action.script,
            "home",
            ramOverride === undefined
              ? 1
              : { threads: 1, ramOverride },
            ...req.action.args,
            `${FINANCE_REQUEST_ARG_PREFIX}${requestTrackingId}`,
          );

          if (pid > 0) {
            pendingActions.set(requestTrackingId, {
              category: req.category,
              requestId: req.id,
              description: req.description,
              augmentation: getAugmentationName(req),
              pid,
              actionScript: req.action.script,
              requestCost: req.cost,
              reservedCost: requiredBudget,
              startedAt: now,
            });
            availableMoney = Math.max(0, availableMoney - requiredBudget);
            await ns.sleep(20);
          } else {
            const scriptExists = ns.fileExists(req.action.script, "home");
            const requiredRam = scriptExists
              ? (ramOverride ?? ns.getScriptRam(req.action.script, "home"))
              : 0;
            const freeRam =
              ns.getServerMaxRam("home") - ns.getServerUsedRam("home");
            const reason = !scriptExists
              ? "Datei fehlt auf home; Dateisynchronisierung/Pfad prüfen."
              : requiredRam > freeRam
                ? `RAM reicht nicht (${ns.format.ram(requiredRam)} benötigt, ${ns.format.ram(freeRam)} frei).`
                : "ns.exec gab trotz vorhandener Datei und ausreichendem RAM keine PID zurück.";
            const errorMsg = `⚠️ Script-Start fehlgeschlagen: ${req.action.script} — ${reason}`;
            logger.warn(errorMsg);
            pushBounded(lastWarnings, errorMsg, 6);
            if (req.action.args[0] === "player-purchase-aug") {
              ns.toast(
                `Augmentationskauf konnte nicht gestartet werden.`,
                "error",
                7000,
              );
            }
          }
        } else {
          // Beträge nach vorne gesetzt, damit sie beim Truncate nicht abgeschnitten werden!
          const savingMsg = `⏳ [$${ns.format.number(availableMoney)} / $${ns.format.number(req.cost)}] ${req.description}`;
          pushBounded(lastWarnings, savingMsg, 6);

          blockedCategories.add(req.category);

          if (
            req.priority < highestUnsatisfiedPriority &&
            !(req === criticalAugPurchase && !canAffordCriticalAug)
          ) {
            highestUnsatisfiedPriority = req.priority;
          }
        }
      }
    }

    // UI-Daten vorbereiten
    const structuredRequests = allRequests.map((req) => ({
      description: req.description,
      category: req.category,
      priorityLabel: PurchasePriority[req.priority] ?? String(req.priority),
      cost: req.cost,
      score: req.score,
    }));
    let proposedAugPurchaseData: FinanceDashboardData["proposedAugPurchase"];
    const augRequest = !isAugmentationMode
      ? allRequests.find(
          (request) =>
            request.category === "PLAYER_AUG" &&
            request.action.args[0] === "player-purchase-aug",
        )
      : undefined;
    const requestedAugmentation =
      typeof augRequest?.action.args[2] === "string"
        ? augRequest.action.args[2]
        : undefined;
    const installedAugs = hasSingularity(ns)
      ? ns.singularity.getOwnedAugmentations(false)
      : [];
    const allOwnedAugs = hasSingularity(ns)
      ? ns.singularity.getOwnedAugmentations(true)
      : [];
    const bn8AugmentationRequirement =
      currentBitNode === 8
        ? getDaedalusAugmentationRequirement(
            loadBnMults(ns).DaedalusAugsRequirement ?? 1,
          )
        : 0;
    const bn8GraftingUnlocked =
      currentBitNode === 8 && hasGraftingUnlock(ns);
    const bn8AugPurchaseAllowed =
      currentBitNode !== 8 ||
      (hasBothFourSigmaLicenses(ns) && !hasInstalledRedPill(ns));
    const nextPlannedAug =
      !isAugmentationMode &&
      bn8AugPurchaseAllowed &&
      hasSingularity(ns)
        ? augPurchasePlan?.items.find((item) => {
            if (
              requestedAugmentation
                ? item.name !== requestedAugmentation
                : allOwnedAugs.includes(item.name)
            ) {
              return false;
            }
            if (currentBitNode === 8) {
              if (item.name === "The Red Pill") {
                if (
                  !canPurchaseBn8RedPill(
                    installedAugs.length,
                    bn8AugmentationRequirement,
                    bn8GraftingUnlocked,
                    installedAugs.includes(
                      BN8_VIOLET_CONGRUITY_AUGMENTATION,
                    ),
                  )
                ) {
                  return false;
                }
              } else if (
                bn8GraftingUnlocked ||
                allOwnedAugs.length >= bn8AugmentationRequirement ||
                !hasHackingAugmentationBenefit(
                  ns.singularity.getAugmentationStats(item.name),
                )
              ) {
                return false;
              }
            }
            return true;
          })
        : undefined;
    if (nextPlannedAug && hasSingularity(ns)) {
      const memberFactions = new Set(ns.getPlayer().factions);
      if (ns.gang?.inGang()) {
        memberFactions.add(ns.gang.getGangInformation().faction);
      }
      const factionProgress = nextPlannedAug.factions
        .filter((faction) => memberFactions.has(faction))
        .map((faction) => {
          const rep = ns.singularity.getFactionRep(faction);
          const favor = ns.singularity.getFactionFavor(faction);
          const repGap = Math.max(0, nextPlannedAug.repReq - rep);
          return {
            name: faction,
            rep,
            favor,
            estimatedRemainingRep: repGap / (1 + Math.max(0, favor) / 100),
            available: rep >= nextPlannedAug.repReq,
          };
        })
        .sort(
          (a, b) =>
            a.estimatedRemainingRep - b.estimatedRemainingRep ||
            b.favor - a.favor ||
            a.name.localeCompare(b.name),
        );
      const purchaseCost = augRequest?.cost ??
        ns.singularity.getAugmentationPrice(nextPlannedAug.name);
      const availableForPurchase =
        rawMoney -
        reserve -
        Array.from(pendingActions.values()).reduce(
          (total, pending) => total + pending.reservedCost,
          0,
        );
      proposedAugPurchaseData = {
        name: nextPlannedAug.name,
        cost: purchaseCost,
        faction:
          typeof augRequest?.action.args[1] === "string"
            ? augRequest.action.args[1]
            : undefined,
        running: augRequest
          ? pendingActions.has(trackingId(augRequest.category, augRequest.id))
          : false,
        waitingForFunds:
          !!augRequest &&
          availableForPurchase <
            augRequest.cost * (dynamicMargins.PLAYER_AUG ?? 1.0),
        waitingForFactionRep:
          !augRequest && !factionProgress.some((faction) => faction.available),
        factions: factionProgress,
      };
    }
    const bn8AugBatchReady =
      currentBitNode !== 8 ||
      (hasBothFourSigmaLicenses(ns) &&
        (installedAugs.includes("The Red Pill") ||
          canPurchaseBn8RedPill(
            installedAugs.length,
            getDaedalusAugmentationRequirement(
              loadBnMults(ns).DaedalusAugsRequirement ?? 1,
            ),
            bn8GraftingUnlocked,
            installedAugs.includes(BN8_VIOLET_CONGRUITY_AUGMENTATION),
          )));
    const proposedAugInstallData =
      uninstalledAugs.length > 0 &&
      bn8AugBatchReady &&
      (!uninstalledAugs.includes("The Red Pill") || postRedPillRamReady)
      ? { items: uninstalledAugs }
      : undefined;

    let stockDashboard = loadStockDashboard(ns, logger);
    if (
      currentBitNode === 8 &&
      stockDashboard &&
      now - stockDashboard.updatedAt > 30_000 &&
      !ns.isRunning(PATHS.domain.evaluators.purchase.stock, "home")
    ) {
      const requiredRam = ns.getScriptRam(
        PATHS.domain.evaluators.purchase.stock,
        "home",
      );
      const freeRam = homeRamTotal - homeRamUsed;
      if (Number.isFinite(requiredRam) && requiredRam > freeRam) {
        stockDashboard = {
          ...stockDashboard,
          status: `${stockDashboard.status} Stock-Evaluator wartet auf Home-RAM (${ns.format.ram(requiredRam)} benötigt, ${ns.format.ram(freeRam)} frei).`,
        };
      }
    }

    const dashboardData: FinanceDashboardData = {
      currentMoney: rawMoney,
      availableMoney,
      pendingCount: allRequests.length,
      homeRamUsed,
      homeRamTotal,
      homeCores,
      purchasedServerCount,
      purchasedServerLimit,
      largestPurchasedServerName,
      largestPurchasedServerRam,
      hacknetCount,
      hacknetLimit,
      isHacknetServer,
      financeManagerActive,
      sysOrchestratorActive,
      activeEvaluators,
      inactiveEvaluators,
      nextPurchaseRequest: structuredRequests[0] ?? undefined,
      proposedAugPurchase: proposedAugPurchaseData,
      proposedAugInstall: proposedAugInstallData,
      topPendingRequests: structuredRequests.slice(0, 4),
      lastPurchases,
      lastWarnings,
      stockDashboard,
    };

    drawFinanceDashboard(ns, dashboardData);

    await ns.sleep(2000);
  }
}
