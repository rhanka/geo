// Test de confluence d'une normalisation candidate N sur les captures archivées.
// N = dédup sommets consécutifs + découpe aux sommets répétés (auto-tangence)
//     + rotation canonique de chaque anneau + tri canonique.
// Question : N(old_i) == N(new_i) pour les 1446 features ?
import { readFileSync } from "node:fs";

const OLD = "/home/antoinefa/src/geo/.evidence-phase-a/old/out.geojson";
const NEW = "/home/antoinefa/src/geo/.evidence-phase-a/new/out.geojson";

function loadFeatures(path) {
  const lines = readFileSync(path, "utf8").split("\n");
  const feats = [];
  for (let ln = 4; ln < lines.length; ln += 1) {
    let s = lines[ln].trim();
    if (s.endsWith(",")) s = s.slice(0, -1);
    if (!s.startsWith("{")) continue;
    feats.push(JSON.parse(s));
  }
  return feats;
}

const key = (p) => `${p[0]},${p[1]}`;

// dedup consecutive duplicates in the OPEN sequence (positions 0..n-2), then re-close
function dedupRing(ring) {
  const open = ring.slice(0, -1); // drop closure
  const out = [];
  for (const p of open) {
    if (out.length === 0 || key(out[out.length - 1]) !== key(p)) out.push(p);
  }
  out.push(out[0]);
  return out;
}

// split a closed ring at repeated vertices (self-touch points) into simple closed rings.
// Returns array of rings (each closed). If no repeats, returns [ring].
function splitRing(ring) {
  const open = ring.slice(0, -1);
  const n = open.length;
  // positions of each vertex key
  const positions = new Map();
  for (let i = 0; i < n; i += 1) {
    const k = key(open[i]);
    if (!positions.has(k)) positions.set(k, []);
    positions.get(k).push(i);
  }
  const repeated = new Set();
  for (const [, pos] of positions) if (pos.length > 1) for (const p of pos) repeated.add(p);
  if (repeated.size === 0) return [ring];
  // cut points: sorted repeated positions; segments between consecutive cuts (cyclically)
  const cuts = [...repeated].sort((a, b) => a - b);
  const rings = [];
  for (let c = 0; c < cuts.length; c += 1) {
    const start = cuts[c];
    const end = cuts[(c + 1) % cuts.length];
    const seg = [];
    let i = start;
    seg.push(open[i]);
    i = (i + 1) % n;
    while (i !== end) {
      seg.push(open[i]);
      i = (i + 1) % n;
    }
    seg.push(open[end]); // close at the cut vertex
    // seg is open sequence from start..end inclusive; close it
    seg.push(seg[0]);
    if (seg.length >= 4) rings.push(seg); // ignore degenerate <4-point rings? keep for now
    else rings.push(seg);
  }
  return rings;
}

// canonical rotation: start at lexicographically smallest vertex (numeric x then y);
// tie-break: smallest following vertex, etc. (compare full cyclic sequences)
function canonRotate(ring) {
  const open = ring.slice(0, -1);
  const n = open.length;
  let best = 0;
  for (let i = 1; i < n; i += 1) {
    if (cmpCyclic(open, i, best) < 0) best = i;
  }
  const out = [];
  for (let k = 0; k < n; k += 1) out.push(open[(best + k) % n]);
  out.push(out[0]);
  return out;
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

function normalizeGeometry(g) {
  // flatten to rings, dedup, split, canon-rotate each, then sort rings canonically
  const rings = g.type === "Polygon" ? g.coordinates : g.coordinates.flat();
  let out = [];
  for (const r of rings) {
    const d = dedupRing(r);
    for (const s of splitRing(d)) out.push(canonRotate(s));
  }
  // canonical ring ordering: sort by JSON of ring
  out.sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : JSON.stringify(a) > JSON.stringify(b) ? 1 : 0));
  return { type: "MultiPolygon", coordinates: out.map((r) => [r]) };
}

const oldF = loadFeatures(OLD);
const newF = loadFeatures(NEW);
console.log(`loaded old=${oldF.length} new=${newF.length}`);

let converged = 0;
const failures = [];
for (let i = 0; i < oldF.length; i += 1) {
  const a = JSON.stringify(normalizeGeometry(oldF[i].geometry));
  const b = JSON.stringify(normalizeGeometry(newF[i].geometry));
  if (a === b) converged += 1;
  else failures.push(i);
}
console.log(`converged: ${converged}/${oldF.length}`);
console.log(`failures: [${failures.join(",")}]`);
