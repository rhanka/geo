// Analyse au niveau sommet : relation exacte old ring -> new ring pour les 7 features qui diffèrent.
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

function ringsOf(g) {
  return g.type === "Polygon" ? g.coordinates : g.coordinates.flat();
}

// Try to align newRing as oldRing minus deletions, with rotation.
// Returns {ok, startOld, removed:[{pos, vertex, prev, next, kind}]} or null.
function alignSubseq(oldRing, newRing) {
  const n = newRing.length;
  // candidate start positions in oldRing for newRing[0]
  const cands = [];
  for (let i = 0; i < oldRing.length; i += 1) if (key(oldRing[i]) === key(newRing[0])) cands.push(i);
  for (const start of cands) {
    const removed = [];
    let j = start;
    let ok = true;
    for (let i = 0; i < n; i += 1) {
      // advance j until match (deletions in old)
      let guard = 0;
      while (j < oldRing.length && key(oldRing[j]) !== key(newRing[i])) {
        removed.push(j);
        j += 1;
        if (++guard > 64) { ok = false; break; }
      }
      if (!ok) break;
      if (j >= oldRing.length) { ok = false; break; }
      j += 1;
    }
    if (!ok) continue;
    // newRing must be fully consumed; old ring may have leftover tail (wrap-around case) - reject for now
    if (j !== oldRing.length && !(j === oldRing.length)) continue;
    // classify removed vertices
    const info = removed.map((pos) => {
      const v = oldRing[pos];
      const prev = oldRing[(pos - 1 + oldRing.length) % oldRing.length];
      const next = oldRing[(pos + 1) % oldRing.length];
      const isDupPrev = key(v) === key(prev);
      const isDupNext = key(v) === key(next);
      // collinearity: cross product ~ 0
      const cross = (next[0] - prev[0]) * (v[1] - prev[1]) - (next[1] - prev[1]) * (v[0] - prev[0]);
      return { pos, v, dupPrev: isDupPrev, dupNext: isDupNext, cross: Number(cross.toExponential(3)) };
    });
    return { start, removedCount: removed.length, removed: info };
  }
  return null;
}

// Check if oldRing is (cyclically) the concatenation of newRings (split at touch points).
function alignSplit(oldRing, newRings) {
  // newRings: array of rings (each closed). Hypothesis: oldRing rotated == concat(r_i without last point) + [first]
  const parts = newRings.map((r) => r.slice(0, -1)); // drop closing dup
  const concat = parts.flat();
  if (concat.length + 1 !== oldRing.length) return { lengthMismatch: true, concatLen: concat.length + 1, oldLen: oldRing.length };
  // find rotation: oldRing rotated by s must equal concat + [oldRing[s]]
  for (let s = 0; s < oldRing.length; s += 1) {
    let ok = true;
    for (let i = 0; i < concat.length; i += 1) {
      if (key(oldRing[(s + i) % oldRing.length]) !== key(concat[i])) { ok = false; break; }
    }
    if (ok) return { ok: true, rotation: s };
  }
  return { ok: false };
}

for (const idx of IDX) {
  const a = loadFeature(OLD, idx);
  const b = loadFeature(NEW, idx);
  const ra = ringsOf(a.geometry);
  const rb = ringsOf(b.geometry);
  console.log(`\n=== feature ${idx} id=${a.properties.id} old=${a.geometry.type}(${ra.length} rings) new=${b.geometry.type}(${rb.length} rings)`);
  // match identical rings by hash
  const hash = (r) => JSON.stringify(r);
  const usedB = new Set();
  const pairs = [];
  ra.forEach((r, i) => {
    const j = rb.findIndex((c, k) => !usedB.has(k) && hash(c) === hash(r));
    if (j >= 0) { usedB.add(j); pairs.push([i, j, "identical"]); }
    else pairs.push([i, -1, "differs"]);
  });
  const diffOld = pairs.filter((p) => p[2] === "differs").map((p) => p[0]);
  const diffNew = rb.map((_, k) => k).filter((k) => !usedB.has(k));
  console.log(`old rings differing: [${diffOld.join(",")}]  new rings unmatched: [${diffNew.join(",")}]`);
  for (const i of diffOld) {
    // try subseq alignment against each unmatched new ring
    for (const k of diffNew) {
      const sub = alignSubseq(ra[i], rb[k]);
      if (sub) {
        console.log(`  old ring ${i} (n=${ra[i].length}) -> new ring ${k} (n=${rb[k].length}) as SUBSEQ: start=${sub.start} removed=${sub.removedCount}`);
        console.log(`    removed detail: ${JSON.stringify(sub.removed)}`);
      }
    }
    // try split: old ring i == concat of several new rings?
    if (diffNew.length >= 1) {
      // try all subsets of unmatched new rings up to size 3 (greedy: all unmatched)
      const split = alignSplit(ra[i], diffNew.map((k) => rb[k]));
      console.log(`  old ring ${i} vs split of new rings [${diffNew.join(",")}]: ${JSON.stringify(split)}`);
    }
  }
}
