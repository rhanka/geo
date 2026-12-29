// Diagnostic ciblé Phase A : diff structurel old/ vs new/ sur les captures archivées.
// Une feature par ligne (ligne 5 = index 0). Lecture en streaming, une ligne à la fois.
import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";
import { createInterface } from "node:readline";

const OLD = "/home/antoinefa/src/geo/.evidence-phase-a/old/out.geojson";
const NEW = "/home/antoinefa/src/geo/.evidence-phase-a/new/out.geojson";

const sha = (s) => createHash("sha256").update(s).digest("hex");

async function loadFeatures(path) {
  const features = [];
  const rl = createInterface({ input: createReadStream(path), crlfDelay: Infinity });
  let lineNo = 0;
  for await (const line of rl) {
    lineNo += 1;
    if (lineNo < 5) continue;
    let s = line.trim();
    if (s.endsWith(",")) s = s.slice(0, -1);
    if (!s.startsWith("{")) continue; // footer ] }
    features.push(JSON.parse(s));
  }
  return features;
}

function canonical(value) {
  if (value === null) return "null";
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "boolean") return String(value);
  if (typeof value === "number") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
}

// nested length structure of coordinates
function structure(coords) {
  if (!Array.isArray(coords)) return "num";
  return `[${coords.map(structure).join(",")}]`;
}

function maxDelta(a, b) {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b);
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return null;
  let max = 0;
  for (let i = 0; i < a.length; i += 1) {
    const d = maxDelta(a[i], b[i]);
    if (d === null) return null;
    max = Math.max(max, d);
  }
  return max;
}

function ringInfo(ring) {
  let area2 = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    area2 += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  return {
    n: ring.length,
    signedArea: area2 / 2,
    first: ring[0],
    bbox: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map((v) => Number(v.toFixed(7))),
    hash: sha(JSON.stringify(ring)),
    closed: JSON.stringify(ring[0]) === JSON.stringify(ring[ring.length - 1]),
  };
}

function geomRings(geom) {
  // returns { type, polygons: [ [ringInfo...] ] }
  if (geom.type === "Polygon") return { type: geom.type, polygons: [geom.coordinates.map(ringInfo)] };
  return { type: geom.type, polygons: geom.coordinates.map((poly) => poly.map(ringInfo)) };
}

const oldF = await loadFeatures(OLD);
const newF = await loadFeatures(NEW);
console.log(`features: old=${oldF.length} new=${newF.length}`);

const typeHist = (fs) => fs.reduce((m, f) => ((m[f.geometry.type] = (m[f.geometry.type] || 0) + 1), m), {});
console.log("type histogram old:", JSON.stringify(typeHist(oldF)));
console.log("type histogram new:", JSON.stringify(typeHist(newF)));

const diffs = [];
for (let i = 0; i < oldF.length; i += 1) {
  const a = oldF[i];
  const b = newF[i];
  const propsDiff = canonical(a.properties) !== canonical(b.properties);
  const typeDiff = a.geometry.type !== b.geometry.type;
  const coordsDiff = sha(JSON.stringify(a.geometry.coordinates)) !== sha(JSON.stringify(b.geometry.coordinates));
  if (!propsDiff && !typeDiff && !coordsDiff) continue;
  const delta = maxDelta(a.geometry.coordinates, b.geometry.coordinates);
  diffs.push({
    index: i,
    id: a.properties.id,
    zonage: a.properties.zonage,
    propsDiff,
    typeDiff,
    oldType: a.geometry.type,
    newType: b.geometry.type,
    structDiff: structure(a.geometry.coordinates) !== structure(b.geometry.coordinates),
    maxDelta: delta === null ? "vertex structure differs" : delta,
    oldStruct: structure(a.geometry.coordinates).slice(0, 120),
    newStruct: structure(b.geometry.coordinates).slice(0, 120),
  });
}
console.log(`\n== ${diffs.length} features with any diff ==`);
for (const d of diffs) console.log(JSON.stringify(d));

// ring-level detail for the differing features
console.log("\n== ring detail ==");
for (const d of diffs) {
  const a = geomRings(oldF[d.index].geometry);
  const b = geomRings(newF[d.index].geometry);
  console.log(`\n--- feature ${d.index} (id=${d.id}, zonage=${d.zonage}) old=${a.type} new=${b.type}`);
  const flat = (g) => g.polygons.flat();
  const ra = flat(a);
  const rb = flat(b);
  console.log(`old: polygons=${a.polygons.length} rings=${ra.length} vertices=${ra.reduce((s, r) => s + r.n, 0)}`);
  console.log(`new: polygons=${b.polygons.length} rings=${rb.length} vertices=${rb.reduce((s, r) => s + r.n, 0)}`);
  const usedB = new Set();
  ra.forEach((r, i) => {
    const j = rb.findIndex((cand, k) => !usedB.has(k) && cand.hash === r.hash);
    if (j >= 0) {
      usedB.add(j);
      console.log(`  old ring ${i}: n=${r.n} area=${r.signedArea.toFixed(10)} MATCHES new ring ${j}`);
    } else {
      // best candidate by |area| closeness
      let best = -1;
      let bestScore = Infinity;
      rb.forEach((cand, k) => {
        if (usedB.has(k)) return;
        const score = Math.abs(Math.abs(cand.signedArea) - Math.abs(r.signedArea)) + (cand.n === r.n ? 0 : 1e9);
        if (score < bestScore) { bestScore = score; best = k; }
      });
      const cand = rb[best];
      console.log(`  old ring ${i}: n=${r.n} area=${r.signedArea.toFixed(10)} first=${JSON.stringify(r.first)} bbox=${JSON.stringify(r.bbox)} closed=${r.closed} -> NO exact match; closest new ring ${best}: n=${cand.n} area=${cand.signedArea.toFixed(10)} first=${JSON.stringify(cand.first)} bbox=${JSON.stringify(cand.bbox)} closed=${cand.closed}`);
      usedB.add(best);
    }
  });
  rb.forEach((r, k) => {
    if (!usedB.has(k)) console.log(`  new ring ${k} unmatched: n=${r.n} area=${r.signedArea.toFixed(10)} first=${JSON.stringify(r.first)} bbox=${JSON.stringify(r.bbox)}`);
  });
}
