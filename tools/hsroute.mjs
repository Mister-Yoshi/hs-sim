#!/usr/bin/env node
/* HS Sim – route uit HS Net exporteren voor Unreal Engine 5.
   Gebruikt de echte rekenmotor van de site (hs-net.js) en dezelfde regels als de web-demo (hs-rit3d.js op mister-yoshi.github.io):
   sporen per station (st.sp), eilandperrons 1|2, 3|4 …, kop- of doorgaand station, vertrek/aankomst op stops[].tr/tb via wisselstraten,
   afbuigend st.wv (80, of 100; HSL 160), HTC-seinen, CAB/HTC-borden (ontwerp B) met Eurobalises bij een systeemgrens.

   node tools/hsroute.mjs [--van "Rutledge Centraal"] [--naar "Rutledge Airport"] [--net hsnet.json|URL] [--engine hs-net.js|URL] [--dmi HS_DMI.html|URL] [--uit data/route.json]
     --net     HS Net als bestand (bijv. laatste/hsnet.json uit de branch hs-backups) of URL (standaard de Worker, ?hsnet)
     --engine  hs-net.js als bestand of URL (standaard https://mister-yoshi.github.io/hs-net.js)
     --dmi     HS_DMI.html als bestand of URL (standaard https://mister-yoshi.github.io/HS_DMI.html): de stappen van het
               HTC-cabinesein (CAB) en de keuze daaruit (cabFor) komen uit de echte DMI, nooit uit een kopie hier

   Niets van de DMI of HS Net wordt hier nagebouwd: hs-net.js en de DMI worden gelezen en gebruikt zoals ze zijn.

   Uitvoer (meters): x = langs de route (0 = stopplaats vertrekstation), y = links, z = omhoog. In UE: X = x·100, Y = −y·100, Z = z·100 (cm, Y naar rechts). */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const A = process.argv.slice(2), arg = (k, d) => { const i = A.indexOf("--" + k); return i >= 0 && A[i + 1] ? A[i + 1] : d; };
const WORKER = "https://hs-trein.mitchell-middelbosch.workers.dev/?hsnet=1", ENGINE = "https://mister-yoshi.github.io/hs-net.js";
const read = async (src) => (/^https?:/.test(src) ? (await fetch(src)).text() : fs.readFileSync(src, "utf8"));

/* ---- regels, gelijk aan hs-rit3d.js ---- */
/* het HTC-cabinesein uit de echte DMI halen: de tabel CAB en de functie cabFor worden uit HS_DMI.html gelezen en daar uitgevoerd, zonder iets over te tikken */
export function dmiCab(html) {
  const a = /const\s+CAB\s*=\s*(\[[^;]*\]);/.exec(html), b = /const\s+cabFor\s*=\s*(s=>\{[\s\S]*?return k\});/.exec(html);
  if (!a || !b) throw new Error("CAB of cabFor niet gevonden in HS_DMI.html: is de DMI veranderd? Pas dan alleen dit zoekpatroon aan, niet de regels zelf.");
  const ctx = {}; vm.createContext(ctx); vm.runInContext("var CAB=" + a[1] + ";var cabFor=" + b[1] + ";", ctx, { filename: "HS_DMI.html (CAB, cabFor)" });
  return { CAB: ctx.CAB, cabFor: (s) => ctx.CAB[ctx.cabFor(s)] };
}
export const MAIN = [0, -4.5];
export function yard(n) { n = Math.max(1, n | 0); const y = [0]; for (let i = 1; i < n; i++) y.push(y[i - 1] - (i % 2 ? 12.6 : 4.6)); const c = (y[0] + y[n - 1]) / 2; return y.map((v) => v - c - 2.25); }
export const throatLen = (dy) => Math.min(600, Math.max(200, Math.abs(dy) * 9));
export function signalPlan(L) { const S = [{ x: 50, k: "dep" }], n = Math.max(0, Math.floor((L - 800) / 1600));
  for (let i = 1; i <= n; i++) S.push({ x: Math.round(50 + i * (L - 400) / (n + 1)), k: "blok" }); if (L > 900) S.push({ x: Math.round(L - 320), k: "in" });
  return S.map((s) => Object.assign(s, { n: "A" + String(Math.round(s.x / 100)).padStart(3, "0") })); }
const ss = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const r2 = (v) => Math.round(v * 100) / 100;

