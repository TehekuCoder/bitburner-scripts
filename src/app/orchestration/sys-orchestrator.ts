import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client";
import {
  getAllRootedServersIncludingPurchased,
  getAllServers,
} from "/infrastructure/network/network";
import { loadDnetHostObservations } from "/infrastructure/runtime/dnet-state";
import { PATHS } from "/infrastructure/runtime/paths";
import { loadState } from "/infrastructure/state/state";
import { hasSingularity, hasGang, hasSleeve, hasCorporation, isCorporationViable, isStockViable } from "/lib/utils";
import { shouldEnableStanekForBitNode } from "/domain/strategy/stanek-policy.js";
import {
  BN8_VIOLET_CONGRUITY_AUGMENTATION,
  hasBothFourSigmaLicenses,
  hasGraftingUnlock,
} from "/domain/evaluators/purchase/bn8-augmentation.js";
import {
  getMaximumSingularityActionRam,
  getSingularityRamMultiplier,
} from "/app/actions/singularity-action-ram";
import {
  isManualMode,
  isModuleDisabled,
  shouldRunDaemonInBitNode,
  shouldStartBn8GraftingManager,
  shouldRunSingularityDispatcher,
  shouldRunSleeveManager,
  shouldReserveStockEvaluatorRam,
  DARKNET_ONLY_MODE_KEY,
} from "./orchestrator-policy.js";

interface DaemonConfig {
  name: string;
  path: string;
  requiredFiles?: readonly string[];
  args?: (string | number)[];
  priority?: number | ((ns: NS) => number);
  enabledInBn8MinimalMode?: boolean;
  condition?: (ns: NS) => boolean;
}

function getDaemonPriority(ns: NS, daemon: DaemonConfig): number {
  const priority =
    typeof daemon.priority === "function"
      ? daemon.priority(ns)
      : daemon.priority;
  return typeof priority === "number" && Number.isFinite(priority)
    ? priority
    : 100;
}

