import { NS } from "@ns";
import { solveAnagram } from "../../solvers/solveAnagram";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solveAnagram, "anagram");
}
