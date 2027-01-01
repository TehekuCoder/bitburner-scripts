import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import {
  loadDnetCooldowns,
  loadDnetHostObservations,
  loadDnetMutationEpoch,
  loadDnetPasswords,
  recordDnetHostObservation,
  recordDnetSuccessfulLogin,
} from "../../infrastructure/runtime/dnet-state.js";
import {
  COOLDOWN_FILE,
  COOLDOWN_MS,
  DNET_MASTER_PORT,
  MASTER_DB_FILE,
} from "/shared/constants/darknet.js";
import { DNET_CRAWLER_FILES } from "/shared/constants/payloads.js";
import { PATHS } from "/infrastructure/runtime/paths.js";
import type { DnetHostObservation } from "../../shared/types/network.js";
import {
  getCurrentLabyrinthTarget,
  getDnetCrawlerIdleDelayMs,
} from "../../domain/tasks/dnet-crawler-policy.js";
import {
  getDnetModelSolverWorkerPath,
  isDnetAutoSolverAllowed,
  isDnetModelSolverSkipped,
} from "../../domain/tasks/dnet-solver-worker-policy.js";
import { instrumentDnetApi } from "/infrastructure/runtime/dnet-performance.js";

const SLOW_CYCLE_THRESHOLD_MS = 500;
const SLOW_CYCLE_WARN_COOLDOWN_MS = 60_000;
const HEARTBEAT_INTERVAL_MS = 60_000;
const DEPLOYMENT_RETRY_INTERVAL_MS = 60_000;
const SOLVER_START_RETRY_INTERVAL_MS = 60_000;
const DNET_CHARISMA_FARM_HOST = "darkweb";

interface AutoSolverAttempt {
  mutationEpoch: number;
  startedAt: number;
}

function saveHostObservation(
  ns: NS,
  hostname: string,
  details: ReturnType<NS["dnet"]["getServerDetails"]>,
  now: number,
  mutationEpoch: number,
): void {
  const observation: DnetHostObservation = {
    hostname,
    depth: details.depth,
    requiredCharismaSkill: details.requiredCharismaSkill,
    hasSession: details.hasSession,
    isOnline: details.isOnline !== false,
    isStationary: details.isStationary,
    modelId: details.modelId,
    passwordFormat: details.passwordFormat,
    passwordLength: details.passwordLength,
    difficulty: details.difficulty,
    blockedRam: details.blockedRam,
    isConnectedToCurrentServer: details.isConnectedToCurrentServer,
    observedAt: now,
    observedMutationEpoch: mutationEpoch,
    lastSuccessfulLoginAt: 0,
  };
  recordDnetHostObservation(ns, observation);
}

function connectToKnownSession(
  ns: NS,
  hostname: string,
  details: ReturnType<NS["dnet"]["getServerDetails"]>,
  passwords: Record<string, string>,
  logger: LoggerClient,
): boolean {
  if (details.hasSession) return true;

  const password = passwords[hostname];
  if (typeof password !== "string") return false;

  try {
    const result = ns.dnet.connectToSession(hostname, password);
    if (!result.success) return false;
    recordDnetSuccessfulLogin(ns, hostname, password);
    return true;
  } catch (error: unknown) {
    logger.forTarget(hostname).warn(
      `Gespeicherte DNet-Session konnte nicht wiederhergestellt werden: ${String(error)}`,
    );
    return false;
  }
}

function logSolverSkipOnce(
  logger: LoggerClient,
  notices: Map<string, string>,
  hostname: string,
  key: string,
  message: string,
): void {
  if (notices.get(hostname) === key) return;
  notices.set(hostname, key);
  logger.forTarget(hostname).info(message);
}

