import { NS } from "@ns";
import { solveBinaryPassword } from "../../solvers/solveBinaryPassword";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solveBinaryPassword, "110100100");
}
