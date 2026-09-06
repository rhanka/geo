/**
 * run-luna-terra-normes-bench — vision/OCR QUALITY bench for **gpt-5.6-luna** and
 * **gpt-5.6-terra** on the `qc-zonage-norms` GOLD corpus, via the **CODEX CLI**
 * (CLI-enrolled accounts — NOT the local gateway `:3002`). This is a strict MIRROR
 * of `run-gpt55-ocr-bench` / `run-agy-normes-bench`: the ONLY substantive change is
 * the vision engine (codex `-m gpt-5.6-luna` / `-m gpt-5.6-terra` instead of
 * `-m gpt-5.5`, resp. `agy -p` / `claude -p`). It reuses, unchanged:
 *   - SAME sample: `work/bench/sample-20.json` (+ per-slug `windows.json`);
 *   - SAME transport lib: `grille-gpt55-codex.ts` (render → `codex exec` → parse →
 *     `mapClaudeExtractionToZones`, which calls the FROZEN `buildVisionField` guard);
 *   - SAME correctness metric: `crossValidateZoneCodes` vs the muni SIG grille;
 *   - SAME anti-invention guard: `buildVisionField` (verbatim-or-null) — a fabricated
 *     value is STRUCTURALLY impossible; we still MEASURE breaches (must be 0 to pass);
 *   - SAME reference field metrics as `run-ocr-bench`: zones, fields published at
 *     confidence ≥ PUBLISH_THRESHOLD (0.85), fields below/refused, false values.
 *
 * QUALITY AXIS ONLY. CLI-enrolled vision is free at the account quota — there is NO
 * cost axis, NO budget gate. Token counts are kept as an indicative note only.
 *
 * ANTI-POLLUTION (bench-only): reads S3 truth-ground READ-ONLY (SIG grille + norms
 * manifest), NEVER deposits, NEVER touches coverage-matrix / provenance. All output
 * lands under `work/bench/` (raw + detailed md) and `work/coverage/` (report md).
 *
 * Usage (committed runner):
 *   npx tsx acquisition/src/bench/run-luna-terra-normes-bench.ts --smoke
 *   npx tsx acquisition/src/bench/run-luna-terra-normes-bench.ts --probe
 *   npx tsx acquisition/src/bench/run-luna-terra-normes-bench.ts \
 *      [--sample work/bench/sample-20.json] [--slugs a,b,c] \
 *      [--models gpt-5.6-luna,gpt-5.6-terra] [--max-pages 2] [--lanes 1] [--dpi 150] \
 *      [--limit N] [--timeout-ms 240000] [--effort xhigh] [--out work/bench] \
 *      [--resume] [--dump-raw]
 */
import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  extractGrilleGpt55FromPdf,
  runGpt55Vision,
  Gpt55UsageLimitError,
  type CodexUsage,
} from "../lib/grille-gpt55-codex.js";
import { renderPageToPng } from "../lib/grille-claude-cli.js";
import {
  pickWindow,
  loadWindows,
  localGrille as findGrille,
} from "./normes-bench-window.js";
import {
  PUBLISH_THRESHOLD,
  type NormFieldT,
  type ZoneNormsT,
} from "../../../packages/qc-sources/src/sources/grille-specifications-parser.js";

import { s3Client, getBytes, exists } from "../lib/s3.js";
import {
  crossValidateZoneCodes,
  publishedFieldPct,
  resolveGridKey,
  normsKey,
  ZONAGE_NORMS_MANIFEST_KEY,
  type CrossValResult,
} from "../lib/zonage-norms.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "..", "..", "..");
const WORK = join(REPO, "work", "zonage-norms");
const BENCH_DIR = join(REPO, "work", "bench");
const COVERAGE_REPORT = join(REPO, "work", "coverage", "BENCH-VISION-LUNA-TERRA.md");

const DEFAULT_MODELS = ["gpt-5.6-luna", "gpt-5.6-terra"];

// ── args ────────────────────────────────────────────────────────────────────
function arg(k: string, def?: string): string | undefined {
  const i = process.argv.indexOf(`--${k}`);
  return i >= 0 ? process.argv[i + 1] : def;
}
function has(k: string): boolean {
  return process.argv.includes(`--${k}`);
}
function methodeFor(model: string): string {
  return `codex/${model}-vision`;
}

interface ManEntry {
  slug: string;
  unique_zone_codes?: number;
  published_field_pct?: number;
  methode?: string;
}

