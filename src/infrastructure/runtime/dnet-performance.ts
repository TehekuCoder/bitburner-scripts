import type { NS } from "@ns";

export const DNET_PERFORMANCE_PORT = 7;
const FLUSH_CALL_THRESHOLD = 100;
const FLUSH_INTERVAL_MS = 5_000;
const FLUSH_RETRY_MS = 1_000;
const SLOW_CALL_THRESHOLD_MS = 50;
const MAX_SLOW_SAMPLES_PER_BATCH = 20;

interface DnetOperationAggregate {
  operation: string;
  target: string | null;
  calls: number;
  failures: number;
  callMsTotal: number;
  callMsMax: number;
  asyncCalls: number;
  latencyMsTotal: number;
  latencyMsMax: number;
  slowCalls: number;
  outcomes: Record<string, number>;
}

interface DnetSlowSample {
  operation: string;
  target: string | null;
  callMs: number;
  outcome: string;
  timestamp: string;
}

interface DnetPerformanceBatch {
  host: string;
  pid: number;
  script: string;
  flushedAt: string;
  calls: number;
  telemetryWriteFailures: number;
  operations: DnetOperationAggregate[];
  slowSamples: DnetSlowSample[];
}

const TARGET_ARGUMENT_METHODS = new Set([
  "authenticate",
  "connectToSession",
  "freezeServer",
  "getBlockedRam",
  "getDepth",
  "getServerDetails",
  "getServerRequiredCharismaLevel",
  "heartbleed",
  "induceServerMigration",
  "isDarknetServer",
  "memoryReallocation",
  "openCache",
  "promoteStock",
]);
const instrumentedNsObjects = new WeakSet<object>();
const flushFunctions = new WeakMap<object, () => void>();

export function flushDnetPerformance(ns: NS): void {
  flushFunctions.get(ns)?.();
}

