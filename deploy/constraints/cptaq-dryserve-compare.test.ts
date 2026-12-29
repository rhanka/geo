// Run from the repo root: npx vitest run deploy/constraints/cptaq-dryserve-compare.test.ts
// Synthetic fixtures only: no GDAL, no container, no S3.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import type { Feature, FeatureCollection, Polygon } from "geojson";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parse } from "yaml";

import { cptaqServeRunSlug, renderCptaqServeJob } from "../../acquisition/src/lib/cptaq-serve-render.js";
import { buildOgr2OgrArgs } from "../../packages/geo/src/acquire/gdal.js";
import {
  buildCptaqServedCollections,
  CPTAQ_LAYER,
  CPTAQ_PHASE1_CITIES,
  CPTAQ_PREPROD_BUCKET,
  CPTAQ_UPSTREAM_URI,
} from "../../packages/geo/src/constraints/cptaq.js";
import {
  buildReport,
  compareDirectories,
  constraintRefOf,
  main,
  maxCoordinateDelta,
  parseFlags,
  parseImageOutput,
  PHASE_A_OGR2OGR_FLAGS,
  writeVerifiedSample,
  type CapturedImageOutput,
  type CompareReport,
  type SideResult,
} from "./cptaq-dryserve-compare.js";

const NAD83 = [
  'GEOGCRS["NAD83",',
  '    DATUM["North American Datum 1983",',
  '        ELLIPSOID["GRS 1980",6378137,298.257222101]],',
  '    ID["EPSG",4269]]',
];

function layerText(wkt: readonly string[] = NAD83, metadata = "  DBF_DATE_LAST_UPDATE=2026-05-01"): string {
  return [
    `Layer name: ${CPTAQ_LAYER}`, "Metadata:", metadata, "Geometry: Polygon",
    "Layer SRS WKT:", ...wkt, "Data axis to CRS axis mapping: 2,1", "id: Integer (9.0)", "",
  ].join("\n");
}

function square(minX: number, minY: number, maxX: number, maxY: number): Polygon {
  return {
    type: "Polygon",
    coordinates: [[[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY], [minX, minY]]],
  };
}

function feature(id: number, zonage: string, geometry: Polygon): Feature<Polygon, Record<string, unknown>> {
  return { type: "Feature", properties: { id, mrc: null, zonage, date_maj: "2026-05-01" }, geometry };
}

/** Two served zones and one non-agricole zone. Fresh objects on every call, so a test can mutate them. */
function source(): FeatureCollection<Polygon, Record<string, unknown>> {
  return {
    type: "FeatureCollection",
    features: [
      feature(1, "Zone agricole", square(-75, 44.5, -71, 46)),
      feature(2, "Zone non agricole", square(-70, 47, -69, 48)),
      feature(3, "Zone agricole", square(-70, 45, -69, 46)),
    ],
  };
}

function capture(overrides: Partial<CapturedImageOutput> & { geojson?: unknown } = {}): CapturedImageOutput {
  const { geojson = source(), ...rest } = overrides;
  return {
    version: "GDAL 3.6.2, released 2023/01/02\n",
    layersText: `1: ${CPTAQ_LAYER} (Polygon)\n`,
    layerText: layerText(),
    geojsonBytes: Buffer.from(JSON.stringify(geojson)),
    ...rest,
  };
}

const NEW_VERSION = 'GDAL 3.13.4 "synthetic"\n';

async function side(value: CapturedImageOutput): Promise<SideResult> {
  try {
    return { ok: true, value: await parseImageOutput(value) };
  } catch (error) {
    return { ok: false, error: (error as Error).message };
  }
}

async function compareWith(
  overrides: Partial<CapturedImageOutput> & { geojson?: unknown },
): Promise<CompareReport> {
  return buildReport(await side(capture()), await side(capture({ version: NEW_VERSION, ...overrides })));
}

/** Compare two explicit GeoJSON payloads (old side keeps the 3.6.2 version string). Used to pin the
 * drift classes diagnosed on the original Phase A captures, where GDAL 3.6.2 followed the
 * reference behaviour observed on those geometries: replayed here as synthetic payloads, with no
 * claim that the GDAL 3.13.4 reader repairs anything on these fixtures. */
async function compareSides(before: unknown, after: unknown): Promise<CompareReport> {
  return buildReport(
    await side(capture({ geojson: before })),
    await side(capture({ version: NEW_VERSION, geojson: after })),
  );
}

