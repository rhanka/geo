"use strict";

// Entrypoint of the QC mass-acquisition k8s Job (REMOTE, DURABLE), on the
// hardened base/node-poppler image (no shell). Same contract as the former
// run-acquisition-job.sh.
//
// ONE shard per pod. The orchestrator (acquisition/src/k8s-shard-run.ts) injects:
//   SLUGS   csv of this shard's muni slugs        (REQUIRED)
//   MODE    discover | extract | all              (default: all)
//   OUT     manifest path written by discover      (default: shard-local under WORK)
// plus the S3 creds (envFrom geo-s3-credentials) and MISTRAL_API_KEY
// (envFrom mistral-credentials). lib/s3.ts reads S3_* straight from the env when
// no s3.env file exists (we materialise NOTHING to disk — secrets stay in env).
//
// Modes:
//   discover  Run grille-discovery for SLUGS (needs OUTBOUND egress to muni sites):
//             confirm + download the grille PDFs + route-guess, write OUT manifest.
//             Does NOT call Mistral; deposits nothing to the norms registry.
//   extract   Assume PDFs already discovered+downloaded under WORK (or staged); run
//             the norms batch (Mistral) over OUT and deposit registry/qc-zonage-norms/.
//   all       discover THEN extract, in one pod. Default. Self-contained shard.
//
// A secret value is NEVER printed (presence-only checks). Idempotent: the batch
// HEAD-skips any slug already deposited in registry/qc-zonage-norms/, so re-runs
// never redo a paid vision pass.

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

// Filter route!=auto: drop rows discovery could not route to a real extractor.
function filterManifest(input, output) {
  const raw = JSON.parse(fs.readFileSync(input, "utf8"));
  const munis = Array.isArray(raw) ? raw : raw.munis || Object.values(raw);
  const kept = munis.filter((m) => m && m.slug && (m.route ?? "auto") !== "auto");
  fs.writeFileSync(output, JSON.stringify({ munis: kept }, null, 2));
  console.error(`[filter] route!=auto kept=${kept.length}/${munis.length}`);
}

function main() {
  const mode = process.env.MODE || "all";
  const out = process.env.OUT || path.join(WORK, "discovered-shard.json");
  const delayMs = process.env.DELAY_MS || "2000";

  echo(`acquisition-job MODE=${mode} node=${process.version} pdftoppm=${firstLine("pdftoppm", ["-v"])}`);
  if (!process.env.SLUGS) fatal("SLUGS env is empty — nothing to do", 2);
  // Count slugs without printing site URLs/secrets; SLUGS itself is public muni names.
  const slugCount = process.env.SLUGS.split(",").filter((slug) => slug.trim() !== "").length;
  echo(`shard slugs=${slugCount} out=${out}`);

  // Presence-only checks — NEVER echo a secret value.
  for (const name of ["S3_ENDPOINT", "S3_BUCKET", "S3_REGION", "S3_ACCESS_KEY", "S3_SECRET_KEY"]) {
    echo(`env ${name}: ${process.env[name] ? "set" : "MISSING"}`);
  }
  echo(
    `env MISTRAL_API_KEY: ${process.env.MISTRAL_API_KEY ? "set" : "MISSING (vision/multizone deposits will fail)"}`,
  );

  process.chdir(WORK_DIR);
  fs.mkdirSync(WORK, { recursive: true });

  const discover = () => {
    echo(`discover (slugs=${slugCount} delay=${delayMs}ms) → ${out}`);
    // robots ON by default; politeness delay honoured. Downloads each confirmed
    // grille PDF to work/zonage-norms/<slug>/grille.pdf and writes OUT manifest.
    return runTsx("src/grille-discovery-run.ts", [
      "--slugs",
      process.env.SLUGS,
      "--2hop",
      "--download",
      "--route-guess",
      "--delay-ms",
      delayMs,
      "--out",
      out,
    ]);
  };

  const extract = () => {
    if (!fs.existsSync(out)) fatal(`manifest ${out} not found (run MODE=discover/all first)`, 3);
    const filtered = path.join(WORK, "_shard-manifest.json");
    filterManifest(out, filtered);
    echo(
      `batch extract+deposit (manifest=${filtered} budget=$${process.env.NORMS_BUDGET_USD || 4}/muni)`,
    );
    // The batch logs '=== FIN BATCH NORMES (ok=.. fail=.. skip=..) ===' and each
    // per-muni deposit JSON. Idempotent S3 HEAD-skips. Reads MISTRAL_API_KEY/S3_*
    // straight from the pod env (no file on disk).
    return runTsx("src/zonage-norms-batch.ts", [filtered]);
  };

  let status;
  switch (mode) {
    case "discover":
      status = discover();
      break;
    case "extract":
      status = extract();
      break;
    case "all": {
      status = discover();
      if (status === 0) status = extract();
      break;
    }
    default:
      fatal(`unknown MODE=${mode} (want discover|extract|all)`, 4);
  }

  if (status === 0) echo(`ALL DONE (shard slugs=${slugCount} mode=${mode})`);
  process.exit(status);
}

main();
