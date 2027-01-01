import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import {
  loadDnetCooldowns,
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
import { getDnetCrawlerIdleDelayMs } from "../../domain/tasks/dnet-crawler-policy.js";
import {
  isDnetAutoSolverAllowed,
  isDnetModelSolverSkipped,
} from "../../domain/tasks/dnet-solver-worker-policy.js";
import { instrumentDnetApi } from "/infrastructure/runtime/dnet-performance.js";

const SLOW_CYCLE_THRESHOLD_MS = 500;
const SLOW_CYCLE_WARN_COOLDOWN_MS = 60_000;
const HEARTBEAT_INTERVAL_MS = 60_000;
const DEPLOYMENT_RETRY_INTERVAL_MS = 60_000;
const HOME_RELAY_RETRY_INTERVAL_MS = 60_000;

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

function startHomeRelayConsumer(ns: NS, logger: LoggerClient): boolean {
  const consumerPath = PATHS.services.daemons.dnetRelayConsumer;
  if (ns.isRunning(consumerPath, "home")) return true;

  const pid = ns.run(consumerPath, 1);
  if (pid === 0) {
    logger.error("DNet-Relay-Consumer konnte auf home nicht gestartet werden.");
    return false;
  }
  logger.info(`DNet-Relay-Consumer auf home gestartet (PID ${pid}).`);
  return true;
}

function startLocalRelay(ns: NS, logger: LoggerClient): boolean {
  const currentHost = ns.getHostname();
  if (currentHost === "home") return true;

  const relayPath = PATHS.services.daemons.dnetRelay;
  if (ns.isRunning(relayPath, currentHost)) return true;

  const pid = ns.run(relayPath, 1);
  if (pid === 0) {
    logger.error(`DNet-Relay konnte auf '${currentHost}' nicht gestartet werden.`);
    return false;
  }
  logger.info(`DNet-Relay auf '${currentHost}' gestartet (PID ${pid}).`);
  return true;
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

function startSolver(
  ns: NS,
  hostname: string,
  details: ReturnType<NS["dnet"]["getServerDetails"]>,
  mutationEpoch: number,
  cooldowns: Map<string, number>,
  attempts: Map<string, AutoSolverAttempt>,
  logger: LoggerClient,
): boolean {
  const now = Date.now();
  if (
    details.isOnline === false ||
    !details.isConnectedToCurrentServer ||
    details.hasSession ||
    !isDnetAutoSolverAllowed(details.modelId)
  ) return false;

  if (now - (cooldowns.get(hostname) ?? -Infinity) < COOLDOWN_MS) return false;

  const previousAttempt = attempts.get(hostname);
  const cooldownAt = cooldowns.get(hostname) ?? -Infinity;
  const retryAfterExpiredCooldown =
    previousAttempt !== undefined &&
    previousAttempt.mutationEpoch === mutationEpoch &&
    cooldownAt > previousAttempt.startedAt &&
    now - cooldownAt >= COOLDOWN_MS;
  if (
    previousAttempt?.mutationEpoch === mutationEpoch &&
    !retryAfterExpiredCooldown
  ) return false;

  const currentHost = ns.getHostname();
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
    logger.forTarget(hostname).warn(
      "DNet-Solver konnte nicht gestartet werden (RAM oder Skript nicht verfügbar).",
    );
    return false;
  }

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
  let homeRelayReady = currentHost !== "home";
  let lastHomeRelayStartAttemptAt = 0;
  let localRelayReady = currentHost === "home";
  let lastLocalRelayStartAttemptAt = 0;
  let lastHeartbeat = 0;
  let lastSlowCycleWarningAt = 0;
  let lastObservedMutationEpoch = -1;
  let idleCycles = 0;
  let lastKnownConnections: string[] = [];
  const autoSolverAttempts = new Map<string, AutoSolverAttempt>();
  const lastDeploymentAttemptAt = new Map<string, number>();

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
      if (currentHost === "home") {
        if (!homeRelayReady) {
          homeRelayReady = startHomeRelayConsumer(ns, logger);
          lastHomeRelayStartAttemptAt = now;
        } else if (
          !ns.isRunning(PATHS.services.daemons.dnetRelayConsumer, "home") &&
          now - lastHomeRelayStartAttemptAt >= HOME_RELAY_RETRY_INTERVAL_MS
        ) {
          homeRelayReady = startHomeRelayConsumer(ns, logger);
          lastHomeRelayStartAttemptAt = now;
        }
      } else if (
        !localRelayReady ||
        !ns.isRunning(PATHS.services.daemons.dnetRelay, currentHost)
      ) {
        if (now - lastLocalRelayStartAttemptAt >= HOME_RELAY_RETRY_INTERVAL_MS) {
          localRelayReady = startLocalRelay(ns, logger);
          lastLocalRelayStartAttemptAt = now;
        }
      }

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

      let crawlerStartedThisCycle = false;
      let solverStartedThisCycle = false;
      for (const { hostname, details } of neighbors) {
        if (details.isOnline === false || !details.isConnectedToCurrentServer) {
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
          if (!solverStartedThisCycle) {
            solverStartedThisCycle = startSolver(
              ns,
              hostname,
              details,
              mutationEpoch,
              cooldowns,
              autoSolverAttempts,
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
            homeRelayReady,
            localRelayReady,
          },
        },
      );
    }

    await ns.sleep(nextSleepMs);
  }
}