const classes = (report: CompareReport): string[] =>
  report.findings.map((item) => `${item.class}:${item.code}`);

describe("replay through the production parsers", () => {
  it("reads layer, CRS and served identities from captured files", async () => {
    const parsed = await parseImageOutput(capture());
    expect(parsed.layers).toEqual([{ name: CPTAQ_LAYER, geometryType: "Polygon" }]);
    expect(parsed.sourceCrsWkt).toBe(NAD83.map((line) => line.trim()).join(""));
    expect(parsed.features).toHaveLength(3);
    expect(parsed.refs.size).toBe(2);
  });

  it("computes the constraint_ref the real serve builder emits", () => {
    const digest = "a".repeat(64);
    const geometry = square(-75, 44.5, -71, 46);
    const [collection] = buildCptaqServedCollections({
      source: { type: "FeatureCollection", features: [feature(1, "Zone agricole", geometry)] },
      boundaries: {
        type: "FeatureCollection",
        features: CPTAQ_PHASE1_CITIES.map(({ code, name }) => ({
          type: "Feature", properties: { code, name }, geometry: square(-72.6, 45.1, -72.5, 45.2),
        })),
      },
      context: {
        bucket: CPTAQ_PREPROD_BUCKET,
        rawArtifactUri: `s3://${CPTAQ_PREPROD_BUCKET}/raw/cptaq/cas/${digest}.bin`,
        captureManifestUri: `s3://${CPTAQ_PREPROD_BUCKET}/capture/_runs/constraints-x/manifest.jsonl`,
        boundaryArtifactUri: `s3://${CPTAQ_PREPROD_BUCKET}/normalized/x.geojson`,
        boundarySha256: `sha256:${digest}`,
        sourceCrsWkt: NAD83.join(""),
        proof: {
          url: CPTAQ_UPSTREAM_URI, method: "test", retrieved_at: "2026-08-31T22:00:00.000Z",
          sha256: `sha256:${digest}`,
        },
      },
    });
    expect(collection!.features[0]!.properties.constraint_ref).toBe(constraintRefOf(geometry));
  });

  it("uses the ogr2ogr arguments of the runner, and the README documents the same ones", async () => {
    const operands = ["/out/out.geojson", "/vsizip//in/archive.zip", CPTAQ_LAYER] as const;
    const args = buildOgr2OgrArgs({
      outPath: operands[0], source: operands[1], layer: operands[2], tolerance: null, coordinatePrecision: null,
    });
    expect(args).toEqual([...PHASE_A_OGR2OGR_FLAGS, ...operands]);
    const readme = await readFile(new URL("./README.md", import.meta.url), "utf8");
    expect(readme).toContain(`--entrypoint ogr2ogr "$IMG" ${args.join(" ")}\n`);
  });
});

