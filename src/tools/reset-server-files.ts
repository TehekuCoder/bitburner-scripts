import { NS } from "@ns";

export async function main(ns: NS): Promise<void> {
  const hostname = ns.getHostname();
  const files = ns.ls(hostname);

  if (!ns.args.includes("--confirm")) {
    ns.tprint(`Reset-Vorschau für ${hostname}: ${files.length} Datei(en) würden gelöscht.`);
    ns.tprint("Zum Löschen erneut mit --confirm starten:");
    ns.tprint("run tools/reset-server-files.js --confirm");
    for (const file of files) ns.tprint(`  ${file}`);
    return;
  }

  let deleted = 0;
  const failed: string[] = [];
  for (const file of files) {
    if (ns.rm(file, hostname)) {
      deleted++;
    } else {
      failed.push(file);
    }
  }

  ns.tprint(`Reset auf ${hostname} abgeschlossen: ${deleted}/${files.length} Datei(en) gelöscht.`);
  ns.tprint("Laufende Skripte wurden nicht beendet.");
  if (failed.length > 0) {
    ns.tprint(`⚠️ Nicht löschbar: ${failed.join(", ")}`);
  }
}
