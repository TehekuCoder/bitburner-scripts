import assert from "node:assert/strict";
import test from "node:test";
import { parseDnetRelayEvents } from "../src/infrastructure/runtime/dnet-relay.ts";

test("relay parser accepts master and performance events", () => {
  const events = [
    { channel: "log", payload: '{"message":"solver started"}' },
    { channel: "master", payload: '{"type":"password","host":"node","password":"x"}' },
    { channel: "performance", payload: '{"calls":1}' },
  ];

  assert.deepEqual(parseDnetRelayEvents(JSON.stringify(events)), events);
});

test("relay parser rejects malformed batches and event payloads", () => {
  assert.equal(parseDnetRelayEvents("{"), null);
  assert.equal(parseDnetRelayEvents(JSON.stringify({ channel: "master" })), null);
  assert.equal(
    parseDnetRelayEvents(JSON.stringify([{ channel: "unknown", payload: "x" }])),
    null,
  );
  assert.equal(
    parseDnetRelayEvents(JSON.stringify([{ channel: "master", payload: 1 }])),
    null,
  );
});