describe("drift classification", () => {
  it("only the version differs: identical", async () => {
    const report = await compareWith({});
    expect(report).toMatchObject({ verdict: "identical", exit_code: 0, findings: [] });
  });

  it("GeoJSON spacing and key order: neutral", async () => {
    const reordered = source().features.map(({ type, properties, geometry }) => ({
      geometry: { coordinates: geometry.coordinates, type: geometry.type }, properties, type,
    }));
    const text = JSON.stringify({ features: reordered, type: "FeatureCollection" }, null, 2);
    const report = await compareWith({ geojsonBytes: Buffer.from(text) });
    expect(classes(report)).toEqual(["neutral:geojson-formatting"]);
    expect(report).toMatchObject({ verdict: "neutral", exit_code: 0 });
  });

  it("a GeoJSON member the runner never reads: neutral", async () => {
    const report = await compareWith({ geojson: { ...source(), xy_coordinate_resolution: 1e-7 } });
    expect(classes(report)).toEqual(["neutral:geojson-envelope"]);
    expect(report.exit_code).toBe(0);
  });

  it("unparsed ogrinfo metadata: neutral", async () => {
    const report = await compareWith({ layerText: layerText(NAD83, "  DBF_DATE_LAST_UPDATE=2026-05-02") });
    expect(classes(report)).toEqual(["neutral:ogrinfo-text"]);
  });

  it("another WKT that still designates EPSG:4269: owner decision", async () => {
    const wkt = [...NAD83.slice(0, -1), '    USAGE[SCOPE["Geodesy."]],', NAD83.at(-1)!];
    const report = await compareWith({ layerText: layerText(wkt) });
    expect(classes(report)).toEqual(["to-decide:source-crs-wkt", "neutral:ogrinfo-text"]);
    expect(report).toMatchObject({ verdict: "to-decide", exit_code: 2 });
  });

  it("a WKT that designates another CRS: blocking", async () => {
    const report = await compareWith({ layerText: layerText([...NAD83.slice(0, -1), '    ID["EPSG",4326]]']) });
    expect(classes(report)).toContain("blocking:source-crs-wkt");
    expect(report.exit_code).toBe(1);
  });

  it("a served vertex moved by 1e-7 degree: blocking, with the size of the move", async () => {
    const geojson = source();
    geojson.features[0]!.geometry.coordinates[0]![1]![0]! += 1e-7;
    const report = await compareWith({ geojson });
    expect(classes(report)).toEqual(["blocking:constraint-ref"]);
    expect(report.exit_code).toBe(1);
    expect(report.findings[0]!.details).toMatchObject({
      added: 1, lost: 1, changed_features: 1, changed_sample: [{ feature_index: 0, max_delta_degrees: 1e-7 }],
    });
  });

  it("a blocking drift wins over a CRS decision", async () => {
    const geojson = source();
    geojson.features[0]!.geometry.coordinates[0]![1]![0]! += 1e-7;
    const wkt = [...NAD83.slice(0, -1), '    USAGE[SCOPE["Geodesy."]],', NAD83.at(-1)!];
    const report = await compareWith({ geojson, layerText: layerText(wkt) });
    expect(classes(report)).toContain("to-decide:source-crs-wkt");
    expect(report).toMatchObject({ verdict: "blocking", exit_code: 1 });
  });

  it("a feature lost: blocking on the count and on its constraint_ref", async () => {
    const geojson = source();
    geojson.features.pop();
    const report = await compareWith({ geojson });
    expect(classes(report)).toEqual(["blocking:feature-count", "blocking:constraint-ref"]);
  });

  it("an attribute changed, even one that is not served: blocking", async () => {
    const geojson = source();
    geojson.features[1]!.properties["mrc"] = "Coaticook";
    expect(classes(await compareWith({ geojson }))).toEqual(["blocking:attributes"]);
  });

  it("Polygon turned into MultiPolygon: blocking on the type and the constraint_ref", async () => {
    const geojson = source() as FeatureCollection;
    const polygon = geojson.features[0]!.geometry as Polygon;
    geojson.features[0]!.geometry = { type: "MultiPolygon", coordinates: [polygon.coordinates] };
    expect(classes(await compareWith({ geojson })))
      .toEqual(["blocking:geometry-type", "blocking:constraint-ref"]);
  });

  it("geometry drift on a feature that is not served: blocking by default", async () => {
    const geojson = source();
    geojson.features[1]!.geometry = square(-70, 47, -69, 48.5);
    expect(classes(await compareWith({ geojson }))).toEqual(["blocking:geometry-unclassified"]);
  });

  // Drift classes diagnosed on the original Phase A captures, where GDAL 3.6.2 followed the
  // reference behaviour observed on these geometries: pinned here as synthetic mutations so
  // the compare never goes blind on them.
  it("a served ring loses a consecutive duplicate vertex: blocking constraint-ref, structure differs", async () => {
    const before = source();
    const ring = before.features[0]!.geometry.coordinates[0]!;
    ring.splice(2, 0, [...ring[1]!]); // GDAL 3.6.2 kept consecutive duplicates
    const after = source(); // the 3.13.4 capture no longer carries the duplicate; reader role plausible per E1 (the duplicate class does not reproduce on the rewritten SHP)
    const report = await compareSides(before, after);
    expect(classes(report)).toEqual(["blocking:constraint-ref"]);
    expect(report.findings[0]!.details).toMatchObject({
      added: 1,
      lost: 1,
      changed_features: 1,
      changed_sample: [{ feature_index: 0, max_delta_degrees: "vertex structure differs" }],
    });
  });

  it("a served ring is split into two rings at a self-intersection: blocking constraint-ref", async () => {
    const before = source();
    const after = source();
    const [A, B, C, D] = before.features[0]!.geometry.coordinates[0]!;
    after.features[0]!.geometry = {
      type: "Polygon",
      coordinates: [
        [A!, B!, C!, A!],
        [A!, C!, D!, A!],
      ],
    };
    const report = await compareSides(before, after);
    expect(classes(report)).toEqual(["blocking:constraint-ref"]);
    expect(report.findings[0]!.details).toMatchObject({
      changed_sample: [{ feature_index: 0, max_delta_degrees: "vertex structure differs" }],
    });
  });

  it("an unserved feature rewrapped as a single-member MultiPolygon: blocking geometry-type + geometry-unclassified", async () => {
    const before = source();
    const after = source() as FeatureCollection;
    const polygon = after.features[1]!.geometry as Polygon; // "Zone non agricole", not served
    after.features[1]!.geometry = { type: "MultiPolygon", coordinates: [polygon.coordinates] };
    const report = await compareSides(before, after);
    // Same signature as Phase A features 245/380: type change on a feature whose ref is null on
    // both sides, so the geometry drift is unclassified and blocking by default.
    expect(classes(report)).toEqual(["blocking:geometry-type", "blocking:geometry-unclassified"]);
    expect(report.findings[1]!.details).toMatchObject({
      count: 1,
      changed_sample: [{ feature_index: 1, old_ref: null, new_ref: null, max_delta_degrees: "vertex structure differs" }],
    });
  });

  it("a served exterior ring is rotated to a new start vertex: blocking constraint-ref", async () => {
    const before = source();
    const [A, B, C, D] = before.features[0]!.geometry.coordinates[0]!;
    const after = source();
    after.features[0]!.geometry = { type: "Polygon", coordinates: [[B!, C!, D!, A!, B!]] };
    const report = await compareSides(before, after);
    expect(classes(report)).toEqual(["blocking:constraint-ref"]);
    expect(report.findings[0]!.details).toMatchObject({
      changed_features: 1,
      changed_sample: [{ feature_index: 0, max_delta_degrees: 4 }],
    });
  });

  it("a served exterior visiting a pinch vertex twice is split and rotated: blocking constraint-ref", async () => {
    const S = [-75, 44.5], A = [-74, 44.5], P = [-73, 45], B = [-73.5, 45.5], C = [-73, 46], D = [-74, 46];
    const before = source();
    before.features[0]!.geometry = { type: "Polygon", coordinates: [[S, A, P, B, C, P, D, S]] };
    const after = source();
    after.features[0]!.geometry = { type: "Polygon", coordinates: [[P, D, S, A, P], [P, B, C, P]] };
    const report = await compareSides(before, after);
    expect(classes(report)).toEqual(["blocking:constraint-ref"]);
    expect(report.findings[0]!.details).toMatchObject({
      changed_sample: [{ feature_index: 0, max_delta_degrees: "vertex structure differs" }],
    });
  });

  it("rings of an unserved feature are reordered: blocking geometry-unclassified", async () => {
    const ext = square(-70, 47, -69, 48).coordinates[0]!;
    const hole1 = square(-69.8, 47.2, -69.6, 47.4).coordinates[0]!;
    const hole2 = square(-69.4, 47.5, -69.2, 47.8).coordinates[0]!;
    const before = source();
    before.features[1]!.geometry = { type: "Polygon", coordinates: [ext, hole1, hole2] };
    const after = source();
    after.features[1]!.geometry = { type: "Polygon", coordinates: [ext, hole2, hole1] };
    const report = await compareSides(before, after);
    expect(classes(report)).toEqual(["blocking:geometry-unclassified"]);
    expect(report.findings[0]!.details).toMatchObject({
      count: 1,
      changed_sample: [{ feature_index: 1, old_ref: null, new_ref: null, max_delta_degrees: 0.4 }],
    });
  });

  it("a served feature gains a split-off tiny loop as a second MultiPolygon member: blocking geometry-type + constraint-ref", async () => {
    const ext = square(-75, 44.5, -71, 46).coordinates[0]!;
    const hole = square(-74, 45, -72, 45.5).coordinates[0]!;
    const before = source();
    before.features[0]!.geometry = { type: "Polygon", coordinates: [ext, hole] };
    const after = source() as FeatureCollection;
    const tiny = [ext[0]!, [-74.9, 44.6], [-74.8, 44.6], ext[0]!];
    after.features[0]!.geometry = { type: "MultiPolygon", coordinates: [[ext, hole], [tiny]] };
    const report = await compareSides(before, after);
    expect(classes(report)).toEqual(["blocking:geometry-type", "blocking:constraint-ref"]);
    expect(report.findings[0]!.details).toMatchObject({ count: 1, feature_indexes: [0] });
  });

  it("layer geometry type changed: blocking", async () => {
    const report = await compareWith({ layersText: `1: ${CPTAQ_LAYER} (Multi Polygon)\n` });
    expect(classes(report)).toEqual(["blocking:layers", "neutral:ogrinfo-text"]);
  });

  it("the same GDAL version on both sides: blocking, nothing was compared", async () => {
    const report = await compareWith({ version: capture().version });
    expect(classes(report)).toEqual(["blocking:same-gdal-version"]);
  });

  it.each([
    ["layer absent", { layersText: "1: other (Polygon)\n" }, /does not contain required layer/],
    ["CRS absent", { layerText: "Layer name: x\n" }, /source CRS is absent/],
    ["non-polygonal repair result",
      { geojson: { type: "FeatureCollection", features: [{ type: "Feature", properties: {},
        geometry: { type: "GeometryCollection", geometries: [] } }] } }, /must be Polygon\/MultiPolygon/],
    ["unknown source attribute",
      { geojson: { type: "FeatureCollection", features: [{ ...source().features[0]!,
        properties: { zonage: "Zone agricole", owner: "x" } }] } }, /property whitelist rejected: owner/],
    ["empty layer", { geojson: { type: "FeatureCollection", features: [] } }, /no "Zone agricole" feature/],
    ["GDAL version unknown", { version: "\n" }, /version\.txt is empty/],
  ])("production parser or guard failure (%s): blocking", async (_label, overrides, message) => {
    const report = await compareWith(overrides);
    expect(classes(report)).toEqual(["blocking:parser-failure"]);
    expect(report.findings[0]!.message).toMatch(message);
    expect(report.exit_code).toBe(1);
  });
});

