import { NS } from "@ns";
import { solveCloudBlare } from "../../solvers/solveCloudBlare";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solveCloudBlare, "cloudblare");
}