interface BenchRow {
  slug: string;
  model: string;
  methode: string;
  pdfPages: number;
  textChars: number;
  layout: string;
  windowFirst: number;
  windowLast: number;
  gridFound: boolean;
  sigZoneCodes: number;
  pagesRead: number;
  pagesFailed: number;
  zonesRead: number;
  // run-ocr-bench field metrics (the reference quality axis)
  fieldsTotal: number;
  fieldsPublished: number; // value !== null AND confidence >= PUBLISH_THRESHOLD
  fieldsBelow: number; // present field but null / below threshold → escalation
  falseValues: number; // published value NOT verbatim in raw (anti-invention breach)
  // correctness vs SIG (vérité-terrain)
  uniqueCodes: number;
  overlap: number;
  numericBridged: number;
  recoupExtracted: number;
  recoupSig: number;
  publishedFieldPct: number;
  hallucinationCodes: string[];
  // indicative consumption (NOT a gate — CLI-enrolled = free)
  inTokens: number;
  outTokens: number;
  reasoningTokens: number;
  seconds: number;
  // existing deposit reference (known-good)
  existingUniqueCodes: number;
  existingPublishedPct: number;
  existingMethode: string;
  rateLimited: boolean;
  error?: string;
  reasons: string[];
}

// ───────────────────────────────────────────────────────────────────────────
//  Reference field metrics — copied verbatim from run-ocr-bench.ts so the
//  quality axis is measured IDENTICALLY (zones, published ≥0.85, below, false).
// ───────────────────────────────────────────────────────────────────────────

function allFields(z: ZoneNormsT): NormFieldT[] {
  return [
    z.densite,
    z.hauteur_max,
    z.frontage_min,
    z.superficie_min,
    z.marges.avant_min,
    z.marges.laterale_min,
    z.marges.arriere_min,
  ].filter((f): f is NormFieldT => f !== null);
}

/** Anti-invention check: a published value's text must appear verbatim in raw. */
function valueAppearsInRaw(f: NormFieldT): boolean {
  if (f.value === null) return true; // null can never be a fabrication
  const raw = (f.raw ?? "").replace(/\s/g, "").replace(/,/g, ".");
  const v = String(f.value);
  if (raw.includes(v)) return true;
  const vAlt = v.includes(".") ? v : `${v}.`;
  return raw.includes(vAlt) || raw.includes(v.replace(/\.0$/, ""));
}

interface FieldSummary {
  fieldsTotal: number;
  fieldsPublished: number;
  fieldsBelow: number;
  falseValues: number;
}

function summariseFields(zones: ZoneNormsT[]): FieldSummary {
  let total = 0;
  let published = 0;
  let below = 0;
  let falseV = 0;
  for (const z of zones) {
    for (const f of allFields(z)) {
      total++;
      const isPub = f.value !== null && f.confidence >= PUBLISH_THRESHOLD;
      if (isPub) {
        published++;
        if (!valueAppearsInRaw(f)) falseV++;
      } else {
        below++;
      }
    }
  }
  return { fieldsTotal: total, fieldsPublished: published, fieldsBelow: below, falseValues: falseV };
}

// ── merge by zone code across pages (keep the most-published reading) ──────────
function publishedCount(z: ZoneNormsT): number {
  const fs = [
    z.densite, z.hauteur_min, z.hauteur_max, z.frontage_min, z.superficie_min,
    z.marges.avant_min, z.marges.laterale_min, z.marges.arriere_min,
  ];
  return fs.filter((f) => f && f.value !== null).length;
}
function mergeByZone(zones: ZoneNormsT[]): ZoneNormsT[] {
  const byZone = new Map<string, ZoneNormsT>();
  for (const zn of zones) {
    const k = zn.zone_code.toUpperCase().replace(/\s+/g, "");
    const prev = byZone.get(k);
    if (!prev || publishedCount(zn) > publishedCount(prev)) byZone.set(k, zn);
  }
  return [...byZone.values()];
}