describe("maxCoordinateDelta", () => {
  it("measures the largest move, and returns null when the structure differs", () => {
    expect(maxCoordinateDelta([[0, 0], [1, 1]], [[0, 0.5], [1, 1.25]])).toBe(0.5);
    expect(maxCoordinateDelta([[0, 0]], [[0, 0], [1, 1]])).toBeNull();
    expect(maxCoordinateDelta([[0, 0]], [[[0, 0]]])).toBeNull();
  });
});

describe("files and CLI", () => {
  let work: string;
  beforeEach(async () => { work = await mkdtemp(join(tmpdir(), "cptaq-dryserve-test-")); });
  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(work, { recursive: true, force: true });
  });

  async function writeCapture(name: string, value: CapturedImageOutput): Promise<string> {
    const directory = join(work, name);
    await mkdir(directory);
    await writeFile(join(directory, "version.txt"), value.version);
    await writeFile(join(directory, "layers.txt"), value.layersText);
    await writeFile(join(directory, "layer.txt"), value.layerText);
    await writeFile(join(directory, "out.geojson"), value.geojsonBytes);
    return directory;
  }

  it("compare prints the report and returns the verdict's exit code", async () => {
    const geojson = source();
    geojson.features.pop();
    const oldDir = await writeCapture("old", capture());
    const newDir = await writeCapture("new", capture({ version: NEW_VERSION, geojson }));
    const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
    expect(await main(["compare", "--old", oldDir, "--new", newDir])).toBe(1);
    expect(JSON.parse(String(stdout.mock.calls[0]![0]))).toMatchObject({
      verdict: "blocking", old: { feature_count: 3, agricole_count: 2 }, new: { feature_count: 2 },
    });
  });

  it("a missing captured file is a blocking failure, not a pass", async () => {
    const oldDir = await writeCapture("old", capture());
    const report = await compareDirectories(oldDir, join(work, "absent"));
    expect(classes(report)).toEqual(["blocking:parser-failure"]);
    expect(report.findings[0]!.message).toMatch(/^new: ENOENT/);
  });

  it("sample writes verified bytes, and never overwrites", async () => {
    const bytes = Buffer.from("PK synthetic");
    const digest = createHash("sha256").update(bytes).digest("hex");
    const options = { key: `raw/cptaq/cas/${digest}.bin`, out: join(work, "archive.zip") };
    expect(await writeVerifiedSample(options, async () => bytes)).toEqual({ sha256: digest, bytes: bytes.length });
    expect(await readFile(options.out)).toEqual(bytes);
    await expect(writeVerifiedSample(options, async () => bytes)).rejects.toThrow(/EEXIST/);
  });

  it("sample writes nothing when the bytes do not match the key", async () => {
    const out = join(work, "archive.zip");
    await expect(
      writeVerifiedSample({ key: `raw/cptaq/cas/${"0".repeat(64)}.bin`, out }, async () => Buffer.from("x")),
    ).rejects.toThrow(/do not match their CAS key/);
    await expect(readFile(out)).rejects.toThrow(/ENOENT/);
  });

  it("sample refuses a key outside the CPTAQ CAS before reading anything", async () => {
    const read = vi.fn(async () => Buffer.from("x"));
    await expect(
      writeVerifiedSample({ key: "normalized/x.geojson", out: join(work, "archive.zip") }, read),
    ).rejects.toThrow(/--key must be/);
    expect(read).not.toHaveBeenCalled();
  });

  it("rejects missing, unknown and repeated flags", () => {
    expect(parseFlags(["--new", "b", "--old", "a"], "old", "new")).toEqual({ old: "a", new: "b" });
    expect(() => parseFlags(["--old", "a"], "old", "new")).toThrow(/Usage/);
    expect(() => parseFlags(["--old", "a", "--publish", "x"], "old", "new")).toThrow(/invalid argument --publish/);
    expect(() => parseFlags(["--old", "a", "--old", "b"], "old", "new")).toThrow(/invalid argument --old/);
  });
});

