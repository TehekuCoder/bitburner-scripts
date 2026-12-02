import { NS } from "@ns";
import { solveAccountsManager } from "../../solvers/solveAccountsManager";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solveAccountsManager, "accountsmanager");
}