export function build(H, van, naar, DMI) {
  if (!DMI) throw new Error("build() heeft de DMI nodig (dmiCab(HS_DMI.html))"); const cabFor = DMI.cabFor;
  const N = H.get(), find = (q) => N.st.find((s) => s.id === q) || N.st.find((s) => [s.n, s.nf].some((x) => (x || "").toLowerCase() === String(q).toLowerCase()));
  const a = find(van), b = find(naar); if (!a || !b) throw new Error("station niet gevonden: " + (!a ? van : naar));
  /* lijn die rechtstreeks rijdt: eerst de Nimbus, dan HST */
  const C = []; N.ln.forEach((l) => { const ids = l.stops.map((s) => s.s); for (let i = 0; i < ids.length - 1; i++) { if (ids[i] === a.id && ids[i + 1] === b.id) C.push({ l, dir: 1, ia: i, ib: i + 1 }); if (ids[i] === b.id && ids[i + 1] === a.id) C.push({ l, dir: -1, ia: i + 1, ib: i }); } });
  const sc = (x) => (x.l.mt === "nimbus" ? 2 : 0) + (x.l.cat === "HS" ? 1 : 0); C.sort((x, y) => sc(y) - sc(x)); const f = C[0];
  if (!f) throw new Error("geen lijn rijdt rechtstreeks van " + a.n + " naar " + b.n);
  const info = (i, st) => { const s = f.l.stops[i], t = parseInt(f.dir === 1 ? s.tr : (s.tb || s.tr), 10) || 1;
    const kop = N.ln.every((l) => { const k = l.stops.findIndex((q) => q.s === st.id); return k < 0 || k === 0 || k === l.stops.length - 1; });
    return { id: st.id, naam: st.n, naamFr: st.nf || st.n, gewest: st.gw || "", n: Math.max(+st.sp || 0, t, 2), sp: t, kop, wv: +st.wv === 100 ? 100 : 80 }; };
  const SA = info(f.ia, a), SB = info(f.ib, b);
  /* spoorstukken om te tekenen (rijden doet de DMI zelf: die bouwt de rit uit HS Net met het bericht dmi.start hieronder) */
  const r = H.routeFor ? H.routeFor(f.l, a.id, b.id) : H.route(a.id, b.id), P = r ? r.path : [a.id, b.id], segs = []; let pos = 0;
  for (let j = 1; j < P.length; j++) { const g = N.sp.find((x) => H.segKey(x.a, x.b) === H.segKey(P[j - 1], P[j])), len = H.km(H.st(P[j - 1]), H.st(P[j])) * 1000, hsl = g && g.t === "hsl";
    segs.push({ a: r2(pos), b: r2(pos + len), v: g ? (+g.v || (hsl ? 300 : 160)) : 160, e: g ? (g.e || (hsl ? "25" : "3")) : "3", p: g ? (g.p || (hsl ? "hcts" : "htc")) : "htc", hsl: !!hsl }); pos += len; }
  const L = pos; if (segs[0].hsl) SA.wv = 160; if (segs[segs.length - 1].hsl) SB.wv = 160;
  /* spoorstuk na het eindstation (voor de systeemgrens) */
  let next = null; { const ids = f.l.stops.map((s) => s.s), k = f.dir === 1 ? f.ib + 1 : f.ib - 1; if (ids[k]) { const g = N.sp.find((x) => H.segKey(x.a, x.b) === H.segKey(b.id, ids[k])); if (g) { const hsl = g.t === "hsl"; next = { naar: H.st(ids[k]).n, v: +g.v || (hsl ? 300 : 160), e: g.e || (hsl ? "25" : "3"), p: g.p || (hsl ? "hcts" : "htc"), hsl }; } } }
  /* wisselstraten en snelheid over afbuigende wissels */
  const ya = yard(SA.n)[Math.min(SA.n, SA.sp) - 1], yb = yard(SB.n)[Math.min(SB.n, SB.sp) - 1];
  const TA = { x0: 40, y: ya, len: throatLen(ya) }, TB = { y: yb, len: throatLen(yb) }; TA.x1 = TA.x0 + TA.len; TB.x1 = L - 300; TB.x0 = TB.x1 - TB.len;
  const lim = []; if (Math.abs(ya) > 0.3) lim.push({ a: -400, b: TA.x1 + 205, v: SA.wv }); if (Math.abs(yb) > 0.3) lim.push({ a: TB.x0 - 5, b: L + 400, v: SB.wv });
  let S2 = segs.map((g) => Object.assign({}, g)); lim.forEach((z) => { const o = []; S2.forEach((g) => { if (z.b <= g.a || z.a >= g.b || z.v >= g.v) { o.push(g); return; }
    if (z.a > g.a) o.push(Object.assign({}, g, { b: z.a })); o.push(Object.assign({}, g, { a: Math.max(g.a, z.a), b: Math.min(g.b, z.b), v: z.v })); if (z.b < g.b) o.push(Object.assign({}, g, { a: z.b })); }); S2 = o; });
  const segAt = (x) => S2.find((g) => x >= g.a && x < g.b) || (x < 0 ? S2[0] : next && x >= L ? next : S2[S2.length - 1]);
  const latY = (x) => (x <= TA.x0 ? TA.y : x < TA.x1 ? TA.y * (1 - ss((x - TA.x0) / TA.len)) : x <= TB.x0 ? 0 : x < TB.x1 ? TB.y * ss((x - TB.x0) / TB.len) : TB.y);
  const X0 = SA.kop ? -262 : -900, X1 = SB.kop ? L + 40 : L + 900;
  /* sporen als lijnen (punten om de 5 m in bochten, alleen begin en eind als ze recht zijn) */
  const sporen = [], line = (id, soort, fy, xa, xb, recht) => { if (xb <= xa) return; const pts = [];
    if (recht) pts.push([r2(xa), r2(fy(xa))], [r2(xb), r2(fy(xb))]); else { for (let x = xa; x < xb; x += 5) pts.push([r2(x), r2(fy(x))]); pts.push([r2(xb), r2(fy(xb))]); }
    sporen.push({ id, soort, pts }); };
  /* ons spoor in stukken: recht perronspoor, wisselstraat, recht doorgaand, wisselstraat, recht perronspoor */
  line("trein-vertrek", "perron", latY, X0, TA.x0, true); line("trein-wissels-vertrek", "wissel", latY, TA.x0, TA.x1, false); line("doorgaand-heen", "doorgaand", latY, TA.x1, TB.x0, true);
  line("trein-wissels-aankomst", "wissel", latY, TB.x0, TB.x1, false); line("trein-aankomst", "perron", latY, TB.x1, X1, true);
  line("doorgaand-terug", "doorgaand", () => MAIN[1], TA.x1, TB.x0, true);
  const emplacement = (Y, sp, kop, x0, x1, side, tag) => Y.forEach((y, i) => { if (i + 1 === sp) return; const m = Math.abs(y - MAIN[0]) <= Math.abs(y - MAIN[1]) ? MAIN[0] : MAIN[1], tl = throatLen(y - m);
    if (side < 0) { line(tag + "-spoor-" + (i + 1), "perron", () => y, kop ? -262 : X0, x1, true); line(tag + "-wissel-" + (i + 1), "wissel", (x) => y + (m - y) * ss((x - x1) / tl), x1, x1 + tl, false); }
    else { line(tag + "-wissel-" + (i + 1), "wissel", (x) => m + (y - m) * ss((x - (x0 - tl)) / tl), x0 - tl, x0, false); line(tag + "-spoor-" + (i + 1), "perron", () => y, x0, kop ? L + 40 : L + 900, true); } });
  const YA = yard(SA.n), YB = yard(SB.n); emplacement(YA, SA.sp, SA.kop, -250, 70, -1, "A"); emplacement(YB, SB.sp, SB.kop, L - 280, L + 20, 1, "B");
  /* perrons (eilanden) */
  const perrons = (Y, x0, x1, st) => { const o = []; for (let i = 0; i < Y.length; i += 2) { const hi = Y[i] - 1.8, lo = i + 1 < Y.length ? Y[i + 1] + 1.8 : Y[i] - 9; o.push({ station: st.naam, sporen: i + 1 < Y.length ? [i + 1, i + 2] : [i + 1], x0, x1, y0: r2(lo), y1: r2(hi), hoogte: 0.76 }); } return o; };
  const PA = perrons(YA, -250, 70, SA), PB = perrons(YB, L - 280, L + 20, SB);
  /* bovenleiding: portalen om de 60 m over alle sporen */
  const yards = [[SA.kop ? -270 : X0, 690, Math.min(...YA, -4.5), Math.max(...YA, 0)], [L - 900, SB.kop ? L + 50 : X1, Math.min(...YB, -4.5), Math.max(...YB, 0)]], portalen = [];
  for (let x = X0; x <= X1; x += 60) { const e = segAt(x).e; if (e !== "3" && e !== "25") continue; let lo = Math.min(MAIN[1], latY(x)), hi = Math.max(MAIN[0], latY(x));
    yards.forEach(([p, q, y0, y1]) => { if (x >= p && x <= q) { lo = Math.min(lo, y0); hi = Math.max(hi, y1); } }); portalen.push({ x, e, ylinks: r2(hi + 3.6), yrechts: r2(lo - 3.7) }); }
  const inYard = (x) => yards.some(([p, q]) => x >= p && x <= q);
  const seinen = signalPlan(L).map((s) => { const c = cabFor(Math.min(segAt(s.x + 1).v, 450)); return { naam: s.n, soort: s.k, x: s.x, y: r2(latY(s.x) + (inYard(s.x) ? 2.3 : 3.0)), beeld: s.k === "dep" ? "r" : c.c, cijfer: s.k === "dep" ? "" : c.t }; });
  const last = S2[S2.length - 1], BORDER = !SB.kop && next && next.p !== last.p ? L + 150 : null;
  const borden = [{ soort: "stopbord", x: r2(L + 1), y: r2(latY(L) + 2.3) }];
  for (let k = 1; k * 1000 < L; k++) borden.push({ soort: "km", tekst: String(k), x: k * 1000, y: r2(latY(k * 1000) + 2.8) });
  const balises = []; if (BORDER) { borden.push({ soort: "systeemgrens", x: BORDER, y: r2(latY(BORDER) + 2.3), boven: next.p === "hcts" ? "CAB" : "HTC", onder: last.p === "hcts" ? "CAB" : "HTC", onderDoorgestreept: true });
    [[BORDER - 500, "BG 1", "aankondiging"], [BORDER, "BG 2", "wissel"]].forEach(([x, n, w]) => [0, 3].forEach((d) => balises.push({ groep: n, rol: w, x: x + d, y: r2(latY(x + d)) }))); }
  const lab = H.lab ? H.lab(f.l, false) : f.l.cat + " " + f.l.nr;
  return { versie: 1, gemaakt: new Date().toISOString(), eenheden: "meter; x langs de route, y links, z omhoog (UE: X=x·100, Y=−y·100, Z=z·100)",
    lijn: { id: f.l.id, label: lab, cat: f.l.cat, nr: f.l.nr, materieel: f.l.mt || "", richting: f.dir }, trein: { soort: "nimbus", naam: "Nimbus TGV", lengte: 202, rijtuigen: 8 },
    lengte: r2(L), van: SA, naar: SB, spoorstukken: S2, daarna: next, wisselstraten: { vertrek: TA, aankomst: TB },
    rijdraadHoogte: 5.65, sporen, perrons: PA.concat(PB), portalen, seinen, borden, balises,
    dmi: { url: "https://mister-yoshi.github.io/HS_DMI.html?hs3d=1", start: { hs3d: "start", line: f.l.id, dir: f.dir, from: SA.id, to: SB.id, train: "nimbus", lim } } };
}

