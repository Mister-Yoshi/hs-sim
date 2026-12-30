#!/usr/bin/env node
/* HS Sim – het Nimbus-model van de site (hs-nimbus3d.js) exporteren als glTF (.glb) voor Unreal Engine 5.
   Het model wordt in code gebouwd met canvas-texturen, dus het draait even in een echte browser (Playwright + Chromium).

   node tools/nimbus-export.mjs [--site ../mister-yoshi.github.io] [--uit export/nimbus.glb]
     --site  map met een kopie van de site (branch HS-Look): hs-nimbus3d.js en lib/three/ worden daaruit geladen

   Het model staat in glTF-assen: Y omhoog, lengte langs +X (neus van rijtuig 1 op x = 0, de rest naar +X), meters.
   UE5 zet dat bij het importeren (Interchange glTF) zelf om naar Z omhoog en centimeters. Per rijtuig een eigen knoop
   (Rijtuig 1 … 8); stroomafnemers en deuren zijn losse knopen, zodat je ze in UE kunt laten bewegen. */
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { createRequire } from "node:module";

const A = process.argv.slice(2), arg = (k, d) => { const i = A.indexOf("--" + k); return i >= 0 && A[i + 1] ? A[i + 1] : d; };
const SITE = path.resolve(arg("site", "../mister-yoshi.github.io")), UIT = path.resolve(arg("uit", "export/nimbus.glb")), VENDOR = path.join(path.dirname(new URL(import.meta.url).pathname), "vendor");
const require = createRequire(import.meta.url); let chromium; try { ({ chromium } = require("playwright")); } catch (e) { console.error("Playwright ontbreekt: npm install (in tools/) of npx playwright install chromium"); process.exit(1); }
if (!fs.existsSync(path.join(SITE, "hs-nimbus3d.js"))) { console.error("hs-nimbus3d.js niet gevonden in " + SITE + " (gebruik --site)"); process.exit(1); }

const TYPES = { ".html": "text/html", ".js": "text/javascript" };
const PAGE = `<!doctype html><meta charset="utf-8"><script type="module">
import * as THREE from "./lib/three/three.module.min.js";
import { GLTFExporter } from "./lib/three/GLTFExporter.js";
import { buildNimbus, setPan, setDoors } from "./hs-nimbus3d.js";
const g = buildNimbus(); setPan(g, 0); setDoors(g, 0);
g.name = "Nimbus TGV"; (g.userData.cars || []).forEach((c, i) => c.name = "Rijtuig " + (i + 1));
(g.userData.pans || []).forEach((p, i) => { ["a1", "a2", "head", "horns"].forEach((k) => { if (p[k]) p[k].name = "Stroomafnemer " + (i + 1) + " " + k; }); });
(g.userData.doors || []).forEach((d, i) => { if (d.m) d.m.name = "Deur " + (i + 1); });
const L = g.userData.length; g.userData = { lengte: L, rijtuigen: (g.userData.cars || []).length, bron: "hs-nimbus3d.js (mister-yoshi.github.io)" };
const root = new THREE.Group(); root.name = "Nimbus"; root.rotation.x = -Math.PI / 2; root.add(g);   /* model is Z-omhoog gebouwd, glTF is Y-omhoog */
new GLTFExporter().parse(root, (buf) => { const b = new Uint8Array(buf); let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); window.__glb = btoa(s); window.__len = L; },
  (e) => { window.__err = String(e); }, { binary: true, onlyVisible: true, maxTextureSize: 2048 });
</script>`;
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]);
  if (u === "/" || u === "/export.html") { r.writeHead(200, { "content-type": "text/html" }); return r.end(PAGE); }
  const p = /^\/lib\/three\/(GLTFExporter|TextureUtils)\.js$/.test(u) ? path.join(VENDOR, path.basename(u)) : path.join(SITE, u);
  if (!p.startsWith(SITE) && !p.startsWith(VENDOR) || !fs.existsSync(p)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": TYPES[path.extname(p)] || "application/octet-stream" }); fs.createReadStream(p).pipe(r); });
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const o = { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }; if (process.env.CHROME) o.executablePath = process.env.CHROME;
const b = await chromium.launch(o), p = await b.newPage(); p.on("pageerror", (e) => console.error("pagina:", e.message));
await p.goto("http://127.0.0.1:" + srv.address().port + "/export.html");
await p.waitForFunction(() => window.__glb || window.__err, null, { timeout: 180000 });
const res = await p.evaluate(() => ({ glb: window.__glb, err: window.__err, len: window.__len }));
await b.close(); srv.close();
if (res.err) { console.error("export mislukt: " + res.err); process.exit(1); }
fs.mkdirSync(path.dirname(UIT), { recursive: true }); fs.writeFileSync(UIT, Buffer.from(res.glb, "base64"));
console.log("✓ " + path.relative(process.cwd(), UIT) + ": Nimbus TGV, " + res.len.toFixed(1) + " m, " + (fs.statSync(UIT).size / 1048576).toFixed(1) + " MB");