function loadSampleSlugs(): string[] {
  const slugsArg = arg("slugs");
  if (slugsArg) return slugsArg.split(",").map((s) => s.trim()).filter(Boolean);
  const samplePath = arg("sample") ?? join(BENCH_DIR, "sample-20.json");
  if (!existsSync(samplePath)) throw new Error(`sample file not found: ${samplePath} (pass --slugs or create it)`);
  const raw = JSON.parse(readFileSync(samplePath, "utf8")) as unknown;
  const list: unknown = Array.isArray(raw) ? raw : (raw as { slugs?: unknown }).slugs;
  if (!Array.isArray(list)) throw new Error("sample file must be an array or { slugs: [...] }");
  return list.map((x) => (typeof x === "string" ? x : (x as { slug: string }).slug)).filter(Boolean);
}

function pageRange(first: number, last: number): number[] {
  const out: number[] = [];
  for (let p = first; p <= last; p++) out.push(p);
  return out;
}

async function main(): Promise<void> {
  await mkdir(BENCH_DIR, { recursive: true });
  const smoke = has("smoke");
  const probe = has("probe");
  const maxPages = Number(arg("max-pages") ?? "2");
  const lanes = Number(arg("lanes") ?? "1");
  const dpi = Number(arg("dpi") ?? "150");
  const timeoutMs = Number(arg("timeout-ms") ?? "240000");
  const effort = arg("effort") ?? "xhigh";
  const limit = arg("limit") ? Number(arg("limit")) : undefined;
  const outDir = arg("out") ?? BENCH_DIR;
  const models = (arg("models") ?? DEFAULT_MODELS.join(",")).split(",").map((m) => m.trim()).filter(Boolean);
  await mkdir(outDir, { recursive: true });

  let slugs = loadSampleSlugs();
  if (limit !== undefined) slugs = slugs.slice(0, limit);

  const WINDOWS = loadWindows(BENCH_DIR);

  // ── SMOKE MODE — one codex call per model on ONE staged grille page. Decisive
  //   go/no-go BEFORE the full run: if either model is not enrolled/callable the
  //   codex CLI exits non-zero and runGpt55Vision throws → we STOP (exit ≠ 0). ──
  if (smoke) {
    let stagedSlug: string | null = null;
    let pdf: string | null = null;
    for (const s of slugs) {
      const p = findGrille(WORK, s);
      if (p) { stagedSlug = s; pdf = p; break; }
    }
    if (!pdf || !stagedSlug) {
      console.error("[smoke] STOP — no staged grille.pdf found in the sample (gold corpus missing)");
      process.exit(2);
    }
    const w = pickWindow(pdf, 1, WINDOWS[stagedSlug]);
    const page = w.first;
    console.error(`[smoke] slug=${stagedSlug} page=${page} models=${models.join(",")} effort=${effort} dpi=${dpi}`);
    const png = await renderPageToPng(pdf, page, dpi);
    let anyFail = false;
    try {
      for (const model of models) {
        try {
          const res = await runGpt55Vision(png, page, stagedSlug, { model, effort, timeoutMs });
          const zoneCount = res.extraction.zones.length;
          const sample = JSON.stringify(res.extraction.zones.slice(0, 1)).slice(0, 300);
          console.error(
            `[smoke] ${model} OK — raw zones=${zoneCount} tokens in/out/reason=` +
              `${res.usage.inputTokens}/${res.usage.outputTokens}/${res.usage.reasoningOutputTokens} ${res.latencyMs}ms`,
          );
          console.error(`[smoke] ${model} sample=${sample}`);
        } catch (e) {
          anyFail = true;
          console.error(`[smoke] ${model} FAIL — ${(e instanceof Error ? e.message : String(e)).slice(0, 700)}`);
        }
      }
    } finally {
      await rm(dirname(png), { recursive: true, force: true }).catch(() => undefined);
    }
    if (anyFail) {
      console.error("[smoke] STOP — one or more models are not callable through the codex CLI; do NOT run the full bench.");
      process.exit(3);
    }
    console.error("[smoke] OK — all models returned parseable output; safe to run the full bench.");
    return;
  }

  const s3 = s3Client();

  // Existing deposit reference (known-good) from the norms manifest (read-only).
  const manBySlug = new Map<string, ManEntry>();
  try {
    if (await exists(s3, ZONAGE_NORMS_MANIFEST_KEY)) {
      const man = JSON.parse((await getBytes(s3, ZONAGE_NORMS_MANIFEST_KEY)).toString("utf8")) as { entries?: ManEntry[] };
      for (const e of man.entries ?? []) manBySlug.set(e.slug, e);
    }
  } catch {
    /* manifest optional */
  }
  const snapshot = new Date().toISOString().slice(0, 10);

  // ── PROBE MODE — classify + SIG truth-ground, NO model call. ──
  if (probe) {
    const rows: Array<Record<string, unknown>> = [];
    for (const slug of slugs) {
      const pdf = findGrille(WORK, slug);
      if (!pdf) {
        rows.push({ slug, staged: false });
        console.error(`[probe] ${slug} staged=false`);
        continue;
      }
      const w = pickWindow(pdf, maxPages, WINDOWS[slug]);
      const gk = await resolveGridKey(s3, slug).catch(() => null);
      let sigCodes = 0;
      if (gk) sigCodes = (await crossValidateZoneCodes(s3, slug, [])).sigZoneCodes;
      const deposited = await exists(s3, normsKey(slug)).catch(() => false);
      rows.push({
        slug, staged: true, pdfPages: w.pageCount, textChars: w.textChars, layout: w.layout,
        window: `${w.first}..${w.last}`, sigFound: Boolean(gk), sigZoneCodes: sigCodes, deposited,
      });
      console.error(`[probe] ${slug} pages=${w.pageCount} chars=${w.textChars} layout=${w.layout} win=${w.first}..${w.last} sig=${Boolean(gk)}(${sigCodes}) deposited=${deposited}`);
    }
    await writeFile(join(outDir, "luna-terra-probe.json"), JSON.stringify({ generated: new Date().toISOString(), maxPages, rows }, null, 2));
    console.log(JSON.stringify({ probe: true, n: rows.length, out: join(outDir, "luna-terra-probe.json") }, null, 2));
    return;
  }

  // ── RUN MODE ──
  console.error(`[bench-luna-terra] models=${models.join(",")} slugs=${slugs.length} lanes=${lanes} maxPages=${maxPages} dpi=${dpi} effort=${effort}`);
  const rows: BenchRow[] = [];
  const globalRateLimited = new Set<string>(); // per-model usage-limit latch

  const resultsPath = join(outDir, "luna-terra-results.json");
  const done = new Set<string>(); // key = `${slug}::${model}`
  if (has("resume") && existsSync(resultsPath)) {
    try {
      const prev = JSON.parse(readFileSync(resultsPath, "utf8")) as { rows?: BenchRow[] };
      for (const r of prev.rows ?? []) { rows.push(r); done.add(`${r.slug}::${r.model}`); }
      console.error(`[bench-luna-terra] resume: ${done.size} (slug×model) already done — skipping`);
    } catch {
      /* ignore malformed prior results */
    }
  }

  const writeResults = async (): Promise<void> => {
    const agg = aggregateByModel(rows, models);
    await writeFile(
      resultsPath,
      JSON.stringify({ generated: new Date().toISOString(), models, maxPages, dpi, effort, aggregate: agg, rows }, null, 2),
    );
    await writeFile(join(outDir, "luna-terra-normes-bench.md"), renderDetailedMarkdown(rows, agg, models, maxPages, dpi, effort));
    await mkdir(dirname(COVERAGE_REPORT), { recursive: true });
    await writeFile(COVERAGE_REPORT, renderReport(rows, agg, models, maxPages, dpi, effort));
  };

  const processCity = async (slug: string, model: string): Promise<void> => {
    const man = manBySlug.get(slug);
    const methode = methodeFor(model);
    const row: BenchRow = {
      slug, model, methode, pdfPages: 0, textChars: 0, layout: "?", windowFirst: 0, windowLast: 0,
      gridFound: false, sigZoneCodes: 0, pagesRead: 0, pagesFailed: 0, zonesRead: 0,
      fieldsTotal: 0, fieldsPublished: 0, fieldsBelow: 0, falseValues: 0,
      uniqueCodes: 0, overlap: 0, numericBridged: 0, recoupExtracted: 0, recoupSig: 0,
      publishedFieldPct: 0, hallucinationCodes: [], inTokens: 0, outTokens: 0, reasoningTokens: 0,
      seconds: 0, existingUniqueCodes: man?.unique_zone_codes ?? 0, existingPublishedPct: man?.published_field_pct ?? 0,
      existingMethode: man?.methode ?? "—", rateLimited: false, reasons: [],
    };
    try {
      const pdf = findGrille(WORK, slug);
      if (!pdf) { row.error = "no staged grille.pdf"; return; }
      const w = pickWindow(pdf, maxPages, WINDOWS[slug]);
      row.pdfPages = w.pageCount;
      row.textChars = w.textChars;
      row.layout = w.layout;
      row.windowFirst = w.first;
      row.windowLast = w.last;
      if (w.last < w.first) { row.error = "empty window (0-page or unreadable pdf)"; return; }

      const t0 = Date.now();
      let usage: CodexUsage = { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, reasoningOutputTokens: 0 };
      let zones: ZoneNormsT[] = [];
      try {
        const res = await extractGrilleGpt55FromPdf(pdf, pageRange(w.first, w.last), slug, {
          source_url: pdf,
          snapshot,
          methode,
          dpi,
          cli: { model, effort, timeoutMs },
        });
        zones = res.zones;
        row.pagesRead = res.pagesRead;
        row.pagesFailed = res.pagesFailed;
        row.reasons = res.reasons;
        usage = res.usage;
      } catch (e) {
        if (e instanceof Gpt55UsageLimitError) {
          globalRateLimited.add(model);
          row.rateLimited = true;
          row.reasons.push(`usage-limit: ${e.message.slice(0, 200)}`);
        } else {
          throw e;
        }
      }
      row.seconds = Math.round((Date.now() - t0) / 100) / 10;
      row.inTokens = usage.inputTokens;
      row.outTokens = usage.outputTokens;
      row.reasoningTokens = usage.reasoningOutputTokens;

      const merged = mergeByZone(zones);
      row.zonesRead = merged.length;
      const fs = summariseFields(merged);
      row.fieldsTotal = fs.fieldsTotal;
      row.fieldsPublished = fs.fieldsPublished;
      row.fieldsBelow = fs.fieldsBelow;
      row.falseValues = fs.falseValues;
      row.publishedFieldPct = publishedFieldPct(merged);
      const cv: CrossValResult = await crossValidateZoneCodes(s3, slug, merged);
      row.gridFound = cv.gridFound;
      row.sigZoneCodes = cv.sigZoneCodes;
      row.uniqueCodes = cv.extractedZoneCodes;
      row.overlap = cv.overlap;
      row.numericBridged = cv.numericBridged;
      row.recoupExtracted = Math.round(cv.recoupExtracted * 1000) / 1000;
      row.recoupSig = Math.round(cv.recoupSig * 1000) / 1000;
      row.hallucinationCodes = cv.extractedNotInSig;
    } catch (e) {
      row.error = (e instanceof Error ? e.message : String(e)).slice(0, 200);
    } finally {
      rows.push(row);
      await writeResults().catch(() => undefined);
      console.error(
        `[${slug}::${model}] pagesRead=${row.pagesRead}/${row.pagesRead + row.pagesFailed} zones=${row.zonesRead} ` +
          `pub=${row.fieldsPublished}/${row.fieldsTotal} below=${row.fieldsBelow} false=${row.falseValues} ` +
          `codes=${row.uniqueCodes} overlap=${row.overlap}/${row.sigZoneCodes} recoupE=${row.recoupExtracted} ` +
          `recoupSig=${row.recoupSig} pub%=${row.publishedFieldPct} tok=${row.inTokens}/${row.outTokens} ${row.seconds}s ` +
          `${row.rateLimited ? "RATE-LIMITED " : ""}${row.falseValues ? "⚠️ANTI-INVENTION " : ""}${row.error ? "ERR:" + row.error : ""}`,
      );
    }
  };

  // Per model, run the slug pool with `lanes` concurrency. A usage-limit on a model
  // latches globalRateLimited(model) → remaining slugs for THAT model are skipped.
  for (const model of models) {
    let next = 0;
    const runners = Array.from({ length: Math.max(1, lanes) }, async () => {
      for (;;) {
        const i = next++;
        if (i >= slugs.length) return;
        const slug = slugs[i]!;
        if (done.has(`${slug}::${model}`)) continue;
        if (globalRateLimited.has(model)) {
          const man = manBySlug.get(slug);
          rows.push({
            slug, model, methode: methodeFor(model), pdfPages: 0, textChars: 0, layout: "?",
            windowFirst: 0, windowLast: 0, gridFound: false, sigZoneCodes: 0, pagesRead: 0, pagesFailed: 0,
            zonesRead: 0, fieldsTotal: 0, fieldsPublished: 0, fieldsBelow: 0, falseValues: 0, uniqueCodes: 0,
            overlap: 0, numericBridged: 0, recoupExtracted: 0, recoupSig: 0, publishedFieldPct: 0,
            hallucinationCodes: [], inTokens: 0, outTokens: 0, reasoningTokens: 0, seconds: 0,
            existingUniqueCodes: man?.unique_zone_codes ?? 0, existingPublishedPct: man?.published_field_pct ?? 0,
            existingMethode: man?.methode ?? "—", rateLimited: true, error: "skipped (usage-limit)", reasons: [],
          });
          continue;
        }
        await processCity(slug, model);
      }
    });
    await Promise.all(runners);
  }

  await writeResults();
  const agg = aggregateByModel(rows, models);
  console.log(JSON.stringify({ done: true, rows: rows.length, aggregate: agg, out: resultsPath, report: COVERAGE_REPORT }, null, 2));
  // Fail the process if any model breached anti-invention (a fabricated value).
  if (rows.some((r) => r.falseValues > 0)) process.exitCode = 1;
}

