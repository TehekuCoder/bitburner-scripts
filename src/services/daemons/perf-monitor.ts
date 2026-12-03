import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { SPARK_CHARS } from "/shared/constants/charts";
import { ANSI_COLORS } from "/shared/constants/colors";
import { getAllServers } from "/infrastructure/network/network.js";
import { DNET_COOLDOWN_STATE_PORT } from "/shared/constants/darknet.js";
import { parseDnetStateSnapshot } from "/infrastructure/runtime/dnet-mutation-state.js";
import { instrumentDnetApi } from "/infrastructure/runtime/dnet-performance.js";

const COLOR = ANSI_COLORS;
const PERFORMANCE_LOG_FILE = "/logs/bitos_performance.txt";
const PERFORMANCE_LOG_BACKUP_FILE = "/logs/bitos_performance_old.txt";
const MAX_PERFORMANCE_LOG_SIZE = 250_000;

interface ProcessAggregate {
  processes: number;
  threads: number;
  estimatedRam: number;
}

interface ProcessSnapshot {
  processes: number;
  threads: number;
  estimatedRam: number;
  darknetProcesses: number;
  darknetThreads: number;
  darknetRam: number;
  topScripts: string[];
}

export async function main(ns: NS): Promise<void> {
  ns = instrumentDnetApi(ns);
  ns.disableLog("ALL");
  ns.ui.openTail(); // Öffnet das dedizierte UI-Fenster
  ns.ui.resizeTail(504, 271);
  ns.ui.setTailTitle("Performance");

  const logger = new LoggerClient(ns, "PERF-MONITOR");

  const TARGET_INTERVAL = 100;
  const LAG_THRESHOLD = 50;
  const WARN_COOLDOWN = 3000;
  const SNAPSHOT_LAG_THRESHOLD = 250;
  const SNAPSHOT_COOLDOWN = 5000;
  const DASHBOARD_INTERVAL = 500;

  let maxLag = 0;
  let totalLag = 0;
  let samples = 0;
  let lastWarnTime = 0;
  let lastSnapshotTime = 0;
  let lastDashboardTime = 0;
  let lastSnapshotText = "Noch kein Prozess-Snapshot aufgenommen.";
  let performanceLogSize = ns.fileExists(PERFORMANCE_LOG_FILE, "home")
    ? ns.read(PERFORMANCE_LOG_FILE).length
    : 0;

  // Historie für den Sparkline-Graph (letzte 20 Messungen)
  const historySize = 20;
  const lagHistory: number[] = new Array(historySize).fill(0);
  const scriptRamCache = new Map<string, number>();

  logger.info("⚡ Performance-Wächter mit Dashboard gestartet.");

  while (true) {
    const start = performance.now();
    await ns.sleep(TARGET_INTERVAL);

    const actualElapsed = performance.now() - start;
    const lag = Math.max(0, actualElapsed - TARGET_INTERVAL);

    samples++;
    totalLag += lag;
    if (lag > maxLag) maxLag = lag;

    // Historie aktualisieren (FIFO)
    lagHistory.shift();
    lagHistory.push(lag);

    const now = Date.now();

    // 🚨 Stiller Alarm an sys-logger senden, wenn Spike auftritt
    if (lag > LAG_THRESHOLD && now - lastWarnTime > WARN_COOLDOWN) {
      logger.warn(
        `🚨 Event-Loop Spike! Lag: +${lag.toFixed(1)}ms (Gemessen: ${actualElapsed.toFixed(1)}ms)`,
      );
      lastWarnTime = now;
    }

    if (
      lag >= SNAPSHOT_LAG_THRESHOLD &&
      now - lastSnapshotTime >= SNAPSHOT_COOLDOWN
    ) {
      lastSnapshotTime = now;
      const snapshotStart = performance.now();
      const snapshot = collectProcessSnapshot(ns, scriptRamCache);
      const snapshotMs = performance.now() - snapshotStart;
      lastSnapshotText = formatProcessSnapshot(snapshot);
      performanceLogSize = await appendPerformanceLog(
        ns,
        `[${new Date(now).toISOString()}] lagMs=${lag.toFixed(1)} ` +
          `scanMs=${snapshotMs.toFixed(1)} ${lastSnapshotText}`,
        performanceLogSize,
      );
      logger.warn(
        `Lag-Diagnose: +${lag.toFixed(1)}ms; Prozessscan ${snapshotMs.toFixed(1)}ms; ${lastSnapshotText}`,
      );
    }

    if (now - lastDashboardTime >= DASHBOARD_INTERVAL) {
      lastDashboardTime = now;
      const avgLag = totalLag / samples;
      renderDashboard(ns, lag, avgLag, maxLag, lagHistory, lastSnapshotText);
    }

    // Statistik-Reset alle ~10 Sekunden (100 Samples)
    if (samples >= 100) {
      maxLag = 0;
      totalLag = 0;
      samples = 0;
    }
  }
}

