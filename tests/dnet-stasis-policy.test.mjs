import assert from "node:assert/strict";
import test from "node:test";
import {
  chooseDnetStasisAction,
  hasDnetStasisOpportunity,
} from "../src/domain/strategy/dnet-stasis-policy.ts";

const candidates = [
  {
    hostname: "shallow",
    depth: 2,
    isOnline: true,
    isStationary: false,
    hasCrawler: true,
    stasisEligible: true,
  },
  {
    hostname: "deep",
    depth: 7,
    isOnline: true,
    isStationary: false,
    hasCrawler: true,
    stasisEligible: true,
  },
  {
    hostname: "offline",
    depth: 20,
    isOnline: false,
    isStationary: false,
    hasCrawler: true,
    stasisEligible: true,
  },
];

test("free stasis slots are assigned only by the deepest active crawler", () => {
  assert.equal(chooseDnetStasisAction("shallow", candidates, [], 1), null);
  assert.equal(chooseDnetStasisAction("deep", candidates, [], 1), "link");
});

test("a full stasis quota is leapfrogged by unlinking only the shallowest anchor", () => {
  assert.equal(
    chooseDnetStasisAction("shallow", candidates, ["shallow"], 1),
    "unlink",
  );
  assert.equal(
    chooseDnetStasisAction("deep", candidates, ["shallow"], 1),
    null,
  );
});

test("stationary nodes and non-deeper candidates do not trigger link churn", () => {
  const stationaryOnly = [{
    hostname: "fixed",
    depth: 12,
    isOnline: true,
    isStationary: true,
    hasCrawler: true,
    stasisEligible: true,
  }];
  assert.equal(chooseDnetStasisAction("fixed", stationaryOnly, [], 2), null);
  assert.equal(
    chooseDnetStasisAction("shallow", candidates, ["deep"], 1),
    null,
  );
});

test("only eligible servers are linked and outdated anchors are released", () => {
  const unqualifiedDeeper = {
    hostname: "unqualified",
    depth: 20,
    isOnline: true,
    isStationary: false,
    hasCrawler: true,
    stasisEligible: false,
  };
  assert.equal(
    chooseDnetStasisAction("unqualified", [...candidates, unqualifiedDeeper], [], 1),
    null,
  );
  assert.equal(
    chooseDnetStasisAction("deep", [...candidates, unqualifiedDeeper], [], 1),
    "link",
  );
  assert.equal(
    chooseDnetStasisAction("shallow", candidates, ["shallow"], 1),
    "unlink",
  );
});

test("stasis opportunity requires loot on a deeper neighbor or a Labyrinth neighbor", () => {
  assert.equal(
    hasDnetStasisOpportunity(4, [
      { modelId: "Ordinary", depth: 5, hasUsefulFile: true },
    ]),
    true,
  );
  assert.equal(
    hasDnetStasisOpportunity(4, [
      { modelId: "Ordinary", depth: 4, hasUsefulFile: true },
    ]),
    false,
  );
  assert.equal(
    hasDnetStasisOpportunity(4, [
      { modelId: "Labyrinth", depth: 4, hasUsefulFile: false },
    ]),
    true,
  );
  assert.equal(
    hasDnetStasisOpportunity(4, [
      { modelId: "Ordinary", depth: 5, hasUsefulFile: false },
    ]),
    false,
  );
});
