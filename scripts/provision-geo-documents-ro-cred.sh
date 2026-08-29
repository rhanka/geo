#!/usr/bin/env bash
# Provisionne la cred geo-documents READ-ONLY pour le repoint immo->geo #511.
# Recette ovhcloud (projet Sentropic) : user least-priv + ACL conteneur readOnly
# sur le SEUL bucket sentropic-geo + émission AK/SK. La cred est écrite dans un
# fichier chmod 600 HORS transcript. IMPORTANT: la sortie de `cloud user create`
# contient un `password` OpenStack -> ne JAMAIS l'afficher (on n'extrait que l'id).
# k8s lit le fichier, prouve le RO (GET 200 / PUT 403), patche le secret preprod,
# puis le shredde.
#
# Non-secret : OVH_CLOUD_PROJECT_SERVICE est un identifiant de projet (pas une cle).
# Reversible : le user/cred cree est supprimable (ovhcloud cloud user delete).
# PRUNE_USER_ID (optionnel) : supprime d'abord ce user (nettoyage d'un user
# precedent/compromis) avant d'en creer un neuf.
set -euo pipefail

export OVH_CLOUD_PROJECT_SERVICE="${OVH_CLOUD_PROJECT_SERVICE:-9056dbb240a04d2584ffbaec38171228}"
BUCKET="sentropic-geo"
DESC="geo-documents-ro immo-preprod 511 readOnly sentropic-geo"
RAW_USER="$(mktemp)"; RAW_CRED="$(mktemp)"
OUT_ENV="/home/antoinefa/.cache-tmp/claude-1000/geo-pv-audit/geo-documents-ro.env"
trap 'rm -f "$RAW_USER" "$RAW_CRED"' EXIT
mkdir -p "$(dirname "$OUT_ENV")"

if [ -n "${PRUNE_USER_ID:-}" ]; then
  echo "== cleanup: delete user $PRUNE_USER_ID =="
  ovhcloud cloud user delete "$PRUNE_USER_ID" >/dev/null 2>&1 && echo "deleted $PRUNE_USER_ID" || echo "(delete $PRUNE_USER_ID: non-fatal / deja absent)"
fi

echo "== step 1: create least-priv user (objectstore_operator) =="
# stdout redirige vers fichier temp (contient le password) -> jamais cat/echo.
ovhcloud cloud user create --description "$DESC" --roles objectstore_operator -o json > "$RAW_USER"
USER_ID="$(jq -r '.details.id // .id // .userId // .user_id // empty' "$RAW_USER")"
if [ -z "$USER_ID" ] || [ "$USER_ID" = "null" ]; then
  echo "ERROR: USER_ID non parse (structure inattendue). Aucune ACL/cred emise." >&2
  exit 2
fi
echo "USER_ID=$USER_ID (password NON affiche)"

echo "== step 2: ACL readOnly sur le SEUL bucket $BUCKET =="
ovhcloud cloud storage object add-user "$BUCKET" "$USER_ID" readOnly

echo "== step 3: emission AK/SK (redirige vers fichier, hors transcript) =="
ovhcloud cloud storage object credentials create "$USER_ID" -o json > "$RAW_CRED"
AK="$(jq -r '.details.access // .access // .accessKey // .access_key // .s3AccessKey // empty' "$RAW_CRED")"
SK="$(jq -r '.details.secret // .secret // .secretKey // .secret_key // .s3SecretKey // empty' "$RAW_CRED")"
if [ -z "$AK" ] || [ -z "$SK" ] || [ "$AK" = "null" ] || [ "$SK" = "null" ]; then
  echo "ERROR: AK/SK non parses -- user+ACL crees (USER_ID=$USER_ID), cred non ecrite. Adapte jq step 3." >&2
  exit 3
fi

umask 077
printf 'GEO_DOCUMENTS_S3_ACCESS_KEY=%s\nGEO_DOCUMENTS_S3_SECRET_KEY=%s\n' "$AK" "$SK" > "$OUT_ENV"
chmod 600 "$OUT_ENV"
echo "OK: cred RO ecrite dans $OUT_ENV (USER_ID=$USER_ID, AK=${AK:0:6}..., chmod 600). SK non affiche."
