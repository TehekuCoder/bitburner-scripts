import { NS } from "@ns";
import { solveOctantVoxel } from "../../solvers/solveOctantVoxel";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solveOctantVoxel, "octantvoxel");
}
