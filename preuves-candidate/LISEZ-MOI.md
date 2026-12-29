# preuves-candidate/ — dossier de preuves de l'image applicative candidate GDAL 3.7.3

Clôture bornée du lot « image applicative candidate » (2026-12-29, UTC). **Aucune mesure refaite** :
build CI, rejeu Phase A applicatif et lecture pure A7 sont déjà faits et archivés localement dans
`.evidence-phase-a/phase-a-candidate/applicative/` (hors git). Ce dossier ne contient que des
livrables documentaires et des métadonnées de verdict. Fiche complète : `FICHE-APPLICATIVE.md`.

Image : `ghcr.io/rhanka/geo-fetch:candidate-app-gdal37-fd6a95b`
= `ghcr.io/rhanka/geo-fetch@sha256:b6f81ef61ddc1e66c08a02c41f183a18dc466fb20e35d534aaf746f527d3ea98`
(commit `fd6a95b90599403c99abfc88920501a8b43ff9c6`, run CI `candidate-app-build` 52479696258).

## Contenu et provenance

| Fichier | Provenance (archive locale) | sha256 |
|---|---|---|
| `FICHE-APPLICATIVE.md` | `.evidence-phase-a/phase-a-candidate/FICHE-APPLICATIVE.md` | `34b213c0f742530b333d072cc94d4dddff1fef108b225014d451284380246abf` |
| `compare-app.json` | `applicative/compare-app.json` (verdict du rejeu Phase A) | `a464b17c1a8d0cfd8525c76f23a657136a9b7a9fd2d2dca4fc44b700d3a9bca1` |
| `compare-app.exit.txt` | `applicative/compare-app.exit.txt` (exit du compare = `0`) | `9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa` |
| `ecarts-lecture-a7.json` | `applicative/ecarts-lecture-a7.json` (copié **tel quel** — métadonnées uniquement) | `bf807ac3a271a51c41f35321fc306d0739fa6757d2501fd495e64a34e839fbe3` |
| `version-temoin.txt` | `applicative/old/version.txt` (`GDAL 3.6.2, released 2023/01/02`) | `d9f77284dd9aa8ecef580bb4b018b1cf577dbe52a20acf1735aec4cc4ae6a085` |
| `version-candidate.txt` | `applicative/new/version.txt` (`GDAL 3.7.3, released 2023/10/30`) | `61868827de42c8a2370be74cddab095ddbb2f53d24e4cbec35ce5ae466ee8a3e` |
| `scan-trivy-resume.json` | dérivé de `applicative/ci/trivy-report.json` (comptes par sévérité + 37 lignes CVE ; sha256 du JSON source consigné dans le fichier) | `714a94aaa2e0a9d6f511f4d88d95f58fc8e37e92bed72cdadc91875962c08d11` |

`compare-app.json` ne contient **aucun GeoJSON** : uniquement des métadonnées et des empreintes
(`geojson_sha256`, `canonical_geojson_sha256`, `constraint_refs_sha256`, comptes, WKT du CRS).

## Exclusions consignées (choix de clôture)

- **Aucune donnée privée** : pas d'`archive.zip` (36 549 478 octets, brut CPTAQ re-téléchargeable,
  sha256 `e7798c5f…e4921` consigné au A2), pas d'`out.geojson` (56 663 612 octets de chaque côté),
  pas de `read-pure.txt` (68 347 643 octets de chaque côté, dump complet des features), pas de
  `skip-*.txt` / `trigger-*.json` / `shp-brut-trigger.json` (gros fichiers de la lane).
- **Rapport trivy brut complet non commité** (choix consigné) : `trivy-report.json` (1 179 091 octets)
  et `trivy-report.txt` (333 800 octets) sont volumineux ; ils sont remplacés ici par
  `scan-trivy-resume.json` (comptes + lignes CVE). Originaux conservés dans
  `.evidence-phase-a/phase-a-candidate/applicative/ci/` et dans l'artifact CI
  `trivy-candidate-app-gdal37-fd6a95b` (id 18126987857, run 52479696258, expire 2027-01-05T08:14:30Z).
- **Aucun secret** : les credentials S3 n'apparaissent nulle part (lus par la lib via un fichier
  d'environnement preprod local, jamais imprimés) ; pas de clé, token ou mot de passe dans ce dossier.