// ───────────────────────────────────────────────────────────────────────────
//  Aggregation + rendering
// ───────────────────────────────────────────────────────────────────────────

interface ModelAgg {
  model: string;
  cities: number;
  citiesWithSig: number;
  citiesWithZones: number;
  totalZones: number;
  totalFields: number;
  totalPublished: number; // ≥0.85
  totalBelow: number;
  totalFalse: number; // anti-invention breaches (MUST be 0)
  totalOverlap: number;
  totalSigCodes: number;
  totalUniqueCodes: number;
  meanRecoupExtracted: number;
  meanRecoupSig: number;
  meanPublishedFieldPct: number;
  unknownOnFailure: number; // cities that read 0 zones (unknown, never guessed)
  rateLimitedCities: number;
  totalSeconds: number;
  totalInTokens: number;
  totalOutTokens: number;
  totalReasoningTokens: number;
}

function mean(xs: number[]): number {
  return xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 1000) / 1000 : 0;
}

function aggregateByModel(rows: BenchRow[], models: string[]): ModelAgg[] {
  return models.map((model) => {
    const mr = rows.filter((r) => r.model === model);
    const withZones = mr.filter((r) => r.zonesRead > 0);
    const withSig = mr.filter((r) => r.gridFound);
    const withSigZones = mr.filter((r) => r.gridFound && r.zonesRead > 0);
    return {
      model,
      cities: mr.length,
      citiesWithSig: withSig.length,
      citiesWithZones: withZones.length,
      totalZones: mr.reduce((a, r) => a + r.zonesRead, 0),
      totalFields: mr.reduce((a, r) => a + r.fieldsTotal, 0),
      totalPublished: mr.reduce((a, r) => a + r.fieldsPublished, 0),
      totalBelow: mr.reduce((a, r) => a + r.fieldsBelow, 0),
      totalFalse: mr.reduce((a, r) => a + r.falseValues, 0),
      totalOverlap: mr.reduce((a, r) => a + r.overlap, 0),
      totalSigCodes: withSig.reduce((a, r) => a + r.sigZoneCodes, 0),
      totalUniqueCodes: mr.reduce((a, r) => a + r.uniqueCodes, 0),
      meanRecoupExtracted: mean(withSigZones.map((r) => r.recoupExtracted)),
      meanRecoupSig: mean(withSigZones.map((r) => r.recoupSig)),
      meanPublishedFieldPct: mean(withZones.map((r) => r.publishedFieldPct)),
      unknownOnFailure: mr.filter((r) => r.zonesRead === 0).length,
      rateLimitedCities: mr.filter((r) => r.rateLimited).length,
      totalSeconds: Math.round(mr.reduce((a, r) => a + r.seconds, 0) * 10) / 10,
      totalInTokens: mr.reduce((a, r) => a + r.inTokens, 0),
      totalOutTokens: mr.reduce((a, r) => a + r.outTokens, 0),
      totalReasoningTokens: mr.reduce((a, r) => a + r.reasoningTokens, 0),
    };
  });
}

