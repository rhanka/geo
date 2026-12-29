# §9 CPTAQ serve — deployability gates (REX)

The stage-2 serve Job (`cptaq-serve-job.yaml`, rendered by `render-cptaq-serve.ts`) runs the
ratified cptaq-runner in the geo-api image against a proof-bound raw capture, publishing the 4
Phase-1 collections under `normalized/ca-qc-constraints/`. Two deployability gates were learned
the hard way — **"merged ≠ deployable"** — and are now enforced so they don't recur.

## Gate 1 — the manifest is valid k8s (CI, client-side)

A Job's pod template gets an auto-injected `batch.kubernetes.io/job-name` label equal to
`metadata.name`, and a label VALUE is capped at 63 chars. The render bounds the name to
`cptaq-serve-<12hex sha256(runStamp)>` (full run identity kept in the `geo.sentropic/run-id`
annotation); `acquisition/src/lib/cptaq-serve-render.test.ts` asserts `name`/labels ≤63 on the
real long runStamp. *(A long runStamp in the name overflowed the pod label → server-side apply
rejected the Job.)*

## Gate 2 — the runner works in the TARGET IMAGE (in-image smoke, before deployable)

**CI and `kubectl apply --dry-run=server` do NOT see the image's toolchain version.** A CRS read
using `ogrinfo -json` (a GDAL 3.7+ option) was green in CI but failed at runtime on the image's
GDAL 3.6.2 (`Unknown option name '-json'`). Two defences:

- **Code (version-robust)** — `inspectLayerSourceCrs` parses `ogrinfo -ro -so` TEXT (no `-json`),
  tolerant of WKT1/WKT2, so it works on GDAL <3.7 AND ≥3.7. Tested against the **REAL** image
  ogrinfo output (`packages/geo/src/acquire/gdal.test.ts`, fixture captured from a GDAL 3.6.2
  in-image pod-probe — not an invented shape).
- **SMOKE gate (mandatory before deployable)** — run the runner against a sample raw **INSIDE the
  target image** (a k8s pod-probe) before declaring the serve deployable. The unit test cannot see
  the image's GDAL version; only an in-image smoke can. **This is the coverage that was missing**
  (the root cause of "green in CI / broken in image").

## Dry-serve: comparing two images before a digest change

Changing the image of `cptaq-serve-job.yaml` changes GDAL, PROJ, GEOS and Node at once.
`constraint_ref` is a sha256 of the geometry `ogr2ogr` writes, so a move of 1e-7 degree changes a served
identifier. Historically the dry-serve ran the current image (`geo-api@sha256:8e572cb5…`, the witness)
and the candidate (`geo-fetch@sha256:0ce3b62e…`) on the same raw, with **no S3 write**. The
`0ce3b62e…` digest is now only the historical reproduction of the Phase A blockage, not a candidate
for adoption. As rendered today (ordres swarm du 29/12, ETAPE 4), `cptaq-dryserve-job.yaml` pins
`ancienne` to the witness digest and `nouvelle` to the **distinct candidate digest**
`geo-fetch@sha256:42b743d9…` (applicative v2 : GDAL 3.7.3 + Node 26.15.1, runtime sans npm/corepack,
apt figé sur le snapshot Ubuntu 20261228T000000Z), evaluated in Phase A on this same raw (verdict
`identical`, exit 0, lecture pure A7 0 écart — preuves `.evidence-phase-a/phase-a-candidate/finale/`).
The same digest and the same raw are required in the Phase A and Phase B evidence, and the Phase A
verdict on that digest is the pre-condition of the pin (see GO below). The historical NO-GO pin
(both containers on the witness digest) applied only until a distinct candidate digest existed and
got an acceptable Phase A verdict; any other digest requires its own Phase A replay.

Source of this procedure: the `geo-constraints-design` plan, Track item `01MAG1Z2VBK6421E9A5TKH5PH6`,
sections 3 (procedure), 4 (manifest diff, separate PR) and 5 (GO/NO-GO, rollback).

> **Phase A verdict (1446-feature preprod sample): NO-GO for the historical
> `geo-fetch@sha256:0ce3b62e…` digest.**
> The evidence spans two distinct referentials. On the reproduced cut (reconstructed SHP, journal
> E1/E4), only the 264 and 369 splits are demonstrated, with divergence before the GeoJSON writer:
> feature 369 reads 603 vs 604 rings in pure `ogrinfo` read, and the 264 split (13 → 14 rings)
> persists without RFC7946 and at precision 15; the other drift classes do not reproduce on a
> GDAL-rewritten SHP. Across the original captures, GDAL 3.13.4's shapefile reader reassembled
> polygon parts (ring splits at pinch vertices, ring rotation/reordering, junction-point removal,
> Polygon → MultiPolygon) where GDAL 3.6.2 followed the reference behaviour observed on these
> geometries, changing `constraint_ref` on 5 served features; for the five other affected features
> (171, 218, 245, 380, 1363) — those the reproduced cut does not demonstrate — the reader role
> remains a plausible attribution from the outputs (no comparative read of the original raw records;
> E6 keeps an intra-part duplicate in both versions). `SetPrecision` /
> `MakeValid` strings orient the investigation but do not trace reader execution, and the two images
> embed different dependencies. No tested option restored the GDAL 3.6.2 output on the reconstructed
> SHP; the tested list (E2/E3 matrices, `ADJUST_GEOM_TYPE=NO`, evaluated output options) does not
> close every driver path. The candidate container in `cptaq-dryserve-job.yaml` therefore stayed
> pinned to the witness `geo-api` digest — the same image on both sides — until a distinct candidate
> digest exists and passes Phase A. That held until the distinct candidate digest
> `geo-fetch@sha256:42b743d9…` (applicative v2, ordres swarm du 29/12 ETAPE 4) got a Phase A verdict
> `identical` (exit 0, findings none) with lecture pure A7 0 écart on the same raw and witness
> (preuves `.evidence-phase-a/phase-a-candidate/finale/`) and is now pinned in `nouvelle` — the GO
> decision itself remains the owner's. Diagnosis per drift class, tested flags and limits:
> `evidence/phase-a-fix/RAPPORT-FIN.md`.

