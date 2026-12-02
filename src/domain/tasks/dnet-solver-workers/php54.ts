import { NS } from "@ns";
import { solvePHP54 } from "../../solvers/solvePHP54";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solvePHP54, "php54");
}
