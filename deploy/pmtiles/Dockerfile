# pmtiles-builder — Kubernetes Job. tippecanoe + s5cmd baked in; the job script
# reads GeoJSON from S3 and writes PMTiles back. Build context is this
# directory. Tools are BAKED because a Kubernetes job has no install egress —
# the build itself fetches pinned artifacts (github.com, the Ubuntu archive,
# packages.wolfi.dev) and verifies every sha256 before copying anything out.
#
# Hardened bases only (every FROM is ghcr.io/rhanka/base/* pinned by digest,
# digests from base-images rollout.json "current" unless noted):
#   fetch   ghcr.io/rhanka/base/node-dev   — apk-available owner base used only
#           to download/verify/extract pinned artifacts; discarded afterwards.
#   cc-libs ghcr.io/rhanka/base/cc        — supplies libstdc++ for tippecanoe.
#   runtime ghcr.io/rhanka/base/toolbox-bash — busybox + bash 5 jobs image.
#           The job script is bash (arrays, pipefail). toolbox-bash has no
#           rollout.json entry: its digest below was resolved from the
#           published ghcr.io/rhanka/base/toolbox-bash:1 tag on 2026-12-22.
#
# tippecanoe sourcing: upstream (mapbox/tippecanoe) publishes source only —
# every release checked on 2026-12-22 (1.36.0 and earlier) has zero binary
# assets — and Wolfi has no tippecanoe package (packages.wolfi.dev APKINDEX
# checked 2026-12-22). The binaries therefore come from the Ubuntu noble
# .deb (2.49.0-1build1, the exact package apt installed on ubuntu:24.04),
# pinned by the sha256 in Ubuntu's own Packages index and verified at build
# time. The binaries need libz + libsqlite3 (already in toolbox-bash),
# libstdc++ (copied from the cc base; the versioned filename moves with the
# cc digest on rollout bumps), and libc/libm/libgcc_s (in the base).
#
# GNU split is copied in because Wolfi busybox split rejects the script's
# `split -l N -d -a 3` (-d numeric suffixes unsupported — verified in the
# base image). Its libraries (libselinux, libsepol, libacl, libattr,
# libpcre2; libcrypto already ships in the base) come from the fetch stage.
# Every other command the script calls is a verified busybox applet.
#
# No Python anywhere: s5cmd (single Go binary, pinned by version AND sha256
# exactly as before) does every S3 call, replacing AWS CLI v2. The build
# asserts `! command -v python3` as before. /w is pre-created owned by 65532
# because hardened bases run nonroot while the script does `mkdir -p /w/...`.
#
# ── Stage 1 — fetch (node-dev + pinned apk tools). Downloads and verifies
#    s5cmd and the tippecanoe .deb; stages the binaries and split libraries
#    under /fetch and /debroot for the runtime stage to copy.
# ─────────────────────────────────────────────────────────────────────────────
FROM ghcr.io/rhanka/base/node-dev:26@sha256:11975b72663ddc26496810c2619c41b4cdd398ec5bade50847f222264242f2dd AS fetch

ARG S5CMD_VERSION=2.3.0
ARG S5CMD_SHA256=de0fdbfa3aceae55e069ba81a0fc17b2026567637603734a387b2fca06c299b4
ARG TIPPECANOE_VERSION=2.49.0-1build1
ARG TIPPECANOE_DEB_SHA256=0ab1c2f65e9f836b9097de0864de32016f4a8e0226ed10822c7eb12391983308

USER root
# Build-time tools only (nothing apk-installed here ships except the files
# copied out below). Versions pinned to the Wolfi APKINDEX latest of
# 2026-12-22; dpkg-deb unpacks the noble .deb (ar + data.tar.zst).
RUN apk add --no-cache curl=8.24.0-r0 dpkg=1.23.12-r0 coreutils=9.12-r8 zstd=1.6.0-r0 \
        libselinux=3.12.1-r0 libsepol=3.12.1-r0 libacl1=2.4.0-r6 libattr1=2.6.0-r6 libpcre2-8-0=10.50-r0 \
 && mkdir -p /fetch/libs /debroot \
 && curl -fsSL "https://github.com/peak/s5cmd/releases/download/v${S5CMD_VERSION}/s5cmd_${S5CMD_VERSION}_Linux-64bit.tar.gz" -o /tmp/s5cmd.tar.gz \
 && echo "${S5CMD_SHA256}  /tmp/s5cmd.tar.gz" | sha256sum -c - \
 && tar -xzf /tmp/s5cmd.tar.gz -C /fetch s5cmd \
 && curl -fsSL "https://archive.ubuntu.com/ubuntu/pool/universe/t/tippecanoe/tippecanoe_${TIPPECANOE_VERSION}_amd64.deb" -o /tmp/tippecanoe.deb \
 && echo "${TIPPECANOE_DEB_SHA256}  /tmp/tippecanoe.deb" | sha256sum -c - \
 && dpkg-deb -x /tmp/tippecanoe.deb /debroot \
 && cp /usr/bin/coreutils /fetch/split \
 && cp -L /usr/lib/libselinux.so.1 /fetch/libs/libselinux.so.1 \
 && cp -L /usr/lib/libsepol.so.2 /fetch/libs/libsepol.so.2 \
 && cp -L /usr/lib/libacl.so.1 /fetch/libs/libacl.so.1 \
 && cp -L /usr/lib/libattr.so.1 /fetch/libs/libattr.so.1 \
 && cp -L /usr/lib/libpcre2-8.so.0 /fetch/libs/libpcre2-8.so.0 \
 && rm -f /tmp/s5cmd.tar.gz /tmp/tippecanoe.deb