export async function main(ns: NS): Promise<void> {
  ns.disableLog("ALL");
  const logger = new LoggerClient(ns, "SysOrchestrator");
  logger.info("⚡ BitOS System-Orchestrator initiiert.");
  let darknetCrawlerCleanupComplete = false;

  const daemons: DaemonConfig[] = [
    {
      name: "BN8 Grafting Manager",
      path: PATHS.services.managers.bn8Grafting,
      enabledInBn8MinimalMode: true,
      condition: (ns) => {
        if (isModuleDisabled(loadState(ns), DARKNET_ONLY_MODE_KEY)) return false;
        const resetInfo = ns.getResetInfo();
        const hasRedPillOwned =
          hasSingularity(ns) &&
          ns.singularity
            .getOwnedAugmentations(true)
            .includes("The Red Pill");
        return shouldStartBn8GraftingManager(
          resetInfo.currentNode,
          resetInfo.ownedSF.get(10) ?? 0,
          Boolean(ns.stock?.has4SDataTixApi()),
          hasRedPillOwned,
        );
      },
    },

    // 1. CCT Solver Task
    {
      name: "CCT Solver Task",
      path: PATHS.domain.tasks.cctSolver,
      condition: (ns) => {
        const state = loadState(ns);
        if (isModuleDisabled(state, ["cct", "solver"])) return false;
        const nodes = state?.allServers?.length
          ? state.allServers
          : getAllServers(ns);
        return nodes.some(
          (server) =>
            ns.serverExists(server) && ns.ls(server, ".cct").length > 0,
        );
      },
    },

    // 2. Intelligent Backdoor Service (SF4 / Singularity)
    {
      name: "Backdoor Service",
      path: PATHS.services.daemons.backdoor,
      priority: 10,
      enabledInBn8MinimalMode: true,
      condition: (ns) => {
        const state = loadState(ns);
        if (isModuleDisabled(state, ["backdoor", "singularity"])) return false;
        if (!hasSingularity(ns)) return false;

        const nodes = state?.allServers?.length
          ? state.allServers
          : getAllServers(ns);
        const playerHacking = ns.getHackingLevel();

        return nodes.some((node) => {
          if (
            ["home", "darkweb", "Darknet", "w0r1d_d43m0n"].includes(node) ||
            node.startsWith("hacknet-node")
          ) {
            return false;
          }
          if (!ns.serverExists(node)) return false;
          const srv = ns.getServer(node);
          return (
            srv.hasAdminRights &&
            !srv.backdoorInstalled &&
            !srv.purchasedByPlayer &&
            playerHacking >= (srv.requiredHackingSkill ?? 0)
          );
        });
      },
    },

    // 3. Finance Manager
    {
      name: "Finance Manager",
      path: PATHS.services.daemons.financeDispatcher,
      priority: (ns) => (ns.getResetInfo().currentNode === 8 ? 0 : 1),
      enabledInBn8MinimalMode: true,
      condition: (ns) => {
        const state = loadState(ns);
        return !isModuleDisabled(state, ["finance", "stock"]);
      },
    },

    // 4. Hash Manager
    {
      name: "Hash Manager",
      path: PATHS.services.managers.hash,
      condition: (ns) => {
        const state = loadState(ns);
        if (isModuleDisabled(state, "hacknet")) return false;
        try {
          return ns.hacknet.hashCapacity() > 0;
        } catch {
          return false;
        }
      },
    },

    // 4b. IPvGo Manager
    {
      name: "IPvGo Manager",
      path: PATHS.services.managers.ipvgo,
      priority: 200,
      condition: (ns) => {
        const state = loadState(ns);
        if (isModuleDisabled(state, ["ipvgo", "go"])) return false;
        try {
          return (
            typeof ns.go !== "undefined" &&
            typeof ns.go.getBoardState === "function"
          );
        } catch {
          return false;
        }
      },
    },

    // 5. Network Crawler & Darknet Subsystem
    {
      name: "Network Crawler",
      path: PATHS.services.daemons.crawler,
      requiredFiles: [
        PATHS.infrastructure.runtime.dnetState,
        PATHS.infrastructure.runtime.dnetMutationState,
        PATHS.infrastructure.runtime.dnetPerformance,
        PATHS.domain.tasks.dnetCrawlerPolicy,
      ],
      condition: (ns) => {
        const state = loadState(ns);
        if (isModuleDisabled(state, ["crawler", "darknet"])) return false;
        return ns.fileExists("DarkscapeNavigator.exe", "home");
      },
    },
    {
      name: "Darknet Subsystem",
      path: PATHS.services.managers.dnet,
      requiredFiles: [
        PATHS.infrastructure.runtime.dnetState,
        PATHS.infrastructure.runtime.dnetMutationState,
        PATHS.infrastructure.runtime.dnetPerformance,
      ],
      condition: (ns) => {
        const state = loadState(ns);
        if (isModuleDisabled(state, ["dnet", "darknet", "stock"])) return false;
        return ns.fileExists("DarkscapeNavigator.exe", "home");
      },
    },

    // 6. Singularity Dispatcher (im Manual Mode automatisch inaktiv)
    {
      name: "Singularity Dispatcher",
      path: PATHS.app.orchestration.dispatcher,
      priority: (ns) => (ns.getResetInfo().currentNode === 8 ? 2 : 0),
      enabledInBn8MinimalMode: true,
      condition: (ns) => {
        const state = loadState(ns);
        if (isManualMode(state)) return false;
        if (isModuleDisabled(state, ["dispatcher", "singularity"]))
          return false;
        const singularityAvailable = hasSingularity(ns);
        const violetGraftingPending =
          singularityAvailable &&
          ns.getResetInfo().currentNode === 8 &&
          hasGraftingUnlock(ns) &&
          hasBothFourSigmaLicenses(ns) &&
          ns.getPlayer().factions.includes("Daedalus") &&
          !ns.singularity
            .getOwnedAugmentations(true)
            .includes(BN8_VIOLET_CONGRUITY_AUGMENTATION);
        return (
          singularityAvailable &&
          shouldRunSingularityDispatcher(
            ns.getResetInfo().currentNode,
            state?.strategy,
            violetGraftingPending,
          )
        );
      },
    },

    // Roadmap UI
    {
      name: "Roadmap UI",
      path: PATHS.ui.roadmap,
      condition: (ns) => {
        const state = loadState(ns);
        return !isModuleDisabled(state, ["ui", "roadmap"]);
      },
    },

    // 7. Gang Manager & UI
    {
      name: "Gang Manager",
      path: PATHS.services.managers.gang,
      condition: (ns) => {
        const state = loadState(ns);
        if (isModuleDisabled(state, "gang")) return false;
        return hasGang(ns) && ns.gang.inGang();
      },
    },
    {
      name: "Gang UI",
      path: PATHS.ui.gang,
      condition: (ns) => {
        const state = loadState(ns);
        if (isModuleDisabled(state, ["gang", "ui"])) return false;
        return hasGang(ns) && ns.gang.inGang();
      },
    },

    // 8. Sleeve Manager & UI
    {
      name: "Sleeve Manager",
      path: PATHS.services.managers.sleeve,
      priority: 20,
      condition: (ns) => {
        const state = loadState(ns);
        if (isModuleDisabled(state, "sleeve")) return false;
        return (
          hasSleeve(ns) &&
          shouldRunSleeveManager(ns.getResetInfo().currentNode)
        );
      },
    },
    {
      name: "Sleeve UI",
      path: PATHS.ui.sleeve,
      condition: (ns) => {
        const state = loadState(ns);
        if (isModuleDisabled(state, ["sleeve", "ui"])) return false;
        return hasSleeve(ns);
      },
    },

    // 9. Corporation Manager & UI
    {
      name: "Corporation Manager",
      path: PATHS.services.managers.corporation,
      condition: (ns) => {
        const state = loadState(ns);
        if (isModuleDisabled(state, ["corporation", "corp"])) return false;
        return isCorporationViable(ns);
      },
    },
    {
      name: "Corporation UI",
      path: PATHS.ui.corporation,
      condition: (ns) => {
        const state = loadState(ns);
        if (isModuleDisabled(state, ["corporation", "corp", "ui"]))
          return false;
        return hasCorporation(ns) && ns.corporation.hasCorporation();
      },
    },

    // 10. Bladeburner Manager & Daemon
    {
      name: "Bladeburner Manager",
      path: PATHS.services.managers.bladeburner,
      condition: (ns) => {
        const state = loadState(ns);
        if (isModuleDisabled(state, "bladeburner")) return false;
        try {
          return (
            typeof ns.bladeburner !== "undefined" &&
            (ns.bladeburner.inBladeburner() ||
              ns.getPlayer().skills.strength >= 100)
          );
        } catch {
          return false;
        }
      },
    },

    // 10b. Stanek Manager & Charger
    {
      name: "Stanek Manager",
      path: PATHS.services.managers.stanek,
      condition: (ns) => {
        const state = loadState(ns);
        if (
          !shouldEnableStanekForBitNode(ns.getResetInfo().currentNode) ||
          isModuleDisabled(state, ["stanek", "church"])
        ) return false;
        try {
          return typeof ns.stanek !== "undefined";
        } catch {
          return false;
        }
      },
    },

    // 11. Batch Orchestrator
    {
      name: "Batch Orchestrator",
      path: PATHS.services.daemons.hackingOrchestrator,
      priority: 30,
      enabledInBn8MinimalMode: true,
      condition: (ns) => {
        const state = loadState(ns);
        return !isModuleDisabled(state, ["batcher", "hacking"]);
      },
    },

    // 12. Background Share Filler
    {
      name: "Share Filler",
      path: PATHS.services.daemons.fillShare,
      condition: (ns) => {
        const state = loadState(ns);
        return !isModuleDisabled(state, ["share", "filler"]);
      },
    },
  ];

  while (true) {
    const orderedDaemons = [...daemons].sort(
      (a, b) => getDaemonPriority(ns, a) - getDaemonPriority(ns, b),
    );
    reclaimRamForProtectedServices(ns, orderedDaemons, logger);

    for (const daemon of orderedDaemons) {
      if (!daemon.path) continue;

      const execPath = daemon.path.endsWith(".ts")
        ? daemon.path.replace(/\.ts$/, ".js")
        : daemon.path;

      if (!ns.fileExists(execPath, "home")) continue;

      const args = daemon.args ?? [];
      const isRunning = ns.isRunning(execPath, "home", ...args);

      // Falls die Bedinung/Sperre greift, aber das Skript bereits läuft -> automatisch beenden
      const daemonEnabled =
        shouldRunDaemonInBitNode(
          ns.getResetInfo().currentNode,
          daemon.enabledInBn8MinimalMode === true,
        ) && (!daemon.condition || daemon.condition(ns));
      if (!daemonEnabled) {
        if (daemon.name === "Network Crawler" && !darknetCrawlerCleanupComplete) {
          stopDarknetCrawlers(ns, logger);
          darknetCrawlerCleanupComplete = true;
        }
        if (isRunning) {
          logger.warn(
            `🛑 Modus/Deaktivierung erkannt: Beende Daemon ${daemon.name}...`,
          );
          ns.scriptKill(execPath, "home");
        }
        if (daemon.name === "Stanek Manager") {
          stopNetworkPayload(ns, PATHS.services.payloads.stanekCharge);
        } else if (daemon.name === "Share Filler") {
          stopNetworkPayload(ns, PATHS.services.payloads.share);
        }
        continue;
      }

      if (daemon.name === "Network Crawler") {
        darknetCrawlerCleanupComplete = false;
      }

      if (isRunning) continue;

      const missingFiles = (daemon.requiredFiles ?? []).filter(
        (file) => !ns.fileExists(file, "home"),
      );
      if (missingFiles.length > 0) {
        logger.warn(
          `Überspringe ${daemon.name}: fehlende Laufzeitdateien auf home (${missingFiles.join(", ")}). Bitte dist erneut synchronisieren.`,
        );
        continue;
      }

      const reqRam = ns.getScriptRam(execPath, "home");
      if (!Number.isFinite(reqRam) || reqRam <= 0) {
        logger.warn(
          `Überspringe ${daemon.name}: ungültiger Skript-RAM (${reqRam}); prüfe die Laufzeitimporte auf home und synchronisiere dist erneut.`,
        );
        continue;
      }

      const daemonPriority = getDaemonPriority(ns, daemon);
      const isCriticalDaemon = daemonPriority <= 1;
      let state = loadState(ns);
      let protectedRam = getFeasibleProtectedRam(ns, state, execPath);
      let freeRam = ns.getServerMaxRam("home") - ns.getServerUsedRam("home");

      if (isCriticalDaemon && freeRam < reqRam) {
        const lowerPriorityDaemons = orderedDaemons
          .filter(
            (candidate) =>
              getDaemonPriority(ns, candidate) > daemonPriority,
          )
          .reverse();
        for (const candidate of lowerPriorityDaemons) {
          const candidatePath = candidate.path.endsWith(".ts")
            ? candidate.path.replace(/\.ts$/, ".js")
            : candidate.path;
          if (!ns.isRunning(candidatePath, "home")) continue;

          ns.scriptKill(candidatePath, "home");
          logger.warn(
            `⏹️ Beende ${candidate.name}, um RAM für ${daemon.name} freizugeben.`,
            undefined,
            { context: { required: reqRam, free: freeRam } },
          );
          state = loadState(ns);
          protectedRam = getFeasibleProtectedRam(ns, state, execPath);
          freeRam = ns.getServerMaxRam("home") - ns.getServerUsedRam("home");
          if (freeRam >= reqRam) break;
        }
      }

      const availableRam = freeRam - (isCriticalDaemon ? 0 : protectedRam);
      if (availableRam >= reqRam) {
        const pid = ns.run(execPath, 1, ...args);
        if (pid > 0) {
          logger.success(
            `🚀 Daemon gestartet: ${daemon.name} [PID ${pid} | ${ns.format.ram(reqRam)}]`,
          );
        } else {
          logger.error(
            `❌ Fehlgeschlagen: ${daemon.name} konnte nicht gestartet werden.`,
          );
        }
      } else {
        logger.debug(
          `⏳ RAM-Engpass für ${daemon.name} (Benötigt: ${ns.format.ram(reqRam)} | Frei: ${ns.format.ram(Math.max(availableRam, 0))}; geschützt: ${ns.format.ram(protectedRam)})`,
        );
      }
    }

    await ns.sleep(10000);
  }
}