function pct(num: number, den: number): string {
  return den === 0 ? "n/r" : `${Math.round((num / den) * 1000) / 10}%`;
}

function renderDetailedMarkdown(
  rows: BenchRow[],
  agg: ModelAgg[],
  models: string[],
  maxPages: number,
  dpi: number,
  effort: string,
): string {
  const L: string[] = [];
  L.push("# Benchmark vision — gpt-5.6-luna & gpt-5.6-terra — grilles de normes (codex CLI)");
  L.push("");
  L.push(`_Généré ${new Date().toISOString()} · transport codex CLI (\`codex exec -m <model>\`, effort ${effort}, apiKeySource=CLI-enrolled) · fenêtre ≤ ${maxPages} pages/ville · dpi ${dpi} · guard anti-invention \`buildVisionField\` (verbatim-ou-null)._`);
  L.push("");
  L.push("**Qualité** : `pub≥0.85` = champs `value≠null` ET `confidence≥0.85` · `<0.85` = présent mais refusé/absent (escalade) · **`fausses`** = valeur publiée NON verbatim dans `raw` (violation anti-invention, objectif 0). **Correctness** vs couche SIG (vérité-terrain) : `recoupE`=overlap/codes-lus (précision) · `recoupSig`=overlap/codes-SIG (rappel, borné-fenêtre) · `halluc`=codes lus absents du SIG. `dépôt` = référence connue (manifeste normes).");
  L.push("");
  for (const model of models) {
    L.push(`## ${model}`);
    L.push("");
    L.push("| ville | layout | pages | fenêtre | SIG | zones | codes | overlap | recoupE | recoupSig | pub≥0.85 | <0.85 | fausses=0 ? | halluc | tok in/out(+r) | s | dépôt (codes/pub%/méth) |");
    L.push("|---|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|:--:|--:|--:|--:|--|");
    for (const r of rows.filter((x) => x.model === model).sort((a, b) => a.slug.localeCompare(b.slug))) {
      const halluc = r.gridFound && r.uniqueCodes > 0 ? `${r.uniqueCodes - r.overlap}/${r.uniqueCodes}` : "—";
      const err = r.error ? ` ⚠️${r.error}` : r.rateLimited ? " ⚠️usage-limit" : "";
      const falseCell = r.error ? "ERR" : r.falseValues === 0 ? "oui" : `NON(${r.falseValues})`;
      L.push(
        `| ${r.slug}${err} | ${r.layout} | ${r.pdfPages} | ${r.windowFirst}-${r.windowLast} | ${r.gridFound ? r.sigZoneCodes : "—"} | ${r.zonesRead} | ${r.uniqueCodes} | ${r.overlap} | ${r.recoupExtracted} | ${r.recoupSig} | ${r.fieldsPublished} | ${r.fieldsBelow} | ${falseCell} | ${halluc} | ${r.inTokens}/${r.outTokens}(+${r.reasoningTokens}) | ${r.seconds} | ${r.existingUniqueCodes}/${r.existingPublishedPct}/${r.existingMethode} |`,
      );
    }
    L.push("");
  }
  L.push("## Agrégats par modèle");
  L.push("");
  for (const a of agg) {
    L.push(`### ${a.model}`);
    L.push(`- Villes: ${a.cities} · avec SIG: ${a.citiesWithSig} · avec zones lues: ${a.citiesWithZones} · **unknown-on-failure (0 zone)**: ${a.unknownOnFailure} · usage-limited: ${a.rateLimitedCities}`);
    L.push(`- **Champs** : ${a.totalPublished}/${a.totalFields} publiés ≥0.85 (${pct(a.totalPublished, a.totalFields)}) · <0.85 = ${a.totalBelow} (${pct(a.totalBelow, a.totalFields)}) · **fausses (anti-invention) = ${a.totalFalse}** ${a.totalFalse === 0 ? "✅" : "❌"}`);
    L.push(`- **Correctness SIG** : recoupE=${a.meanRecoupExtracted} · recoupSig=${a.meanRecoupSig} · overlap ${a.totalOverlap}/${a.totalSigCodes} codes-SIG · codes-lus ${a.totalUniqueCodes} · pub%-moyen ${a.meanPublishedFieldPct}%`);
    L.push(`- Zones total ${a.totalZones} · temps total ${a.totalSeconds}s · tokens in/out/reason ${a.totalInTokens}/${a.totalOutTokens}/${a.totalReasoningTokens} (indicatif — CLI-enrolled = gratuit)`);
    L.push("");
  }
  return L.join("\n");
}

