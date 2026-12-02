import { NS } from "@ns";
import { solveDeskMemo } from "../../solvers/solveDeskMemo";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solveDeskMemo, "deskmemo");
}
