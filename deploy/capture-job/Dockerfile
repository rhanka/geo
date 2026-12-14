# geo-capture — generic, durable capture runner (SPEC_CAPTURE_ON_CLUSTER §5.2).
#
# It contains only Node/TS: this direct-HTTP job never performs extraction or
# writes served data. Chromium/Tor remain a distinct obscura variant because
# adding them here would falsely imply that a generic GET worklist can drive a
# CDP source safely.
#
# Hardened base (ghcr.io/rhanka/base/node: apko/Wolfi, no shell, no package
# manager, nonroot 65532, node 26 at /usr/bin/node), pinned by digest. There is
# no shell, so the former run-capture-job.sh is now run-capture-job.cjs and every
# command is an argv array of absolute binaries.

# ─────────────────────────────────────────────────────────────────────────────
# Stage 1 — build (base/node-dev: node 26 + npm + bash). Installs the committed
# acquisition lockfile; nothing else is needed at runtime.
# ─────────────────────────────────────────────────────────────────────────────
FROM ghcr.io/rhanka/base/node-dev:26@sha256:c5040cd55a12d3a71cda6e9cdab192daf9df12f084959d41b5cde687e2fc5b51 AS build

WORKDIR /geo

# The dev base runs as nonroot 65532; /geo is created by WORKDIR as root, and the
# ESM upward-resolution symlink below is written at /geo — so hand it over first.
USER root
RUN chown 65532:65532 /geo
USER 65532

# The file dependency @sentropic/geo must exist BEFORE `npm ci`; all source
# packages resolve ESM `zod` through /geo/node_modules (a symlink to the only
# installed dependency tree), since ESM deliberately ignores NODE_PATH.
COPY --chown=65532:65532 packages/geo/ ./packages/geo/
COPY --chown=65532:65532 packages/qc-sources/ ./packages/qc-sources/
# @sentropic/s3-dag is imported by the s3-dag reconciler/worker entrypoints via a
# relative source path (../../../packages/s3-dag/src/...), like qc-sources — not a
# package.json dep. Its runtime deps (@aws-sdk) already resolve through
# acquisition/node_modules; the entrypoints import submodules only (never the hono
# barrel), so no extra dependency is pulled in.
COPY --chown=65532:65532 packages/s3-dag/ ./packages/s3-dag/
COPY --chown=65532:65532 acquisition/package.json acquisition/package-lock.json ./acquisition/
RUN cd acquisition && npm ci \
 && ln -s /geo/acquisition/node_modules /geo/node_modules
COPY --chown=65532:65532 acquisition/src/ ./acquisition/src/
COPY --chown=65532:65532 acquisition/tsconfig.json ./acquisition/

# La CIBLE S3 est declaree dans le depot (commit 0ea922ac) et `s3Client()` REFUSE
# de demarrer sans elle — c'est precisement ce qu'on veut: lire le mauvais cloud
# etait totalement silencieux. Mais l'image ne copiait que `src/`, donc le premier
# Job epingle par digest est mort en `ENOENT .../config/s3-target.json` avant tout
# appel reseau. Le garde a fait son travail; c'est l'image qui etait incomplete.
# Ce fichier SEUL, pas `config/` entier: les 2 179 fichiers de config sont des
# plans et worklists que le Job recoit par WORKLIST, il n'en lit aucun au demarrage.
COPY --chown=65532:65532 acquisition/config/s3-target.json ./acquisition/config/s3-target.json
COPY --chown=65532:65532 acquisition/config/k8s-target.json ./acquisition/config/k8s-target.json

# Resolve the capture runner through tsx WITHOUT the shell: the runtime stage has
# no `tsx` shim on PATH (no /bin/sh to interpret one), only `node --import tsx`.
RUN cd acquisition && node --import tsx -e 'import("./src/capture-worklist-run.ts").then(() => console.log("capture runner resolves"), (e) => { console.error(e); process.exit(1); })'

# ─────────────────────────────────────────────────────────────────────────────
# Stage 2 — runtime: hardened node base. No RUN (no shell): ownership comes from
# COPY --chown, the entrypoint writes only to the fsGroup-owned /scratch EmptyDir
# supplied by Kubernetes, and repository files stay read-only.
# ─────────────────────────────────────────────────────────────────────────────
FROM ghcr.io/rhanka/base/node:26@sha256:abcff2bc40aa75be861d575055241440281784e4addb84c5341c7797bafd2592

WORKDIR /geo
ENV NODE_PATH="/geo/acquisition/node_modules"

COPY --chown=65532:65532 --from=build /geo /geo
COPY --chown=65532:65532 deploy/capture-job/run-capture-job.cjs /geo/run-capture-job.cjs

USER 65532:65532
WORKDIR /geo/acquisition
ENTRYPOINT ["/usr/bin/node", "/geo/run-capture-job.cjs"]
