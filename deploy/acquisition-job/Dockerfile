# acquisition-job — k8s Job that runs ONE shard of the QC mass-acquisition.
# REMOTE & DURABLE (survives the laptop being off). The orchestrator fans this
# image out across N shards as parallel/serialised k8s Jobs
# (acquisition/src/k8s-shard-run.ts).
#
# Hardened base (ghcr.io/rhanka/base/node-poppler: apko/Wolfi, node 26 +
# poppler-utils, no shell, no package manager, nonroot 65532), pinned by digest.
# poppler-utils (pdftotext / pdfinfo / pdftoppm) is REQUIRED by the parsers and
# the Mistral-vision page renderer — it ships in the base, not from apt (the pod
# has no apt egress and the base has no package manager).
#
# No gdal here: this shard only discovers grilles and extracts norms from PDFs.
# Bulk vector ingestion is the geo-fetch image (Dockerfile.gdal).
#
# There is no shell, so run-acquisition-job.sh is now run-acquisition-job.cjs.

# ─────────────────────────────────────────────────────────────────────────────
# Stage 1 — build (base/node-dev: node 26 + npm + bash).
# ─────────────────────────────────────────────────────────────────────────────
FROM ghcr.io/rhanka/base/node-dev:26@sha256:c5040cd55a12d3a71cda6e9cdab192daf9df12f084959d41b5cde687e2fc5b51 AS build

WORKDIR /geo

# The dev base runs as nonroot 65532; /geo is created by WORKDIR as root. The
# entrypoint creates /geo/work/zonage-norms at run time, so that branch must be
# writable by 65532.
USER root
RUN mkdir -p /geo/work && chown 65532:65532 /geo /geo/work
USER 65532

# packages/qc-sources is source-only (TS run via tsx, no build) — its sole
# runtime dep (zod) is hoisted into acquisition/node_modules at `npm ci` time.
# It provides ALL_PV_CITIES (the canonical muni list the orchestrator shards).
COPY --chown=65532:65532 packages/qc-sources/ ./packages/qc-sources/
COPY --chown=65532:65532 packages/geo/ ./packages/geo/

# Install acquisition deps (tsx, @aws-sdk/client-s3, @dsnp/parquetjs, zod, …)
# from its committed lockfile, then copy its sources.
COPY --chown=65532:65532 acquisition/package.json acquisition/package-lock.json ./acquisition/
RUN cd acquisition && npm ci \
 && ln -s /geo/acquisition/node_modules /geo/node_modules
COPY --chown=65532:65532 acquisition/src/ ./acquisition/src/
COPY --chown=65532:65532 acquisition/tsconfig.json ./acquisition/
COPY --chown=65532:65532 acquisition/config/s3-target.json ./acquisition/config/s3-target.json
COPY --chown=65532:65532 acquisition/config/k8s-target.json ./acquisition/config/k8s-target.json

# Resolve the real extraction dependencies without fetching or depositing data.
# `node --import tsx` (not the .bin/tsx shim): the runtime has no /usr/bin/env.
RUN cd acquisition && node --import tsx -e 'import("./src/lib/zonage-norms.ts").then((m) => { if (typeof m.depositZonageNorms !== "function") process.exit(1); console.log("extraction deps resolve"); }, (e) => { console.error(e); process.exit(1); })'

# ─────────────────────────────────────────────────────────────────────────────
# Stage 2 — runtime: hardened node + poppler. No RUN (no shell).
# ─────────────────────────────────────────────────────────────────────────────
FROM ghcr.io/rhanka/base/node-poppler:26@sha256:5712027d54199d8d788d250fda1179addb9b514e0f250c74b980de5a13690866

WORKDIR /geo
ENV NODE_PATH="/geo/acquisition/node_modules"

COPY --chown=65532:65532 --from=build /geo /geo
COPY --chown=65532:65532 deploy/acquisition-job/run-acquisition-job.cjs /geo/run-acquisition-job.cjs

USER 65532:65532
WORKDIR /geo/acquisition
ENTRYPOINT ["/usr/bin/node", "/geo/run-acquisition-job.cjs"]
