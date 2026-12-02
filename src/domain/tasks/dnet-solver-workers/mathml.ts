import { NS } from "@ns";
import { solveMathML } from "../../solvers/solveMathML";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solveMathML, "mathml");
}