/* ---- opdrachtregel ---- */
if (import.meta.url === "file://" + path.resolve(process.argv[1] || "")) {
  const van = arg("van", "Rutledge Centraal"), naar = arg("naar", "Rutledge Airport"), uit = arg("uit", "data/route-" + (van + "-" + naar).toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".json");
  const ctx = { console, Date, Math, JSON, setTimeout, clearTimeout, fetch }; ctx.window = ctx; ctx.HS = {}; vm.createContext(ctx);
  vm.runInContext(await read(arg("engine", ENGINE)), ctx, { filename: "hs-net.js" });
  const raw = JSON.parse(await read(arg("net", WORKER))), net = raw.net || raw; ctx.HS.net.use(net);
  const DMI = dmiCab(await read(arg("dmi", "https://mister-yoshi.github.io/HS_DMI.html")));
  const R = build(ctx.HS.net, van, naar, DMI); fs.mkdirSync(path.dirname(uit), { recursive: true }); fs.writeFileSync(uit, JSON.stringify(R, null, 1));
  console.log("✓ " + uit + ": " + R.lijn.label + " · " + R.van.naam + " (spoor " + R.van.sp + "/" + R.van.n + (R.van.kop ? ", kopstation" : "") + ") → " + R.naar.naam + " (spoor " + R.naar.sp + "/" + R.naar.n + ") · " + (R.lengte / 1000).toFixed(1) + " km · " + R.sporen.length + " sporen · " + R.seinen.length + " seinen · " + R.portalen.length + " portalen");
}
