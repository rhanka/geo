# pmtiles-builder — Kubernetes Job. tippecanoe (apt) + s5cmd v2.3.0 (pinned
# upstream binary, sha256-verified). Tools BAKED (Kubernetes job has no egress to
# ubuntu archives / github.com). Build with `docker build --network=host` (buildkit DNS flaky).
#
# PARTIAL hardening, by necessity: tippecanoe is in no hardened base image
# (apko/Wolfi does not package it), so this image stays on ubuntu:24.04. What it
# no longer carries is AWS CLI v2 — a bundled Python program. s5cmd is a single Go
# binary, so the image keeps no Python at all (the repo rule) while every S3 call
# keeps the same semantics.
#
# The download is pinned by version AND by the sha256 published in the release's
# own s5cmd_checksums.txt; the build fails if the tarball does not match.
FROM ubuntu:24.04

ARG S5CMD_VERSION=2.3.0
ARG S5CMD_SHA256=de0fdbfa3aceae55e069ba81a0fc17b2026567637603734a387b2fca06c299b4

RUN echo 'APT::Sandbox::User "root";' > /etc/apt/apt.conf.d/00no-sandbox \
 && for i in 1 2 3; do apt-get update && apt-get install -y --no-install-recommends tippecanoe ca-certificates findutils curl && break || { echo "apt retry $i"; sleep 8; }; done \
 && curl -fsSL "https://github.com/peak/s5cmd/releases/download/v${S5CMD_VERSION}/s5cmd_${S5CMD_VERSION}_Linux-64bit.tar.gz" -o /tmp/s5cmd.tar.gz \
 && echo "${S5CMD_SHA256}  /tmp/s5cmd.tar.gz" | sha256sum -c - \
 && tar -xzf /tmp/s5cmd.tar.gz -C /tmp s5cmd \
 && install -m 0755 /tmp/s5cmd /usr/local/bin/s5cmd \
 && command -v tippecanoe && command -v s5cmd && s5cmd version \
 && ! command -v python3 \
 && rm -rf /tmp/s5cmd /tmp/s5cmd.tar.gz /var/lib/apt/lists/*
COPY build-pmtiles-job.sh /usr/local/bin/build-pmtiles-job.sh
RUN chmod +x /usr/local/bin/build-pmtiles-job.sh
ENTRYPOINT ["/usr/local/bin/build-pmtiles-job.sh"]
