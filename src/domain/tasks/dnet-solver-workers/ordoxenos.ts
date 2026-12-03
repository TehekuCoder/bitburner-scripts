import { NS } from "@ns";
import { solveOrdoXenos } from "../../solvers/solveOrdoXenos";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solveOrdoXenos, "ordoxenos");
}
