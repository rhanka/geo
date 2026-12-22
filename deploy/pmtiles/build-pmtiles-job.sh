#!/usr/bin/env bash
# Runs INSIDE a Kubernetes Job (remote) — reads GeoJSON from S3, builds PMTiles
# with modern tippecanoe (bounded tile bytes), writes PMTiles back to S3. Zero local-machine load.
# Env (job): S3_ENDPOINT, S3_BUCKET, S3_REGION, S3_ACCESS_KEY, S3_SECRET_KEY.
set -euo pipefail
# tippecanoe + s5cmd are BAKED in the image (Kubernetes job has no egress to ubuntu archives).
# s5cmd replaces AWS CLI v2 (which bundled Python): same S3 semantics, one Go binary.
echo "[$(date -u +%H:%M:%S)] tippecanoe $(tippecanoe --version 2>&1 | head -1) s5cmd $(s5cmd version 2>&1 | head -1)"
export AWS_ACCESS_KEY_ID="$S3_ACCESS_KEY" AWS_SECRET_ACCESS_KEY="$S3_SECRET_KEY"
export AWS_REGION="${S3_REGION:?S3_REGION required}"
export AWS_DEFAULT_REGION="$AWS_REGION"
B="${S3_BUCKET:-sentropic-geo}"
# --numworkers 10 keeps the old aws-cli sync parallelism (s5cmd defaults to 256).
A=(s5cmd --endpoint-url "$S3_ENDPOINT" --numworkers 10)
mkdir -p /w/zones /w/lots /w/out

# s5cmd `sync` exits 0 even when the listing fails (verified v2.3.0; aws-cli exited
# non-zero). Without this guard a dead endpoint tiles zero files and uploads an
# empty pmtiles over the good one.
# `--include '*.geojson'` alone, NOT `--exclude '*' --include ...`: in s5cmd --exclude
# wins over --include (last-match-wins in aws-cli), so the pair downloads nothing.
# `*.geojson` also matches nested keys (sub/x.geojson), like the old aws sync.
sync_geojson() {
  local src="$1" dst="$2" log n
  log="${dst%/}.sync.log"
  "${A[@]}" sync --include '*.geojson' "$src" "$dst" 2>&1 | tee "$log"
  if grep -qE '^ERROR' "$log"; then
    echo "FATAL: s5cmd sync failed for $src" >&2
    exit 1
  fi
  n=$(find "$dst" -name '*.geojson' | wc -l)
  if [ "$n" -eq 0 ]; then
    echo "FATAL: no .geojson under $src" >&2
    exit 1
  fi
  echo "[$(date -u +%H:%M:%S)] synced $n .geojson from $src"
}

# Shell mirror of isCanonicalGeojsonKey (packages/geo/src/storage/canonical-key.ts),
# the rule geo-api uses to decide what is served: no path segment starts with `_`,
# and the basename stem contains neither `__` nor `.`. Keep the two in step.
# $1 is the key RELATIVE to the synced prefix.
is_canonical_geojson() {
  local stem
  [[ "$1" == *.geojson ]] || return 1
  [[ "/$1" != */_* ]] || return 1
  stem="${1##*/}"
  stem="${stem%.geojson}"
  [[ "$stem" != *__* && "$stem" != *.* ]]
}

echo "[$(date -u +%H:%M:%S)] ZONES sync"
sync_geojson "s3://$B/normalized/ca-qc-zonage/*" /w/zones/
# The prefix also holds backups (_replaced/, _zone-source-fold-backups/,
# *.additive-prebackup.geojson). They are filtered here, on the local list, because
# --exclude on the sync is unsafe (see sync_geojson).
mapfile -d '' -t synced < <(find /w/zones -name '*.geojson' -print0)
wait "$!"   # a failed find must stop the job, not shorten the list
files=()
for f in "${synced[@]}"; do
  if is_canonical_geojson "${f#/w/zones/}"; then files+=("$f"); fi