// Exit code 3 is set by the entry point when main() rejects, so only a real process can prove it.
describe("process exit codes", () => {
  const TIMEOUT_MS = 30_000;
  let work: string;
  let tsxCache: string;
  beforeEach(async () => {
    work = await mkdtemp(join(tmpdir(), "cptaq-dryserve-cli-"));
    tsxCache = await mkdtemp(join(tmpdir(), "cptaq-dryserve-tsx-"));
  });
  afterEach(async () => {
    await rm(work, { recursive: true, force: true });
    await rm(tsxCache, { recursive: true, force: true });
  });

  /** Run the CLI in its own process. The environment is replaced, not extended: without any S3 credential,
   * a regression that reached the S3 client would fail there instead of making a network call. */
  function runCli(
    args: readonly string[], env: Record<string, string> = {},
  ): Promise<{ code: unknown; stdout: string; stderr: string }> {
    const script = fileURLToPath(new URL("./cptaq-dryserve-compare.ts", import.meta.url));
    return new Promise((resolve) => {
      execFile(process.execPath, ["--import", "tsx", script, ...args], {
        cwd: fileURLToPath(new URL("../../", import.meta.url)),
        // TMPDIR points at a dedicated cache dir: tsx needs a writable cache dir, and /tmp may
        // be read-only. It carries no credential, so the replaced-env isolation above is preserved.
        env: { PATH: process.env["PATH"] ?? "", S3_ENV_FILE: join(work, "no-credentials.env"), TMPDIR: tsxCache, ...env },
        timeout: TIMEOUT_MS - 5_000,
      }, (error, stdout, stderr) => resolve({ code: error ? error.code : 0, stdout, stderr }));
    });
  }

  it("sample refuses the prod bucket: exit 3, the refusal message, nothing written", async () => {
    const key = `raw/cptaq/cas/${"a".repeat(64)}.bin`;
    const result = await runCli(
      ["sample", "--key", key, "--out", join(work, "archive.zip")], { S3_BUCKET: "sentropic-geo-prod" },
    );
    expect(result).toEqual({
      code: 3,
      stdout: "",
      stderr: `CPTAQ normalize/serve refuses bucket sentropic-geo-prod; only ${CPTAQ_PREPROD_BUCKET} is writable\n`,
    });
    expect(await readdir(work)).toEqual([]);
  }, TIMEOUT_MS);

  it.each<[string, string[]]>([
    ["no subcommand", []],
    ["unknown subcommand", ["publish"]],
    ["missing flag", ["compare", "--old", "a"]],
    ["unknown flag", ["compare", "--old", "a", "--publish", "x"]],
  ])("invalid usage (%s): exit 3 and the usage text, no report", async (_label, args) => {
    const result = await runCli(args);
    expect(result).toMatchObject({ code: 3, stdout: "" });
    expect(result.stderr).toContain("Usage: cptaq-dryserve-compare.ts sample");
  }, TIMEOUT_MS);

  it("missing captured files are a blocking drift: exit 1, not 3", async () => {
    const result = await runCli(["compare", "--old", join(work, "old"), "--new", join(work, "new")]);
    expect(result.code).toBe(1);
    expect(JSON.parse(result.stdout)).toMatchObject({
      verdict: "blocking", findings: [{ code: "parser-failure" }, { code: "parser-failure" }],
    });
  }, TIMEOUT_MS);
});

