import { NS } from "@ns";
import { solveOpenWebAccessPoint } from "../../solvers/solveOpenWebAccessPoint";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solveOpenWebAccessPoint, "openwebaccesspoint");
}
