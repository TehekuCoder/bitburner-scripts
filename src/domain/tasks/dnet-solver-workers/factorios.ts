import { NS } from "@ns";
import { solveFactoriOs } from "../../solvers/solveFactoriOs";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solveFactoriOs, "factorios");
}