/**
 * Zeichnet das schematische Terminal-Dashboard
 */
function renderDashboard(
  ns: NS,
  currentLag: number,
  avgLag: number,
  maxLag: number,
  history: number[],
  lastSnapshotText: string,
): void {
  ns.clearLog();

  // Status-Auswertung
  let statusColor: string = COLOR.GREEN;
  let statusText = "NOMINAL";
  if (currentLag > 50) {
    statusColor = COLOR.RED;
    statusText = "CRITICAL SPIKE";
  } else if (currentLag > 20) {
    statusColor = COLOR.YELLOW;
    statusText = "ELEVATED LAG";
  }

  // Sparkline Chart generieren
  const maxInHistory = Math.max(...history, 10); // Mindestens Scale bis 10ms
  const sparkline = history
    .map((val) => {
      const idx = Math.min(
        SPARK_CHARS.length - 1,
        Math.floor((val / maxInHistory) * SPARK_CHARS.length),
      );
      const color =
        val > 50 ? COLOR.RED : val > 15 ? COLOR.YELLOW : COLOR.GREEN;
      return `${color}${SPARK_CHARS[idx]}${COLOR.RESET}`;
    })
    .join("");

  // Health-Bar (0-100ms Relativskala)
  const barLength = 20;
  const filled = Math.min(
    barLength,
    Math.round((currentLag / 100) * barLength),
  );
  const healthBar =
    `${statusColor}` +
    "█".repeat(filled) +
    `${COLOR.GRAY}` +
    "░".repeat(barLength - filled) +
    `${COLOR.RESET}`;

  // UI Rendern
  ns.print(`====================================================`);
  ns.print(
    `${COLOR.BOLD}${COLOR.CYAN}SYSTEM PERFORMANCE MONITOR${COLOR.RESET}   ${statusColor}${statusText.padEnd(12)}${COLOR.RESET}`,
  );
  ns.print(`====================================================`);
  ns.print(`  Current Lag : ${formatMs(currentLag)} ${healthBar} `);
  ns.print(`  Average Lag : ${formatMs(avgLag)}                      `);
  ns.print(`  Peak Spike  : ${formatMs(maxLag)}                      `);
  ns.print(`----------------------------------------------------`);
  ns.print(`  Live History (letzte 2s):                         `);
  ns.print(`  ${sparkline}                                      `);
  ns.print(`  Letzter Snapshot: ${lastSnapshotText}`);
  ns.print(`====================================================`);
}

