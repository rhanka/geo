# FICHE APPLICATIVE — image candidate GDAL 3.7.3 (clôture bornée du lot)

Clôture bornée du lot « image applicative candidate ». La lane précédente a été coupée à son étape 6 ;
**aucune mesure n'a été refaite à la clôture** : build CI, rejeu Phase A applicatif et lecture pure A7
sont déjà faits et archivés dans `.evidence-phase-a/phase-a-candidate/applicative/`. La présente fiche
ne produit que des livrables documentaires à partir de ces archives, du run CI et du registre (lectures
seules). Date de clôture : 2026-12-29 (UTC).

- Image candidate : `ghcr.io/rhanka/geo-fetch:candidate-app-gdal37-fd6a95b`
- Digest index : `sha256:b6f81ef61ddc1e66c08a02c41f183a18dc466fb20e35d534aaf746f527d3ea98`
- Verdicts : compare applicatif **identical** (exit 0) · lecture pure A7 **0 écart** (byte-identique)
- Scan trivy (depuis le JSON) : **HIGH = 35, CRITICAL = 2** (37 lignes), 0 atteignable dans le traitement CPTAQ SHP

---

## 1. Identité complète de l'image candidate

| Élément | Valeur |
|---|---|
| Tag | `ghcr.io/rhanka/geo-fetch:candidate-app-gdal37-fd6a95b` (short `fd6a95b` = `git rev-parse --short HEAD`) |
| Digest index (re-vérifié au registre) | `sha256:b6f81ef61ddc1e66c08a02c41f183a18dc466fb20e35d534aaf746f527d3ea98` |
| Référence immutable | `ghcr.io/rhanka/geo-fetch@sha256:b6f81ef61ddc1e66c08a02c41f183a18dc466fb20e35d534aaf746f527d3ea98` |
| Commit source | `fd6a95b90599403c99abfc88920501a8b43ff9c6` (branche `feat/gdal-sondage`) |
| Run CI | workflow `candidate-app-build`, run **52479696258**, job `candidate-app-gdal37` (id 162350936454), événement `push`, conclusion **success**, 2026-12-29T08:14:30Z → 08:19:22Z — https://github.com/rhanka/geo/actions/runs/52479696258 |
| Dockerfile | `Dockerfile.application` (non modifié à la clôture) |
| Base épinglée | `ghcr.io/osgeo/gdal:ubuntu-small-3.7.3` @ index `sha256:1601823dca86e78b7abe39049166649625760dcbda5fe27406dbace2929df458` |
| Artefact de scan CI | `trivy-candidate-app-gdal37-fd6a95b` (id 18126987857, 122 128 octets, expire 2027-01-05T08:14:30Z, run 52479696258) |

