import { NS } from "@ns";
import { solveZeroLogon } from "../../solvers/solveZeroLogon";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solveZeroLogon, "zerologon");
}
