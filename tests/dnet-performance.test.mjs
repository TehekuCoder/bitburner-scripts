import assert from "node:assert/strict";
import test from "node:test";
import {
  DNET_PERFORMANCE_PORT,
  instrumentDnetApi,
} from "../src/infrastructure/runtime/dnet-performance.ts";

test("DNet profiler aggregates calls without recording credentials or result text", async () => {
  const messages = [];
  const ns = {
    hostname: "home",
    pid: 123,
    script: "dnet-solver.js",
    dnet: {
      async authenticate(host, password) {
        return {
          success: password !== "wrong-secret",
          code: password === "wrong-secret" ? 401 : 200,
          message: `submitted ${password}`,
        };
      },
    },
    getHostname() {
      return this.hostname;
    },
    getScriptName() {
      return this.script;
    },
    tryWritePort(port, message) {
      messages.push({ port, message: JSON.parse(message) });
      return true;
    },
  };

  const profiledNs = instrumentDnetApi(ns);
  for (let index = 0; index < 99; index++) {
    assert.equal(
      (await profiledNs.dnet.authenticate("server-1", "secret")).success,
      true,
    );
  }
  assert.equal(
    (await profiledNs.dnet.authenticate("server-1", "wrong-secret")).success,
    false,
  );

  assert.equal(messages.length, 1);
  const [message] = messages;
  assert.equal(message.message.calls, 100);
  const [operation] = message.message.operations;
  assert.equal(operation.operation, "dnet.authenticate");
  assert.equal(operation.target, "server-1");
  assert.equal(operation.calls, 100);
  assert.equal(operation.failures, 1);
  assert.equal(operation.asyncCalls, 100);
  assert.ok(operation.callMsTotal >= 0);
  assert.ok(operation.callMsMax >= 0);
  assert.ok(operation.latencyMsTotal >= operation.callMsTotal);
  assert.ok(operation.latencyMsMax >= operation.callMsMax);
  assert.equal(operation.slowCalls, 0);
  assert.deepEqual(operation.outcomes, {
    "success=true,code=200": 99,
    "success=false,code=401": 1,
  });
  assert.equal(message.port, DNET_PERFORMANCE_PORT);
  assert.equal(JSON.stringify(message.message).includes("secret"), false);
  assert.equal(JSON.stringify(message.message).includes("submitted"), false);
});