done
echo "[$(date -u +%H:%M:%S)] ZONES ${#synced[@]} synced, ${#files[@]} canonical kept, $((${#synced[@]} - ${#files[@]})) excluded"
if [ "${#files[@]}" -eq 0 ]; then
  echo "FATAL: no canonical .geojson under s3://$B/normalized/ca-qc-zonage/" >&2
  exit 1
fi
# ONE tippecanoe call with the whole array, never xargs: xargs splits a list larger
# than its buffer (128 KiB GNU, ~30 KiB busybox) into several calls, and --force makes
# each call overwrite the previous output, so only the last batch would be uploaded
# with exit 0. An array too large for the kernel fails the exec, which stops the job.
echo "[$(date -u +%H:%M:%S)] ZONES tippecanoe (${#files[@]} files)"
tippecanoe \
  -o /w/out/qc-zones.pmtiles -l zones -n "QC zonage" \
  -Z4 -z13 --coalesce-densest-as-needed --drop-densest-as-needed --simplification 8 \
  --maximum-tile-bytes 500000 --force "${files[@]}"
"${A[@]}" cp /w/out/qc-zones.pmtiles "s3://$B/pmtiles/qc-zones.pmtiles"
echo "[$(date -u +%H:%M:%S)] ZONES done $(stat -c%s /w/out/qc-zones.pmtiles) bytes"
rm -rf /w/zones

# LOTS — bulk sync once (fast/robust) then tile in batches from local, freeing disk progressively.
# Rationale: per-file `s3 cp` x~1000 caused "Job run exceeded timeout" (2h). One `s3 sync`
# is parallel + retried. Tippecanoe still tiled in batches of N files -> part .pmtiles (bound scratch
# under the 10Gi scratch budget), deleting each batch's GeoJSON after tiling. Best run AFTER province-wide
# cadastre clip (clipped input is far smaller -> all-on-disk + scratch fits 10Gi comfortably).
echo "[$(date -u +%H:%M:%S)] LOTS sync (bulk)"
sync_geojson "s3://$B/normalized/qc-cadastre-lots/*" /w/lots/
find /w/lots -name '*.geojson' > /w/lots_files.txt
NF=$(wc -l < /w/lots_files.txt)
echo "[$(date -u +%H:%M:%S)] LOTS $NF files ($(du -sh /w/lots | cut -f1)) -> batches of ${LOTS_BATCH:=60}"
mkdir -p /w/parts
split -l "$LOTS_BATCH" -d -a 3 /w/lots_files.txt /w/batch_
for bf in /w/batch_*; do
  bn=$(basename "$bf")
  [ -s "$bf" ] || continue
  echo "[$(date -u +%H:%M:%S)] LOTS batch $bn ($(wc -l < "$bf") files) | disk: $(df -h /w | awk 'NR==2{print $4" free"}')"
  xargs -a "$bf" tippecanoe \
    -o "/w/parts/$bn.pmtiles" -l lots -n "QC cadastre lots" \
    -Z11 -z16 --coalesce-densest-as-needed --drop-densest-as-needed --drop-smallest-as-needed \
    --maximum-tile-bytes 500000 --force
  xargs -a "$bf" rm -f   # libère le disque au fur et à mesure
done
NP=$(find /w/parts -name '*.pmtiles' | wc -l)
echo "[$(date -u +%H:%M:%S)] LOTS tile-join $NP parts"
tile-join -o /w/out/qc-lots.pmtiles -pk -n "QC cadastre lots" -l lots --force /w/parts/*.pmtiles
"${A[@]}" cp /w/out/qc-lots.pmtiles "s3://$B/pmtiles/qc-lots.pmtiles"
echo "[$(date -u +%H:%M:%S)] LOTS done $(stat -c%s /w/out/qc-lots.pmtiles) bytes"
rm -rf /w/parts /w/lots_keys.txt /w/batch_*

echo "[$(date -u +%H:%M:%S)] ALL DONE"
"${A[@]}" ls "s3://$B/pmtiles/*"
