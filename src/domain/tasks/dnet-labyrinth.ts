import { NS } from "@ns";
import { recordDnetSuccessfulLogin } from "/infrastructure/runtime/dnet-state.js";
import { DNET_MASTER_PORT } from "/shared/constants/darknet.js";
import { instrumentDnetApi } from "/infrastructure/runtime/dnet-performance.js";
import type { DnetMasterMessage } from "/shared/types/network.js";
import {
  getLabyrinthLocationKey,
  getLabyrinthNeighbor,
  getOppositeLabyrinthDirection,
  getUnvisitedLabyrinthDirection,
  getVisibleLabyrinthExitDirection,
  parseLabyrinthMoveResult,
  parseLabyrinthRadar,
  parseLabyrinthReport,
  type LabyrinthDirection,
  type LabyrinthLocation,
  type LabyrinthRadar,
} from "./dnet-labyrinth-policy.js";

interface PathEntry {
  location: Pick<LabyrinthLocation, "x" | "y">;
  backDirection: LabyrinthDirection | null;
}

interface LabyrinthState {
  location: LabyrinthLocation;
  radar: LabyrinthRadar | null;
}

const MAX_MOVES = 10_000;

export async function main(ns: NS): Promise<void> {
  ns = instrumentDnetApi(ns);
  ns.disableLog("ALL");
  const hostname = String(ns.args[0] ?? "");
  if (!hostname) {
    ns.print("Labyrinth-Worker benötigt den Hostnamen als Argument.");
    return;
  }

  try {
    await solveLabyrinth(ns, hostname);
  } catch (error) {
    ns.print(`Labyrinth-Worker für ${hostname} abgebrochen: ${String(error)}`);
  }
}

async function solveLabyrinth(ns: NS, hostname: string): Promise<void> {
  const details = ns.dnet.getServerDetails(hostname);
  if (!details.isConnectedToCurrentServer) {
    ns.print(`${hostname} ist nicht direkt mit ${ns.getHostname()} verbunden.`);
    return;
  }

  const charisma = ns.getPlayer().skills.charisma;
  if (charisma < details.requiredCharismaSkill) {
    ns.print(
      `${hostname} benötigt Charisma ${details.requiredCharismaSkill}; aktuell ${charisma}.`,
    );
    return;
  }

  let state = await readLabyrinthState(ns);
  const visited = new Set([getLabyrinthLocationKey(state.location)]);
  const path: PathEntry[] = [
    { location: state.location, backDirection: null },
  ];

  for (let moveCount = 0; moveCount < MAX_MOVES; moveCount++) {
    const current = state.location;
    const visibleDirection = getVisibleLabyrinthExitDirection(
      state.radar,
      current,
    );
    const guidedDestination = visibleDirection
      ? getLabyrinthNeighbor(current, visibleDirection)
      : null;
    const direction =
      visibleDirection &&
      guidedDestination &&
      !visited.has(getLabyrinthLocationKey(guidedDestination))
        ? visibleDirection
        : getUnvisitedLabyrinthDirection(current, visited);

    let movingBack = false;
    let destination: { x: number; y: number };
    let moveDirection: LabyrinthDirection;
    if (direction) {
      moveDirection = direction;
      destination = getLabyrinthNeighbor(current, direction);
    } else {
      if (path.length <= 1) {
        ns.print("Alle erreichbaren Labyrinthwege wurden erkundet, ohne das Ziel zu finden.");
        return;
      }
      const currentPathEntry = path[path.length - 1];
      const parent = path[path.length - 2];
      if (!currentPathEntry.backDirection) {
        throw new Error("Backtracking-Pfad enthält keine Rückrichtung.");
      }
      moveDirection = currentPathEntry.backDirection;
      destination = parent.location;
      movingBack = true;
    }

    const result = await ns.dnet.authenticate(
      hostname,
      `go ${moveDirection}`,
    );
    const outcome = parseLabyrinthMoveResult(result, destination);
    if (outcome.kind === "complete") {
      registerLabyrinthPassword(ns, hostname, outcome.password);
      ns.print(`Labyrinth ${hostname} erfolgreich durchquert.`);
      return;
    }
    if (outcome.kind === "error") {
      ns.print(`Labyrinth-Zug ${moveDirection} auf ${hostname} fehlgeschlagen: ${outcome.message}`);
      return;
    }

    if (movingBack) {
      path.pop();
    } else {
      visited.add(getLabyrinthLocationKey(destination));
      path.push({
        location: destination,
        backDirection: getOppositeLabyrinthDirection(moveDirection),
      });
    }

    state = await readLabyrinthState(ns);
    if (
      state.location.x !== destination.x ||
      state.location.y !== destination.y
    ) {
      throw new Error(
        `Positionsbericht (${state.location.x},${state.location.y}) stimmt nicht mit erwartetem Ziel (${destination.x},${destination.y}) überein.`,
      );
    }
  }

  ns.print(`Labyrinth-Suchlimit von ${MAX_MOVES} Bewegungen erreicht.`);
}

async function readLabyrinthState(ns: NS): Promise<LabyrinthState> {
  const [reportResult, radarResult] = await Promise.all([
    ns.dnet.labreport(),
    ns.dnet.labradar(),
  ]);
  const location = parseLabyrinthReport(reportResult);
  if (!location) {
    const message = getResultMessage(reportResult);
    throw new Error(`Kein gültiger Positionsbericht: ${message}`);
  }

  return {
    location,
    radar: parseLabyrinthRadar(radarResult),
  };
}

function registerLabyrinthPassword(
  ns: NS,
  hostname: string,
  password: string,
): void {
  recordDnetSuccessfulLogin(ns, hostname, password);
  const message: DnetMasterMessage = {
    type: "password",
    host: hostname,
    password,
  };
  if (!ns.port.tryWrite(DNET_MASTER_PORT, JSON.stringify(message))) {
    ns.print(
      `Passwort für ${hostname} wurde lokal gespeichert, aber nicht an den DNet-Master übermittelt.`,
    );
  }
}

function getResultMessage(value: unknown): string {
  if (!value || typeof value !== "object") return String(value);
  const message = (value as Record<string, unknown>).message;
  return typeof message === "string" ? message : "";
}
