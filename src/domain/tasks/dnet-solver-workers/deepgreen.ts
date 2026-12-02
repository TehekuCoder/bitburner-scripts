import { NS } from "@ns";
import { solveDeepGreen } from "../../solvers/solveDeepGreen";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solveDeepGreen, "deepgreen");
}