// Candidate applicative v2 digest (ordres swarm du 29/12, ETAPE 4) : the distinct candidate
// evaluated in Phase A on the same raw as the witness (rejeu A1-A7 + lecture pure A7). The same
// digest is required in the Phase A and Phase B evidence, and the Phase A verdict on that digest
// is the pre-condition of the pin in cptaq-dryserve-job.yaml (see README GO/NO-GO). Any rebuild
// changes the digest and requires a new Phase A replay before re-pinning.
const CANDIDATE_APP_V2_IMAGE =
  "ghcr.io/rhanka/geo-fetch@sha256:42b743d970998a5620bd0ce24711c015efda1a5e774bff8af3ddc828344ea352";

describe("cptaq-dryserve-job.yaml", () => {
  it("renders to one Job that runs the same dry-run command in the witness image (ancienne) and the pinned candidate digest (nouvelle)", async () => {
    const template = await readFile(new URL("./cptaq-dryserve-job.yaml", import.meta.url), "utf8");
    const runStamp = "constraints-20260901T131718Z-0-542687d9-0d5d-4d82-ba23-85fb18e35108";
    const rawCasKey = `raw/cptaq/cas/${"a".repeat(64)}.bin`;
    const captureManifestKey = `capture/_runs/${runStamp}/manifest.jsonl`;
    const job = parse(renderCptaqServeJob(template, { runStamp, rawCasKey, captureManifestKey }));

    expect(job.metadata.name).toBe(`cptaq-dryserve-${cptaqServeRunSlug(runStamp)}`);
    expect(job.metadata.name.length).toBeLessThanOrEqual(63);
    expect(job.metadata.namespace).toBe("geo-preprod");
    expect(job.spec.backoffLimit).toBe(0);

    const pod = job.spec.template.spec;
    expect(pod.initContainers).toHaveLength(1);
    expect(pod.containers).toHaveLength(1);
    const { name: oldName, image: oldImage, ...oldRest } = pod.initContainers[0];
    const { name: newName, image: newImage, ...newRest } = pod.containers[0];
    expect([oldName, newName]).toEqual(["ancienne", "nouvelle"]);
    expect(oldImage).toMatch(/^ghcr\.io\/rhanka\/geo-api@sha256:[0-9a-f]{64}$/);
    // Anchor the witness digest on cptaq-serve-job.yaml, so a silent drift of either
    // dry-serve pin away from the serve Job fails here instead of passing unnoticed.
    const serveTemplate = await readFile(new URL("./cptaq-serve-job.yaml", import.meta.url), "utf8");
    const serveJob = parse(serveTemplate);
    const witnessImage: string = serveJob.spec.template.spec.containers[0].image;
    expect(witnessImage).toMatch(/^ghcr\.io\/rhanka\/geo-api@sha256:[0-9a-f]{64}$/);
    expect(oldImage).toBe(witnessImage);
    // Phase A verdict on THIS digest (rejeu A1-A7 + lecture pure A7, same raw and witness,
    // preuves .evidence-phase-a/phase-a-candidate/finale/) is the pre-condition of the pin:
    // nouvelle must equal the pinned candidate digest and be distinct from the witness.
    // The historical NO-GO (geo-fetch@sha256:0ce3b62e… GDAL 3.13.4, RAPPORT-FIN.md) applied
    // only until a distinct candidate digest existed and passed Phase A.
    expect(newImage).toBe(CANDIDATE_APP_V2_IMAGE);
    expect(newImage).not.toBe(oldImage);
    // Everything but the image is identical, and neither side can publish.
    expect(newRest).toEqual(oldRest);
    expect(newRest.command).toEqual(["node", "packages/geo/dist/constraints/cptaq-runner.js"]);
    expect(newRest.args).toEqual(["--raw-cas-key", rawCasKey, "--capture-manifest-key", captureManifestKey]);
    expect(newRest.env).toContainEqual({ name: "S3_BUCKET", value: CPTAQ_PREPROD_BUCKET });
    expect(newRest.securityContext).toEqual({ allowPrivilegeEscalation: false, capabilities: { drop: ["ALL"] } });
  });
});