function reclaimRamForProtectedServices(
  ns: NS,
  daemons: DaemonConfig[],
  logger: LoggerClient,
): void {
  const maxRam = ns.getServerMaxRam("home");
  let state = loadState(ns);
  let protectedRam = getFeasibleProtectedRam(ns, state);

  if (protectedRam <= 0 || maxRam < protectedRam) return;

  let freeRam = maxRam - ns.getServerUsedRam("home");
  const lowerPriorityDaemons = [...daemons]
    .filter((daemon) => getDaemonPriority(ns, daemon) > 1)
    .sort(
      (a, b) => getDaemonPriority(ns, b) - getDaemonPriority(ns, a),
    );

  for (const daemon of lowerPriorityDaemons) {
    if (freeRam >= protectedRam) break;

    const execPath = daemon.path.endsWith(".ts")
      ? daemon.path.replace(/\.ts$/, ".js")
      : daemon.path;
    if (!ns.isRunning(execPath, "home")) continue;

    ns.scriptKill(execPath, "home");
    logger.warn(
      `⏹️ Beende ${daemon.name}, um RAM für Dispatcher, Task und Aktion freizugeben.`,
      undefined,
      { context: { required: protectedRam, free: freeRam } },
    );
    state = loadState(ns);
    protectedRam = getFeasibleProtectedRam(ns, state);
    freeRam = maxRam - ns.getServerUsedRam("home");
  }
}

