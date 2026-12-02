import { NS } from "@ns";
import { solveFreshInstall } from "../../solvers/solveFreshInstall";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solveFreshInstall, "freshinstall");
}