function collectProcessSnapshot(
  ns: NS,
  scriptRamCache: Map<string, number>,
): ProcessSnapshot {
  const byScript = new Map<string, ProcessAggregate>();
  let processes = 0;
  let threads = 0;
  let estimatedRam = 0;
  let darknetProcesses = 0;
  let darknetThreads = 0;
  let darknetRam = 0;

  const hosts = new Set(getAllServers(ns));
  const dnetState = parseDnetStateSnapshot(
    ns.port.getHandle(DNET_COOLDOWN_STATE_PORT).peek(),
  );
  for (const host of Object.keys(dnetState.hosts)) {
    if (ns.serverExists(host)) hosts.add(host);
  }
  if (ns.dnet && typeof ns.dnet.probe === "function") {
    for (const host of ns.dnet.probe()) {
      if (ns.serverExists(host)) hosts.add(host);
    }
  }

  for (const host of hosts) {
    for (const process of ns.ps(host)) {
      processes++;
      threads += process.threads;

      const cacheKey = `${host}:${process.filename}`;
      let ramPerThread = scriptRamCache.get(cacheKey);
      if (ramPerThread === undefined) {
        ramPerThread = ns.getScriptRam(process.filename, host);
        scriptRamCache.set(
          cacheKey,
          Number.isFinite(ramPerThread) && ramPerThread > 0
            ? ramPerThread
            : 0,
        );
        ramPerThread = scriptRamCache.get(cacheKey)!;
      }

      const processRam = ramPerThread * process.threads;
      estimatedRam += processRam;

      const aggregate = byScript.get(process.filename) ?? {
        processes: 0,
        threads: 0,
        estimatedRam: 0,
      };
      aggregate.processes++;
      aggregate.threads += process.threads;
      aggregate.estimatedRam += processRam;
      byScript.set(process.filename, aggregate);

      if (isDarknetScript(process.filename)) {
        darknetProcesses++;
        darknetThreads += process.threads;
        darknetRam += processRam;
      }
    }
  }

  const topScripts = [...byScript.entries()]
    .sort((a, b) => b[1].estimatedRam - a[1].estimatedRam)
    .slice(0, 4)
    .map(
      ([filename, stats]) =>
        `${filename} (${stats.processes}p/${stats.threads}t/${stats.estimatedRam.toFixed(1)}GB)`,
    );

  return {
    processes,
    threads,
    estimatedRam,
    darknetProcesses,
    darknetThreads,
    darknetRam,
    topScripts,
  };
}

function isDarknetScript(filename: string): boolean {
  return /(dnet|crawler|labyrinth|phish|loot|\/solve)/i.test(filename);
}

function formatProcessSnapshot(snapshot: ProcessSnapshot): string {
  const topScripts = snapshot.topScripts.join("; ") || "keine laufenden Skripte";
  return (
    `Prozesse=${snapshot.processes} Threads=${snapshot.threads} ` +
    `RAM=${snapshot.estimatedRam.toFixed(1)}GB(geschätzt); ` +
    `Darknet=${snapshot.darknetProcesses}p/${snapshot.darknetThreads}t/` +
    `${snapshot.darknetRam.toFixed(1)}GB; Top=${topScripts}`
  );
}

async function appendPerformanceLog(
  ns: NS,
  entry: string,
  currentSize: number,
): Promise<number> {
  const chunk = `${entry}\n`;
  if (currentSize + chunk.length > MAX_PERFORMANCE_LOG_SIZE) {
    if (ns.fileExists(PERFORMANCE_LOG_FILE, "home")) {
      await ns.write(
        PERFORMANCE_LOG_BACKUP_FILE,
        ns.read(PERFORMANCE_LOG_FILE),
        "w",
      );
    }
    await ns.write(PERFORMANCE_LOG_FILE, "", "w");
    currentSize = 0;
  }

  await ns.write(PERFORMANCE_LOG_FILE, chunk, "a");
  return currentSize + chunk.length;
}

function formatMs(ms: number): string {
  const formatted = `+${ms.toFixed(1)}ms`.padStart(8);
  if (ms > 50) return `${COLOR.RED}${formatted}${COLOR.RESET}`;
  if (ms > 15) return `${COLOR.YELLOW}${formatted}${COLOR.RESET}`;
  return `${COLOR.GREEN}${formatted}${COLOR.RESET}`;
}
