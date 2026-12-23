// CPTAQ dry-serve harness, Phase A (offline comparison of two GDAL images on the same raw).
//
//   sample  --key <raw/cptaq/cas/<sha256>.(bin|zip)> --out <file.zip>
//     Read-only copy of the PREPROD CAS raw, written only once its bytes match the sha256 in its key.
//   compare --old <dir> --new <dir>
//     Each <dir> holds what one image produced: version.txt, layers.txt, layer.txt, out.geojson.
//     The JSON report goes to stdout, a one-line verdict to stderr.
//
// The captured files are replayed through the PRODUCTION code path (extractCptaqLayer, hence
// parseOgrinfoLayers + parseOgrinfoSourceCrs + the CPTAQ guards): there is no second ogrinfo parser here.
// Nothing in this file runs GDAL, starts a container or writes to S3.
//
// Exit codes: 0 = no drift or neutral only, 1 = blocking drift, 2 = owner decision required, 3 = usage/IO error.
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import type { FeatureCollection } from "geojson";

import type { CommandRunner, DiscoveredLayer } from "../../packages/geo/src/acquire/gdal.js";
import {
  assertCptaqPreprodBucket,
  assertCptaqSourceProperties,
  canonicalJson,
  CPTAQ_AGRICOLE_ZONAGE,
  CPTAQ_CONSTRAINT_KIND,
  CPTAQ_LAYER,
  extractCptaqLayer,
  type PolygonalGeometry,
} from "../../packages/geo/src/constraints/cptaq.js";

const RAW_KEY_RE = /^raw\/cptaq\/cas\/([0-9a-f]{64})\.(bin|zip)$/; // == cptaq-runner RAW_KEY_RE
const SAMPLE_LIMIT = 10;

/** ogrinfo flags of steps A5/A6 (the dataset, then the layer, are appended). */
export const PHASE_A_OGRINFO_FLAGS = ["-ro", "-so"] as const;
/** ogr2ogr flags of step A7 (output, dataset and layer are appended). The replay refuses any other argv,
 * so a change in buildOgr2OgrArgs invalidates old captures instead of being compared by mistake. */
export const PHASE_A_OGR2OGR_FLAGS = [
  "-f", "GeoJSON", "-t_srs", "EPSG:4326", "-lco", "RFC7946=YES",
] as const;

export type DriftClass = "neutral" | "to-decide" | "blocking";
export type Verdict = "identical" | DriftClass;

export interface Finding {
  code: string;
  class: DriftClass;
  message: string;
  details?: Record<string, unknown>;
}

export interface CapturedImageOutput {
  version: string;
  layersText: string;
  layerText: string;
  geojsonBytes: Uint8Array;
}

interface FeatureRecord {
  properties: string;
  geometry: PolygonalGeometry;
  geometryJson: string;
  /** Served identity; null for features that are not served ("Zone non agricole"). */
  ref: string | null;
}

export interface ParsedImageOutput {
  capture: CapturedImageOutput;
  layers: DiscoveredLayer[];
  sourceCrsWkt: string;
  features: FeatureRecord[];
  refs: Set<string>;
  canonicalSha256: string;
  /** Canonical JSON of every GeoJSON member the runner never reads. */
  envelope: string;
}

export type SideResult =
  | { ok: true; value: ParsedImageOutput }
  | { ok: false; error: string };

export interface CompareReport {
  verdict: Verdict;
  exit_code: 0 | 1 | 2;
  old: Record<string, unknown>;
  new: Record<string, unknown>;
  findings: Finding[];
}

