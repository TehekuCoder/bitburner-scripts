import { NS } from "@ns";
import { solvePrimeTime2 } from "../../solvers/solvePrimeTime2";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solvePrimeTime2, "primetime2");
}
