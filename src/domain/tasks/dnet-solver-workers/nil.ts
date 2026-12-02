import { NS } from "@ns";
import { solveNIL } from "../../solvers/solveNIL";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solveNIL, "nil");
}
