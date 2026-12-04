import { NS } from "@ns";
import {
  DNET_MASTER_PORT,
  DNET_RELAY_FILE_PREFIX,
  DNET_RELAY_POLL_INTERVAL_MS,
} from "/shared/constants/darknet.js";
import { DNET_PERFORMANCE_PORT } from "/infrastructure/runtime/dnet-performance.js";
import { LOG_PORT } from "/infrastructure/runtime/system.js";
import { parseDnetRelayEvents } from "/infrastructure/runtime/dnet-relay.js";

const CHANNEL_PORTS = {
  log: LOG_PORT,
  master: DNET_MASTER_PORT,
  performance: DNET_PERFORMANCE_PORT,
} as const;

export async function main(ns: NS): Promise<void> {
  ns.disableLog("ALL");
  const processedEventCounts = new Map<string, number>();

  while (true) {
    for (const relayFile of ns.ls("home", DNET_RELAY_FILE_PREFIX)) {
      const events = parseDnetRelayEvents(ns.read(relayFile));
      if (!events) {
        ns.print(`Ungültige DNet-Relay-Datei entfernt: ${relayFile}`);
        ns.rm(relayFile, "home");
        processedEventCounts.delete(relayFile);
        continue;
      }

      let eventIndex = processedEventCounts.get(relayFile) ?? 0;
      while (eventIndex < events.length) {
        const event = events[eventIndex];
        if (!ns.port.tryWrite(CHANNEL_PORTS[event.channel], event.payload)) {
          processedEventCounts.set(relayFile, eventIndex);
          break;
        }
        eventIndex++;
      }

      if (eventIndex === events.length) {
        ns.rm(relayFile, "home");
        processedEventCounts.delete(relayFile);
      }
    }

    await ns.sleep(DNET_RELAY_POLL_INTERVAL_MS);
  }
}