**Before starting**: the freeze is lifted, the owner accepts a temporary copy of the raw on the
workstation (otherwise run Phase B only), and `geo-s3-credentials` exists in `geo-preprod`.

### Harness tests: not run by CI

**A green CI says nothing about this harness.** `npm test` runs the workspaces only (`packages/*`, `apps/*`,
`acquisition`); `deploy/**` is outside them, and no workflow references `cptaq-dryserve`. CI does not
type-check the harness either. Its tests run only when someone runs them, from the repo root:

```bash
npx vitest run deploy/constraints/cptaq-dryserve-compare.test.ts
```

So far they have run locally: under Node 22 (v22.22.1) and vitest 4.0.18 historically, and — since
the ordres swarm du 29/12 (ETAPE 4) — under **Node 26.15.1** (repo requires `engines.node >=26`) with
vitest 4.1.12: **44 tests passed, exit 0**, output stored with `node --version` and the commit sha
next to the dry-serve evidence (`.evidence-phase-a/phase-a-candidate/finale/harnais-node26.txt`).
Before any later GO on a new digest, re-run them under Node >=26 after `npm ci --ignore-scripts`, and
store the output, with `node --version` and the commit sha, next to the dry-serve evidence.

### Phase A: offline comparison

Prerequisites, from the repo root: `npm ci --ignore-scripts`, then
`npm run build --workspace @sentropic/geo-core --workspace @sentropic/geo`. S3 credentials are read from
`S3_ENV_FILE`, as for the render. `$W` is a new directory owned by uid 1000. Run one command at a time.

```bash
mkdir -p "$W/in" "$W/old" "$W/new"
# OLD is the witness. NEW as written is the historical blocked digest (reproduction of
# the blockage only); for a GO attempt set NEW to the distinct candidate digest to evaluate.
OLD=ghcr.io/rhanka/geo-api@sha256:8e572cb5e16a04509738b71a2019d141958cd20ed2c704a7bb0bf3ff5e0bc827
NEW=ghcr.io/rhanka/geo-fetch@sha256:0ce3b62e7b99362c86441955c77819efc35625c1e2c8e6e4778f1f1153a6145e

# A1. Render the Phase B Job; stderr prints the raw-cas-key
S3_BUCKET=sentropic-geo-preprod npx tsx deploy/constraints/render-cptaq-serve.ts deploy/constraints/cptaq-dryserve-job.yaml > "$W/dryserve.yaml"
# A2. Sample: the preprod CAS raw, never the CPTAQ site
S3_BUCKET=sentropic-geo-preprod npx tsx deploy/constraints/cptaq-dryserve-compare.ts sample --key <raw-cas-key> --out "$W/in/archive.zip"
# A3. Images
flock ~/.kiri/fleet.lock timeout 30m docker pull "$OLD"
flock ~/.kiri/fleet.lock timeout 30m docker pull "$NEW"
```

Run A4 to A7 with `IMG=$OLD D=old`, then again with `IMG=$NEW D=new`:

```bash
# A4. GDAL version
flock ~/.kiri/fleet.lock timeout 30m docker run --rm --network none --entrypoint ogrinfo "$IMG" --version > "$W/$D/version.txt"
# A5. Layer list
flock ~/.kiri/fleet.lock timeout 30m docker run --rm --network none --read-only --user 1000:1000 -v "$W/in:/in:ro" --entrypoint ogrinfo "$IMG" -ro -so /vsizip//in/archive.zip > "$W/$D/layers.txt"
# A6. Layer and CRS
flock ~/.kiri/fleet.lock timeout 30m docker run --rm --network none --read-only --user 1000:1000 -v "$W/in:/in:ro" --entrypoint ogrinfo "$IMG" -ro -so /vsizip//in/archive.zip zone_agricole_s > "$W/$D/layer.txt"
# A7. Same arguments as buildOgr2OgrArgs in CPTAQ mode
flock ~/.kiri/fleet.lock timeout 30m docker run --rm --network none --read-only --user 1000:1000 -v "$W/in:/in:ro" -v "$W/$D:/out" --entrypoint ogr2ogr "$IMG" -f GeoJSON -t_srs EPSG:4326 -lco RFC7946=YES /out/out.geojson /vsizip//in/archive.zip zone_agricole_s
```

