"use strict";

// Entrypoint of the geo-fetch Job and CronJob, on the hardened base/geo-gdal
// image (no shell). The former multi-line `/bin/sh -c` blocks became this
// argv-only runner: same datasets, same flags, same S3 target, same rule that a
// failure stops the run (`set -eu`).
//
//   fetch   (Job)      geo fetch ca-qc/sda qc-regions
//                      geo fetch ca-qc/sda qc-mrc
//                      geo fetch ca-qc/sda qc-municipalites
//   refresh (CronJob)  geo refresh --stale, falling back to the three fetches
//
// Every call is `node packages/geo/dist/cli/cli.js …`: the image has neither
// /bin/sh nor a `geo` shim on PATH (the CLI's `#!/usr/bin/env node` shebang
// cannot run, the base has no /usr/bin/env).

const { spawnSync } = require("node:child_process");
const { resolve } = require("node:path");

// /app in the image, resolved from this file so a checkout also works locally.
const APP_ROOT = resolve(__dirname, "..", "..");
const CLI = resolve(APP_ROOT, "packages/geo/dist/cli/cli.js");

// The one S3 contract of the Job (ADR-0012): the bucket the geo-api Deployment
// reads. GEO_FETCH_OUT only exists to point a preprod run elsewhere.
const OUT = process.env.GEO_FETCH_OUT || "s3://sentropic-geo/normalized";

// One `geo fetch` call per dataset: the CLI takes a single dataset each time.
const DATASETS = ["qc-regions", "qc-mrc", "qc-municipalites"];

const clock = () => new Date().toISOString().slice(11, 19);

function fatal(message, code = 2) {
  console.error(`[${clock()}] FATAL: ${message}`);
  process.exit(code);
}

// Run one CLI call and return its exit code. stdio is inherited so the pod log
// keeps the CLI's progress lines, and so is the cwd: the raw-download cache of
// gdal.ts is `.cache/geo` relative to it (the container workingDir, /scratch).
function runGeo(args) {
  console.log(`[${clock()}] geo ${args.join(" ")}`);
  const result = spawnSync(process.execPath, [CLI, ...args], {
    stdio: "inherit",
    env: process.env,
  });
  if (result.error) fatal(`cannot run ${CLI}: ${result.error.message}`, 127);
  if (result.signal) fatal(`geo ${args[0]} killed by ${result.signal}`, 1);
  return result.status === null ? 1 : result.status;
}

// The one-shot Job body: the three Québec SDA datasets, in order, stopping at
// the first failure so a broken source never reports a complete Job.
function fetchSdaDatasets() {
  for (const dataset of DATASETS) {
    const code = runGeo(["fetch", "ca-qc/sda", dataset, "--out", OUT]);
    if (code !== 0) fatal(`geo fetch ca-qc/sda ${dataset} exited ${code}`, code);
  }
}

function main() {
  const mode = process.argv[2] || "fetch";

  if (mode === "fetch") {
    console.log(`[${clock()}] Fetching Québec SDA boundaries into ${OUT}`);
    fetchSdaDatasets();
    console.log(`[${clock()}] geo-fetch complete`);
    return;
  }

  if (mode === "refresh") {
    // `geo refresh --stale` first; a non-zero exit (nothing to refresh, or a
    // source failure) falls back to the three fetches, like the former `|| { … }`.
    const code = runGeo(["refresh", "--stale", "--out", OUT]);
    if (code !== 0) {
      console.error(
        `[${clock()}] geo refresh exited ${code}; fetching the three SDA datasets instead`,
      );
      fetchSdaDatasets();
    }
    console.log(`[${clock()}] geo-fetch refresh complete`);
    return;
  }

  fatal(`unknown mode "${mode}" (expected "fetch" or "refresh")`);
}

main();
