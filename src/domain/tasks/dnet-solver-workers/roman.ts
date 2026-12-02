import { NS } from "@ns";
import { solveRoman } from "../../solvers/solveRoman";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solveRoman, "roman");
}
