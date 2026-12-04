import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { ensureScriptsOnServer } from "../../domain/hacking/provision.js";
import {
  loadDnetMutationEpoch,
  loadDnetCooldowns,
  recordDnetHostObservation,
} from "../../infrastructure/runtime/dnet-state.js";
import { COOLDOWN_MS } from "/shared/constants/darknet.js";
import { DNET_SOLVER_FILES } from "/shared/constants/payloads.js";
import { PATHS } from "/infrastructure/runtime/paths.js";
import type { DnetHostObservation } from "../../shared/types/network.js";
import { getDnetCrawlerIdleDelayMs } from "../../domain/tasks/dnet-crawler-policy.js";
import { isDnetAutoSolverAllowed } from "../../domain/tasks/dnet-solver-worker-policy.js";
import { instrumentDnetApi } from "/infrastructure/runtime/dnet-performance.js";

const SLOW_CYCLE_THRESHOLD_MS = 500;
const SLOW_CYCLE_WARN_COOLDOWN_MS = 60_000;
const DNET_SOLVER_HOST = "darkweb";
const PROVISION_RETRY_INTERVAL_MS = 60_000;

interface AutoSolverAttempt {
  mutationEpoch: number;
  startedAt: number;
}

async function provisionDnetSolverHost(
  ns: NS,
  logger: LoggerClient,
): Promise<boolean> {
  if (!ns.serverExists(DNET_SOLVER_HOST)) {
    logger.error(`DNet-Solver-Zielserver '${DNET_SOLVER_HOST}' existiert nicht.`);
    return false;
  }

  try {
    const ready = await ensureScriptsOnServer(
      ns,
      DNET_SOLVER_HOST,
      DNET_SOLVER_FILES,
    );
    if (!ready) {
      logger.error(
        `DNet-Solver-Dateien konnten nicht auf '${DNET_SOLVER_HOST}' bereitgestellt werden.`,
      );
      return false;
    }

    logger.info(
      `DNet-Solver-Dateien sind auf '${DNET_SOLVER_HOST}' bereitgestellt.`,
    );
    return true;
  } catch (error: unknown) {
    logger.error(
      `DNet-Solver-Bereitstellung auf '${DNET_SOLVER_HOST}' fehlgeschlagen: ${String(error)}`,
    );
    return false;
  }
}

function startDnetRelay(ns: NS, logger: LoggerClient): boolean {
  const relayPath = PATHS.services.daemons.dnetRelay;
  if (ns.isRunning(relayPath, DNET_SOLVER_HOST)) return true;

  const pid = ns.exec(relayPath, DNET_SOLVER_HOST, 1);
  if (pid === 0) {
    logger.error(`DNet-Relay konnte auf '${DNET_SOLVER_HOST}' nicht starten.`);
    return false;
  }

  logger.info(`DNet-Relay auf '${DNET_SOLVER_HOST}' gestartet (PID ${pid}).`);
  return true;
}

