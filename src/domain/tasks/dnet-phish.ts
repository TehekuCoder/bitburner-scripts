import { NS } from "@ns";
import { LoggerClient } from "/infrastructure/logging/logger-client.js";
import { instrumentDnetApi } from "/infrastructure/runtime/dnet-performance.js";

export async function main(ns: NS): Promise<void> {
  ns = instrumentDnetApi(ns);
  ns.disableLog("ALL");
  const currentHost = ns.getHostname();
  const logger = new LoggerClient(ns, `PHISH-${currentHost}`);
  const targetArgument = ns.args[0];
  const targetCharisma =
    targetArgument === undefined ? null : Number(targetArgument);

  if (
    targetCharisma !== null &&
    (!Number.isFinite(targetCharisma) || targetCharisma < 0)
  ) {
    throw new Error(`Ungültiges Charisma-Ziel: ${String(targetArgument)}`);
  }
  if (currentHost === "home") {
    throw new Error("DNet-Phishing kann nur auf einem Darknet-Server laufen.");
  }

  try {
    const reallocation = await ns.dnet.memoryReallocation(currentHost);
    if (!reallocation.success) {
      logger.warn(
        `RAM-Reallokation auf ${currentHost} nicht erfolgreich: ${reallocation.message}`,
      );
    }

    if (targetCharisma === null) {
      const result = await ns.dnet.phishingAttack();
      if (!result.success) {
        logger.warn(`Phishing auf ${currentHost} fehlgeschlagen: ${result.message}`);
      } else {
        logger.success(`Phishing auf ${currentHost} erfolgreich.`);
      }
      return;
    }

    let attempts = 0;
    let lastReportedMilestone = Math.floor(
      ns.getPlayer().skills.charisma / 10,
    );
    while (ns.getPlayer().skills.charisma < targetCharisma) {
      const result = await ns.dnet.phishingAttack();
      attempts++;
      const charisma = ns.getPlayer().skills.charisma;
      const milestone = Math.floor(charisma / 10);

      if (charisma >= targetCharisma) {
        logger.success(
          `DNet-Charisma-Ziel ${targetCharisma} auf ${currentHost} erreicht (${charisma.toFixed(1)}).`,
        );
        return;
      }
      if (milestone > lastReportedMilestone) {
        logger.info(
          `DNet-Charisma auf ${currentHost}: ${charisma.toFixed(1)}/${targetCharisma}.`,
        );
        lastReportedMilestone = milestone;
      } else if (attempts % 10 === 0) {
        logger.info(
          `DNet-Charisma-Farming auf ${currentHost} läuft (${charisma.toFixed(1)}/${targetCharisma}); letzter Versuch: ${result.message}.`,
        );
      }

      await ns.sleep(1_000);
    }
  } catch (error) {
    logger.error(`Darknet-Phishing auf ${currentHost} fehlgeschlagen: ${String(error)}`);
  }
}