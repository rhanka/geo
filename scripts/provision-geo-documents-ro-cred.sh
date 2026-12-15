#!/usr/bin/env bash
# Provisionne la cred geo-documents READ-ONLY pour le repoint immo->geo #511.
# Recette ovhcloud (projet Sentropic) : user least-priv + ACL conteneur readOnly
# sur le SEUL bucket sentropic-geo + emission AK/SK -> fichier chmod 600 hors transcript.
# La sortie de `cloud user create` contient un password OpenStack -> jamais affichee.
# La creation du user est ASYNC : si l'ACL echoue en 404, relancer avec
# EXISTING_USER_ID=<id> apres quelques secondes (propagation).
#
# Env :
#   EXISTING_USER_ID  (optionnel) reprend un user deja cree (skip step 1)
#   PRUNE_USER_ID     (optionnel) supprime ce user d'abord (nettoyage)
#   OUT_ENV           (requis) fichier env cible, hors depot, ecrit en chmod 600
# Non-secret : OVH_CLOUD_PROJECT_SERVICE = identifiant de projet. Reversible.
set -euo pipefail

export OVH_CLOUD_PROJECT_SERVICE="${OVH_CLOUD_PROJECT_SERVICE:-9056dbb240a04d2584ffbaec38171228}"
BUCKET="sentropic-geo"
DESC="geo-documents-ro immo-preprod 511 readOnly sentropic-geo"
RAW_USER="$(mktemp)"; RAW_CRED="$(mktemp)"
OUT_ENV="${OUT_ENV:?set OUT_ENV to the target env file path (outside the repo, written chmod 600)}"
trap 'rm -f "$RAW_USER" "$RAW_CRED"' EXIT
mkdir -p "$(dirname "$OUT_ENV")"

if [ -n "${PRUNE_USER_ID:-}" ]; then
  echo "== cleanup: delete user $PRUNE_USER_ID =="
  ovhcloud cloud user delete "$PRUNE_USER_ID" >/dev/null 2>&1 && echo "deleted $PRUNE_USER_ID" || echo "(delete $PRUNE_USER_ID: non-fatal)"
fi

if [ -n "${EXISTING_USER_ID:-}" ]; then
  USER_ID="$EXISTING_USER_ID"
  echo "== reprise: USER_ID=$USER_ID (skip create) =="
else
  echo "== step 1: create least-priv user (objectstore_operator) =="
  ovhcloud cloud user create --description "$DESC" --roles objectstore_operator -o json > "$RAW_USER"
  USER_ID="$(jq -r '.details.id // .id // empty' "$RAW_USER")"
  [ -n "$USER_ID" ] && [ "$USER_ID" != "null" ] || { echo "ERROR: USER_ID non parse" >&2; exit 2; }
  echo "USER_ID=$USER_ID (password NON affiche ; creation ASYNC -> si step 2 404, relance avec EXISTING_USER_ID=$USER_ID)"
fi

echo "== step 2: ACL readOnly sur le SEUL bucket $BUCKET =="
ovhcloud cloud storage object add-user "$BUCKET" "$USER_ID" readOnly

echo "== step 3: emission AK/SK (redirige vers fichier, hors transcript) =="
ovhcloud cloud storage object credentials create "$USER_ID" -o json > "$RAW_CRED"
AK="$(jq -r '.details.access // .access // .accessKey // .access_key // .s3AccessKey // empty' "$RAW_CRED")"
SK="$(jq -r '.details.secret // .secret // .secretKey // .secret_key // .s3SecretKey // empty' "$RAW_CRED")"
[ -n "$AK" ] && [ -n "$SK" ] && [ "$AK" != "null" ] && [ "$SK" != "null" ] || { echo "ERROR: AK/SK non parses (USER_ID=$USER_ID)" >&2; exit 3; }

umask 077
printf 'GEO_DOCUMENTS_S3_ACCESS_KEY=%s\nGEO_DOCUMENTS_S3_SECRET_KEY=%s\n' "$AK" "$SK" > "$OUT_ENV"
chmod 600 "$OUT_ENV"
echo "OK: cred RO ecrite dans $OUT_ENV (USER_ID=$USER_ID, AK=${AK:0:6}..., chmod 600). SK non affiche."
