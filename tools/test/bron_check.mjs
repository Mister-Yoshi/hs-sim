#!/usr/bin/env node
/* HS Sim – controle: de DMI en HS Net worden NOOIT nagebouwd of gekopieerd in deze repo (zie CLAUDE.md).
   Faalt als er een kopie van HS_DMI.html of hs-net.js staat, of code die stukken van de DMI of de rekenmotor van HS Net definieert.
   node tools/test/bron_check.mjs   (ook op GitHub bij elke push: .github/workflows/bron.yml) */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const SKIP = new Set([".git", "node_modules", "Binaries", "Intermediate", "Saved", "DerivedDataCache"]);
const SELF = path.relative(ROOT, new URL(import.meta.url).pathname);
const TEKST = /\.(m?js|ts|html?|py|cpp|h|hpp|cs|json|ini|txt|md)$/i;
/* bestandsnamen die nooit in deze repo mogen */
const NAMEN = [/^hs_dmi.*\.html?$/i, /^hs-net.*\.js$/i, /^hs_net.*\.html?$/i];
/* definities uit de DMI en uit hs-net.js (in welke taal dan ook) */
const CODE = [
  [/\bconst\s+CAB\s*=\s*\[/, "cabinesein-tabel CAB van de DMI"],
  [/\b(const|let|var)\s+cabFor\s*=\s*\(?\s*s\s*\)?\s*=>/, "cabFor van de DMI"],
  [/\bconst\s+TRAINS\s*=\s*\{/, "treintabel TRAINS van de DMI"],
  [/\bfunction\s+(htcV|rtBuild|rtStep|rtAuto|setCab|swLvl|startTr|doTr|lvlTap)\s*\(/, "DMI-functie"],
  [/\b(void|float|double|int|bool|def)\s+[A-Za-z_:]*(HtcV|RtBuild|RtStep|SetCab|SwLvl|StartTr|BrakeCurve|htc_v|rt_build|rt_step|set_cab|sw_lvl)\s*\(/, "nagebouwde DMI-functie"],
  [/\bfunction\s+(segMin|legMin|legKm|departures|trips|offsets|routeFor|nxApply|disCalc|ttSlots)\s*\(/, "functie van de rekenmotor hs-net.js"],
  [/\bw\.HS\.net\s*=\s*\{/, "de rekenmotor hs-net.js"],
];
const fout = [];
(function loop(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (SKIP.has(e.name)) continue; const p = path.join(d, e.name), rel = path.relative(ROOT, p);
  if (e.isDirectory()) { loop(p); continue; }
  if (NAMEN.some((r) => r.test(e.name))) fout.push(rel + ": kopie van een bronbestand van de site (" + e.name + ")");
  if (rel === SELF || !TEKST.test(e.name) || fs.statSync(p).size > 5e6) continue;
  const s = fs.readFileSync(p, "utf8"); CODE.forEach(([r, w]) => { const m = r.exec(s); if (m) fout.push(rel + ": " + w + " (" + m[0].trim() + ")"); }); } })(ROOT);
if (fout.length) { console.error("✗ De DMI of HS Net is nagebouwd of gekopieerd. Dat mag NOOIT (CLAUDE.md). Gebruik de echte bron via de brug of door hem te lezen:\n  " + fout.join("\n  ")); process.exit(1); }
console.log("✓ geen kopie of nagebouwde code van de DMI of HS Net gevonden");