function startDnetRelayConsumer(ns: NS, logger: LoggerClient): boolean {
  const consumerPath = PATHS.services.daemons.dnetRelayConsumer;
  if (ns.isRunning(consumerPath, "home")) return true;

  const pid = ns.run(consumerPath, 1);
  if (pid === 0) {
    logger.error("DNet-Relay-Consumer konnte auf home nicht starten.");
    return false;
  }

  logger.info(`DNet-Relay-Consumer auf home gestartet (PID ${pid}).`);
  return true;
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

export async function main(ns: NS): Promise<void> {
  ns = instrumentDnetApi(ns);
  const currentHost = ns.getHostname();
  ns.disableLog("ALL");

  const logger = new LoggerClient(
    ns,
    `CRAWLER-${currentHost}`,
    undefined,
    "INFO",
  );
  let lastKnownConnections: string[] = [];
  let lastHeartbeat = 0;
  let lastSlowCycleWarningAt = 0;
  let lastObservedMutationEpoch = -1;
  let idleCycles = 0;
  const autoSolverAttempts = new Map<string, AutoSolverAttempt>();
  const HEARTBEAT_INTERVAL_MS = 60_000;
  let homeRelayReady = startDnetRelayConsumer(ns, logger);
  let lastHomeRelayStartAttemptAt = Date.now();
  let solverHostReady = await provisionDnetSolverHost(ns, logger);
  let lastProvisionAttemptAt = Date.now();
  let lastRelayStartAttemptAt = 0;
  let relayReady = false;
  if (solverHostReady) {
    relayReady = startDnetRelay(ns, logger);
    lastRelayStartAttemptAt = Date.now();
  }

  while (true) {
    const cycleStart = performance.now();
    let nearbyCount = 0;
    let observedCount = 0;
    let topologyChanged = false;
    let mutationChanged = false;
    let cycleFailed = false;

    try {
      const now = Date.now();
      if (
        !homeRelayReady &&
        now - lastHomeRelayStartAttemptAt >= PROVISION_RETRY_INTERVAL_MS
      ) {
        lastHomeRelayStartAttemptAt = now;
        homeRelayReady = startDnetRelayConsumer(ns, logger);
      }
      if (
        !solverHostReady &&
        now - lastProvisionAttemptAt >= PROVISION_RETRY_INTERVAL_MS
      ) {
        lastProvisionAttemptAt = now;
        solverHostReady = await provisionDnetSolverHost(ns, logger);
      }
      if (solverHostReady) {
        relayReady = ns.isRunning(
          PATHS.services.daemons.dnetRelay,
          DNET_SOLVER_HOST,
        );
        if (
          !relayReady &&
          now - lastRelayStartAttemptAt >= PROVISION_RETRY_INTERVAL_MS
        ) {
          lastRelayStartAttemptAt = now;
          relayReady = startDnetRelay(ns, logger);
        }
      }

      if (now - lastHeartbeat > HEARTBEAT_INTERVAL_MS) {
        logger.info(`Darknet-Beobachter aktiv auf ${currentHost}`, undefined, {
          tags: ["darknet", "heartbeat", "observer"],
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
      let cooldowns: Map<string, number> | undefined;

      for (const hostname of nearbyServers) {
        if (hostname === "home" || !ns.serverExists(hostname)) continue;

        try {
          const details = ns.dnet.getServerDetails(hostname);
          saveHostObservation(ns, hostname, details, now, mutationEpoch);
          observedCount++;

          if (
            isDnetAutoSolverAllowed(details.modelId) &&
            details.isOnline !== false &&
            !details.hasSession &&
            details.isConnectedToCurrentServer
          ) {
            cooldowns ??= loadDnetCooldowns(ns);
            const cooldownAt = cooldowns.get(hostname) ?? -Infinity;
            const inCooldown = now - cooldownAt < COOLDOWN_MS;
            const previousAttempt = autoSolverAttempts.get(hostname);
            const retryAfterExpiredCooldown =
              previousAttempt !== undefined &&
              previousAttempt.mutationEpoch === mutationEpoch &&
              cooldownAt > previousAttempt.startedAt &&
              now - cooldownAt >= COOLDOWN_MS;
            const alreadyAttemptedThisEpoch =
              previousAttempt?.mutationEpoch === mutationEpoch &&
              !retryAfterExpiredCooldown;

            if (
              solverHostReady &&
              relayReady &&
              homeRelayReady &&
              !inCooldown &&
              !alreadyAttemptedThisEpoch &&
              !ns.isRunning(
                PATHS.domain.tasks.dnetSolver,
                DNET_SOLVER_HOST,
              )
            ) {
              const solverPath = PATHS.domain.tasks.dnetSolver;
              if (!ns.fileExists(solverPath, DNET_SOLVER_HOST)) {
                logger.forTarget(hostname).error(
                  `DNet-Solver fehlt auf ${DNET_SOLVER_HOST}; ZeroLogon wird nicht gestartet.`,
                );
              } else {
                const solverPid = ns.exec(
                  solverPath,
                  DNET_SOLVER_HOST,
                  1,
                  hostname,
                );
                if (solverPid === 0) {
                  logger.forTarget(hostname).warn(
                    "ZeroLogon-Solver konnte nicht gestartet werden (RAM oder Skript nicht verfügbar).",
                  );
                } else {
                  autoSolverAttempts.set(hostname, {
                    mutationEpoch,
                    startedAt: now,
                  });
                  logger.forTarget(hostname).info(
                    `ZeroLogon-Solver gestartet (PID ${solverPid}).`,
                  );
                }
              }
            }
          }
        } catch (error) {
          logger.forTarget(hostname).warn(
            `Beobachtung fehlgeschlagen: ${String(error)}`,
          );
        }
      }
    } catch (error: unknown) {
      cycleFailed = true;
      logger.error(
        `Fehler im Darknet-Beobachter auf ${currentHost}: ${String(error)}`,
      );
    }

    const cycleDurationMs = performance.now() - cycleStart;
    const warningNow = Date.now();
    const madeProgress = topologyChanged || mutationChanged;
    idleCycles =
      cycleFailed || madeProgress ? 0 : Math.min(idleCycles + 1, 3);
    const nextSleepMs = getDnetCrawlerIdleDelayMs(idleCycles);

    if (
      cycleDurationMs >= SLOW_CYCLE_THRESHOLD_MS &&
      warningNow - lastSlowCycleWarningAt >= SLOW_CYCLE_WARN_COOLDOWN_MS
    ) {
      lastSlowCycleWarningAt = warningNow;
      logger.warn(
        `Langsamer Beobachtungszyklus auf ${currentHost}: ${cycleDurationMs.toFixed(1)}ms; ` +
          `${nearbyCount} Nachbarn, ${observedCount} Server erfasst; ` +
          `nächster Lauf in ${nextSleepMs}ms.`,
        undefined,
        {
          context: {
            durationMs: Math.round(cycleDurationMs),
            nearbyCount,
            observedCount,
            nextSleepMs,
          },
        },
      );
    }

    await ns.sleep(nextSleepMs);
  }
}