function renderReport(
  rows: BenchRow[],
  agg: ModelAgg[],
  models: string[],
  maxPages: number,
  dpi: number,
  effort: string,
): string {
  const L: string[] = [];
  L.push("# BENCH VISION — gpt-5.6-luna vs gpt-5.6-terra (qualité seulement)");
  L.push("");
  L.push(`_Généré ${new Date().toISOString()}. Corpus GOLD \`work/bench/sample-20.json\` (+ \`windows.json\`), fenêtre ≤ ${maxPages} pages/ville, dpi ${dpi}. Transport = **codex CLI** (\`codex exec -m <model>\`, effort ${effort}, comptes CLI-enrôlés — PAS le gateway \`:3002\`). Vérité-terrain = couche SIG par muni (lecture S3 seule, aucun dépôt). Garde anti-invention \`buildVisionField\` (verbatim-ou-null) partagée avec tous les moteurs._`);
  L.push("");
  L.push("**Axe = QUALITÉ uniquement.** La vision CLI-enrôlée est gratuite au quota du compte : aucun axe coût, aucun budget-gate ; les tokens sont notés à titre indicatif.");
  L.push("");
  L.push("## Totaux par modèle");
  L.push("");
  L.push("| modèle | villes (zones/SIG) | zones | champs pub ≥0.85 | %≥0.85 | <0.85 | **fausses** | recoupE | recoupSig | overlap/SIG | unknown-on-fail | usage-lim |");
  L.push("|---|--:|--:|--:|--:|--:|:--:|--:|--:|--:|--:|--:|");
  for (const a of agg) {
    L.push(
      `| ${a.model} | ${a.citiesWithZones}/${a.citiesWithSig} de ${a.cities} | ${a.totalZones} | ${a.totalPublished}/${a.totalFields} | ${pct(a.totalPublished, a.totalFields)} | ${a.totalBelow} | ${a.totalFalse === 0 ? "0 ✅" : `${a.totalFalse} ❌`} | ${a.meanRecoupExtracted} | ${a.meanRecoupSig} | ${a.totalOverlap}/${a.totalSigCodes} | ${a.unknownOnFailure} | ${a.rateLimitedCities} |`,
    );
  }
  L.push("");
  L.push("## Baseline mistral-ocr (référence repo)");
  L.push("");
  L.push("- `work/coverage/BENCH-OCR.md` (Chemin B `mistral-ocr` Document-AI, 8 villes bornées — **jeu de villes DIFFÉRENT** du sample-20) : **128/469 champs publiés (27.3 %), fausses=0**. C'est la seule table mistral-ocr agrégée du repo ; elle n'est PAS same-corpus, donc à comparer avec prudence (recall par type de grille, pas 1:1 par ville).");
  L.push("- Référence same-corpus par ville : colonne `dépôt (codes/pub%/méth)` de `work/bench/luna-terra-normes-bench.md` (manifeste des normes) — indique la méthode du dépôt existant de chaque ville du sample-20.");
  L.push("");
  L.push("## Verdict");
  L.push("");
  const complete = agg.filter((a) => a.citiesWithZones > 0);
  if (complete.length === 0) {
    L.push("_Aucun modèle n'a produit de zones — voir les erreurs par ville dans la table détaillée. Verdict indisponible (rien mesuré)._");
  } else {
    const antiInventionOk = agg.every((a) => a.totalFalse === 0);
    L.push(`- **Anti-invention** : ${antiInventionOk ? "aucune valeur fabriquée sur aucun modèle (0 breach) — PASS" : "⚠️ BREACH détecté — au moins un modèle publie une valeur non verbatim (FAIL)"}.`);
    const ranked = [...agg].sort((a, b) =>
      b.totalPublished - a.totalPublished ||
      b.meanRecoupSig - a.meanRecoupSig ||
      b.totalOverlap - a.totalOverlap,
    );
    const best = ranked[0]!;
    const others = ranked.slice(1).map((a) => `${a.model} (pub ${a.totalPublished}, recoupSig ${a.meanRecoupSig})`).join(" · ");
    L.push(`- **Classement qualité** (champs publiés ≥0.85, puis rappel SIG, puis overlap) : **${best.model}** en tête (pub ${best.totalPublished}, recoupSig ${best.meanRecoupSig}, overlap ${best.totalOverlap}/${best.totalSigCodes})${others ? ` · puis ${others}` : ""}.`);
    L.push("- Le classement final est dérivé mécaniquement des totaux ci-dessus ; il ne préjuge pas d'une ratification geo-archi (ADR-0024) — c'est une mesure, pas une décision de promotion.");
  }
  L.push("");
  return L.join("\n");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.stack : String(e));
  process.exit(1);
});