function startSolver(
  ns: NS,
  hostname: string,
  details: ReturnType<NS["dnet"]["getServerDetails"]>,
  mutationEpoch: number,
  cooldowns: Map<string, number>,
  attempts: Map<string, AutoSolverAttempt>,
  startFailures: Map<string, number>,
  skipNotices: Map<string, string>,
  logger: LoggerClient,
): boolean {
  const now = Date.now();
  if (
    details.isOnline === false ||
    !details.isConnectedToCurrentServer ||
    details.hasSession ||
    !isDnetAutoSolverAllowed(details.modelId)
  ) return false;

  const cooldownAt = cooldowns.get(hostname) ?? -Infinity;
  if (now - cooldownAt < COOLDOWN_MS) {
    const secondsRemaining = Math.ceil(
      (cooldownAt + COOLDOWN_MS - now) / 1000,
    );
    logSolverSkipOnce(
      logger,
      skipNotices,
      hostname,
      `cooldown:${cooldownAt}`,
      `Solver für ${details.modelId} wartet noch ${secondsRemaining}s auf Ablauf des Cooldowns.`,
    );
    return false;
  }

  const previousAttempt = attempts.get(hostname);
  const retryAfterExpiredCooldown =
    previousAttempt !== undefined &&
    previousAttempt.mutationEpoch === mutationEpoch &&
    cooldownAt > previousAttempt.startedAt &&
    now - cooldownAt >= COOLDOWN_MS;
  if (
    previousAttempt?.mutationEpoch === mutationEpoch &&
    !retryAfterExpiredCooldown
  ) {
    logSolverSkipOnce(
      logger,
      skipNotices,
      hostname,
      `attempt:${mutationEpoch}:${previousAttempt.startedAt}`,
      `Solver für ${details.modelId} wurde in dieser Mutation bereits gestartet; warte auf Mutation oder Cooldown.`,
    );
    return false;
  }

  const currentHost = ns.getHostname();
  const lastStartFailureAt = startFailures.get(currentHost) ?? -Infinity;
  if (now - lastStartFailureAt < SOLVER_START_RETRY_INTERVAL_MS) {
    const secondsRemaining = Math.ceil(
      (lastStartFailureAt + SOLVER_START_RETRY_INTERVAL_MS - now) / 1000,
    );
    logSolverSkipOnce(
      logger,
      skipNotices,
      hostname,
      `start-failure:${currentHost}:${lastStartFailureAt}`,
      `Solver für ${details.modelId} wartet wegen eines Startfehlers auf ${currentHost} noch ${secondsRemaining}s.`,
    );
    return false;
  }

  const solverPath = PATHS.domain.tasks.dnetSolver;
  if (ns.isRunning(solverPath, currentHost)) return false;
  if (!ns.fileExists(solverPath, currentHost)) {
    logger.forTarget(hostname).error(
      `DNet-Solver fehlt auf ${currentHost}; ${details.modelId} wird nicht gestartet.`,
    );
    return false;
  }

  const pid = ns.run(solverPath, 1, hostname);
  if (pid === 0) {
    const requiredRam = ns.getScriptRam(solverPath, currentHost);
    const freeRam = Math.max(
      0,
      ns.getServerMaxRam(currentHost) - ns.getServerUsedRam(currentHost),
    );
    startFailures.set(currentHost, now);
    logger.forTarget(hostname).warn(
      `DNet-Solver konnte auf ${currentHost} nicht gestartet werden ` +
        `(benötigt ${requiredRam.toFixed(2)} GB, frei ${freeRam.toFixed(2)} GB).`,
    );
    return false;
  }

  startFailures.delete(currentHost);
  attempts.set(hostname, { mutationEpoch, startedAt: now });
  logger.forTarget(hostname).info(
    `Solver für Modell ${details.modelId} gestartet auf ${currentHost} (PID ${pid}).`,
  );
  return true;
}

function getDeploymentFiles(ns: NS): string[] {
  const files: string[] = [...DNET_CRAWLER_FILES];
  for (const dataFile of [MASTER_DB_FILE, COOLDOWN_FILE]) {
    if (ns.fileExists(dataFile, "home")) files.push(dataFile);
  }
  return [...new Set(files)];
}

