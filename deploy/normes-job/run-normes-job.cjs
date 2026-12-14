"use strict";

// Entrypoint of the QC zonage-norms Kubernetes Job (REMOTE, DURABLE), on the
// hardened base/node-poppler image (no shell). Same contract as the former
// run-normes-job.sh.
//
// Reads ITS creds from the job ENV (NEVER printed):
//   S3_ENDPOINT, S3_BUCKET, S3_REGION, S3_ACCESS_KEY, S3_SECRET_KEY  (S3 access)
//   MISTRAL_API_KEY                                                  (vision/multizone routes)
// lib/s3.ts reads S3_* straight from process.env when no s3.env file exists
// (we deliberately materialise NOTHING to disk — secrets stay in env only).
// zonage-norms-batch.ts reads MISTRAL_API_KEY from process.env the same way.
//
// Three modes (MODE env, default extract):
//   extract  EXTRACT-ONLY — pull staged PDFs from s3://$S3_BUCKET/sources/
//            qc-zonage-grilles/ (+ its manifest) then extract+deposit. NO egress
//            to municipal sites needed → robust default.
//   full     FULL — run grille discovery (needs OUTBOUND egress to muni sites),
//            then extract+deposit. Requires Kubernetes egress to municipal sites.
//   captured CAPTURED — extract the norms from an immutable S3 CAS reference
//            (NO municipal egress); a durable `refused` receipt is a completion.
//
// Tunables (ENV): LIMIT (discovery cap), NORMS_BUDGET_USD (per-muni $ cap),
//   DELAY_MS (discovery politeness), NORMS_MANIFEST (override manifest path).
// Idempotent: the batch HEAD-skips any slug already deposited in
//   registry/qc-zonage-norms/, so re-runs never redo paid vision passes.

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const WORK_DIR = "/geo/acquisition";
const WORK = "/geo/work/zonage-norms";

const ts = () => new Date().toISOString().slice(11, 19);
const echo = (message) => console.log(`[${ts()}] ${message}`);
const fatal = (message, code) => {
  console.error(`[${ts()}] FATAL: ${message}`);
  process.exit(code);
};

function firstLine(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8" });
  const text = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  return (text.split("\n")[0] ?? "").trim();
}

function runTsx(script, args) {
  const result = spawnSync(process.execPath, ["--import", "tsx", script, ...args], {
    cwd: WORK_DIR,
    stdio: "inherit",
    env: process.env,
  });
  return result.status === null ? 1 : result.status;
}

// Filter route!=auto: drop rows discovery could not route to a real extractor
// (an 'auto' row = no grille located → the runner would deposit 0 zones). This
// keeps the batch focused on native/vision/multizone work.
function filterManifest(input, output) {
  const raw = JSON.parse(fs.readFileSync(input, "utf8"));
  const munis = Array.isArray(raw) ? raw : raw.munis || Object.values(raw);
  const kept = munis.filter((m) => m && m.slug && (m.route ?? "auto") !== "auto");
  fs.writeFileSync(output, JSON.stringify({ munis: kept }, null, 2));
  console.error(`[filter] route!=auto kept=${kept.length}/${munis.length}`);
}

// CAPTURED — the bridge extracts from an immutable S3 CAS reference.
function runCaptured() {
  if (!process.env.NORMS_CAPTURE_REFERENCE_KEY) {
    fatal("NORMS_CAPTURE_REFERENCE_KEY is required for MODE=captured", 1);
  }
  process.env.GEO_NORMES_CAPTURED_EXECUTION = "remote";
  echo(
    `captured CAS → Mistral strict schema (reference=${process.env.NORMS_CAPTURE_REFERENCE_KEY})`,
  );
  const bridgeStatus = runTsx("src/captured-normes-extract.ts", [
    "--reference-key",
    process.env.NORMS_CAPTURE_REFERENCE_KEY,
    "--budget-usd",
    process.env.NORMS_BUDGET_USD || "5",
  ]);
  if (bridgeStatus === 0) return 0;
  // Exit 2 means the bridge successfully wrote an immutable `refused` S3
  // receipt. A refusal closes the city attempt; it is not a transient Pod
  // failure for Kubernetes to retry or operators to mistake for missing data.
  if (bridgeStatus === 2) {
    echo("captured extraction refused with durable S3 receipt");
    return 0;
  }
  return bridgeStatus;
}

function main() {
  const mode = process.env.MODE || "extract";
  process.env.NODE_OPTIONS = "--dns-result-order=ipv4first";
  process.env.AWS_MAX_ATTEMPTS = "10";

  echo(`normes-job MODE=${mode} node=${process.version} pdftoppm=${firstLine("pdftoppm", ["-v"])}`);
  // Presence-only checks — NEVER echo a secret value.
  for (const name of ["S3_ENDPOINT", "S3_BUCKET", "S3_REGION", "S3_ACCESS_KEY", "S3_SECRET_KEY"]) {
    echo(`env ${name}: ${process.env[name] ? "set" : "MISSING"}`);
  }
  echo(
    `env MISTRAL_API_KEY: ${process.env.MISTRAL_API_KEY ? "set" : "MISSING (vision/multizone will fail)"}`,
  );

  process.chdir(WORK_DIR);
  fs.mkdirSync(WORK, { recursive: true });

  if (mode === "captured") {
    process.exit(runCaptured());
  }

  let manifest;
  if (mode === "full") {
    // FULL: province-wide (or LIMIT-capped) discovery + download + route-guess.
    // robots ON by default; politeness delay honoured. Writes work/zonage-norms/
    // discovered.json + the per-slug grille.pdf the batch consumes.
    const limit = process.env.LIMIT;
    const delayMs = process.env.DELAY_MS || "2000";
    echo(`discovery (limit=${limit || "all"} delay=${delayMs}ms)`);
    const status = runTsx("src/grille-discovery-run.ts", [
      ...(limit ? ["--limit", limit] : []),
      "--2hop",
      "--download",
      "--route-guess",
      "--delay-ms",
      delayMs,
    ]);
    if (status !== 0) process.exit(status);
    // The batch reads work/zonage-norms/munis.json by default; discovery wrote
    // discovered.json. Point the batch at it (route!=auto already set by
    // route-guess; the batch + per-muni runner skip the 'auto' rows that found
    // no extractable grille).
    manifest = process.env.NORMS_MANIFEST || path.join(WORK, "discovered.json");
  } else {
    // EXTRACT-ONLY: pull staged PDFs + manifest from S3 (no muni egress).
    echo(`pull staged grilles from s3://${process.env.S3_BUCKET || "?"}/sources/qc-zonage-grilles/`);
    const status = runTsx("src/pull-grilles-s3.ts", []);
    if (status !== 0) process.exit(status);
    manifest = process.env.NORMS_MANIFEST || path.join(WORK, "munis.json");
  }

  const filtered = path.join(WORK, "_job-manifest.json");
  filterManifest(manifest, filtered);

  echo(
    `batch extract+deposit (manifest=${filtered} budget=$${process.env.NORMS_BUDGET_USD || 4}/muni)`,
  );
  // The batch logs '=== FIN BATCH NORMES (ok=.. fail=.. skip=..) ===' and each
  // per-muni deposit JSON (rows, uniqueZoneCodes, visionUsd). Idempotent skips.
  const status = runTsx("src/zonage-norms-batch.ts", [filtered]);
  if (status !== 0) process.exit(status);

  echo("ALL DONE");
  process.exit(0);
}

main();
