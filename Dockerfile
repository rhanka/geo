# syntax=docker/dockerfile:1
#
# @sentropic/geo — geo-api runtime image (hardened base: no shell, no package
# manager, no gdal).
#
# Two roles in the cluster:
#   1. Default CMD: the OGC API – Features server (`geo serve` semantics via
#      packages/geo/dist/api/server.js) on $PORT, reading normalized GeoJSON
#      from $GEO_DATA_DIR.
#   2. Node-only batch jobs: backups, the bascule upload/verify steps, the
#      display prewarm and the geo-preprod sync. They override the entrypoint
#      with `/usr/bin/node <script>` — there is NO shell in this image, so every
#      command must be an argv array of absolute binaries.
#
# Bulk vector ingestion (`geo fetch` / `geo acquire`, which shell out to
# ogr2ogr/ogrinfo) is NOT in this image: it runs on `Dockerfile.gdal`
# (ghcr.io/rhanka/geo-fetch), the current bookworm-slim + gdal-bin recipe, until
# the reduced `base/geo-gdal` image is published. Keeping gdal out of the
# serving image is the point of the split: the API never calls it, and every
# gdal dependency (and its CVE surface) is now only in the job image.
#
# Base images are the owner's hardened apko/Wolfi builds (cosign-signed, no
# shell, nonroot 65532, workdir /app, entrypoint /usr/bin/node). They are pinned
# by digest; the tag is for humans. Digests: https://github.com/rhanka/base-images
# rollout.json. Do not pin by tag.
#
# Build context = the monorepo root.
#
#   docker build -t ghcr.io/rhanka/geo-api:latest .
#
# Run the API server (default):
#   docker run -p 8787:8787 -v "$PWD/data/normalized:/data/normalized:ro" \
#     ghcr.io/rhanka/geo-api:latest
#
# The `geo` CLI is not on PATH (a `#!/usr/bin/env node` shebang cannot run: the
# base image has neither /usr/bin/env nor a shell). Call it explicitly:
#   docker run -v "$PWD/data:/data" ghcr.io/rhanka/geo-api:latest \
#     /usr/bin/node packages/geo/dist/cli/cli.js licenses build

# ─────────────────────────────────────────────────────────────────────────────
# Stage 1 — build (base/node-dev: node 26 + npm + bash, build stages only).
# Install the full workspace and compile every package to dist.
# ─────────────────────────────────────────────────────────────────────────────
FROM ghcr.io/rhanka/base/node-dev:26@sha256:c5040cd55a12d3a71cda6e9cdab192daf9df12f084959d41b5cde687e2fc5b51 AS build
WORKDIR /app

# Copy the whole monorepo (the .dockerignore prunes node_modules, caches, raw
# data, build artifacts, etc.) and install against the committed lockfile.
# --chown: the dev base image runs as nonroot 65532, which must be able to write
# dist/ next to the sources it compiles.
COPY --chown=65532:65532 . .
RUN npm ci

# Compile all workspace packages to their dist/ outputs (topological order is
# handled by scripts/run-workspaces.mjs).
RUN npm run build

# Produce a production-only dependency tree to copy into the runtime stage.
RUN npm prune --omit=dev

# ─────────────────────────────────────────────────────────────────────────────
# Stage 2 — runtime: hardened node base, prod deps + built dist only.
#
# No RUN in this stage: the base image has no shell and no coreutils. Ownership
# is set with COPY --chown and the data-dir bridge runs at container start
# (deploy/docker-entrypoint.cjs), never at build time.
# ─────────────────────────────────────────────────────────────────────────────
FROM ghcr.io/rhanka/base/node:26@sha256:f1c4092f4e76e2aabea0e664a63e2f87be4939e8ac9d68e40d420adda87ccaf0 AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    PORT=8787 \
    GEO_DATA_DIR=/data/normalized

# Build provenance: the git commit this image was built from, baked as the standard OCI revision
# label so "which commit runs in prod?" is always answerable from the image/registry alone (the
# hand-built stream-tag images had NO such marker — that is the freshness gap this closes). The CD
# passes `--build-arg GIT_SHA=$GITHUB_SHA`; a local build leaves the default `unknown`.
ARG GIT_SHA=unknown
LABEL org.opencontainers.image.revision="${GIT_SHA}"
ENV GEO_GIT_SHA="${GIT_SHA}"

# Bring in the production node_modules and the compiled workspace packages.
# Copying the whole tree (minus dev deps, pruned above) keeps the workspace
# symlinks under node_modules/@sentropic/* intact so geo-core and the continent
# source libs (geo-sources-americas / -europe) resolve at runtime (the latter via
# the engine's optional dynamic import, ADR-0017).
COPY --chown=65532:65532 --from=build /app/node_modules ./node_modules
COPY --chown=65532:65532 --from=build /app/package.json ./package.json
COPY --chown=65532:65532 --from=build /app/scripts ./scripts
COPY --chown=65532:65532 --from=build /app/packages ./packages

# server.js (packages/geo/dist/api/server.js) reads from a path resolved
# relative to its own location: /app/data/normalized. The entrypoint bridges
# that fixed path to the configurable $GEO_DATA_DIR (default /data/normalized,
# the mounted PVC) by symlinking at start-up, so the documented CMD keeps
# working while the data location stays env-driven.
COPY --chown=65532:65532 deploy/docker-entrypoint.cjs ./deploy/docker-entrypoint.cjs

# Run as the hardened base's unprivileged user by numeric UID so Kubernetes
# runAsNonRoot can verify the image user.
USER 65532

EXPOSE 8787

ENTRYPOINT ["/usr/bin/node", "/app/deploy/docker-entrypoint.cjs"]
# Default role: the geo-api server. Override the CMD (e.g. the `geo fetch` argv,
# in the geo-fetch image) for a Job.
CMD ["packages/geo/dist/api/server.js"]