function deployCrawler(
  ns: NS,
  hostname: string,
  now: number,
  lastDeploymentAttemptAt: Map<string, number>,
  logger: LoggerClient,
): boolean {
  const currentHost = ns.getHostname();
  const crawlerPath = PATHS.services.daemons.crawler;
  if (
    hostname === "home" ||
    hostname === currentHost ||
    ns.isRunning(crawlerPath, hostname)
  ) return false;

  if (
    now - (lastDeploymentAttemptAt.get(hostname) ?? -Infinity) <
    DEPLOYMENT_RETRY_INTERVAL_MS
  ) return false;
  lastDeploymentAttemptAt.set(hostname, now);

  const files = getDeploymentFiles(ns);
  const missingFiles = files.filter((file) => !ns.fileExists(file, hostname));
  if (missingFiles.length > 0) {
    const missingAtHome = missingFiles.filter(
      (file) => !ns.fileExists(file, "home"),
    );
    if (missingAtHome.length > 0) {
      logger.forTarget(hostname).error(
        `Crawler-Abhängigkeiten fehlen auf home: ${missingAtHome.join(", ")}`,
      );
      return false;
    }

    const copied = ns.scp(missingFiles, hostname, "home");
    const stillMissing = missingFiles.filter(
      (file) => !ns.fileExists(file, hostname),
    );
    if (!copied || stillMissing.length > 0) {
      logger.forTarget(hostname).warn(
        `Crawler-Dateien konnten nicht bereitgestellt werden: ${stillMissing.join(", ") || missingFiles.join(", ")}`,
      );
      return false;
    }
  }

  if (ns.isRunning(crawlerPath, hostname)) return false;
  const pid = ns.exec(crawlerPath, hostname, 1);
  if (pid === 0) {
    logger.forTarget(hostname).warn(
      `Crawler konnte auf ${hostname} nicht gestartet werden (RAM oder Session fehlt).`,
    );
    return false;
  }

  logger.forTarget(hostname).info(
    `Crawler auf ${hostname} gestartet (PID ${pid}).`,
  );
  return true;
}

