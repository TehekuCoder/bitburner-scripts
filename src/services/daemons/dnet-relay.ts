import { NS } from "@ns";
import {
  DNET_MASTER_PORT,
  DNET_RELAY_FILE_PREFIX,
  DNET_RELAY_POLL_INTERVAL_MS,
} from "/shared/constants/darknet.js";
import { DNET_PERFORMANCE_PORT } from "/infrastructure/runtime/dnet-performance.js";
import { LOG_PORT } from "/infrastructure/runtime/system.js";
import type {
  DnetRelayChannel,
  DnetRelayEvent,
} from "/infrastructure/runtime/dnet-relay.js";

const SCP_RETRY_INTERVAL_MS = 5_000;
const SCP_WARNING_INTERVAL_MS = 60_000;

export async function main(ns: NS): Promise<void> {
  ns.disableLog("ALL");
  const currentHost = ns.getHostname();
  const pendingEvents: DnetRelayEvent[] = [];
  let pendingFile: string | null =
    ns.ls(currentHost, DNET_RELAY_FILE_PREFIX)[0] ?? null;
  let sequence = 0;
  let lastScpAttemptAt = 0;
  let lastScpWarningAt = 0;

  while (true) {
    if (pendingFile === null) {
      pendingFile = ns.ls(currentHost, DNET_RELAY_FILE_PREFIX)[0] ?? null;
    }

    if (pendingFile === null) {
      drainPort(ns, LOG_PORT, "log", pendingEvents);
      drainPort(ns, DNET_MASTER_PORT, "master", pendingEvents);
      drainPort(ns, DNET_PERFORMANCE_PORT, "performance", pendingEvents);
    }

    if (pendingFile === null && pendingEvents.length > 0) {
      const file = `${DNET_RELAY_FILE_PREFIX}${ns.pid}-${Date.now()}-${sequence++}.json`;
      try {
        await ns.write(file, JSON.stringify(pendingEvents), "w");
        pendingFile = file;
        pendingEvents.length = 0;
      } catch (error: unknown) {
        ns.print(`DNet-Relay konnte Batch nicht speichern: ${String(error)}`);
      }
    }

    const now = Date.now();
    if (
      pendingFile !== null &&
      now - lastScpAttemptAt >= SCP_RETRY_INTERVAL_MS
    ) {
      lastScpAttemptAt = now;
      try {
        const delivered =
          ns.fileExists(pendingFile, "home") ||
          (await ns.scp(pendingFile, "home", currentHost)) ||
          ns.fileExists(pendingFile, "home");
        if (delivered) {
          ns.rm(pendingFile, currentHost);
          pendingFile = null;
        } else if (now - lastScpWarningAt >= SCP_WARNING_INTERVAL_MS) {
          lastScpWarningAt = now;
          ns.print(`DNet-Relay konnte Batch nicht nach home übertragen: ${pendingFile}`);
        }
      } catch (error: unknown) {
        if (now - lastScpWarningAt >= SCP_WARNING_INTERVAL_MS) {
          lastScpWarningAt = now;
          ns.print(`DNet-Relay SCP nach home fehlgeschlagen: ${String(error)}`);
        }
      }
    }

    await ns.sleep(DNET_RELAY_POLL_INTERVAL_MS);
  }
}

function drainPort(
  ns: NS,
  port: number,
  channel: DnetRelayChannel,
  pendingEvents: DnetRelayEvent[],
): void {
  const handle = ns.port.getHandle(port);
  while (!handle.isEmpty()) {
    const payload = handle.read();
    if (typeof payload !== "string") {
      ns.print(`DNet-Relay ignoriert nichttextuelle Meldung auf Port ${port}.`);
      continue;
    }
    pendingEvents.push({ channel, payload });
  }
}
