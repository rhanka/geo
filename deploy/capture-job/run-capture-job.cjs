"use strict";

// Entrypoint of the capture Job, on the hardened base/node image (no shell).
//
// Same contract as the former run-capture-job.sh: the captured bytes never live
// in /scratch beyond the pod — capturedFetch pushes them to the S3 CAS
// immediately; /scratch only holds the temporary stdout/stderr, which is then
// redacted and deposited as run.log. Every command here is node itself: the
// image has neither /bin/sh nor a `tsx` shim to interpret.

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");

const WORK_DIR = "/geo/acquisition";
const RUN_LOG_PATH = "/scratch/run.log";
const APPROVED_RUNNERS = new Set([
  "src/capture-worklist-run.ts",
  "src/zones-arcgis-replacement-capture-run.ts",
]);

const clock = () => new Date().toISOString().slice(11, 19);
// %Y%m%dT%H%M%SZ — uppercase T and Z by construction (pv-capture-octets-run.ts
// relies on that shape when it re-derives a run stamp).
const stamp = () => new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const appendToRunLog = (text) => fs.appendFileSync(RUN_LOG_PATH, text);
const fatal = (message, code = 2) => {
  console.error(`[${clock()}] FATAL: ${message}`);
  process.exit(code);
};

function required(name) {
  if (!process.env[name]) fatal(`${name} is required`);
}

// Runs a TypeScript entrypoint through tsx with node itself.
function runTsx(script, args, stdio) {
  return spawnSync(process.execPath, ["--import", "tsx", script, ...args], {
    cwd: WORK_DIR,
    stdio,
    env: process.env,
  });
}

// cgroup v2 keeps the exact high-water mark for this one-container pod. Record
// it in the durable run log before uploading the log to S3: `kubectl top` is a
// point-in-time sample and would understate a short download spike.
function recordMemoryPeak() {
  const peak = "/sys/fs/cgroup/memory.peak";
  const value = fs.existsSync(peak) ? fs.readFileSync(peak, "utf8").trim() : "unavailable";
  appendToRunLog(`[${clock()}] capacity memory_peak_bytes=${value}\n`);
}

function main() {
  required("LANE");
  required("WORKLIST");

  process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ? `${process.env.NODE_OPTIONS} ` : ""}--dns-result-order=ipv4first`;
  process.env.AWS_MAX_ATTEMPTS = process.env.AWS_MAX_ATTEMPTS || "10";

  const runner = process.env.CAPTURE_RUNNER || "src/capture-worklist-run.ts";
  // Le seul autre runner admis est le contrat mono-ville de remplacement ArcGIS.
  // Ne jamais évaluer une commande reçue de l'environnement : ce garde conserve
  // l'image de capture GET-only et empêche un Job de contourner C-5 par `tsx`.
  if (!APPROVED_RUNNERS.has(runner)) {
    fatal("CAPTURE_RUNNER is not an approved capture-only entrypoint");
  }

  const shard = process.env.SHARD || "0";
  const shards = process.env.SHARDS || "1";
  const runStamp = process.env.RUN_STAMP || stamp();
  // K8s backoff recreates the pod. Ajouter son UID au dernier segment garde chaque
  // tentative durable au lieu d'écraser le manifest d'une tentative précédente.
  const podAttempt = process.env.POD_UID || process.env.HOSTNAME || "manual";
  const runId = process.env.RUN_ID || `${process.env.LANE}-${runStamp}-${shard}-${podAttempt}`;
  process.env.SHARD = shard;
  process.env.SHARDS = shards;
  process.env.RUN_ID = runId;

  try {
    fs.mkdirSync("/scratch", { recursive: true });
  } catch {
    // /scratch is the mounted EmptyDir; if it is not writable the log write
    // below fails loudly, which is the signal an operator needs.
  }
  process.env.RUN_LOG_PATH = RUN_LOG_PATH;
  fs.writeFileSync(RUN_LOG_PATH, "");

  for (const name of ["S3_ENDPOINT", "S3_BUCKET", "S3_REGION", "S3_ACCESS_KEY", "S3_SECRET_KEY"]) {
    appendToRunLog(`[${clock()}] env ${name}: ${process.env[name] ? "set" : "MISSING"}\n`);
  }

  // Ne pas utiliser tee : un log brut ne doit pas sortir durablement. L'uploader TS
  // applique la rédaction C-6 avant l'écriture de capture/_runs/.../run.log.
  const logFd = fs.openSync(RUN_LOG_PATH, "a");
  const runnerResult = runTsx(runner, [], ["ignore", logFd, logFd]);
  fs.closeSync(logFd);
  const runnerStatus = runnerResult.status === null ? 1 : runnerResult.status;

  recordMemoryPeak();

  const uploadResult = runTsx("src/capture-run-log-upload.ts", [], "inherit");
  const uploadStatus = uploadResult.status === null ? 1 : uploadResult.status;
  if (uploadStatus !== 0) fatal("unable to persist redacted run.log", uploadStatus);

  process.exit(runnerStatus);
}

main();