function getFeasibleProtectedRam(
  ns: NS,
  state: any,
  excludedScript?: string,
): number {
  const maxRam = ns.getServerMaxRam("home");
  const includeSingularityAction = ns.getResetInfo().currentNode !== 8;
  const fullReserve = getProtectedRam(
    ns,
    state,
    excludedScript,
    includeSingularityAction,
  );
  return fullReserve <= maxRam
    ? fullReserve
    : getProtectedRam(ns, state, excludedScript, false);
}

function getProtectedRam(
  ns: NS,
  state: any,
  excludedScript?: string,
  includeSingularityAction = true,
): number {
  const isSingularityEnabled =
    !isManualMode(state) &&
    !isModuleDisabled(state, ["dispatcher", "singularity"]) &&
    shouldRunSingularityDispatcher(
      ns.getResetInfo().currentNode,
      state?.strategy,
    ) &&
    hasSingularity(ns);
  const isFinanceEnabled =
    !isModuleDisabled(state, ["finance", "stock"]);

  let reservedRam = 0;
  const reserveScript = (scriptPath: string): void => {
    if (
      scriptPath === excludedScript ||
      !ns.fileExists(scriptPath, "home") ||
      ns.isRunning(scriptPath, "home")
    )
      return;
    const ram = ns.getScriptRam(scriptPath, "home");
    if (Number.isFinite(ram) && ram > 0) reservedRam += ram;
  };

  if (!state) return 0;

  if (isSingularityEnabled) {
    reserveScript(PATHS.app.orchestration.dispatcher);

    const strategyToTask: Record<string, string | undefined> = {
      REP: PATHS.domain.tasks.faction,
      COMPANY: PATHS.domain.tasks.company,
      TRAIN: PATHS.domain.tasks.train,
      UNI: PATHS.domain.tasks.uni,
      CRIME: PATHS.domain.tasks.crime,
      KILLS: PATHS.domain.tasks.crime,
      KARMA: PATHS.domain.tasks.crime,
      DOMINION: PATHS.domain.tasks.uni,
    };
    let taskPath = strategyToTask[String(state.strategy)];
    if (state.strategy === "MONEY") {
      const isBatcherActive =
        state.batchStrategy === "SHOTGUN_HWGW" ||
        state.batchStrategy === "JIT_HWGW";
      taskPath =
        state.hasGang && isBatcherActive ? undefined : PATHS.domain.tasks.crime;
    }
    if (taskPath) reserveScript(taskPath);
  }

  if (isFinanceEnabled) {
    reserveScript(PATHS.services.daemons.financeDispatcher);
    reserveScript(PATHS.app.orchestration.financeCore);
  }

  if (
    shouldReserveStockEvaluatorRam(isFinanceEnabled, isStockViable(ns))
  ) {
    reserveScript(PATHS.domain.evaluators.purchase.stock);
  }

  if (
    isFinanceEnabled &&
    includeSingularityAction &&
    hasSingularity(ns) &&
    ns.fileExists(PATHS.app.actions.singularity, "home")
  ) {
    reservedRam += getMaximumSingularityActionRam(
      getSingularityRamMultiplier(ns),
    );
  }

  return reservedRam;
}

function stopNetworkPayload(ns: NS, scriptPath: string): void {
  const scriptName = scriptPath
    .replace(/\\/g, "/")
    .split("/")
    .pop()!
    .replace(/\.ts$/, ".js");
  for (const host of getAllRootedServersIncludingPurchased(ns)) {
    for (const process of ns.ps(host)) {
      if (process.filename.endsWith(scriptName)) ns.kill(process.pid);
    }
  }
}

function stopDarknetCrawlers(ns: NS, logger: LoggerClient): void {
  const crawlerName = PATHS.services.daemons.crawler
    .replace(/\\/g, "/")
    .split("/")
    .pop()!
    .replace(/\.ts$/, ".js");
  const hosts = new Set([
    "home",
    ...Object.keys(loadDnetHostObservations(ns)),
  ]);

  for (const host of hosts) {
    if (!ns.serverExists(host)) continue;

    for (const process of ns.ps(host)) {
      const processName = process.filename
        .replace(/\\/g, "/")
        .split("/")
        .pop();
      if (processName !== crawlerName) continue;

      if (ns.scriptKill(process.filename, host)) {
        logger.warn(`🛑 Beende Darknet-Crawler auf ${host}.`);
      }
    }
  }
}
