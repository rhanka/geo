#!/usr/bin/env node

/**
 * Lot 4 acceptance extraction driver for the Saint-Amable zoning-PDF staging
 * (BR-1). From the frozen Lot 1 content manifest, downloads each pinned PDF
 * once more (validated octet-for-octet against the fence: SHA-256, byte
 * count, page count), extracts Lot 2 variants with two independent reads
 * (`pdftohtml -xml` native bbox + `pdftotext -bbox`), and writes the frozen
 * inputs consumed by the committed local staging CLI
 * (`zonage-norms-arcgis-zonepdf-stage.ts`). This entry point exists so the
 * PDF -> Poppler -> JSON step is replayable on a clean checkout (CLAUDE.md);
 * it has no S3 client, no publication flag and no vision path (vision stays
 * disabled). On any failure it writes `driver-failures.json` diagnostics and
 * exits nonzero without emitting extractions — fail closed, never partial.
 *
 *   npx tsx acquisition/src/saint-amable-lot4-acceptance.ts \
 *     --manifest tmp/br1-acceptance/lot1-manifest.json \
 *     --workdir tmp/br1-acceptance
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import {
  SAINT_AMABLE_ZONEPDF_SOURCE,
  fetchPinnedArcgisPdfDownload,
  validatePdfBytes,
  type ZonePdfContentManifest,
} from "./lib/arcgis-zonepdf-stage.js";
import {
  nativeTextPagesFromPdftohtmlXml,
  parseSaintAmableZoneVariantsMultiPage,
  verificationFromPdftotextBbox,
} from "../../packages/qc-sources/src/sources/grille-zone-variants.js";

const EXTRACTION_VERSION = "grille-zone-variants-multi-v2/pdftohtml-xml+pdftotext-bbox";

function arg(argv: readonly string[], name: string, fallback: string): string {
  const index = argv.indexOf(`--${name}`);
  const value = index >= 0 ? argv[index + 1] : undefined;
  return value && !value.startsWith("--") ? value : fallback;
}

async function main(argv: readonly string[]): Promise<number> {
  const root = resolve(arg(argv, "workdir", "tmp/br1-acceptance"));
  const manifestPath = resolve(
    arg(argv, "manifest", join(root, "lot1-manifest.json")),
  );
  const manifest = JSON.parse(
    await readFile(manifestPath, "utf8"),
  ) as ZonePdfContentManifest;
  const snapshot = new Date(manifest.sourceT0.serviceModified).toISOString();

  await mkdir(join(root, "pdfs"), { recursive: true });

  const zones: unknown[] = [];
  const pdfPaths: Record<string, string> = {};
  const failures: Array<{ code: string; oid: number; error: string }> = [];
  let totalVariants = 0;

  for (const [index, record] of manifest.records.entries()) {
    const code = record.code;
    try {
      const download = await fetchPinnedArcgisPdfDownload(
        fetch,
        record,
        SAINT_AMABLE_ZONEPDF_SOURCE,
      );
      if (!download.response.ok) throw new Error(`HTTP ${download.response.status} for ${code}`);
      const bytes = new Uint8Array(await download.response.arrayBuffer());
      const integrity = validatePdfBytes(bytes, {
        expectedBytes: record.itemT0.size,
        contentLength: download.response.headers.get("content-length"),
        contentType: download.response.headers.get("content-type"),
        minBytes: SAINT_AMABLE_ZONEPDF_SOURCE.minPdfBytes,
        maxBytes: SAINT_AMABLE_ZONEPDF_SOURCE.maxPdfBytes,
        maxPages: SAINT_AMABLE_ZONEPDF_SOURCE.maxPdfPages,
      });
      if (integrity.sha256 !== record.pdf.sha256) {
        throw new Error(
          `SHA drift for ${code}: got ${integrity.sha256}, fence ${record.pdf.sha256}`,
        );
      }
      if (integrity.pageCount !== record.pdf.pageCount) {
        throw new Error(
          `page drift for ${code}: got ${integrity.pageCount}, fence ${record.pdf.pageCount}`,
        );
      }
      const pdfRel = `pdfs/${record.itemId}.pdf`;
      const pdfAbs = join(root, pdfRel);
      await writeFile(pdfAbs, bytes);

      const xml = execFileSync("pdftohtml", ["-i", "-xml", "-stdout", pdfAbs], {
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
      });
      const bbox = execFileSync("pdftotext", ["-bbox", pdfAbs, "-"], {
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
      });
      const pages = nativeTextPagesFromPdftohtmlXml(xml, "pdftohtml-xml/native-bbox");
      const bboxPages = bbox.match(/<page[\s\S]*?<\/page>/g) ?? [];
      if (pages.length !== integrity.pageCount || bboxPages.length !== integrity.pageCount) {
        throw new Error(
          `page split drift for ${code}: pdf=${integrity.pageCount} xml=${pages.length} bbox=${bboxPages.length}`,
        );
      }
      const verifications = bboxPages.map((text) =>
        verificationFromPdftotextBbox(text, "pdftotext-bbox/independent"),
      );
      const extraction = parseSaintAmableZoneVariantsMultiPage({
        expectedZone: code,
        primaryPages: pages,
        verifications,
        sourceUrl: record.pdfUrl,
        sourceSha256: integrity.sha256,
        snapshot,
      });
      zones.push(extraction);
      pdfPaths[record.itemId] = pdfRel;
      totalVariants += extraction.variants.length;
      if ((index + 1) % 10 === 0 || index === 0) {
        console.log(
          `[${index + 1}/${manifest.records.length}] ${code} ok variants=${extraction.variants.length} pages=${integrity.pageCount}`,
        );
      }
    } catch (error) {
      const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
      failures.push({ code, oid: record.oid, error: message });
      console.error(`FAIL ${code} oid=${record.oid}: ${message}`);
    }
  }

  console.log(
    `zones=${zones.length} totalVariants=${totalVariants} failures=${failures.length}`,
  );
  if (failures.length > 0) {
    await writeFile(
      join(root, "driver-failures.json"),
      JSON.stringify(failures, null, 2) + "\n",
      "utf8",
    );
    console.error(`diagnostics -> ${join(root, "driver-failures.json")}`);
    return 1;
  }

  await writeFile(
    join(root, "extractions.json"),
    JSON.stringify({ version: EXTRACTION_VERSION, zones }, null, 2) + "\n",
    "utf8",
  );
  await writeFile(
    join(root, "local-source-manifest.json"),
    JSON.stringify({ contentManifest: manifest, pdfPaths }, null, 2) + "\n",
    "utf8",
  );
  const extractionsSha = createHash("sha256")
    .update(await readFile(join(root, "extractions.json")))
    .digest("hex");
  console.log(
    `extractions.json sha256=${extractionsSha} zones=${zones.length} variants=${totalVariants}`,
  );
  console.log(`frozen inputs ready in ${root}`);
  return 0;
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : "";
if (import.meta.url === invokedPath) {
  process.exitCode = await main(process.argv.slice(2));
}
