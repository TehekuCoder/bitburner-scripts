import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { DnetAuthAttemptState, ServerAuthDetails } from "/shared/types/network.js";
import {
  flushDnetPerformance,
  instrumentDnetApi,
} from "/infrastructure/runtime/dnet-performance.js";

type ModelSolver = (
  ns: NS,
  hostname: string,
  details: ServerAuthDetails,
  logger?: LoggerClient,
  authAttemptState?: DnetAuthAttemptState,
) => Promise<string | null> | string | null;

interface SolverWorkerResult {
  password: string | null;
  inconclusive: boolean;
}

export async function runDnetModelSolverWorker(
  ns: NS,
  solver: ModelSolver,
  solverKey: string,
): Promise<void> {
  ns = instrumentDnetApi(ns);
  ns.disableLog("ALL");
  if (ns.args.length < 3) return;

  const hostname = String(ns.args[0]);
  const parentPid = String(ns.args[1]);
  const modelId = String(ns.args[2]);
  const resultFile = `/dnet-solver-result-${parentPid}.txt`;
  const authAttemptState: DnetAuthAttemptState = { inconclusive: false };
  const logger = new LoggerClient(ns, `SOLVER-${hostname}`, undefined, "INFO");
  const managerLogger = logger.child("MANAGER", { serverType: modelId });
  const timerName = `solve-${hostname}`;
  let password: string | null = null;

  logger.time(timerName);
  managerLogger.info(`🚀 Starte Solver für '${solverKey}' auf Host '${hostname}'.`);

  try {
    const details = ns.dnet.getServerDetails(hostname);
    const solverLogger = managerLogger.child(solverKey);
    password = await solver(ns, hostname, details, solverLogger, authAttemptState);

    if (password !== null) {
      logger.timeEnd(timerName, "SUCCESS");
      managerLogger.success(`🎉 [Success] ${hostname} geknackt.`);
    } else {
      logger.timeEnd(timerName, "WARN");
      managerLogger.warn(
        `❌ [Failed] Solver für ${hostname} lief durch, konnte aber kein Passwort ermitteln.`,
      );
    }
  } catch (error: unknown) {
    logger.timeEnd(timerName, "ERROR");
    managerLogger.error(
      `🔴 [Error] Schwerer Fehler im Solver für ${hostname}: ${String(error)}`,
    );
  }

  const result: SolverWorkerResult = {
    password,
    inconclusive: authAttemptState.inconclusive,
  };
  await ns.write(resultFile, JSON.stringify(result), "w");
  flushDnetPerformance(ns);
}
