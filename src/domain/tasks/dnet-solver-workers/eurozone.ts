import { NS } from "@ns";
import { solveEuroZone } from "../../solvers/solveEuroZone";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solveEuroZone, "eurozone");
}