export function instrumentDnetApi(ns: NS): NS {
  if (instrumentedNsObjects.has(ns)) return ns;
  const dnet = ns.dnet;
  if (!dnet) return ns;

  const aggregates = new Map<string, DnetOperationAggregate>();
  const slowSamples: DnetSlowSample[] = [];
  let pendingCalls = 0;
  let telemetryWriteFailures = 0;
  let lastFlushAt = Date.now();
  let lastFlushAttemptAt = 0;

  const flush = (force = false): void => {
    const now = Date.now();
    if (
      pendingCalls === 0 ||
      (!force && now - lastFlushAttemptAt < FLUSH_RETRY_MS)
    ) return;
    lastFlushAttemptAt = now;

    const batch: DnetPerformanceBatch = {
      host: ns.getHostname(),
      pid: ns.pid,
      script: ns.getScriptName(),
      flushedAt: new Date(now).toISOString(),
      calls: pendingCalls,
      telemetryWriteFailures,
      operations: [...aggregates.values()],
      slowSamples: [...slowSamples],
    };

    if (!ns.tryWritePort(DNET_PERFORMANCE_PORT, JSON.stringify(batch))) {
      telemetryWriteFailures++;
      return;
    }

    aggregates.clear();
    slowSamples.length = 0;
    pendingCalls = 0;
    telemetryWriteFailures = 0;
    lastFlushAt = now;
  };

  const record = (
    operation: string,
    target: string | null,
    callMs: number,
    latencyMs: number | null,
    failed: boolean,
    outcome: string,
  ): void => {
    const key = `${operation}\u0000${target ?? ""}`;
    let aggregate = aggregates.get(key);
    if (!aggregate) {
      aggregate = {
        operation,
        target,
        calls: 0,
        failures: 0,
        callMsTotal: 0,
        callMsMax: 0,
        asyncCalls: 0,
        latencyMsTotal: 0,
        latencyMsMax: 0,
        slowCalls: 0,
        outcomes: {},
      };
      aggregates.set(key, aggregate);
    }

    aggregate.calls++;
    aggregate.failures += failed ? 1 : 0;
    aggregate.callMsTotal += callMs;
    aggregate.callMsMax = Math.max(aggregate.callMsMax, callMs);
    if (latencyMs !== null) {
      aggregate.asyncCalls++;
      aggregate.latencyMsTotal += latencyMs;
      aggregate.latencyMsMax = Math.max(aggregate.latencyMsMax, latencyMs);
    }
    aggregate.outcomes[outcome] = (aggregate.outcomes[outcome] ?? 0) + 1;
    pendingCalls++;

    if (callMs >= SLOW_CALL_THRESHOLD_MS) {
      aggregate.slowCalls++;
      if (slowSamples.length < MAX_SLOW_SAMPLES_PER_BATCH) {
        slowSamples.push({
          operation,
          target,
          callMs: Number(callMs.toFixed(2)),
          outcome,
          timestamp: new Date().toISOString(),
        });
      }
    }

    if (
      pendingCalls >= FLUSH_CALL_THRESHOLD ||
      Date.now() - lastFlushAt >= FLUSH_INTERVAL_MS ||
      callMs >= SLOW_CALL_THRESHOLD_MS
    ) {
      flush();
    }
  };

  const wrappedMethods = new Map<PropertyKey, unknown>();
  const profiledDnet = new Proxy(Object.create(null) as NS["dnet"], {
    get(_target, property) {
      const method: unknown = Reflect.get(dnet, property, dnet);
      if (typeof method !== "function") return method;

      const cached = wrappedMethods.get(property);
      if (cached) return cached;

      const operation = `dnet.${String(property)}`;
      const wrapped = (...args: unknown[]): unknown => {
        const startedAt = performance.now();
        const targetHost =
          TARGET_ARGUMENT_METHODS.has(String(property)) &&
          typeof args[0] === "string"
            ? args[0]
            : null;

        let result: unknown;
        try {
          result = Reflect.apply(method, dnet, args);
        } catch (error: unknown) {
          record(
            operation,
            targetHost,
            performance.now() - startedAt,
            null,
            true,
            getErrorOutcome(error),
          );
          throw error;
        }

        const callMs = Math.max(0, performance.now() - startedAt);
        if (isPromiseLike(result)) {
          return result.then(
            (value: unknown) => {
              const latencyMs = Math.max(0, performance.now() - startedAt);
              const outcome = getOutcome(value);
              record(
                operation,
                targetHost,
                callMs,
                latencyMs,
                isFailedOutcome(outcome),
                outcome,
              );
              return value;
            },
            (error: unknown) => {
              record(
                operation,
                targetHost,
                callMs,
                Math.max(0, performance.now() - startedAt),
                true,
                getErrorOutcome(error),
              );
              throw error;
            },
          );
        }

        const outcome = getOutcome(result);
        record(
          operation,
          targetHost,
          callMs,
          null,
          isFailedOutcome(outcome),
          outcome,
        );
        return result;
      };
      wrappedMethods.set(property, wrapped);
      return wrapped;
    },
  });

  const profiledNs = new Proxy(Object.create(null) as NS, {
    get(_target, property) {
      if (property === "dnet") return profiledDnet;
      const value: unknown = Reflect.get(ns, property, ns);
      return typeof value === "function" ? value.bind(ns) : value;
    },
  });
  instrumentedNsObjects.add(profiledNs);
  flushFunctions.set(profiledNs, () => flush(true));
  return profiledNs;
}

function isPromiseLike(value: unknown): value is Promise<unknown> {
  if (
    value === null ||
    (typeof value !== "object" && typeof value !== "function")
  ) {
    return false;
  }
  return "then" in value && typeof value.then === "function";
}

function getOutcome(result: unknown): string {
  if (result === null) return "result=null";
  if (typeof result !== "object") return `result=${typeof result}`;

  const record = result as Record<string, unknown>;
  const outcome: string[] = [];
  if (typeof record.success === "boolean") {
    outcome.push(`success=${record.success}`);
  }
  if (typeof record.code === "number" && Number.isFinite(record.code)) {
    outcome.push(`code=${record.code}`);
  }
  return outcome.join(",") || "result=object";
}

function getErrorOutcome(error: unknown): string {
  if (error instanceof Error) return `threw=${error.name}`;
  return "threw=non-error";
}

function isFailedOutcome(outcome: string): boolean {
  return outcome.includes("success=false") || outcome.startsWith("threw=");
}
