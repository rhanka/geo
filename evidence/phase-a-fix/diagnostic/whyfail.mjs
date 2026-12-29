// Pourquoi N(old) != N(new) sur les 7 features ? Comparer les multisets d'anneaux normalisés.
import { readFileSync } from "node:fs";

const OLD = "/home/antoinefa/src/geo/.evidence-phase-a/old/out.geojson";
const NEW = "/home/antoinefa/src/geo/.evidence-phase-a/new/out.geojson";
const IDX = [171, 218, 245, 264, 369, 380, 1363];

function loadFeature(path, idx) {
  const lines = readFileSync(path, "utf8").split("\n");
  let s = lines[4 + idx].trim();
  if (s.endsWith(",")) s = s.slice(0, -1);
  return JSON.parse(s);
}
const key = (p) => `${p[0]},${p[1]}`;

function dedupRing(ring) {
  const open = ring.slice(0, -1);
  const out = [];
  for (const p of open) if (out.length === 0 || key(out[out.length - 1]) !== key(p)) out.push(p);
  out.push(out[0]);
  return out;
}
function splitRing(ring) {
  const open = ring.slice(0, -1);
  const n = open.length;
  const positions = new Map();
  for (let i = 0; i < n; i += 1) {
    const k = key(open[i]);
    if (!positions.has(k)) positions.set(k, []);
    positions.get(k).push(i);
  }
  const repeated = new Set();
  for (const [, pos] of positions) if (pos.length > 1) for (const p of pos) repeated.add(p);
  if (repeated.size === 0) return [ring];
  const cuts = [...repeated].sort((a, b) => a - b);
  const rings = [];
  for (let c = 0; c < cuts.length; c += 1) {
    const start = cuts[c];
    const end = cuts[(c + 1) % cuts.length];
    const seg = [open[start]];
    let i = (start + 1) % n;
    while (i !== end) { seg.push(open[i]); i = (i + 1) % n; }
    seg.push(open[end]);
    seg.push(seg[0]);
    rings.push(seg);
  }
  return rings;
}
function cmpCyclic(open, a, b) {
  const n = open.length;
  for (let k = 0; k < n; k += 1) {
    const pa = open[(a + k) % n];
    const pb = open[(b + k) % n];
    if (pa[0] !== pb[0]) return pa[0] - pb[0];
    if (pa[1] !== pb[1]) return pa[1] - pb[1];
  }
  return 0;
}
function canonRotate(ring) {
  const open = ring.slice(0, -1);
  const n = open.length;
  let best = 0;
  for (let i = 1; i < n; i += 1) if (cmpCyclic(open, i, best) < 0) best = i;
  const out = [];
  for (let k = 0; k < n; k += 1) out.push(open[(best + k) % n]);
  out.push(out[0]);
  return out;
}
function area(ring) {
  let a = 0;
  for (let i = 0; i < ring.length - 1; i += 1) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return a / 2;
}
function normRings(g) {
  const rings = g.type === "Polygon" ? g.coordinates : g.coordinates.flat();
  const out = [];
  for (const r of rings) for (const s of splitRing(dedupRing(r))) out.push(canonRotate(s));
  return out;
}
const sig = (r) => JSON.stringify(r);

for (const idx of IDX) {
  const a = loadFeature(OLD, idx);
  const b = loadFeature(NEW, idx);
  const ra = normRings(a.geometry);
  const rb = normRings(b.geometry);
  const setB = new Map();
  rb.forEach((r) => setB.set(sig(r), (setB.get(sig(r)) || 0) + 1));
  const unmatchedA = [];
  for (const r of ra) {
    const k = sig(r);
    if (setB.get(k)) setB.set(k, setB.get(k) - 1);
    else unmatchedA.push(r);
  }
  const unmatchedB = [];
  for (const [k, c] of setB) if (c > 0) unmatchedB.push(JSON.parse(k));
  console.log(`\n=== feature ${idx}: normRings old=${ra.length} new=${rb.length}; unmatched old=${unmatchedA.length} new=${unmatchedB.length}`);
  for (const r of unmatchedA.slice(0, 6)) {
    console.log(`  OLD-only ring: n=${r.length} area=${area(r).toExponential(6)} first=${JSON.stringify(r[0])}`);
  }
  for (const r of unmatchedB.slice(0, 6)) {
    console.log(`  NEW-only ring: n=${r.length} area=${area(r).toExponential(6)} first=${JSON.stringify(r[0])}`);
  }
}