# ── Stage 2 — cc runtime libraries (libstdc++ source for tippecanoe).
# ─────────────────────────────────────────────────────────────────────────────
FROM ghcr.io/rhanka/base/cc:glibc@sha256:f09262d6b8dfaa7b232b47ad2b1e32d87da25dd11eea4a72b7c55141fee66842 AS cc-libs

# ─────────────────────────────────────────────────────────────────────────────
# Stage 3 — runtime: toolbox-bash (busybox + bash 5, nonroot 65532) plus the
# pinned binaries and libraries copied from the stages above. /usr/local/bin
# is prepended to PATH (the base PATH omits it) so the baked tools resolve
# ahead of the busybox applets of the same name (split).
# ─────────────────────────────────────────────────────────────────────────────
FROM ghcr.io/rhanka/base/toolbox-bash:1@sha256:2ace81963b35d1aa83ead8345077e47822c7ee8d762dbe49ec46a4e47482603d

ENV PATH="/usr/local/bin:/usr/sbin:/sbin:/usr/bin:/bin"

COPY --from=fetch /debroot/usr/bin/tippecanoe /usr/local/bin/tippecanoe
COPY --from=fetch /debroot/usr/bin/tile-join /usr/local/bin/tile-join
COPY --from=fetch /debroot/usr/bin/tippecanoe-decode /usr/local/bin/tippecanoe-decode
COPY --from=fetch /debroot/usr/bin/tippecanoe-enumerate /usr/local/bin/tippecanoe-enumerate
COPY --from=fetch /debroot/usr/bin/tippecanoe-json-tool /usr/local/bin/tippecanoe-json-tool
COPY --from=fetch /debroot/usr/bin/tippecanoe-overzoom /usr/local/bin/tippecanoe-overzoom
COPY --from=fetch /fetch/s5cmd /usr/local/bin/s5cmd
COPY --from=fetch /fetch/split /usr/local/bin/split
COPY --from=cc-libs /usr/lib/libstdc++.so.6.0.36 /usr/lib/libstdc++.so.6
COPY --from=fetch /fetch/libs/libselinux.so.1 /usr/lib/libselinux.so.1
COPY --from=fetch /fetch/libs/libsepol.so.2 /usr/lib/libsepol.so.2
COPY --from=fetch /fetch/libs/libacl.so.1 /usr/lib/libacl.so.1
COPY --from=fetch /fetch/libs/libattr.so.1 /usr/lib/libattr.so.1
COPY --from=fetch /fetch/libs/libpcre2-8.so.0 /usr/lib/libpcre2-8.so.0
COPY build-pmtiles-job.sh /usr/local/bin/build-pmtiles-job.sh

USER root
RUN chmod +x /usr/local/bin/tippecanoe /usr/local/bin/tile-join \
        /usr/local/bin/tippecanoe-decode /usr/local/bin/tippecanoe-enumerate \
        /usr/local/bin/tippecanoe-json-tool /usr/local/bin/tippecanoe-overzoom \
        /usr/local/bin/s5cmd /usr/local/bin/split \
        /usr/local/bin/build-pmtiles-job.sh \
 && mkdir -p /w/zones /w/lots /w/out /w/parts \
 && chown 65532:65532 /w /w/zones /w/lots /w/out /w/parts \
 && command -v tippecanoe && command -v tile-join && command -v s5cmd && command -v split \
 && tippecanoe --version && s5cmd version && split --version | head -1 \
 && ! command -v python3

USER 65532:65532
WORKDIR /w
ENTRYPOINT ["/usr/local/bin/build-pmtiles-job.sh"]