export async function main(ns: NS): Promise<void> {
  ns = instrumentDnetApi(ns);
  const currentHost = ns.getHostname();
  ns.disableLog("ALL");

  const logger = new LoggerClient(ns, `CRAWLER-${currentHost}`, undefined, "INFO");
  let lastHeartbeat = 0;
  let lastSlowCycleWarningAt = 0;
  let lastObservedMutationEpoch = -1;
  let idleCycles = 0;
  let lastKnownConnections: string[] = [];
  const autoSolverAttempts = new Map<string, AutoSolverAttempt>();
  const solverStartFailures = new Map<string, number>();
  const lastDeploymentAttemptAt = new Map<string, number>();
  const solverSkipNotices = new Map<string, string>();
  let lastReportedDeepestHost = "";
  let lastReportedLabyrinthStatus = "";
  let lastObservedLabyrinthNeighbor = "";
  let lastPhishStartAttemptAt = 0;

  while (true) {
    const cycleStart = performance.now();
    let nearbyCount = 0;
    let observedCount = 0;
    let crawlerStarts = 0;
    let solverStarts = 0;
    let topologyChanged = false;
    let mutationChanged = false;
    let cycleFailed = false;

    try {
      const now = Date.now();
      if (now - lastHeartbeat >= HEARTBEAT_INTERVAL_MS) {
        logger.info(`Darknet-Crawler aktiv auf ${currentHost}`, undefined, {
          tags: ["darknet", "heartbeat", "crawler"],
        });
        lastHeartbeat = now;
      }

      if (!ns.dnet || typeof ns.dnet.probe !== "function") {
        await ns.sleep(10_000);
        continue;
      }

      const nearbyServers: string[] = ns.dnet.probe() || [];
      nearbyCount = nearbyServers.length;
      const sortedConnections = [...nearbyServers].sort();
      topologyChanged =
        sortedConnections.length !== lastKnownConnections.length ||
        sortedConnections.some(
          (hostname, index) => hostname !== lastKnownConnections[index],
        );
      lastKnownConnections = sortedConnections;

      const mutationEpoch = loadDnetMutationEpoch(ns);
      mutationChanged = mutationEpoch !== lastObservedMutationEpoch;
      lastObservedMutationEpoch = mutationEpoch;
      if (mutationChanged) autoSolverAttempts.clear();

      const passwords = loadDnetPasswords(ns);
      const cooldowns = loadDnetCooldowns(ns);
      const neighbors: Array<{
        hostname: string;
        details: ReturnType<NS["dnet"]["getServerDetails"]>;
      }> = [];

      for (const hostname of nearbyServers) {
        if (hostname === "home" || !ns.serverExists(hostname)) continue;
        try {
          const details = ns.dnet.getServerDetails(hostname);
          saveHostObservation(ns, hostname, details, now, mutationEpoch);
          neighbors.push({ hostname, details });
          observedCount++;
        } catch (error: unknown) {
          logger.forTarget(hostname).warn(
            `Beobachtung fehlgeschlagen: ${String(error)}`,
          );
        }
      }

      neighbors.sort(
        (a, b) =>
          b.details.depth - a.details.depth ||
          a.hostname.localeCompare(b.hostname),
      );

      const hostObservations = loadDnetHostObservations(ns);
      const currentEpochObservations = Object.values(hostObservations)
        .filter(
          (observation) =>
            observation.isOnline &&
            observation.observedMutationEpoch === mutationEpoch,
        )
        .sort(
          (a, b) =>
            b.depth - a.depth ||
            a.hostname.localeCompare(b.hostname),
        );
      const deepestObservedHost = currentEpochObservations[0];
      if (currentHost === "home" && deepestObservedHost) {
        const status =
          `${mutationEpoch}:${deepestObservedHost.hostname}:${deepestObservedHost.depth}`;
        if (status !== lastReportedDeepestHost) {
          logger.info(
            `DNet-Tiefe: tiefster aktuell beobachteter Server ist ${deepestObservedHost.hostname} ` +
              `(Tiefe ${deepestObservedHost.depth}, Mutation ${mutationEpoch}).`,
          );
          lastReportedDeepestHost = status;
        }
      }

      const labyrinthTarget = getCurrentLabyrinthTarget(
        hostObservations,
        mutationEpoch,
      );
      const currentCharisma = ns.getPlayer().skills.charisma;
      const labyrinthNeighbor = neighbors.find(({ details }) =>
        details.modelId.toLowerCase().includes("labyrinth"),
      );
      let crawlerStartedThisCycle = false;
      let solverStartedThisCycle = false;

      if (labyrinthTarget) {
        const charismaReady =
          currentCharisma >= labyrinthTarget.requiredCharismaSkill;
        const status =
          `${mutationEpoch}:${labyrinthTarget.hostname}:` +
          `${labyrinthTarget.depth}:${labyrinthTarget.requiredCharismaSkill}:` +
          `${charismaReady}`;
        if (currentHost === "home" && status !== lastReportedLabyrinthStatus) {
          logger.info(
            `Labyrinth bei ${labyrinthTarget.hostname} auf Tiefe ${labyrinthTarget.depth}; ` +
              `Charisma ${currentCharisma.toFixed(1)}/${labyrinthTarget.requiredCharismaSkill}.` +
              (charismaReady
                ? " Labyrinth kann betreten werden."
                : " DNet-Phishing farmt bis zum Zielwert."),
          );
          lastReportedLabyrinthStatus = status;
        }

        if (labyrinthNeighbor && currentHost !== "home") {
          const adjacentStatus =
            `${mutationEpoch}:${labyrinthNeighbor.hostname}:` +
            `${labyrinthNeighbor.details.requiredCharismaSkill}`;
          if (adjacentStatus !== lastObservedLabyrinthNeighbor) {
            logger.info(
              `Labyrinth ${labyrinthNeighbor.hostname} ist direkt mit ${currentHost} verbunden; ` +
                `benötigtes Charisma ${labyrinthNeighbor.details.requiredCharismaSkill}.`,
            );
            lastObservedLabyrinthNeighbor = adjacentStatus;
          }
        } else {
          lastObservedLabyrinthNeighbor = "";
        }

        if (currentHost === DNET_CHARISMA_FARM_HOST && !charismaReady) {
          const phishPath = PATHS.domain.tasks.phish;
          if (!ns.isRunning(phishPath, currentHost)) {
            if (!ns.fileExists(phishPath, currentHost)) {
              logSolverSkipOnce(
                logger,
                solverSkipNotices,
                currentHost,
                "phish-script-missing",
                `DNet-Phishing-Skript fehlt auf ${currentHost}; Charisma-Farming startet nicht.`,
              );
            } else if (
              Date.now() - lastPhishStartAttemptAt >=
              SOLVER_START_RETRY_INTERVAL_MS
            ) {
              lastPhishStartAttemptAt = Date.now();
              const pid = ns.run(
                phishPath,
                1,
                labyrinthTarget.requiredCharismaSkill,
              );
              if (pid === 0) {
                const requiredRam = ns.getScriptRam(phishPath, currentHost);
                const freeRam = Math.max(
                  0,
                  ns.getServerMaxRam(currentHost) -
                    ns.getServerUsedRam(currentHost),
                );
                logger.warn(
                  `DNet-Phishing konnte auf ${currentHost} nicht starten ` +
                    `(benötigt ${requiredRam.toFixed(2)} GB, frei ${freeRam.toFixed(2)} GB).`,
                );
              } else {
                logger.info(
                  `DNet-Charisma-Farming auf ${currentHost} gestartet; Ziel ${labyrinthTarget.requiredCharismaSkill} (PID ${pid}).`,
                );
              }
            }
          }
        }

        if (currentHost === "home") {
          const farmHost = neighbors.find(
            ({ hostname }) => hostname === DNET_CHARISMA_FARM_HOST,
          );
          if (
            farmHost &&
            farmHost.details.isOnline !== false &&
            farmHost.details.isConnectedToCurrentServer &&
            !ns.isRunning(
              PATHS.services.daemons.crawler,
              DNET_CHARISMA_FARM_HOST,
            )
          ) {
            const sessionReady = connectToKnownSession(
              ns,
              farmHost.hostname,
              farmHost.details,
              passwords,
              logger,
            );
            if (sessionReady) {
              crawlerStartedThisCycle = deployCrawler(
                ns,
                farmHost.hostname,
                now,
                lastDeploymentAttemptAt,
                logger,
              );
              if (crawlerStartedThisCycle) crawlerStarts++;
            }
          }
        }

        const isNeededObserver =
          currentHost === "home" ||
          currentHost === DNET_CHARISMA_FARM_HOST ||
          labyrinthNeighbor !== undefined;
        if (!isNeededObserver) {
          logger.info(
            `Crawler auf ${currentHost} beendet: Labyrinth ${labyrinthTarget.hostname} wurde gefunden; ` +
              "dieser Host wird für die nächste Phase nicht mehr benötigt.",
          );
          return;
        }
      } else {
        for (const { hostname, details } of neighbors) {
          if (
            details.isOnline === false ||
            !details.isConnectedToCurrentServer
          ) {
            continue;
          }

          const sessionReady = connectToKnownSession(
            ns,
            hostname,
            details,
            passwords,
            logger,
          );
          if (!sessionReady) {
            if (!isDnetAutoSolverAllowed(details.modelId)) {
              const reason = isDnetModelSolverSkipped(details.modelId)
                ? "Der Solver verwendet Heartbleed."
                : getDnetModelSolverWorkerPath(details.modelId) === null
                  ? "Kein Solver-Worker ist registriert."
                  : "Die Modell-ID ist nicht für den automatischen Start freigegeben.";
              logSolverSkipOnce(
                logger,
                solverSkipNotices,
                hostname,
                `policy:${details.modelId}:${reason}`,
                `Automatischer Solver für ${details.modelId} übersprungen: ${reason}`,
              );
            } else if (!solverStartedThisCycle) {
              solverStartedThisCycle = startSolver(
                ns,
                hostname,
                details,
                mutationEpoch,
                cooldowns,
                autoSolverAttempts,
                solverStartFailures,
                solverSkipNotices,
                logger,
              );
              if (solverStartedThisCycle) solverStarts++;
            }
            continue;
          }

          if (!crawlerStartedThisCycle) {
            crawlerStartedThisCycle = deployCrawler(
              ns,
              hostname,
              now,
              lastDeploymentAttemptAt,
              logger,
            );
            if (crawlerStartedThisCycle) crawlerStarts++;
          }
        }
      }
    } catch (error: unknown) {
      cycleFailed = true;
      logger.error(
        `Fehler im Darknet-Crawler auf ${currentHost}: ${String(error)}`,
      );
    }

    const cycleDurationMs = performance.now() - cycleStart;
    const warningNow = Date.now();
    const madeProgress =
      topologyChanged || mutationChanged || crawlerStarts > 0 || solverStarts > 0;
    idleCycles =
      cycleFailed || madeProgress ? 0 : Math.min(idleCycles + 1, 3);
    const nextSleepMs = getDnetCrawlerIdleDelayMs(idleCycles);

    if (
      cycleDurationMs >= SLOW_CYCLE_THRESHOLD_MS &&
      warningNow - lastSlowCycleWarningAt >= SLOW_CYCLE_WARN_COOLDOWN_MS
    ) {
      lastSlowCycleWarningAt = warningNow;
      logger.warn(
        `Langsamer Darknet-Zyklus auf ${currentHost}: ${cycleDurationMs.toFixed(1)}ms; ` +
          `${nearbyCount} Nachbarn, ${observedCount} Server erfasst, ` +
          `${crawlerStarts} Crawler und ${solverStarts} Solver gestartet; ` +
          `nächster Lauf in ${nextSleepMs}ms.`,
        undefined,
        {
          context: {
            durationMs: Math.round(cycleDurationMs),
            nearbyCount,
            observedCount,
            crawlerStarts,
            solverStarts,
            nextSleepMs,
          },
        },
      );
    }

    await ns.sleep(nextSleepMs);
  }
}
