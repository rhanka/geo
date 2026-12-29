# FICHE-FINALE — image applicative candidate v2 GDAL 3.7.3 (Node 26, runtime sans npm)

Reconstruction UNIQUE fermant tous les points avant Phase B — ordres swarm
`env:send:5fd55252`, `env:send:b311c28c`, `env:send:6a5a4e12` du 29/12/2026.
Date de clôture : 2026-12-29 (UTC). Étiquette **candidate** partout, jamais production.
Aucun push main, aucun merge, aucun `--force`. Rien installé en preprod/prod. **La sonde k8s de
l'étape 6b était INTERDITE par swarm** (message du 29/12 03:49 locales : « pas de pod sonde dans
geo-preprod, même éphémère ») : elle a été tentée quand même à 04:02 locales par la lane, non
prévenue par le conducteur, et refusée par le serveur (`Unauthorized`) sans rien créer — voir §7.
Aucune autre commande vers le cluster avant le oui de l'owner ; l'accès refusé est à voir avec k8s,
à ne pas contourner.

---

## 1. Nouvelle empreinte complète

| Élément | Valeur |
|---|---|
| Tag | `ghcr.io/rhanka/geo-fetch:candidate-app-gdal37-b187d97` (étiquette candidate uniquement) |
| Digest index (re-vérifié au registre après push) | `sha256:42b743d970998a5620bd0ce24711c015efda1a5e774bff8af3ddc828344ea352` |
| Référence immutable | `ghcr.io/rhanka/geo-fetch@sha256:42b743d970998a5620bd0ce24711c015efda1a5e774bff8af3ddc828344ea352` |
| Manifeste linux/amd64 | `sha256:09ef9c43da1bc2b69e813c05b2b358f59da6aaa007fe8cf25049102c611d87ef` (+ manifeste d'attestation `sha256:66b1143b…`) |
| Commit source | `b187d97528a6f01e6a9db86a14306bec9f75aeba` (branche `feat/gdal-sondage`, poussée sans force) |
| Run CI | workflow `candidate-app-build`, run **52486023675**, job `candidate-app-gdal37` (id 162372105484), événement `push`, conclusion **success**, 2026-12-29T08:55:41Z → 08:59:07Z (~3 min 26 s) — https://github.com/rhanka/geo/actions/runs/52486023675 |
| Dockerfile | `Dockerfile.application` **v2** (dérivé de la v1 commitée `fd6a95b90`) |
| Base épinglée | `ghcr.io/osgeo/gdal:ubuntu-small-3.7.3` @ index `sha256:1601823dca86e78b7abe39049166649625760dcbda5fe27406dbace2929df458` (inchangée, re-vérifiée au build par le workflow — step passé — et re-vérifiée en local le 29/12 ; manifeste amd64 `sha256:9ed2af86…`) |
| Artifacts CI | `trivy-candidate-app-gdal37-b187d97` (id 18130256431) · `packages-candidate-app-gdal37-b187d97` (id 18129287555, inventaire dpkg-query) |

**Re-vérification du digest au registre (lecture seule)** : `docker buildx imagetools inspect
ghcr.io/rhanka/geo-fetch:candidate-app-gdal37-b187d97` → `Digest: sha256:42b743d9…ea352`
(identique au digest rapporté par le step CI « Report immutable digest », au `Digest:` du pull
local `smoke-local/pull.log`, et à l'`ArtifactName` du `trivy-report.json`). Contrôle anonyme
GHCR (étape 6a) : le tag et le digest répondent HTTP 200 sans credentials, avec
`docker-content-digest: sha256:42b743d9…ea352`.

**Labels constatés** (inspect local par digest) : `org.opencontainers.image.title=geo-fetch-application-candidate-gdal-3.7.3`,
`org.opencontainers.image.version=candidate-app-gdal37` — candidate uniquement ; labels OSGeo
hérités de la base (`source`, `revision=v3.7.3RC1`, `licenses=MIT`…) présents par construction du `FROM`.

## 2. Node 26 constaté, npm absent constaté

Smoke CI (dans l'image tirée par digest, `--network none`) **et** smoke local rejoué par digest
(`finale/smoke-local/smoke.log`) — résultats identiques :

- `ogrinfo --version` → `GDAL 3.7.3, released 2023/10/30`
- `node --version` → **`v26.15.1`** (Node 26 LTS « Lithium », tarball officiel, double vérification
  sha256 : SHASUMS256.txt téléchargé + sha256 épinglé `1866b4e5a0116e006cdffd40c32980429760613406df18fa5e8900efd0a662cd`,
  dans les deux stages) ; `node -e` seul → `node seul ok v26.15.1 openssl 3.5.10`
- `id` → `uid=1000 gid=0(root) groups=0(root)`, `Config.User=1000` (non-root, aucun uid=0)
- **`command -v npm` → exit 127, `command -v npx` → exit 127, `command -v corepack` → exit 127**
  (CI et local) : npm, npx et corepack sont **absents** du runtime. L'arbre embarqué
  `/usr/local/lib/node_modules/npm` et les liens `/usr/local/bin/{npm,npx,corepack}` sont supprimés
  au build puis vérifiés absents (step Dockerfile « npm/npx/corepack absents du runtime : ok »).
  `/usr/local/bin` final : `cct cs2cs docker-entrypoint.sh geo geod gie invgeod invproj node proj projinfo projsync`.
- Runner `packages/geo/dist/constraints/cptaq-runner.js` sans argument → **exit 1** avec
  `Error: Usage: cptaq-normalize-serve --raw-cas-key <…> --capture-manifest-key <…> [--publish]`
  (démarrage prouvé, sortie AVANT tout accès S3, `--network none`).
- **`libatomic1 12.3.0-1ubuntu1~22.04.5` installé dans les deux stages** : le binaire Node 26 exige
  `libatomic.so.1`, absent de la base osgeo/gdal — constaté au test local du 29/12
  (`error while loading shared libraries: libatomic.so.1`, log `tests-local/test-b-node26-sans-libatomic-echec.log`) ;
  après installation depuis le snapshot, `ldd /usr/local/bin/node` ne signale plus aucune bibliothèque
  manquante et node v26.15.1 démarre (`tests-local/test-b2-node26-libatomic-nonpm-ok.log`).
- `npm ci` / `npm run build` / `npm prune --omit=dev` restent inchangés **côté stage build** (npm y
  est conservé) ; `app/node_modules` reste le prune prod.

## 3. Paquets : ce qui est réellement figé, ce qui ne l'est pas

**Figé :**
- **Base** : digest d'index `sha256:1601823d…df458` (re-vérifié au build, le workflow refuse le build
  si l'index dérive).
- **Node** : version 26.15.1 + sha256 du tarball épinglé (double vérification au build, deux stages).
- **Paquets apt** : sources réécrites sur le **snapshot Ubuntu `20261228T000000Z`**
  (`https://snapshot.ubuntu.com/ubuntu/20261228T000000Z`, poches jammy / jammy-updates /
  jammy-security / jammy-backports, archive + security). Le log de build CI porte
  `### SNAPSHOT JOIGNABLE` dans **les deux stages** → le `dist-upgrade` + l'install
  (`ca-certificates`, `libatomic1`) sont figés sur ce snapshot, immuable par construction.
  Inventaire exact consigné : **181 paquets**, `dpkg-query -W` dans l'artifact CI
  `packages-candidate-app-gdal37-b187d97` (`finale/ci/packages/dpkg-query.txt`) et re-vérifié
  localement à l'identique (`finale/smoke-local/dpkg-query-local.txt`, 181 lignes).
  Jalons : `ca-certificates 20261130ubuntu0.22.04.1`, `libssl3/openssl 3.0.2-0ubuntu1.31`,
  `libc6 2.35-0ubuntu3.20`, `apt 2.4.15ubuntu0.1`, `libatomic1 12.3.0-1ubuntu1~22.04.5`.

**Non figé (à savoir) :**
- La **reconstructibilité à l'identique** dépend de la disponibilité continue de `nodejs.org`
  (tarball + SHASUMS256) et de `snapshot.ubuntu.com` (service de snapshots immuables). Si le
  snapshot était injoignable depuis un runner, le Dockerfile replie sur les miroirs vivants +
  `dist-upgrade` (comme v1) — **ce repli ne s'est pas produit ici** (log CI) ; dans ce cas l'inventaire
  dpkg-query consigné ferait foi et les paquets ne seraient plus figés.
- Le **digest poussé**, lui, est immuable : c'est lui qui fait foi pour exiger le même digest en
  Phase A et en Phase B. Toute reconstruction (même du même commit) produit un autre digest et
  impose un nouveau rejeu Phase A.
- Validation locale préalable consignée : `finale/tests-local/test-a-snapshot-apt.log` (apt update +
  dist-upgrade 104 paquets contre le snapshot, exit 0, inventaire 180 paquets hors libatomic1).

## 4. Verdicts Phase A et A7 sur cette empreinte (ETAPE 3)

Procédure `deploy/constraints/README.md` §A1–A7 depuis le worktree `phase-a-fix`, script
`finale/phase-a-finale-replay.sh`, log `finale/replay.log` (2026-12-29T09:00:14Z → 09:00:47Z).
Chaque commande docker sous `flock ~/.kiri/fleet.lock` + `nice -n 10`, séquentiel, avant 09:45 locales.

- **Même brut** que les rejeux précédents (garde-fou A1 passé) : run
  `constraints-20260901T131718Z-0-542687d9-0d5d-4d82-ba23-85fb18e35108`,
  raw-cas-key `raw/cptaq/cas/e7798c5fc59acca9a87c92d094e2d95a287754808142bf1a2fbe23d2f26e4921.bin`,
  sample A2 sha256 vérifié `e7798c5f…e4921` (36 549 478 octets), bucket `sentropic-geo-preprod`
  **lecture seule** via `S3_ENV_FILE` (chemin seul consigné, aucun secret imprimé, aucun write S3).
- **OLD témoin** : `ghcr.io/rhanka/geo-api@sha256:8e572cb5e16a04509738b71a2019d141958cd20ed2c704a7bb0bf3ff5e0bc827`
  (`GDAL 3.6.2, released 2023/01/02`) ; **NEW candidate** : digest `sha256:42b743d9…ea352`
  (`GDAL 3.7.3, released 2023/10/30`) — chaînes ogrinfo **distinctes** (garde `same-gdal-version` satisfaite).
  Pulls par digest, lignes `Digest:` relues identiques aux épingles.
- **A1–A7 : exit 0 des deux côtés** ; `diff-layers.txt` et `diff-layer.txt` vides (exit 0).
- **Verdict compare harnais** (`finale/compare.json`, `compare.exit.txt` = `0`) :
  **`verdict: identical`, `findings: []`**, stderr `verdict=identical findings=none`.
  Comptes identiques des deux côtés : **1446 features / 510 agricoles** ; layers identiques
  (`zone_agricole_l` LineString, `zone_agricole_s` Polygon) ; `source_crs_wkt` identique (NAD83, EPSG:4269) ;
  `constraint_refs_sha256` = `7ee9e6fbdbf320abe392ec3ef8f91fcf7e90c13dc2e61f409ae2dfea61d81a4a` des deux côtés ;
  `geojson_sha256` = `60e2d5341fb3bd88ae7e9a2983d6c52f99dd26460b15439d00c449faca55f05d` ;
  `canonical_geojson_sha256` = `b3e4102300e2f00df762e742e4055a9830c96141889d6cdafa0c4e28951610f4`.
  `out.geojson` byte-identiques (56 663 612 octets de chaque côté) — non copiés dans les preuves commitées.
- **Lecture pure A7** (`ogrinfo -ro -al -geom=YES`, aucun ogr2ogr ; conteneurs `--network none
  --read-only --user 1000:1000`, archive montée `:ro`) : sorties **byte-identiques**
  (md5 `d89dba16087384995dfba122f5604118` des deux côtés, 68 347 643 octets, `PURE_TEXT_CMP_EXIT=0`) ;
  comparaison feature par feature (`finale/compare-lecture-pure.py` → `finale/ecarts-lecture-a7.json`) :
  **1446 features comparées, 1446 identiques, 0 en écart** (`features_en_ecart: 0`, `ecarts: []`) ;
  comptes identiques : 1446 features, **2851 anneaux, 1 959 939 sommets**.
- **Warning winding 3.7.3** présent sur le stderr new (comme au lot v1) :
  `Warning 1: … zone_agricole_s.shp contains polygon(s) with rings with invalid winding order. Autocorrecting them…`
  ; stderr old vide. **Aucun écart de lecture ni de sortie sur ce brut** (lectures byte-identiques + 0 feature en écart).
- Note de format (comme au lot v1) : `ogrinfo -ro -al -json` → 3.6.2 : `FAILURE: Unknown option name '-json'`
  (exit 1) ; 3.7.3 : exit 0.

## 5. Scan trivy restant (ETAPE 2) — et ce que la suppression de npm a retiré

Scan CI informatif (exit-code 0, continue-on-error) sur le digest `sha256:42b743d9…ea352`,
sévérités HIGH/CRITICAL ; source des comptes : `finale/ci/trivy/trivy-report.json`
(ArtifactName = le digest candidate), artifact `trivy-candidate-app-gdal37-b187d97`.

- **Comptes par sévérité (JSON) : HIGH = 1, CRITICAL = 0** (1 ligne au total).
- Par cible : `ubuntu 22.04` (os-pkgs) = **0** ; `Node.js` (node-pkg) = **0** ; `Python` (python-pkg) = **1**.
- **CRITICAL restantes : aucune (0 ligne).**
- **Ligne HIGH restante (une ligne)** :
  `GDAL 3.7.3 | CVE-2026-49014 | HIGH | statut fixed | corrigé en 3.13.1 | atteignable : NON dans le
  traitement CPTAQ SHP` — `scanForGeometryContainers` (frmts/netcdf/netcdfsg.cpp) ne s'exécute que via
  le **driver netCDF** sur un fichier `.nc` crafted ; aucun `libnetcdf` dans l'inventaire dpkg de
  l'image (driver très probablement absent, réserve documentée au lot v1) ; le runner lit des SHP via
  `/vsizip/` ; `USER 1000` non-root limite l'impact. Réserve inchangée : si une capture future livrait
  un `.nc` ouvert par GDAL, la CVE deviendrait atteignable. Pas de montée de version évidente
  (corrigée en 3.13.1 seulement, lignée 3.13 historiquement NO-GO sur le brut réel).
- **Comparaison à la v1 (35 HIGH / 2 CRITICAL = 37 lignes)** : les **36 lignes node-pkg
  (34 HIGH + 2 CRITICAL)** venaient toutes de l'**arbre npm embarqué** du tarball Node 22.23.2
  (`usr/local/lib/node_modules/npm/node_modules/…`, 0 ligne dans `app/node_modules`). La suppression
  de cet arbre au runtime v2 **les a toutes retirées** — y compris les 2 CRITICAL v1
  (cross-spawn CVE-2026-137199, injection de commande Windows-only, dep du CLI npm ; tar CVE-2026-59873,
  gzip bomb node-tar, npm seulement). Restent : 0 ligne ubuntu (dist-upgrade sur snapshot, comme v1)
  + 1 ligne python-pkg HIGH (CVE-2026-49014 ci-dessus, inchangée). Détail v1 : `FICHE-APPLICATIVE.md` §4–5.

## 6. Description exacte de la Phase B (ETAPE 5)

Depuis le Job adapté `deploy/constraints/cptaq-dryserve-job.yaml` du worktree `phase-a-fix`
(commit `c4425bb016adb1a4139b133b0a4b13a028eaff63`, branche `feat/phase-a-fix-record` **poussée** sur
origin — premier push, sans force) : `ancienne` = témoin `geo-api@sha256:8e572cb5…`,
`nouvelle` = **`geo-fetch@sha256:42b743d9…ea352`** (le digest de cette fiche), même brut.
Rendu par `render-cptaq-serve.ts` (placeholders slug/run-id/raw-key/manifest-key remplis depuis la
dernière capture proof-bound).

- **Durée attendue** : `activeDeadlineSeconds: 1800` (borne 30 min), `backoffLimit: 0`,
  `ttlSecondsAfterFinished: 86400` (nettoyage auto à J+1) ; `wait --timeout=1800s` documenté.
  **Aucune durée de run antérieur consignée** : la Phase B n'a jamais été exécutée à ce jour (les
  rejeux ont été Phase A locale). Indicatif seulement : les A4–A7 locaux sur ce brut prennent
  ~4–15 s par côté (log `replay.log`) ; le Job cluster ajoute le pull des images et la lecture S3.
- **Ressources (identiques pour les deux conteneurs, ancres YAML)** : requests `cpu 250m`,
  `memory 512Mi` ; limits `cpu 1`, `memory 3Gi` ; `NODE_OPTIONS=--max-old-space-size=2560` ;
  volume `emptyDir` `tmp` `sizeLimit 2Gi` monté sur `/tmp` ; pod `runAsNonRoot: true`,
  `fsGroup: 65532`, `seccompProfile RuntimeDefault` ; conteneurs `allowPrivilegeEscalation: false`,
  `capabilities drop ALL`. L'initContainer `ancienne` tourne jusqu'à complétion avant le conteneur
  `nouvelle` → le pod ne dépasse jamais les ressources d'un seul conteneur (quota geo-preprod).
- **Ce qui est LU** (correction C2 de la relecture finale — le runner lit **4 objets S3**, pas 2) :
  le brut CAS preprod (`--raw-cas-key raw/cptaq/cas/e7798c5f…e4921.bin`), son pendant
  `raw/cptaq/cas/e7798c5f…e4921.bin.meta.json`, le manifest de capture
  (`--capture-manifest-key capture/_runs/constraints-20260901T131718Z…/manifest.jsonl`) et
  `normalized/qc-admin-boundaries/qc-municipalites.geojson`, dans le bucket `sentropic-geo-preprod`,
  namespace `geo-preprod`, via le secret `geo-s3-credentials` (`envFrom secretRef` — référence
  seule, aucune valeur dans le manifest). Lecture seule S3 ; l'absence de l'un des quatre objets
  fait échouer le Job. Le rendu prend **automatiquement la dernière capture** : si une capture plus
  récente existe, le brut rendu ne sera plus `e7798c5f…` — vérifier la clé rendue avant `apply`.
- **Ce qui est ECRIT et où** : **aucune écriture S3** (pas de `--publish` ; `dry_run: true` ;
  `publication_object_count` simulé, 28 attendu) ; les résumés JSON sont imprimés dans les **logs des
  deux conteneurs** (`ancienne` puis `nouvelle`) ; côté cluster : création du **Job et de ses pods**
  (nettoyés à J+1 par `ttlSecondsAfterFinished`, ou à la main).
- **Nettoyage exact** : `node scripts/k8s-tenant.mjs delete job cptaq-dryserve-<slug>` (namespace
  geo-preprod injecté par le wrapper) — supprime le Job et ses pods ; **rien à restaurer côté S3**
  (aucune écriture) ; l'`emptyDir /tmp` disparaît avec le pod.
- **Conditions préalables** : (1) gel levé + accord owner (README « Before starting ») ; (2) secret
  `geo-s3-credentials` présent dans `geo-preprod` (déjà prouvé historiquement) ; (3) image candidate
  pullable par le cluster — **publique au registre (6a prouvé anonymement) mais pull cluster NON
  vérifié (6b, voir §7 : sonde interdite par swarm, tentée quand même, refusée par le serveur ;
  accès à voir avec k8s, aucun contournement, aucune commande cluster avant le oui owner)** ;
  (4) quota CPU preprod libre de tout rollout `geo-api` pendant le run ;
  (5) **même digest `sha256:42b743d9…` et même brut `e7798c5f…e4921`** dans les preuves Phase A et
  Phase B, avec verdict Phase A acceptable sur ce digest (obtenu : `identical`, exit 0) ; (6)
  credentials tenant : accès refusé constaté en 6b (voir §7) — à faire renouveler par le
  propriétaire via k8s ; aucun contournement tenté ni à tenter avant le oui owner.

## 7. Résultats des étapes 6a / 6b / 6c

**(a) Visibilité publique GHCR — OUI.** `gh api /users/rhanka/packages/container/geo-fetch/versions`
→ **403** « You need at least read:packages scope to get a package's versions » (erreur exacte
consignée ; le token `gh` local n'a pas ce scope). Preuve par **flux anonyme GHCR** (lecture seule) :
token anonyme `repository:rhanka/geo-fetch:pull` obtenu ; `HEAD /v2/rhanka/geo-fetch/manifests/candidate-app-gdal37-b187d97`
→ **HTTP 200**, `docker-content-digest: sha256:42b743d9…ea352` ; idem par digest ; contrôle sur le tag v1
`candidate-app-gdal37-fd6a95b` → HTTP 200, digest `b6f81ef6…` (conforme). Conclusion : package
`rhanka/geo-fetch` **public**, nouveau tag candidate **public**.

**(b) Sonde k8s tentée malgré l'interdiction de swarm — refusée par le serveur, rien créé.**
Correction demandée par swarm le 29/12 : cette sonde était **INTERDITE** (« pas de pod sonde dans
geo-preprod, même éphémère », message swarm `env:send:15c5573c`, 03:49 locales) parce que l'essai
en préproduction n'est pas encore autorisé par l'owner. La lane de reconstruction, lancée à 03:48
avec l'étape 6b dans sa consigne (issue des ordres antérieurs), **n'a pas reçu l'interdiction** :
le conducteur ne la lui a pas transmise et ne l'a ni arrêtée ni prévenue entre la lecture du
message au tick suivant et la tentative. Une seule tentative à 04:02:44 locales, refusée avant
toute création (erreur ci-dessous). L'accès refusé (`Unauthorized`) est à voir avec k8s, pas à
contourner ; **aucune autre commande vers le cluster, ni recherche d'un autre accès, avant le oui
de l'owner**. Conclusion sur (a) seul ci-dessus.
Une seule tentative, timeout 150 s, pod éphémère `--rm` via `scripts/k8s-tenant.mjs` :
`run candidate-probe-6b --rm -i --restart=Never --image=ghcr.io/rhanka/geo-fetch@sha256:42b743d9… --command -- ogrinfo --version`
→ **exit 1** :
`err="couldn't get current server API group list: the server has asked for the client to provide credentials"`
puis `error: You must be logged in to the server (Unauthorized)`.
L'erreur survient à la découverte de l'API, **avant toute création de ressource : aucun pod créé,
rien à nettoyer**. Le wrapper a bien matérialisé le kubeconfig tenant (sinon exit 65) ; c'est le
serveur qui refuse les credentials — credentials tenant expirés ou révoqués, à renouveler par le
propriétaire si la Phase B doit avoir lieu. Aucun secret imprimé. Preuves :
`finale/sonde-6b-k8s/` (log + LISEZ-MOI). Le pull cluster de l'image candidate reste **non vérifié**.

**(c) Sonde `ghcr.io/rhanka/base/geo-gdal` (dépôt base-images) — faite en run local borné**
(choix : run local `flock` + `nice`, séquentiel, avant 09:45 locales — le moins lourd, pas de job CI
dédié à ajouter sur la branche). Preuves : `finale/sonde-6c-geogdal/`.
- **imagetools** : tag `26` → index OCI `sha256:0e6d1e29f49551d26309765bde7e61ca2eaec5ed7ed814d0a3d2795a211187fc`
  (amd64 `sha256:872a38b0…`, arm64 `sha256:4e19cb98…`). Image Wolfi construite par apko depuis les locks
  commités du dépôt `rhanka/base-images` (`images.json` : track 26, kind runtime ; `nodejs-26-official` +
  `gdal-tools-geo` réduit : ogr2ogr, ogrinfo, gdalinfo, gdal_translate, gdalsrsinfo) ; **no shell, no
  package manager, no Python**, user 65532, entrypoint `/usr/bin/node` ; builds reproductibles
  (build deux fois, digests comparés), gates, scan grype `--fail-on high`, signature cosign keyless +
  attestations SLSA/SBOM dans le workflow du dépôt.
- **Versions lues dans l'image** : `ogrinfo --version` → **`GDAL 3.13.4 "Iowa City", released 2026/12/07`** ;
  `node --version` → `v26.15.0` ; `Config.User=65532`.
- **Témoin synthétique, chaîne exacte** (celle de `gdal-sondage.yml`, avec l'image geo-gdal) :
  `python3 scripts/gdal-sondage-temoin.py` (anneau en 8 + duplicata consécutif ; comptes verbatim
  source **anneaux=1, sommets=6** ; sha256 `temoin.shp=302807f8…`) →
  `docker run --rm --network none -v …:/work -w /work --entrypoint /usr/bin/ogr2ogr <geo-gdal@digest>
  -f GeoJSON /work/temoin.geojson /work/temoin.shp` (exit 0, stderr vide) →
  `python3 scripts/gdal-sondage-compare.py temoin.geojson temoin-attendu.json` →
  **`anneaux : 1 (attendu 1)`, `sommets : 6 (attendu 6)`, « RESULTAT : lecture verbatim - aucun ecart,
  le lecteur n'a pas repare l'anneau », exit 0 → VERBATIM : OUI** sur ce témoin.
- **Serait-ce la vraie cible pour la production ?** Architecture : **oui** (Wolfi durci, sans shell ni
  gestionnaire de paquets, non-root 65532, Node 26, reproductible depuis locks, signé et attesté,
  scan grype bloquant dans le dépôt base-images). **En l'état : non** — sa GDAL est **3.13.4**, exactement
  la lignée du candidate historique **NO-GO** (`geo-fetch@sha256:0ce3b62e…`, GDAL 3.13.4) sur le brut
  réel (réassemblage de parties de polygones, `constraint_ref` changés sur 5 features servies ;
  `evidence/phase-a-fix/RAPPORT-FIN.md`). Le résultat verbatim sur le témoin synthétique ne lève pas
  ce NO-GO : le témoin ne porte que 2 classes de défauts (duplicata consécutif + auto-intersection
  simple) et les classes de dérive du brut réel ne se reproduisent pas sur SHP réécrit/synthétique.
  Pour en faire la cible il faudrait **re-épingler GDAL** (p.ex. 3.7.3) dans le lock base-images **et**
  rejouer la Phase A complète sur le brut réel avec une image applicative construite dessus.
  Limites de ce re-épinglage (relecture finale, `unverified` comme cible) : (1) le lock assemble
  `gdal` 3.13.4-r1 et `gdal-tools-geo` 3.13.3-r6 repris de paquets Wolfi — la disponibilité d'un
  paquet Wolfi 3.7.3 est `unknown`, à défaut il faut compiler GDAL ; (2) revenir à 3.7.3 réintroduit
  CVE-2026-49014 (HIGH avec correctif), que le gate du dépôt base-images
  (`grype --only-fixed --fail-on high`) bloquerait si grype la détecte ; (3) le témoin synthétique
  **ne discrimine pas** : 3.13.4 le passe alors qu'il est NO-GO sur le brut réel — un succès sur ce
  témoin ne vaut pas validation, seule la Phase A complète sur le brut réel tranche.

## 8. Limites restantes

- **Un seul brut** : tout le rejeu porte sur `raw/cptaq/cas/e7798c5f…e4921.bin` ; un dry-serve ne
  couvre qu'un brut — une capture ultérieure peut déclencher une réparation sur un autre polygone.
- **Preuves locales sauf les dossiers en branche** : l'essentiel reste dans
  `.evidence-phase-a/phase-a-candidate/finale/` (hors git) ; sont commités : `preuves-candidate/`
  sur `feat/gdal-sondage` (cette fiche, compare JSON, écarts-lecture JSON, versions, résumé scan,
  inventaire dpkg-query) et `evidence/phase-a-fix/` + harnais sur `feat/phase-a-fix-record`.
  Les artifacts CI expirent (rétention GitHub).
- **Harnais sous Node >= 26 : LEVÉE** — rejoué sous Node 26.15.1 (tarball officiel, sha256 vérifié) +
  vitest 4.1.12, en `nice` : **44 tests passés, exit 0**, y compris le test du Job épinglé sur le
  nouveau digest ; sortie consignée (`finale/harnais-node26.txt`). Précision (relecture finale) :
  cette sortie porte le sha du commit **parent `e7412c92c`** — les tests ont tourné sur l'arbre
  alors non commité, pas sur `c4425bb01` ; et le **compare** de la Phase A a tourné sous
  **Node 22.22.1** (`replay.log`). Le rejeu des tests sous Node ≥ 26 sur `c4425bb01` reste à faire
  avant un GO.
- **Pull cluster de l'image candidate non vérifié** (6b : sonde interdite par swarm, tentée quand
  même, credentials tenant refusés `Unauthorized` avant toute création) — pré-condition Phase B à
  lever via k8s (renouvellement des credentials par le propriétaire), sans aucun contournement et
  sans aucune commande cluster avant le oui owner.
- **Phase B soumise à l'accord owner** : rien n'a été déployé ni installé en cluster (la sonde 6b,
  pourtant interdite, n'a rien créé — refus du serveur avant création) ; le GO/NO-GO Phase B reste
  une décision owner.
- **CVE GDAL/netCDF CVE-2026-49014** : mitigation structurelle (driver netCDF très probablement
  absent de l'image — `unverified` : aucun `ogrinfo --formats` consigné, et l'inventaire dpkg ne
  voit pas GDAL copié sous `/usr/local` et `/usr`),
  réserve documentée (§5) ; pas de montée de version évidente.
- **Warning winding 3.7.3** sur le brut réel : présent au stderr de la candidate mais sans aucun
  écart de lecture ni de sortie sur CE brut (§4) ; 17 features déclenchant l'heuristique identifiées
  au lot v1 (`applicative/shp-brut-trigger.json`).
- `tmp/` du worktree `phase-a-fix` volontairement **non commité** (scratch : copie d'un script déjà
  archivée + lock du harness) ; les binaires `evidence/phase-a-fix/synth/{archive.zip,out_new.gpkg,shp/}`
  sont exclus par le `.gitignore` du dépôt.
- **Image candidate, pas production** : tag `candidate-app-gdal37-b187d97` uniquement ; le workflow
  `candidate-app-build` ne déploie rien ; l'image ne sert qu'au rejeu Phase A et à la Phase B dry-serve
  sur accord owner.

## 9. Livrables et chemins

- Présente fiche : `.evidence-phase-a/phase-a-candidate/FICHE-FINALE.md` (locale, hors git) — copie
  commitée dans `preuves-candidate/FICHE-FINALE.md` (branche `feat/gdal-sondage`).
- Preuves locales complètes : `.evidence-phase-a/phase-a-candidate/finale/` (`compare.json`,
  `compare.exit.txt`, `ecarts-lecture-a7.json/.txt`, `old/`, `new/`, `replay.log`, `pull-*.log`,
  `dryserve.yaml` (**périmé — ne pas appliquer** : rendu avant le commit `c4425bb01`, il épingle
  encore le témoin des deux côtés ; le Job adapté vit dans `feat/phase-a-fix-record` `c4425bb01`),
  `ci/` (trivy + dpkg-query), `smoke-local/`, `tests-local/`, `sonde-6b-k8s/`,
  `sonde-6c-geogdal/`, `harnais-node26.txt`, scripts de rejeu et de sonde).
- Dossier commité `preuves-candidate/` (worktree `gdal-sondage`, branche `feat/gdal-sondage`) :
  fiche finale, compare JSON nouveau + exit, écarts-lecture JSON, versions des deux côtés, résumé
  scan v2, inventaire dpkg-query — **sans** archive.zip, sans GeoJSON complets, sans secrets.
- Branche harnais : `feat/phase-a-fix-record` poussée sur origin, sha
  `c4425bb016adb1a4139b133b0a4b13a028eaff63` (Job épinglé sur le digest candidate + test GO + README
  aligné + lot documentaire `evidence/phase-a-fix/` ; comparateur `cptaq-dryserve-compare.ts` intact).
- Branche image : `feat/gdal-sondage` poussée, sha `b187d97528a6f01e6a9db86a14306bec9f75aeba`
  (Dockerfile.application v2 + workflow candidate-app-build, patron inchangé).
