import assert from "node:assert/strict";
import test from "node:test";
import {
  getLabyrinthLocationKey,
  getLabyrinthNeighbor,
  getUnvisitedLabyrinthDirection,
  getVisibleLabyrinthExitDirection,
  isMercilessLabyrinthHost,
  parseLabyrinthMoveResult,
  parseLabyrinthRadar,
  parseLabyrinthReport,
} from "../src/domain/tasks/dnet-labyrinth-policy.ts";

test("Labyrinth policy recognizes the BN15 endpoint and parses reports", () => {
  assert.equal(isMercilessLabyrinthHost("m3rc1l3ss_l4byr1nth"), true);
  assert.equal(isMercilessLabyrinthHost("other-host"), false);
  assert.deepEqual(
    parseLabyrinthReport({
      success: true,
      coords: [1, 1],
      north: false,
      east: true,
      south: true,
      west: false,
    }),
    {
      x: 1,
      y: 1,
      north: false,
      east: true,
      south: true,
      west: false,
    },
  );
  assert.equal(parseLabyrinthReport({ success: false }), null);
});

test("Labyrinth DFS selects open unexplored exits and tracks two-tile moves", () => {
  const location = {
    x: 1,
    y: 1,
    north: false,
    east: true,
    south: true,
    west: false,
  };
  assert.deepEqual(getLabyrinthNeighbor(location, "east"), { x: 3, y: 1 });
  assert.equal(
    getUnvisitedLabyrinthDirection(location, new Set(["1,1", "3,1"])),
    "south",
  );
  assert.equal(getLabyrinthLocationKey({ x: 3, y: 1 }), "3,1");
});

test("Labyrinth radar routes toward a visible exit without crossing walls", () => {
  const radar = parseLabyrinthRadar({
    success: true,
    message: [
      "███████",
      "█     █",
      "█ ███ █",
      "█  @  █",
      "█   █ █",
      "█  X  █",
      "███████",
    ].join("\n"),
  });
  assert.ok(radar);
  assert.equal(
    getVisibleLabyrinthExitDirection(radar, {
      x: 1,
      y: 1,
      north: false,
      east: true,
      south: true,
      west: false,
    }),
    "south",
  );
});

test("Labyrinth move parser requires a confirmed coordinate or completion", () => {
  assert.deepEqual(
    parseLabyrinthMoveResult(
      { success: false, message: "You have moved to 3,1." },
      { x: 3, y: 1 },
    ),
    { kind: "moved" },
  );
  assert.deepEqual(
    parseLabyrinthMoveResult(
      { success: true, data: "lab-password" },
      { x: 3, y: 1 },
    ),
    { kind: "complete", password: "lab-password" },
  );
  assert.equal(
    parseLabyrinthMoveResult(
      { success: false, message: "You cannot go that way." },
      { x: 3, y: 1 },
    ).kind,
    "error",
  );
});