**Re-vérification du digest au registre (lecture seule)** : `docker buildx imagetools inspect
ghcr.io/rhanka/geo-fetch:candidate-app-gdal37-fd6a95b` exécuté le **2026-12-29T08:37:26Z** retourne
`Digest: sha256:b6f81ef61ddc1e66c08a02c41f183a18dc466fb20e35d534aaf746f527d3ea98`
(index OCI `application/vnd.oci.image.index.v1+json` ; manifeste linux/amd64
`sha256:ffacd4ef767ced52f9cdb90fdc314c44bc0b01550fe3c58b69d0331a71189232` + manifeste d'attestation).
Ce digest est **identique** (a) au digest rapporté par le build CI (step « Report immutable digest »,
`DIGEST=sha256:b6f81ef…`), (b) au `Digest:` du pull du rejeu (`pull-new.log`), et (c) à l'`ArtifactName`
du `trivy-report.json` archivé. La base épinglée a été re-vérifiée au build par le workflow (step
« Re-verification du digest de base epingle (index) », succès) et re-vérifiée en lecture seule le
2026-12-29T08:37Z : index réel = index attendu `sha256:1601823d…df458`.

**Labels candidate constatés** (`docker image inspect` sur la référence par digest) :
`org.opencontainers.image.title=geo-fetch-application-candidate-gdal-3.7.3` et
`org.opencontainers.image.version=candidate-app-gdal37`. Labels hérités de la base OSGeo également
présents : `description`, `licenses=MIT`, `ref.name=ubuntu`, `revision=v3.7.3RC1`,
`source`/`url=https://github.com/OSGeo/gdal`.

**USER non-root constaté** : `Config.User=1000` (inspect par digest ; le rejeu consigne
`OLD config User=1000` et `NEW config User=1000`). Smoke CI : `id` = `uid=1000 gid=0(root) groups=0(root)`,
aucun `uid=0(root)`. Entrypoint `["docker-entrypoint.sh"]`, Cmd `["node","packages/geo/dist/api/server.js"]`
— identiques côté témoin et côté candidate.

**Smoke CI dans l'image construite (tirée par digest, `--network none`)** :
- `ogrinfo --version` → `GDAL 3.7.3, released 2023/10/30` (exigence GDAL 3.7.3 vérifiée par le job) ;
- `node --version` → `v22.23.2` ;
- runner `packages/geo/dist/constraints/cptaq-runner.js` sans argument → exit 1 avec
  `Usage: cptaq-normalize-serve --raw-cas-key <raw/cptaq/cas/sha.bin> --capture-manifest-key <capture/_runs/constraints-run/manifest.jsonl> [--publish]`
  (démarrage prouvé, aucun accès S3, `--network none`).

**Témoin (côté « old » du rejeu)** : `ghcr.io/rhanka/geo-api@sha256:8e572cb5e16a04509738b71a2019d141958cd20ed2c704a7bb0bf3ff5e0bc827`,
`GDAL 3.6.2, released 2023/01/02` (pull par digest, `pull-old.log`).

## 2. Rejeu Phase A applicatif (archivé — non refait)

Procédure `deploy/constraints/README.md` sections A1–A7, script `phase-a-app-replay.sh`,
log `replay-app.log` (2026-12-29T08:20:14Z → 08:21:06Z), harnais de comparaison
`deploy/constraints/cptaq-dryserve-compare.ts` (parseurs de production).

- **Même brut que le rejeu précédent** (garde-fou A1) : `raw-cas-key=raw/cptaq/cas/e7798c5fc59acca9a87c92d094e2d95a287754808142bf1a2fbe23d2f26e4921.bin`,
  run `constraints-20260901T131718Z-0-542687d9-0d5d-4d82-ba23-85fb18e35108` ; A2 sample OK
  `sha256=e7798c5f…e4921`, `bytes=36549478` (lecture seule du CAS preprod, aucun write S3 ;
  credentials lus par la lib via un fichier d'environnement preprod existant, jamais imprimés).
- **A1–A7 : exit 0 des deux côtés** ; `diff-layers.txt` et `diff-layer.txt` vides (0 octet) ;
  versions consignées (`version.txt` des deux côtés) : old `GDAL 3.6.2, released 2023/01/02`,
  new `GDAL 3.7.3, released 2023/10/30`.
- **Verdict `compare-app.json`** : `"verdict": "identical"`, `"findings": []` ;
  **`compare-app.exit.txt` = `0`** ; stderr du compare : `verdict=identical findings=none`.
- **Comptes identiques des deux côtés** : `feature_count` **1446**, `agricole_count` **510** ;
  layers identiques (`zone_agricole_l` Line String, `zone_agricole_s` Polygon) ;
  `source_crs_wkt` identique (NAD83, EPSG:4269).
- **Refs identiques** : `constraint_refs_sha256` = `7ee9e6fbdbf320abe392ec3ef8f91fcf7e90c13dc2e61f409ae2dfea61d81a4a`
  (des deux côtés) ; `geojson_sha256` = `60e2d5341fb3bd88ae7e9a2983d6c52f99dd26460b15439d00c449faca55f05d` ;
  `canonical_geojson_sha256` = `b3e4102300e2f00df762e742e4055a9830c96141889d6cdafa0c4e28951610f4`.
  Les `out.geojson` sont byte-identiques (`cmp`, 56 663 612 octets de chaque côté) — non copiés dans
  les preuves (donnée privée).

## 3. Clarification A7 — lecture pure (archivée — non refaite)

- **Instrument** : `ogrinfo -ro -al -geom=YES /vsizip//in/archive.zip zone_agricole_s` — **lecture pure,
  aucun ogr2ogr** ; conteneurs `--network none --read-only --user 1000:1000`, archive montée `:ro`.
- **Lectures byte-identiques** : md5 `d89dba16087384995dfba122f5604118` **des deux côtés** (old et new),
  68 347 643 octets chacun ; `cmp` exit 0 (`PURE_TEXT_CMP_EXIT=0`) ; `lectures_byte_identiques: true`.
- **Comparaison structurée feature par feature** (`compare-lecture-pure.py`) : **1446 features comparées,
  1446 identiques, 0 en écart** ; comptes identiques des deux côtés : 1446 features, 2851 anneaux,
  1 959 939 sommets. Méthode : nombre d'anneaux, nombre de sommets par anneau, coordonnées en
  **séquence exacte** et **canonicalisées** (multiset trié des (x, y) par anneau ; une reversal/rotation
  d'anneau est classée à part, pas comptée comme écart de coordonnées).
- **Warning winding de 3.7.3** : le stderr new porte
  `Warning 1: /vsizip//in/archive.zip/zone_agricole_s.shp contains polygon(s) with rings with invalid winding order. Autocorrecting them, but that shapefile should be corrected using ogr2ogr for example.`
  ; stderr old vide. **Ce warning n'a produit aucun écart de lecture sur ce brut** (lectures
  byte-identiques + 0 feature en écart). L'analyse archivée du brut (`shp-brut-trigger.json`)
  identifie **17 features** déclenchant l'heuristique winding de 3.7.3 (FID 23, 68, 71, 120, 121,
  218, 281, 321, 335, 350, 357, 365, 369, 371, 375, 380, 1437) ; le calcul inverse
  (`trigger-features.txt`, réplique approximée annonçant 0) est **remplacé** par cette analyse.
- **Liste des écarts vide** : `ecarts-lecture-a7.json` → `features_en_ecart: 0`, `ecarts: []`.
- Note de format consignée des deux côtés : tentative `-ro -al -json` — 3.6.2 : `FAILURE: Unknown option
  name '-json'` (exit 1) ; 3.7.3 : exit 0, sortie JSON disponible. Documente la disponibilité de la
  sortie JSON selon la version, sans impact sur le verdict.

## 4. Scan trivy de l'image applicative (comptes depuis le JSON)

- Image scannée **par digest** : `ghcr.io/rhanka/geo-fetch@sha256:b6f81ef…d3ea98`. Scan **informatif**
  (exit-code 0, `continue-on-error` — ne conditionne jamais le job) ; sévérités **HIGH/CRITICAL**
  uniquement ; artefact CI cité en §1.
- **Source des comptes : `applicative/ci/trivy-report.json`** (ArtifactName = le digest candidate),
  parsé à la clôture — **pas** le brouillon `scan-trivy-atteignabilite.md`.
- **Comptes par sévérité (JSON)** : **HIGH = 35, CRITICAL = 2 → 37 lignes** au total.
- Par cible : `ubuntu 22.04` (os-pkgs) = **0** ; `Node.js` (node-pkg) = **36** (34 HIGH + 2 CRITICAL),
  toutes sous `usr/local/lib/node_modules/npm/node_modules/…` (arbre npm **embarqué** du tarball
  officiel Node 22.23.2) ; `Python` (python-pkg) = **1** (HIGH, GDAL 3.7.3, détectée via
  `usr/lib/python3/dist-packages/GDAL-3.7.3.egg-info/PKG-INFO`). **0 ligne dans `app/node_modules`**
  (arbre applicatif pruné prod).

## 5. Atteignabilité ligne par ligne

Traitement de référence : runner CPTAQ (`node packages/geo/dist/constraints/cptaq-runner.js`) qui lit des
**SHP téléchargés du CPTAQ via le driver ESRI Shapefile** dans des archives zip (`/vsizip/`) ; **pas de
netCDF ni de TIFF dans ce chemin** ; image runtime `USER 1000` non-root ; **npm n'est jamais invoqué**
par le runner. Colonnes paquet/CVE/sévérité/statut/corrigé extraites du JSON trivy ; motifs = analyse
consignée (brouillon `scan-trivy-atteignabilite.md`, finalisé ici).

| # | Paquet (version) | CVE | Sévérité | Statut | Corrigé en | Atteignable | Motif (une phrase) |
|---|---|---|---|---|---|---|---|
| 1 | brace-expansion (2.0.2) | CVE-2026-102276 | HIGH | fixed | 5.0.10, 3.0.7, 2.1.5, 1.1.19 | **NON** | DoS par exhaustion de pile sur motifs brace : chargé par le CLI npm (minimatch), jamais par le runner CPTAQ. |
| 2 | brace-expansion (2.0.2) | CVE-2026-102278 | HIGH | fixed | 5.0.11, 3.0.8, 2.1.6, 1.1.20 | **NON** | Récursion imbriquée de motifs brace : CLI npm seulement, hors chemin du runner. |
| 3 | brace-expansion (2.0.2) | CVE-2026-13149 | HIGH | fixed | 5.0.7, 1.1.16, 2.1.2 | **NON** | Complexité exponentielle de brace-expansion : CLI npm seulement. |
| 4 | brace-expansion (2.0.2) | CVE-2026-14257 | HIGH | fixed | 5.0.8, 3.0.3, 2.1.3, 1.1.17 | **NON** | Épuisement mémoire dans `expand()` : CLI npm seulement. |
| 5 | brace-expansion (2.0.2) | CVE-2026-69152 | HIGH | fixed | 1.1.18, 2.1.4, 3.0.6, 5.0.9 | **NON** | Tableaux intermédiaires non bornés : CLI npm seulement. |
| 6 | cross-spawn (7.0.6) | CVE-2026-137199 | CRITICAL | fixed | 7.1.0, 6.0.7 | **NON** | Injection de commande **Windows** (fichiers batch via cmd.exe) : image linux/amd64 et dépendance du CLI npm non chargée par le runner. |
| 7 | cross-spawn (7.0.6) | CVE-2026-137197 | HIGH | fixed | 7.1.1, 6.0.8 | **NON** | Échappement d'arguments Windows-only : linux/amd64 + dep npm CLI hors chemin. |
| 8 | cross-spawn (7.0.6) | CVE-2026-137198 | HIGH | fixed | 7.1.0, 6.0.7 | **NON** | Échappement backslash Windows-only : idem. |
| 9 | http-cache-semantics (4.2.0) | CVE-2026-93750 | HIGH | fixed | 4.3.0 | **NON** | Dep npm (make-fetch-happen) : le runner n'utilise pas ce cache HTTP (S3 via @aws-sdk/client-s3). |
| 10 | ip-address (10.1.0) | CVE-2026-69192 | HIGH | fixed | 10.3.1 | **NON** | Dep npm (agents proxy) non chargée par le runner ; pas de parsing d'IP utilisateur dans ce chemin. |
| 11 | pacote (19.0.2) | CVE-2026-9496 | HIGH | fixed | 21.5.1 | **NON** | Bibliothèque d'installation npm (`addGitSha`), invoquée seulement par `npm ci/install`, jamais par le runner. |
| 12 | pacote (20.0.1) | CVE-2026-9496 | HIGH | fixed | 21.5.1 | **NON** | Idem, second exemplaire (sous `@npmcli/metavuln-calculator`) : npm seulement. |
| 13 | picomatch (4.0.3) | CVE-2026-33671 | HIGH | fixed | 4.0.4, 3.0.2, 2.3.2 | **NON** | ReDoS extglob, dep npm de globbing : aucune entrée de globbing utilisateur dans le traitement. |
| 14 | promzard (2.0.0) | CVE-2026-127109 | HIGH | **affected** | — (aucun correctif) | **NON** | Injection JS via noms de propriétés de contexte npmrc : le runner ne lit aucune config npm et n'exécute pas promzard (seule ligne au statut « affected »). |
| 15 | sigstore (3.1.0) | CVE-2026-48815 | HIGH | fixed | 4.1.1 | **NON** | Vérification de signatures de paquets npm : le runner ne vérifie aucune signature, hors chemin. |
| 16 | tar (7.5.11) | CVE-2026-59873 | CRITICAL | fixed | 7.5.19 | **NON** | Gzip bomb node-tar : node-tar sert à npm (pack/install) ; le runner ne désarchive rien avec node-tar (l'archive CPTAQ est lue par GDAL `/vsizip/`) ; atteignable seulement si npm tournait dans le conteneur (hors traitement, USER 1000). |
| 17 | tar (7.5.11) | CVE-2026-140118 | HIGH | fixed | 8.0.0 | **NON** | node-tar (archive crafted) : utilisé par npm uniquement, pas de node-tar dans le chemin runner. |
| 18 | tar (7.5.11) | CVE-2026-140119 | HIGH | fixed | 8.0.0 | **NON** | Idem (archive crafted) : npm seulement. |
| 19 | tar (7.5.11) | CVE-2026-140229 | HIGH | fixed | 8.0.0 | **NON** | Allocation mémoire non bornée à la décompression : npm seulement. |
| 20 | tar (7.5.11) | CVE-2026-140230 | HIGH | fixed | 8.0.0 | **NON** | Chemins de symlinks profondément imbriqués : npm seulement. |
| 21 | tar (7.5.11) | CVE-2026-140231 | HIGH | fixed | 8.0.0 | **NON** | Idem (archive crafted) : npm seulement. |
| 22 | tar (7.5.11) | CVE-2026-140234 | HIGH | fixed | 8.0.0 | **NON** | Octet NUL dans les noms d'archive : npm seulement. |
| 23 | tar (7.5.11) | CVE-2026-140235 | HIGH | fixed | 8.0.0 | **NON** | Idem (archive crafted) : npm seulement. |
| 24 | tar (7.5.11) | CVE-2026-140236 | HIGH | fixed | 8.0.0 | **NON** | Idem (archive crafted) : npm seulement. |
| 25 | tar (7.5.11) | CVE-2026-140238 | HIGH | fixed | 8.0.0 | **NON** | Idem (archive crafted) : npm seulement. |
| 26 | tar (7.5.11) | CVE-2026-140239 | HIGH | fixed | 8.0.0 | **NON** | Lecture/écriture de fichier arbitraire via `linkpath` PAX : npm seulement. |
| 27 | tar (7.5.11) | CVE-2026-140240 | HIGH | fixed | 8.0.2 | **NON** | Chemins d'archive crafted : npm seulement. |
| 28 | tar (7.5.11) | CVE-2026-140242 | HIGH | fixed | 7.5.24 | **NON** | Taille PAX non finie : npm seulement. |
| 29 | tar (7.5.11) | CVE-2026-140244 | HIGH | fixed | 8.0.0 | **NON** | Résolution impropre de symlinks (divulgation) : npm seulement. |
| 30 | tar (7.5.11) | CVE-2026-140245 | HIGH | fixed | 8.0.0 | **NON** | Idem (archive crafted) : npm seulement. |
| 31 | tar (7.5.11) | CVE-2026-140246 | HIGH | fixed | 8.0.0 | **NON** | Idem (archive crafted) : npm seulement. |
| 32 | tar (7.5.11) | CVE-2026-140247 | HIGH | fixed | 8.0.0 | **NON** | Idem (archive crafted) : npm seulement. |
| 33 | tar (7.5.11) | CVE-2026-140249 | HIGH | fixed | 8.0.0 | **NON** | Idem (archive crafted) : npm seulement. |
| 34 | tar (7.5.11) | CVE-2026-140250 | HIGH | fixed | 8.0.0 | **NON** | Accès fichier non autorisé via symlinks chaînés : npm seulement. |
| 35 | tar (7.5.11) | CVE-2026-59874 | HIGH | fixed | 7.5.18 | **NON** | En-tête tar malformé : npm seulement. |
| 36 | tar (7.5.11) | CVE-2026-73566 | HIGH | fixed | 7.5.21 | **NON** | DoS long-path : npm seulement. |
| 37 | GDAL (3.7.3) | CVE-2026-49014 | HIGH | fixed | 3.13.1 | **NON** | `scanForGeometryContainers` (`frmts/netcdf/netcdfsg.cpp`) ne s'exécute que via le **driver netCDF** ; aucun paquet `libnetcdf` n'apparaît dans l'inventaire trivy ni dans les installations de la base — le driver netCDF est donc très probablement absent de l'image (à confirmer par `ogrinfo --formats`, non exécuté ici). Le runner n'impose pas de driver (`-if` absent) : GDAL choisit selon le contenu, donc « on ne lit que des SHP » décrit l'entrée attendue, pas une barrière. L'utilisateur non-root limite l'impact sans rendre la faille inatteignable. |

Chemins (PkgPath trivy) : les 36 lignes node-pkg sont sous `usr/local/lib/node_modules/npm/node_modules/` ;
la ligne python-pkg sous `usr/lib/python3/dist-packages/GDAL-3.7.3.egg-info/PKG-INFO` (la CVE vise le code
C++ de libgdal, driver netCDF, détectée via les métadonnées Python).

### CVE GDAL/netCDF CVE-2026-49014 — corrigée en 3.13.1, driver netCDF hors chemin de lecture SHP

- Description trivy (JSON) : « In GDAL 3.1.0 through 3.13.0, scanForGeometryContainers in the netCDF
  driver allows code execution via a stack-based buffer overflow. It reads a geometry attribute into a
  fixed-size stack buffer without validating the attribute length. The attacker embeds the exploit as an
  oversized geometry attribute in a crafted NetCDF file … in frmts/netcdf/netcdfsg.cpp » ; corrigée en
  **3.13.1** seulement.
- **Driver netCDF très probablement absent** : la fonction vulnérable ne s'exécute que lorsque le
  driver netCDF ouvre un fichier `.nc` ; aucun paquet `libnetcdf` n'apparaît dans l'inventaire trivy
  ni dans les installations de la base OSGeo, donc ce driver est très probablement absent de l'image
  (à confirmer par `ogrinfo --formats`, non exécuté ici). Le runner appelle `ogrinfo`/`ogr2ogr`
  sans restreindre le driver (pas de `-if`) : GDAL choisit selon le contenu de l'archive ; « on ne
  lit que des SHP » décrit l'entrée attendue (driver ESRI via `/vsizip/`), pas une barrière. La
  conclusion « non atteignable dans ce traitement » tient par l'absence probable du driver, pas
  par construction ; `USER 1000` limite l'impact sans rendre la faille inatteignable.
- **Pas de montée de version évidente** : corrigée seulement en 3.13.1, et la lignée 3.13 est celle qui a
  échoué en Phase A historiquement (3.13.4, NO-GO consigné dans `deploy/constraints/README.md`). La
  mitigation est donc **structurelle** (driver jamais invoqué), pas une montée de version.
- Réserve : si une capture future livrait un `.nc` et que le pipeline l'ouvrait avec GDAL, la CVE
  deviendrait atteignable — hors périmètre de ce traitement.

### Conclusion bornée (décision swarm du 29/12 consignée)

**Acceptable pour l'essai en préproduction, pas pour la production.** Motifs : (1) **0 CVE ubuntu
HIGH/CRITICAL** après `dist-upgrade` du stage runtime (le scan est filtré HIGH/CRITICAL ; les
sévérités MEDIUM et LOW sont `unknown`) ; (2) les 36 CVE Node sont dans l'arbre npm embarqué du
tarball officiel Node 22.23.2 — l'analyse archivée le dit présent à l'identique dans l'image témoin,
mais **aucune sortie d'exécution du témoin n'a été retrouvée dans les fichiers consultés par la
relecture : identité `unverified`**, donc « non introduites par la candidate » reste à prouver de ce
côté ; elles sont non atteignables par le runner (npm jamais invoqué ; plusieurs CVE Windows-only ;
USER 1000 non-root) ; (3) la CVE GDAL/netCDF n'est pas atteignable sur des SHP faute de driver
netCDF dans l'image (voir ci-dessus, `unverified` par `ogrinfo --formats` non exécuté). Pour la production il faudrait au minimum traiter l'arbre npm embarqué (image
Node sans npm, ou npm à jour) et une décision owner explicite sur la CVE GDAL — d'où « pas pour la
production » en l'état.

## 6. Limites

- **Un seul brut** : tout le rejeu porte sur une seule capture CPTAQ (`raw/cptaq/cas/e7798c5f…e4921.bin`,
  run `constraints-20260901T131718Z`) ; la généralisation à d'autres bruts n'est pas prouvée.
- **Preuves locales sauf le dossier en branche** : l'essentiel des preuves reste dans
  `.evidence-phase-a/phase-a-candidate/applicative/` (hors git, poste local) ; seul le dossier
  `preuves-candidate/` (fiche + JSON de verdict + `version.txt` + résumé écarts A7 + résumé scan) est
  commité sur `feat/gdal-sondage`. Les gros fichiers (`archive.zip`, `out.geojson`, `read-pure.txt`,
  `skip-*.txt`, `trigger-*.json`) ne sont pas commités (données privées / volumineux) ; `archive.zip`
  est re-téléchargeable, son sha256 est consigné au A2.
- **Même digest en A et en B** : la Phase B doit employer exactement le digest
  `sha256:b6f81ef6…d3ea98` avec le même brut (`e7798c5f…e4921`) que cette Phase A. Ni le tag ni une
  reconstruction ne suffisent — le `dist-upgrade` du build n'est pas épinglé, une reconstruction du
  même commit peut donner un autre digest, et tout autre digest impose de refaire la Phase A.
  Le `dryserve.yaml` archivé du rejeu épingle encore le témoin des deux côtés : il ne prépare pas
  une Phase B de la candidate (à adapter : candidate dans `nouvelle` + test du Job).
- **Preuves hors poste et critères GO non encore committés** (relecture, avant Phase B) : les lectures
  pures, GeoJSON, logs et scripts A7 restent locaux et l'artefact trivy expire le 2027-01-05, alors
  que le GO exige des preuves hors poste ; l'exigence « même digest et même brut en A et B » n'existe
  que dans des modifications non commitées du worktree `phase-a-fix` (le commit de base `e7412c92c`
  n'est sur aucune branche distante connue localement). Le rejeu compare a tourné sous Node 22.22.1 :
  l'exigence « tests du harnais sous Node ≥ 26 avant un GO » n'est pas satisfaite par ce rejeu.
- **Phase B soumise à l'accord owner** : rien n'est déployé ; le GO/NO-GO Phase B reste une décision owner.
- **Image applicative candidate, pas production** : tag `candidate-app-gdal37-fd6a95b` uniquement,
  jamais d'étiquette de production ; le workflow `candidate-app-build` ne déploie rien en préproduction
  ni en production ; l'image ne sert qu'au rejeu Phase A sur poste.
- **Effet du push des preuves (vérifié dans les workflows)** : `candidate-app-build.yml` ne se déclenche
  que si `Dockerfile.application` ou `.github/workflows/candidate-app-build.yml` changent (filtre
  `paths`) → **le push de `preuves-candidate/` ne le redéclenche pas**. `gdal-sondage.yml` se déclenche
  sur tout push de `feat/gdal-sondage` **sans filtre de paths** → il **sera** redéclenché par ce push
  (sondage sur images publiques osgeo avec SHP synthétique, aucun build/poussé d'image, aucune donnée
  privée) — accepté et consigné. `candidate-build.yml` est lui aussi filtré par paths
  (`Dockerfile.candidate` + lui-même) → non redéclenché.

## 7. Provenance des chiffres (traçabilité)

- Comptes du scan : parsés depuis `applicative/ci/trivy-report.json` (ArtifactName = digest candidate),
  pas depuis le brouillon.
- Digest : re-vérifié au registre le 2026-12-29T08:37:26Z (`docker buildx imagetools inspect`, lecture
  seule) = digest de build CI = `Digest:` du pull du rejeu = ArtifactName du JSON trivy.
- Rejeu Phase A et clarification A7 : archives `applicative/` (`compare-app.json`,
  `compare-app.exit.txt`, `ecarts-lecture-a7.json`, `replay-app.log`, `version.txt` des deux côtés,
  `pull-*.log`) — **aucune mesure refaite à la clôture**.
- Run CI : `gh run view 52479696258` + log du job 162350936454 (tag, digest, smoke, scans).

## 8. Livrables

- Présente fiche : `.evidence-phase-a/phase-a-candidate/FICHE-APPLICATIVE.md` (locale, hors git).
- Dossier de preuves commité : `preuves-candidate/` sur la branche `feat/gdal-sondage`
  (worktree `.h2a/worktrees/gdal-sondage`), commit « docs: candidate application evidence » — contenu et
  exclusions consignés dans `preuves-candidate/LISEZ-MOI.md`.
