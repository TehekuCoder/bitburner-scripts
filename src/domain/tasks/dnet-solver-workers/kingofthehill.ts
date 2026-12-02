import { NS } from "@ns";
import { solveKingOfTheHill } from "../../solvers/solveKingOfTheHill";
import { runDnetModelSolverWorker } from "../dnet-solver-worker";

export async function main(ns: NS): Promise<void> {
  await runDnetModelSolverWorker(ns, solveKingOfTheHill, "kingofthehill");
}