- Scripts de la lane (`phase-a-app-replay.sh`, `compare-lecture-pure.py`, `analyse-trigger-winding.py`,
  `parse-shp-brut.py`) et logs (`replay-app.log`, `pull-*.log`) : conservés localement dans
  `.evidence-phase-a/phase-a-candidate/applicative/`, non commités (hors liste des livrables).

## Effet du push (vérifié dans les workflows)

- `candidate-app-build.yml` : filtré par `paths` (`Dockerfile.application`,
  `.github/workflows/candidate-app-build.yml`) → **non redéclenché** par ce push de docs.
- `gdal-sondage.yml` : push sur `feat/gdal-sondage` **sans filtre de paths** → redéclenché par ce push
  (sondage sur images publiques osgeo avec SHP synthétique ; aucun build/poussé d'image, aucune donnée
  privée) — accepté et consigné.
- `candidate-build.yml` : filtré par `paths` (`Dockerfile.candidate` + lui-même) → non redéclenché.

## Section v2 — image applicative finale (reconstruction unique, 29/12/2026)

Image : `ghcr.io/rhanka/geo-fetch:candidate-app-gdal37-b187d97`
= `ghcr.io/rhanka/geo-fetch@sha256:42b743d970998a5620bd0ce24711c015efda1a5e774bff8af3ddc828344ea352`
(commit `b187d9752`, run CI `candidate-app-build` 52486023675 ; Node 26.15.1, runtime sans npm,
apt sur snapshot Ubuntu). Fiche complète : `FICHE-FINALE.md` (locale :
`.evidence-phase-a/phase-a-candidate/FICHE-FINALE.md`). Le lot harnais est sur la branche distante
`feat/phase-a-fix-record` (commit `c4425bb01`).

| Fichier | Provenance (archive locale `finale/`) | sha256 |
|---|---|---|
| `FICHE-FINALE.md` | `.evidence-phase-a/phase-a-candidate/FICHE-FINALE.md` | `cb14ceb410f32eba83d2f485ff2f92446b44391ace15092f4838fa70e86ad2f7` |
| `compare-finale.json` | `finale/compare.json` (verdict `identical`, findings 0) | `a464b17c1a8d0cfd8525c76f23a657136a9b7a9fd2d2dca4fc44b700d3a9bca1` |
| `compare-finale.exit.txt` | `finale/compare.exit.txt` (= `0`) | `9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa` |
| `ecarts-lecture-a7-finale.json` | `finale/ecarts-lecture-a7.json` (lecture pure : 0 écart sur 1446) | `bf807ac3a271a51c41f35321fc306d0739fa6757d2501fd495e64a34e839fbe3` |
| `version-temoin-finale.txt` | `finale/old/version.txt` (`GDAL 3.6.2, released 2023/01/02`) | `d9f77284dd9aa8ecef580bb4b018b1cf577dbe52a20acf1735aec4cc4ae6a085` |
| `version-candidate-finale.txt` | `finale/new/version.txt` (`GDAL 3.7.3, released 2023/10/30`) | `61868827de42c8a2370be74cddab095ddbb2f53d24e4cbec35ce5ae466ee8a3e` |
| `scan-trivy-resume-finale.json` | dérivé du JSON trivy de l'image finale (HIGH = 1, CRITICAL = 0) | `f4a8fc66776e7b0d6ae732efeef9883d521d2b767ec0235db423edcbdada8707` |
| `dpkg-query-finale.txt` | liste des versions de paquets installés (paquets figés v2) | `e7f6064c1b97d9e55c136457bc1776331070a672b4a700b74a3c5ccdb90295c8` |

Mêmes exclusions qu'en v1 (aucune donnée privée, aucun `out.geojson`, aucun rapport trivy brut).
Effet du push : `candidate-app-build` filtré par paths → non redéclenché ; `gdal-sondage` sans
filtre → redéclenché (accepté et consigné comme en v1).

**Correction swarm (29/12)** : la sonde k8s de l'étape 6b était **interdite** (« pas de pod sonde
dans geo-preprod, même éphémère », message swarm 03:49 locales) et a été tentée quand même à
04:02 locales par la lane de reconstruction, non prévenue par le conducteur ; refus du serveur
(`Unauthorized`) avant toute création, rien n'a été créé. Aucune autre commande vers le cluster,
ni recherche d'un autre accès, avant le oui de l'owner ; l'accès refusé est à voir avec k8s, sans
contournement. La fiche (`FICHE-FINALE.md`, §7b) porte la correction complète.
