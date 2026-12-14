# normes-job — Kubernetes extraction of captured or S3-staged zoning grids.
# Published on GHCR; the captured bridge and staged-PDF modes are preserved.
#
# Hardened base (ghcr.io/rhanka/base/node-poppler: apko/Wolfi, node 26 +
# poppler-utils, no shell, no package manager, nonroot 65532), pinned by digest.
# poppler-utils (pdftotext / pdfinfo / pdftoppm) is REQUIRED by the parsers and
# the page renderer — it ships in the base, not from apt (a Kubernetes job may
# have no apt egress, and the base has no package manager).
#
# No gdal here: this job reads PDFs and deposits norms.
#
# There is no shell, so run-normes-job.sh is now run-normes-job.cjs.

# ─────────────────────────────────────────────────────────────────────────────
# Stage 1 — build (base/node-dev: node 26 + npm + bash).
# ─────────────────────────────────────────────────────────────────────────────
FROM ghcr.io/rhanka/base/node-dev:26@sha256:c5040cd55a12d3a71cda6e9cdab192daf9df12f084959d41b5cde687e2fc5b51 AS build

WORKDIR /geo

# The dev base runs as nonroot 65532; /geo is created by WORKDIR as root. The
# entrypoint writes the pulled grilles and the filtered manifest under
# /geo/work/zonage-norms, so that branch must be writable by 65532.
USER root
RUN mkdir -p /geo/work && chown 65532:65532 /geo /geo/work
USER 65532

# packages/qc-sources is source-only (TS run via tsx, no build) — its sole
# runtime dep (zod) is hoisted into acquisition/node_modules at `npm ci` time.
COPY --chown=65532:65532 packages/qc-sources/ ./packages/qc-sources/
# `acquisition/tsconfig.json` maps @sentropic/geo to this source module while
# tsx runs the bridge. It must therefore be present in the image even though
# its ignored dist/ output is deliberately rebuilt elsewhere.
COPY --chown=65532:65532 packages/geo/ ./packages/geo/

# Install acquisition deps (tsx, @aws-sdk/client-s3, @dsnp/parquetjs, zod, …)
# from its committed lockfile, then copy its sources.
COPY --chown=65532:65532 acquisition/package.json acquisition/package-lock.json ./acquisition/
RUN cd acquisition && npm ci \
 && ln -s /geo/acquisition/node_modules /geo/node_modules
COPY --chown=65532:65532 acquisition/src/ ./acquisition/src/
COPY --chown=65532:65532 acquisition/tsconfig.json ./acquisition/
# Static, non-secret S3 endpoint contract read at module load. Credentials stay
# exclusively in the Kubernetes SecretRef environment.
COPY --chown=65532:65532 acquisition/config/s3-target.json ./acquisition/config/s3-target.json
COPY --chown=65532:65532 acquisition/config/k8s-target.json ./acquisition/config/k8s-target.json

# Regression guard for the captured bridge: its TypeScript source reaches both
# @sentropic/geo (through the acquisition tsconfig paths) and zod (from the
# sibling qc-sources package). Resolve the actual bridge during image build;
# the root node_modules symlink makes ESM upward resolution see the lockfile's
# dependencies from both source trees. `node --import tsx` (not the .bin/tsx
# shim): the runtime has no /usr/bin/env to interpret a shebang.
RUN cd acquisition && node --import tsx -e 'import("./src/captured-normes-extract.ts").then((m) => { if (typeof m.extractCapturedNormes !== "function") process.exit(1); console.log("captured bridge resolves"); }, (e) => { console.error(e); process.exit(1); })'

# ─────────────────────────────────────────────────────────────────────────────
# Stage 2 — runtime: hardened node + poppler. No RUN (no shell).
# ─────────────────────────────────────────────────────────────────────────────
FROM ghcr.io/rhanka/base/node-poppler:26@sha256:37f494f8841fd68e3789b985578bed8b6d0c14d88d3d9d5f86b6d0efe1842cbf

WORKDIR /geo
ENV NODE_PATH="/geo/acquisition/node_modules"

COPY --chown=65532:65532 --from=build /geo /geo
COPY --chown=65532:65532 deploy/normes-job/run-normes-job.cjs /geo/run-normes-job.cjs

USER 65532:65532
WORKDIR /geo/acquisition
ENTRYPOINT ["/usr/bin/node", "/geo/run-normes-job.cjs"]