function sha256(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Same identity as the private constraintRef() of cptaq.ts; the unit test pins it to the refs emitted
 * by the real buildCptaqServedCollections. */
export function constraintRefOf(geometry: PolygonalGeometry): string {
  return `${CPTAQ_CONSTRAINT_KIND}:${sha256(canonicalJson(geometry))}`;
}

/** CommandRunner that answers the production GDAL calls with one image's captured output. */
export function replayRunner(capture: CapturedImageOutput): CommandRunner {
  return async (file, args) => {
    const startsWith = (flags: readonly string[]): boolean =>
      flags.every((flag, index) => args[index] === flag);
    if (file === "ogrinfo" && startsWith(PHASE_A_OGRINFO_FLAGS)) {
      const operands = args.slice(PHASE_A_OGRINFO_FLAGS.length);
      if (operands.length === 1) return { stdout: capture.layersText, stderr: "" };
      if (operands.length === 2 && operands[1] === CPTAQ_LAYER) {
        return { stdout: capture.layerText, stderr: "" };
      }
    }
    if (file === "ogr2ogr" && startsWith(PHASE_A_OGR2OGR_FLAGS)) {
      const [outPath, , layer, ...extra] = args.slice(PHASE_A_OGR2OGR_FLAGS.length);
      if (outPath && layer === CPTAQ_LAYER && extra.length === 0) {
        await writeFile(outPath, capture.geojsonBytes);
        return { stdout: "", stderr: "" };
      }
    }
    throw new Error(`Phase A captured no output for: ${file} ${args.join(" ")}`);
  };
}

function envelopeOf(source: FeatureCollection): string {
  const { features, ...top } = source;
  return canonicalJson({
    top,
    features: features.map(({ geometry: _geometry, properties: _properties, ...rest }) => rest),
  });
}

/** Run one image's output through the production parser and guards. Throws where the runner would,
 * and on an empty or fully non-agricole layer, where a comparison would be green without proving anything. */
export async function parseImageOutput(capture: CapturedImageOutput): Promise<ParsedImageOutput> {
  if (!capture.version.trim()) throw new Error("version.txt is empty: the GDAL version is unknown");
  // The path is never opened: extractLayerToGeoJson only links to it, and the runner is a replay.
  const extracted = await extractCptaqLayer("cptaq-dryserve-replay.zip", replayRunner(capture));
  // extractCptaqLayer has already rejected anything but a FeatureCollection of WGS84 (Multi)Polygons.
  const source = extracted.source as FeatureCollection<PolygonalGeometry>;
  const refs = new Set<string>();
  const features = source.features.map((feature, index): FeatureRecord => {
    const served = assertCptaqSourceProperties(feature.properties).zonage === CPTAQ_AGRICOLE_ZONAGE;
    const ref = served ? constraintRefOf(feature.geometry) : null;
    if (ref !== null) {
      if (refs.has(ref)) throw new Error(`duplicate constraint_ref at feature ${index}: ${ref}`);
      refs.add(ref);
    }
    return {
      properties: canonicalJson(feature.properties),
      geometry: feature.geometry,
      geometryJson: canonicalJson(feature.geometry),
      ref,
    };
  });
  if (refs.size === 0) throw new Error(`no "${CPTAQ_AGRICOLE_ZONAGE}" feature among ${features.length}`);
  return {
    capture,
    layers: extracted.layers,
    sourceCrsWkt: extracted.sourceCrsWkt,
    features,
    refs,
    canonicalSha256: sha256(canonicalJson(source)),
    envelope: envelopeOf(source),
  };
}

export async function loadImageOutput(directory: string): Promise<SideResult> {
  try {
    const [version, layersText, layerText, geojsonBytes] = await Promise.all([
      readFile(join(directory, "version.txt"), "utf8"),
      readFile(join(directory, "layers.txt"), "utf8"),
      readFile(join(directory, "layer.txt"), "utf8"),
      readFile(join(directory, "out.geojson")),
    ]);
    return { ok: true, value: await parseImageOutput({ version, layersText, layerText, geojsonBytes }) };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

/** Largest coordinate move in degrees, or null when the vertex structure itself differs. */
export function maxCoordinateDelta(left: unknown, right: unknown): number | null {
  if (typeof left === "number" && typeof right === "number") return Math.abs(left - right);
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return null;
  let max = 0;
  for (let index = 0; index < left.length; index += 1) {
    const delta = maxCoordinateDelta(left[index], right[index]);
    if (delta === null) return null;
    max = Math.max(max, delta);
  }
  return max;
}

function geometryChange(index: number, before: FeatureRecord, after: FeatureRecord): Record<string, unknown> {
  const delta = maxCoordinateDelta(before.geometry.coordinates, after.geometry.coordinates);
  return {
    feature_index: index,
    old_ref: before.ref,
    new_ref: after.ref,
    max_delta_degrees: delta === null ? "vertex structure differs" : Number(delta.toFixed(12)),
  };
}

function designatesNad83(wkt: string): boolean {
  return /(?:ID\["EPSG",4269\]|AUTHORITY\["EPSG","4269"\])\]$/.test(wkt.trim());
}

/** Classify the drift between two parsed outputs, per the plan's table (section 3). A difference the
 * table does not list is blocking by default: an unclassified drift must never read as a pass. */
export function classifyDrift(before: ParsedImageOutput, after: ParsedImageOutput): Finding[] {
  const findings: Finding[] = [];
  const add = (
    driftClass: DriftClass, code: string, message: string, details?: Record<string, unknown>,
  ): void => {
    findings.push({ code, class: driftClass, message, ...(details ? { details } : {}) });
  };

  if (before.capture.version.trim() === after.capture.version.trim()) {
    add("blocking", "same-gdal-version",
      "both directories report the same GDAL version: this does not compare the two images");
  }
  if (canonicalJson(before.layers) !== canonicalJson(after.layers)) {
    add("blocking", "layers", "parsed layer list (name or geometry type) differs",
      { old: before.layers, new: after.layers });
  }
  if (before.sourceCrsWkt !== after.sourceCrsWkt) {
    const stillNad83 = designatesNad83(after.sourceCrsWkt);
    add(stillNad83 ? "to-decide" : "blocking", "source-crs-wkt",
      stillNad83
        ? "source_crs_wkt differs and still designates EPSG:4269: served bytes and snapshot_sha256 change"
        : "source_crs_wkt differs and no longer designates EPSG:4269",
      { old: before.sourceCrsWkt, new: after.sourceCrsWkt });
  }

  const added = [...after.refs].filter((ref) => !before.refs.has(ref)).sort();
  const lost = [...before.refs].filter((ref) => !after.refs.has(ref)).sort();
  const refsDiffer = added.length > 0 || lost.length > 0;
  const sameCount = before.features.length === after.features.length;
  if (!sameCount) {
    add("blocking", "feature-count", "feature count differs",
      { old: before.features.length, new: after.features.length });
  }

  // Index alignment is only meaningful when both outputs hold the same number of features.
  const attributes: number[] = [];
  const types: number[] = [];
  const servedChanges: Record<string, unknown>[] = [];
  const otherChanges: Record<string, unknown>[] = [];
  if (sameCount) {
    for (const [index, left] of before.features.entries()) {
      const right = after.features[index]!;
      if (left.properties !== right.properties) attributes.push(index);
      if (left.geometry.type !== right.geometry.type) types.push(index);
      if (left.geometryJson === right.geometryJson) continue;
      const servedDrift = refsDiffer && (left.ref !== null || right.ref !== null);
      (servedDrift ? servedChanges : otherChanges).push(geometryChange(index, left, right));
    }
  }
  if (attributes.length > 0) {
    add("blocking", "attributes", "feature attributes differ",
      { count: attributes.length, feature_indexes: attributes.slice(0, SAMPLE_LIMIT) });
  }
  if (types.length > 0) {
    add("blocking", "geometry-type", "feature geometry type differs",
      { count: types.length, feature_indexes: types.slice(0, SAMPLE_LIMIT) });
  }
  if (refsDiffer) {
    add("blocking", "constraint-ref", "constraint_ref added, lost or modified", {
      added: added.length,
      lost: lost.length,
      added_sample: added.slice(0, SAMPLE_LIMIT),
      lost_sample: lost.slice(0, SAMPLE_LIMIT),
      changed_features: servedChanges.length,
      changed_sample: servedChanges.slice(0, SAMPLE_LIMIT),
    });
  }
  if (otherChanges.length > 0) {
    add("blocking", "geometry-unclassified",
      "geometry differs without any constraint_ref change (feature not served, or reordered): " +
        "not listed in the plan, blocking by default",
      { count: otherChanges.length, changed_sample: otherChanges.slice(0, SAMPLE_LIMIT) });
  }

  // With different counts the per-feature members differ by construction, which says nothing useful.
  if (sameCount && before.envelope !== after.envelope) {
    add("neutral", "geojson-envelope", "GeoJSON members never read by the runner differ");
  }
  if (
    before.canonicalSha256 === after.canonicalSha256 &&
    sha256(before.capture.geojsonBytes) !== sha256(after.capture.geojsonBytes)
  ) {
    add("neutral", "geojson-formatting", "GeoJSON bytes differ, canonical JSON is identical");
  }
  if (
    before.capture.layersText !== after.capture.layersText ||
    before.capture.layerText !== after.capture.layerText
  ) {
    add("neutral", "ogrinfo-text",
      "raw ogrinfo text differs; the parsed values are classified separately, record the text diff");
  }
  return findings;
}

function sideSummary(side: SideResult): Record<string, unknown> {
  if (!side.ok) return { parse_error: side.error };
  const { capture, layers, sourceCrsWkt, features, refs, canonicalSha256 } = side.value;
  return {
    gdal_version: capture.version.trim(),
    layers,
    source_crs_wkt: sourceCrsWkt,
    feature_count: features.length,
    agricole_count: refs.size,
    constraint_refs_sha256: sha256([...refs].sort().join("\n")),
    geojson_sha256: sha256(capture.geojsonBytes),
    canonical_geojson_sha256: canonicalSha256,
  };
}

export function verdictOf(findings: readonly Finding[]): Pick<CompareReport, "verdict" | "exit_code"> {
  const has = (driftClass: DriftClass): boolean => findings.some((item) => item.class === driftClass);
  if (has("blocking")) return { verdict: "blocking", exit_code: 1 };
  if (has("to-decide")) return { verdict: "to-decide", exit_code: 2 };
  return { verdict: findings.length > 0 ? "neutral" : "identical", exit_code: 0 };
}

export function buildReport(before: SideResult, after: SideResult): CompareReport {
  const findings: Finding[] = [];
  for (const [label, side] of [["old", before], ["new", after]] as const) {
    if (!side.ok) {
      findings.push({ code: "parser-failure", class: "blocking", message: `${label}: ${side.error}` });
    }
  }
  if (before.ok && after.ok) findings.push(...classifyDrift(before.value, after.value));
  return { ...verdictOf(findings), old: sideSummary(before), new: sideSummary(after), findings };
}

export async function compareDirectories(oldDir: string, newDir: string): Promise<CompareReport> {
  return buildReport(await loadImageOutput(oldDir), await loadImageOutput(newDir));
}

/** Fetch the CAS raw through `read`, verify it against the sha256 in its key, then write it. Never
 * overwrites an existing file, and writes nothing when the digest does not match. */
export async function writeVerifiedSample(
  options: { key: string; out: string },
  read: (key: string) => Promise<Uint8Array>,
): Promise<{ sha256: string; bytes: number }> {
  const digest = RAW_KEY_RE.exec(options.key)?.[1];
  if (!digest) throw new Error("--key must be raw/cptaq/cas/<sha256>.(bin|zip)");
  if (!options.out.endsWith(".zip")) throw new Error("--out must end in .zip (GDAL /vsizip/ relies on the suffix)");
  const bytes = await read(options.key);
  const actual = sha256(bytes);
  if (actual !== digest) throw new Error(`raw bytes do not match their CAS key: got sha256 ${actual}`);
  await writeFile(options.out, bytes, { flag: "wx" });
  return { sha256: actual, bytes: bytes.byteLength };
}

async function sampleFromPreprod(options: { key: string; out: string }): Promise<void> {
  // Loaded here only: `compare` needs neither the S3 client nor credentials.
  const { getBytes, resolveBucket, s3Client } = await import("../../acquisition/src/lib/s3.js");
  const bucket = resolveBucket();
  assertCptaqPreprodBucket(bucket);
  const written = await writeVerifiedSample(options, (key) => getBytes(s3Client(), key, bucket));
  process.stderr.write(`[cptaq-dryserve] sample OK sha256=${written.sha256} bytes=${written.bytes} -> ${options.out}\n`);
}

const USAGE =
  "Usage: cptaq-dryserve-compare.ts sample --key <raw/cptaq/cas/sha.bin> --out <file.zip>\n" +
  "       cptaq-dryserve-compare.ts compare --old <dir> --new <dir>";

/** Parse exactly the two required `--flag value` pairs of a subcommand. */
export function parseFlags<A extends string, B extends string>(
  argv: readonly string[], first: A, second: B,
): Record<A | B, string> {
  const values: Record<string, string> = {};
  for (let index = 0; index < argv.length; index += 2) {
    const name = argv[index]!.replace(/^--/, "");
    const value = argv[index + 1];
    if (!argv[index]!.startsWith("--") || (name !== first && name !== second) || !value || name in values) {
      throw new Error(`invalid argument ${argv[index]}\n${USAGE}`);
    }
    values[name] = value;
  }
  if (!(first in values) || !(second in values)) throw new Error(USAGE);
  return values as Record<A | B, string>;
}

export async function main(argv: readonly string[]): Promise<number> {
  const [command, ...rest] = argv;
  if (command === "sample") {
    await sampleFromPreprod(parseFlags(rest, "key", "out"));
    return 0;
  }
  if (command === "compare") {
    const flags = parseFlags(rest, "old", "new");
    const report = await compareDirectories(flags.old, flags.new);
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    const codes = report.findings.map((item) => `${item.class}:${item.code}`).join(", ") || "none";
    process.stderr.write(`[cptaq-dryserve] verdict=${report.verdict} findings=${codes}\n`);
    return report.exit_code;
  }
  throw new Error(USAGE);
}

const invokedPath = process.argv[1];
if (invokedPath && import.meta.url === pathToFileURL(invokedPath).href) {
  main(process.argv.slice(2)).then(
    (code) => { process.exitCode = code; },
    (error: unknown) => {
      process.stderr.write(`${errorMessage(error)}\n`);
      process.exitCode = 3;
    },
  );
}
