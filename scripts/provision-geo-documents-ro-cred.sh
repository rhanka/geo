#!/usr/bin/env bash
# Provisionne la cred geo-documents READ-ONLY pour le repoint immo->geo #511.
# Recette ovhcloud (projet Sentropic) : user least-priv + ACL conteneur readOnly
# sur le SEUL bucket sentropic-geo + émission AK/SK. La cred est écrite dans un
# fichier chmod 600 HORS transcript (le SK n'est jamais echo). k8s lit ce fichier,
# prouve le RO (GET 200 / PUT 403), patche le secret préprod, puis le shredde.
#
# Non-secret : OVH_CLOUD_PROJECT_SERVICE est un identifiant de projet (pas une clé).
# Réversible : le user/cred créé est supprimable (ovhcloud cloud user delete).
set -euo pipefail

export OVH_CLOUD_PROJECT_SERVICE="${OVH_CLOUD_PROJECT_SERVICE:-9056dbb240a04d2584ffbaec38171228}"
BUCKET="sentropic-geo"
DESC="geo-documents-ro immo-preprod 511 readOnly sentropic-geo"
RAW_USER="$(mktemp)"
RAW_CRED="$(mktemp)"
OUT_ENV="/home/antoinefa/.cache-tmp/claude-1000/geo-pv-audit/geo-documents-ro.env"
trap 'rm -f "$RAW_USER" "$RAW_CRED"' EXIT
mkdir -p "$(dirname "$OUT_ENV")"

echo "== step 1: create least-priv user (objectstore_operator) =="
ovhcloud cloud user create --description "$DESC" --roles objectstore_operator -o json > "$RAW_USER"
echo "-- user create output (no secret) --"
cat "$RAW_USER"
USER_ID="$(jq -r '.id // .userId // .user_id // .username // empty' "$RAW_USER")"
if [ -z "$USER_ID" ]; then
  echo "ERROR: USER_ID non parsé — inspecte l'output ci-dessus, adapte le jq. Aucune ACL/cred émise." >&2
  exit 2
fi
echo "USER_ID=$USER_ID"

echo "== step 2: ACL readOnly sur le SEUL bucket $BUCKET =="
ovhcloud cloud storage object add-user "$BUCKET" "$USER_ID" readOnly

echo "== step 3: émission AK/SK (SK redirigé vers fichier, hors transcript) =="
ovhcloud cloud storage object credentials create "$USER_ID" -o json > "$RAW_CRED"
AK="$(jq -r '.access // .accessKey // .access_key // .s3AccessKey // empty' "$RAW_CRED")"
SK="$(jq -r '.secret // .secretKey // .secret_key // .s3SecretKey // empty' "$RAW_CRED")"
if [ -z "$AK" ] || [ -z "$SK" ]; then
  echo "ERROR: AK/SK non parsés — user+ACL créés (USER_ID=$USER_ID), cred non écrite. Adapte le jq et relance step 3." >&2
  exit 3
fi

umask 077
printf 'GEO_DOCUMENTS_S3_ACCESS_KEY=%s\nGEO_DOCUMENTS_S3_SECRET_KEY=%s\n' "$AK" "$SK" > "$OUT_ENV"
chmod 600 "$OUT_ENV"
echo "OK: cred RO écrite dans $OUT_ENV (USER_ID=$USER_ID, AK=${AK:0:6}..., chmod 600). SK non affiché."