```bash
diff -u "$W/old/layers.txt" "$W/new/layers.txt"
diff -u "$W/old/layer.txt" "$W/new/layer.txt"
npx tsx deploy/constraints/cptaq-dryserve-compare.ts compare --old "$W/old" --new "$W/new" > "$W/compare.json"
```

`compare` replays the captured files through the production parsers (`extractCptaqLayer`), then compares
canonical JSON. For the measured capture, expect 1446 features, 510 of them agricole.

| Exit | Verdict | Findings |
|---|---|---|
| 0 | `identical` / `neutral` | GeoJSON formatting, GeoJSON members the runner never reads, unparsed `ogrinfo` text |
| 2 | `to-decide` | only `source_crs_wkt` differs and it still designates EPSG:4269 |
| 1 | `blocking` | `constraint_ref`, feature count, attributes, geometry or layer type, a WKT that no longer designates EPSG:4269, parser failure, captured file missing or unreadable, same GDAL version on both sides, any difference the plan does not list |
| 3 | none, no report | invalid usage of either subcommand; any `sample` failure (bucket other than preprod, key outside the CPTAQ CAS, sha256 mismatch, S3 read error, output file that already exists or cannot be written) |

The Bash hook of this repo refuses commands starting with `flock` or `diff`: an agent needs a committed
script for those lines, a human can run them as they are.

### Phase B: dry-serve in the cluster

`cptaq-dryserve-job.yaml` runs both containers one after the other in one pod, without `--publish`.
As currently pinned (ordres swarm du 29/12, ETAPE 4), `nouvelle` carries the distinct candidate
digest `geo-fetch@sha256:42b743d9…` evaluated in Phase A on this same raw (verdict `identical`,
exit 0) and `ancienne` remains the witness; the same digest and the same raw must appear in the
Phase A and Phase B evidence (see GO below). Avoid any
`geo-api` rollout meanwhile: the preprod CPU quota would refuse it.

```bash
node scripts/k8s-tenant.mjs get secret geo-s3-credentials
node scripts/k8s-tenant.mjs apply --dry-run=server -f "$W/dryserve.yaml"
node scripts/k8s-tenant.mjs apply -f "$W/dryserve.yaml"
# As a tracked background task:
node scripts/k8s-tenant.mjs wait --for=condition=complete --timeout=1800s job/cptaq-dryserve-<slug>
node scripts/k8s-tenant.mjs logs job/cptaq-dryserve-<slug> -c ancienne > "$W/old/summary.json"
node scripts/k8s-tenant.mjs logs job/cptaq-dryserve-<slug> -c nouvelle > "$W/new/summary.json"
diff -u "$W/old/summary.json" "$W/new/summary.json"
```

Expect `dry_run: true`, `publication_object_count: 28`, 4 collections and an empty diff.

### GO / NO-GO

- **GO** when all hold: the freeze is lifted; **the candidate digest is distinct from the witness
  digest**, with both digests and **the same raw traced in the Phase A and Phase B evidence** for that
  pair; **the Phase A verdict is acceptable for the candidate actually replayed in Phase B** (Phase B
  alone never suffices — with the NO-GO pin in place the same image on both sides makes an empty diff
  and two exit-0 summaries expected by construction); under the current `blocking:same-gdal-version`
  guard the candidate also reports a distinct real `ogrinfo --version` string (if it reports the
  witness string, the owner must first ratify a provenance-based guard on the distinct digests and
  the capture manifest — a hand-edited string proves no image difference); the witness passes (the
  `snapshot_sha256` of the current image equal those of the 4 served
  `ca-qc-constraints-<slug>.latest.json`); both containers exit 0;
  layer, type and CRS are read by the production parsers; the 4 `snapshot_sha256` are identical between
  images; nothing changed under `normalized/ca-qc-constraints/`; the evidence is stored off the
  workstation, the PR is reviewed and CI is green; the harness tests, which CI does not run, passed in a
  manual run under Node >=26 whose output is stored with the evidence.
- **Conditional GO, owner decision**: only `source_crs_wkt` differs and still designates EPSG:4269.
- **NO-GO**: any `constraint_ref`, type, attribute or feature count change; an image the cluster cannot
  pull; a witness failure without an explanation; a candidate digest equal to the witness digest; a
  missing Phase A verdict, or a Phase A verdict that is not acceptable, for the candidate replayed in
  Phase B; digests or raw differing between the Phase A and Phase B evidence.

A dry-serve covers one raw only: a later capture can still trigger a geometry repair on another polygon.

## Runtime flow (k8s)

`render-cptaq-serve.ts` → `kubectl apply --dry-run=server` → **in-image smoke** → `apply` → watch →
4 collections `normalized/ca-qc-constraints/…` → i-infra prod-pristine + geo-zones OGC verify
(0 phantom `_snapshots`, `.meta` CC-BY, real count) **before any announced count**.
