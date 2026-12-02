import { NS } from "@ns";
import { solveBigMood } from "../../solvers/solveBigMood";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solveBigMood, "bigmood");
}
