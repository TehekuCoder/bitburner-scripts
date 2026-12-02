import { NS } from "@ns";
import { solvePr0verFl0 } from "../../solvers/solvePr0verFl0";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solvePr0verFl0, "pr0verfl0");
}
