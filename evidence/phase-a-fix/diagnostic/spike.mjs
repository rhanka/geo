// Examen ciblé : représentation du "spike" (218) et des sommets en trop (171) dans old vs new.
import { readFileSync } from "node:fs";

const OLD = "/home/antoinefa/src/geo/.evidence-phase-a/old/out.geojson";
const NEW = "/home/antoinefa/src/geo/.evidence-phase-a/new/out.geojson";

function loadFeature(path, idx) {
  const lines = readFileSync(path, "utf8").split("\n");
  let s = lines[4 + idx].trim();
  if (s.endsWith(",")) s = s.slice(0, -1);
  return JSON.parse(s);
}
const key = (p) => `${p[0]},${p[1]}`;
const fmt = (p) => `(${p[0]},${p[1]})`;

// --- feature 218: spike points A,B in new ring1 ---
{
  const a = loadFeature(OLD, 218);
  const b = loadFeature(NEW, 218);
  const newRings = b.geometry.type === "Polygon" ? b.geometry.coordinates : b.geometry.coordinates.flat();
  const spike = newRings[1];
  console.log("NEW 218 ring1 (spike):", JSON.stringify(spike));
  const A = spike[0];
  const B = spike[1];
  const oldRing0 = a.geometry.coordinates[0];
  console.log(`OLD 218 ring0 n=${oldRing0.length}; occurrences of A=${fmt(A)} and B=${fmt(B)}:`);
  for (let i = 0; i < oldRing0.length; i += 1) {
    if (key(oldRing0[i]) === key(A) || key(oldRing0[i]) === key(B)) {
      const ctx = [];
      for (let k = Math.max(0, i - 3); k <= Math.min(oldRing0.length - 1, i + 3); k += 1) ctx.push(`${k}:${fmt(oldRing0[k])}`);
      console.log(`  pos ${i}: ${ctx.join(" ")}`);
    }
  }
  const newRing0 = newRings[0];
  console.log(`NEW 218 ring0 n=${newRing0.length}; occurrences of A/B:`);
  for (let i = 0; i < newRing0.length; i += 1) {
    if (key(newRing0[i]) === key(A) || key(newRing0[i]) === key(B)) {
      const ctx = [];
      for (let k = Math.max(0, i - 3); k <= Math.min(newRing0.length - 1, i + 3); k += 1) ctx.push(`${k}:${fmt(newRing0[k])}`);
      console.log(`  pos ${i}: ${ctx.join(" ")}`);
    }
  }
}

// --- feature 171: align old ring0 vs new ring0 after dedup, find extra vertices, check collinearity ---
{
  const a = loadFeature(OLD, 171);
  const b = loadFeature(NEW, 171);
  const oldRing = a.geometry.coordinates[0];
  const newRing = (b.geometry.type === "Polygon" ? b.geometry.coordinates : b.geometry.coordinates.flat())[0];
  // dedup old
  const dedup = (ring) => {
    const open = ring.slice(0, -1);
    const out = [];
    for (const p of open) if (out.length === 0 || key(out[out.length - 1]) !== key(p)) out.push(p);
    out.push(out[0]);
    return out;
  };
  const od = dedup(oldRing);
  console.log(`\n171: old ring0 n=${oldRing.length} dedup n=${od.length}; new ring0 n=${newRing.length}`);
  // align: new ring should be subsequence of od (cyclic). find start
  const startCands = [];
  for (let i = 0; i < od.length - 1; i += 1) if (key(od[i]) === key(newRing[0])) startCands.push(i);
  console.log("start candidates:", startCands);
  for (const start of startCands) {
    const removed = [];
    let j = start;
    let ok = true;
    for (let i = 0; i < newRing.length - 1; i += 1) {
      let guard = 0;
      while (j < od.length - 1 && key(od[j]) !== key(newRing[i])) { removed.push(j); j += 1; if (++guard > 32) { ok = false; break; } }
      if (!ok) break;
      if (j >= od.length - 1) { ok = false; break; }
      j += 1;
    }
    if (!ok) { console.log(`start=${start}: alignment failed`); continue; }
    console.log(`start=${start}: removed ${removed.length} vertices from old-dedup:`);
    for (const pos of removed) {
      const v = od[pos];
      const prev = od[(pos - 1 + od.length - 1) % (od.length - 1)];
      const next = od[(pos + 1) % (od.length - 1)];
      const cross = (next[0] - prev[0]) * (v[1] - prev[1]) - (next[1] - prev[1]) * (v[0] - prev[0]);
      const dupPrev = key(v) === key(prev);
      console.log(`  pos ${pos}: v=${fmt(v)} prev=${fmt(prev)} next=${fmt(next)} dupPrev=${dupPrev} cross=${cross.toExponential(6)}`);
    }
  }
}
