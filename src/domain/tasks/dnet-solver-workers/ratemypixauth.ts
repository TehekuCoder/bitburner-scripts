import { NS } from "@ns";
import { solveRateMyPix } from "../../solvers/solveRateMyPix";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solveRateMyPix, "ratemypixauth");
}
