export type LabyrinthDirection = "north" | "east" | "south" | "west";

export interface LabyrinthLocation {
  x: number;
  y: number;
  north: boolean;
  east: boolean;
  south: boolean;
  west: boolean;
}

export interface LabyrinthRadar {
  rows: string[][];
}

const DIRECTIONS: readonly LabyrinthDirection[] = [
  "north",
  "east",
  "south",
  "west",
];

const DIRECTION_OFFSETS: Record<
  LabyrinthDirection,
  { x: number; y: number }
> = {
  north: { x: 0, y: -1 },
  east: { x: 1, y: 0 },
  south: { x: 0, y: 1 },
  west: { x: -1, y: 0 },
};

export function isMercilessLabyrinthHost(hostname: string): boolean {
  return hostname.toLowerCase() === "m3rc1l3ss_l4byr1nth";
}

export function parseLabyrinthReport(value: unknown): LabyrinthLocation | null {
  if (!value || typeof value !== "object") return null;
  const report = value as Record<string, unknown>;
  const coords = report.coords;
  if (
    report.success !== true ||
    !Array.isArray(coords) ||
    coords.length !== 2 ||
    typeof coords[0] !== "number" ||
    typeof coords[1] !== "number" ||
    !Number.isSafeInteger(coords[0]) ||
    !Number.isSafeInteger(coords[1]) ||
    typeof report.north !== "boolean" ||
    typeof report.east !== "boolean" ||
    typeof report.south !== "boolean" ||
    typeof report.west !== "boolean"
  ) return null;

  return {
    x: coords[0],
    y: coords[1],
    north: report.north,
    east: report.east,
    south: report.south,
    west: report.west,
  };
}

export function parseLabyrinthRadar(value: unknown): LabyrinthRadar | null {
  if (!value || typeof value !== "object") return null;
  const result = value as Record<string, unknown>;
  if (result.success !== true || typeof result.message !== "string") return null;

  const rows = result.message
    .split(/\r?\n/)
    .map((row) => Array.from(row));
  if (
    rows.length !== 7 ||
    rows.some((row) => row.length !== 7) ||
    !rows.some((row) => row.includes("@"))
  ) return null;
  return { rows };
}

export function getLabyrinthLocationKey(
  location: Pick<LabyrinthLocation, "x" | "y">,
): string {
  return `${location.x},${location.y}`;
}

export function getLabyrinthNeighbor(
  location: Pick<LabyrinthLocation, "x" | "y">,
  direction: LabyrinthDirection,
): { x: number; y: number } {
  const offset = DIRECTION_OFFSETS[direction];
  return { x: location.x + offset.x * 2, y: location.y + offset.y * 2 };
}

export function getOppositeLabyrinthDirection(
  direction: LabyrinthDirection,
): LabyrinthDirection {
  switch (direction) {
    case "north":
      return "south";
    case "east":
      return "west";
    case "south":
      return "north";
    case "west":
      return "east";
  }
}

export function getUnvisitedLabyrinthDirection(
  location: LabyrinthLocation,
  visited: ReadonlySet<string>,
): LabyrinthDirection | null {
  for (const direction of DIRECTIONS) {
    if (
      location[direction] &&
      !visited.has(
        getLabyrinthLocationKey(getLabyrinthNeighbor(location, direction)),
      )
    ) return direction;
  }
  return null;
}

export function getVisibleLabyrinthExitDirection(
  radar: LabyrinthRadar | null,
  location: LabyrinthLocation,
): LabyrinthDirection | null {
  if (!radar) return null;
  const start = findTile(radar.rows, "@");
  const target = findTile(radar.rows, "X");
  if (!start || !target) return null;

  const queue: Array<{
    row: number;
    column: number;
    firstDirection: LabyrinthDirection | null;
  }> = [{ ...start, firstDirection: null }];
  const visited = new Set([`${start.row},${start.column}`]);

  for (let index = 0; index < queue.length; index++) {
    const current = queue[index];
    if (current.row === target.row && current.column === target.column) {
      const direction = current.firstDirection;
      return direction && location[direction] ? direction : null;
    }

    for (const direction of DIRECTIONS) {
      const offset = DIRECTION_OFFSETS[direction];
      const row = current.row + offset.y * 2;
      const column = current.column + offset.x * 2;
      const middleRow = current.row + offset.y;
      const middleColumn = current.column + offset.x;
      if (
        row < 0 ||
        row >= radar.rows.length ||
        column < 0 ||
        column >= radar.rows[row].length ||
        !isWalkable(radar.rows[middleRow]?.[middleColumn]) ||
        !isWalkable(radar.rows[row][column])
      ) continue;

      const key = `${row},${column}`;
      if (visited.has(key)) continue;
      visited.add(key);
      queue.push({
        row,
        column,
        firstDirection: current.firstDirection ?? direction,
      });
    }
  }
  return null;
}

export function parseLabyrinthMoveResult(
  value: unknown,
  expectedLocation: Pick<LabyrinthLocation, "x" | "y">,
): { kind: "complete"; password: string } | { kind: "moved" } | {
  kind: "error";
  message: string;
} {
  if (!value || typeof value !== "object") {
    return { kind: "error", message: "Die Bewegungsantwort war ungültig." };
  }
  const result = value as Record<string, unknown>;
  const message = typeof result.message === "string" ? result.message : "";
  if (result.success === true) {
    return typeof result.data === "string"
      ? { kind: "complete", password: result.data }
      : { kind: "error", message: "Erfolg ohne zurückgegebenes Passwort." };
  }

  const match = message.match(
    /You have moved to\s+(-?\d+)\s*,\s*(-?\d+)\b/i,
  );
  if (
    match &&
    Number(match[1]) === expectedLocation.x &&
    Number(match[2]) === expectedLocation.y
  ) return { kind: "moved" };

  return {
    kind: "error",
    message: message || "Der Zug wurde nicht bestätigt.",
  };
}

function findTile(
  rows: readonly (readonly string[])[],
  tile: string,
): { row: number; column: number } | null {
  for (let row = 0; row < rows.length; row++) {
    const column = rows[row].indexOf(tile);
    if (column !== -1) return { row, column };
  }
  return null;
}

function isWalkable(tile: string | undefined): boolean {
  return tile === " " || tile === "@" || tile === "X";
}
