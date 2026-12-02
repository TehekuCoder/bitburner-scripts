import { NS } from "@ns";
import { solveLaika4 } from "../../solvers/solveLaika4";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solveLaika4, "laika4");
}
