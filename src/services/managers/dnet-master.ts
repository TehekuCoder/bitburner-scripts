import { NS } from "@ns";
import {
  DNET_MASTER_PORT,
  DNET_COOLDOWN_STATE_PORT,
  DNET_PERFORMANCE_LOG_FILE,
  DNET_PERFORMANCE_BACKUP_FILE,
} from "/shared/constants/darknet.js";
import type { DnetMasterMessage } from "/shared/types/network.js";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import {
  DNET_PERFORMANCE_PORT,
  instrumentDnetApi,
} from "/infrastructure/runtime/dnet-performance.js";
import {
  loadDnetCooldowns,
  loadDnetPasswords,
  publishDnetState,
  advanceDnetMutation,
} from "/infrastructure/runtime/dnet-state.js";

function parseMasterMessage(rawData: unknown): DnetMasterMessage | null {
  if (typeof rawData !== "string") return null;

  try {
    const parsed: unknown = JSON.parse(rawData);
    if (!parsed || typeof parsed !== "object") return null;

    const record = parsed as Record<string, unknown>;
    if (typeof record.host !== "string" || !record.host) return null;

    if (
      record.type === "cooldown" &&
      typeof record.timestamp === "number" &&
      Number.isFinite(record.timestamp)
    ) {
      return {
        type: "cooldown",
        host: record.host,
        timestamp: record.timestamp,
      };
    }


    if (
      (record.type === "password" || record.type === undefined) &&
      typeof record.password === "string"
    ) {
      return {
        type: "password",
        host: record.host,
        password: record.password,
      };
    }
  } catch {
    const firstColon = rawData.indexOf(":");
    if (firstColon > 0) {
      return {
        type: "password",
        host: rawData.substring(0, firstColon),
        password: rawData.substring(firstColon + 1),
      };
    }
  }

  return null;
}

async function savePasswordDatabase(
  ns: NS,
  jsonDbFile: string,
  textDbFile: string,
  passwordDb: Record<string, string>,
): Promise<void> {
  await ns.write(jsonDbFile, JSON.stringify(passwordDb, null, 2), "w");

  const uniquePasswords = [...new Set(Object.values(passwordDb))]
    .map((password) => password.trim())
    .filter(
      (password) =>
        password.length > 0 &&
        !password.includes("You have discovered") &&
        !password.includes("shares of") &&
        password.length < 30,
    );
  await ns.write(textDbFile, uniquePasswords.join("\n"), "w");
}

export async function main(ns: NS): Promise<void> {
  ns = instrumentDnetApi(ns);
  ns.disableLog("ALL");

  const jsonDbFile = "/dnet-master-db.json";
  const textDbFile = "/passwords.txt";
  const maxPerformanceLogSize = 250_000;
  let performanceLogSize = ns.fileExists(DNET_PERFORMANCE_LOG_FILE, "home")
    ? ns.read(DNET_PERFORMANCE_LOG_FILE).length
    : 0;
  const logger = new LoggerClient(ns, "DNET-MASTER");
  logger.info(
    `🖥️ Darknet-Master gestartet. Synchronisiere Meldungen über Port ${DNET_MASTER_PORT}...`,
  );

  const passwordDb = loadDnetPasswords(ns);
  const cooldowns = loadDnetCooldowns(ns);
  await savePasswordDatabase(ns, jsonDbFile, textDbFile, passwordDb);
  await publishDnetState(ns, cooldowns, passwordDb);
  let mutationPromise = ns.dnet.nextMutation().then(() => "mutation" as const);
  let messagePromise = ns.port
    .nextWrite(DNET_MASTER_PORT)
    .then(() => "message" as const);
  let statePromise = ns.port
    .nextWrite(DNET_COOLDOWN_STATE_PORT)
    .then(() => "state" as const);
  let performancePromise = ns.port
    .nextWrite(DNET_PERFORMANCE_PORT)
    .then(() => "performance" as const);

  while (true) {
    const handle = ns.port.getHandle(DNET_MASTER_PORT);
    let passwordDbChanged = false;
    let cooldownsChanged = false;

    for (const [host, password] of Object.entries(loadDnetPasswords(ns))) {
      if (passwordDb[host] !== password) {
        passwordDb[host] = password;
        passwordDbChanged = true;
      }
    }
    for (const [host, timestamp] of loadDnetCooldowns(ns)) {
      if (timestamp > (cooldowns.get(host) ?? -Infinity)) {
        cooldowns.set(host, timestamp);
        cooldownsChanged = true;
      }
    }

    while (!handle.isEmpty()) {
      const message = parseMasterMessage(handle.read());
      if (!message) {
        logger.warn("Ungültige Meldung auf dem DNet-Master-Port verworfen.");
        continue;
      }

      if (message.type === "password") {
        if (passwordDb[message.host] !== message.password) {
          passwordDb[message.host] = message.password;
          logger.success(`🔑 Passwort für ${message.host} registriert.`);
        }
        passwordDbChanged = true;
      } else if (message.type === "cooldown") {
        const previousTimestamp = cooldowns.get(message.host) ?? -Infinity;
        if (message.timestamp > previousTimestamp) {
          cooldowns.set(message.host, message.timestamp);
          cooldownsChanged = true;
        }
      }
    }

    if (passwordDbChanged) {
      await savePasswordDatabase(ns, jsonDbFile, textDbFile, passwordDb);
    }

    if (cooldownsChanged || passwordDbChanged) {
      await publishDnetState(ns, cooldowns, passwordDb);
    }

    const event = await Promise.race([
      mutationPromise,
      messagePromise,
      statePromise,
      performancePromise,
    ]);

    if (event === "mutation") {
      await advanceDnetMutation(ns);
      await publishDnetState(ns, loadDnetCooldowns(ns), loadDnetPasswords(ns));
      logger.info("🔄 Darknet-Mutation erkannt; Zustands-Epoche erhöht.");
      mutationPromise = ns.dnet.nextMutation().then(() => "mutation" as const);
    } else if (event === "message") {
      messagePromise = ns.port
        .nextWrite(DNET_MASTER_PORT)
        .then(() => "message" as const);
    } else if (event === "state") {
      statePromise = ns.port
        .nextWrite(DNET_COOLDOWN_STATE_PORT)
        .then(() => "state" as const);
    } else {
      const performanceHandle = ns.port.getHandle(DNET_PERFORMANCE_PORT);
      while (!performanceHandle.isEmpty()) {
        const rawData = performanceHandle.read();
        if (typeof rawData !== "string") {
          logger.warn("Ungültige DNet-Performance-Meldung verworfen.");
          continue;
        }

        try {
          JSON.parse(rawData);
        } catch (error) {
          logger.warn(`Ungültige DNet-Performance-Meldung verworfen: ${String(error)}`);
          continue;
        }

        const chunk = `${rawData}\n`;
        if (performanceLogSize + chunk.length > maxPerformanceLogSize) {
          if (ns.fileExists(DNET_PERFORMANCE_LOG_FILE, "home")) {
            await ns.write(
              DNET_PERFORMANCE_BACKUP_FILE,
              ns.read(DNET_PERFORMANCE_LOG_FILE),
              "w",
            );
          }
          await ns.write(DNET_PERFORMANCE_LOG_FILE, "", "w");
          performanceLogSize = 0;
        }
        await ns.write(DNET_PERFORMANCE_LOG_FILE, chunk, "a");
        performanceLogSize += chunk.length;
      }

      performancePromise = ns.port
        .nextWrite(DNET_PERFORMANCE_PORT)
        .then(() => "performance" as const);
    }
  }
}
