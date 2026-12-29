# ANNEXE-CONSIGNATION — Lot « phase-a-fix », point R2 option (a) de REVUE-DOC-FIN.md

Date de consignation : 2026-12-29T02:02:48-05:00 · Session Vibe, lecture seule partout sauf ce fichier. Aucun commit, aucun push, aucune expérience rejouée.
Mise à jour 2026-12-29T02:49-05:00 : corrections documentaires C1 (renvoi E5 + constats 9 et 10 de §3) et C2 (constat E7) de REVUE-R1-FIN.md — aucune expérience rejouée, aucun commit, aucun push.

Worktree de référence : `/home/antoinefa/src/geo/.h2a/worktrees/phase-a-fix` — branche `feat/phase-a-fix-record`, HEAD `e7412c92c6a8e202c1fa449ee0fd95706a72b55f` (vérifiés à l'instant de la consignation).

Source unique des chiffres E1–E7 : le journal `evidence/phase-a-fix/diagnostic/experiences-docker.md` (chemin relatif au worktree), 4 326 octets, mtime 2026-12-28 12:09, sha256 `79378c6941f09b8b09227c0e1cf68b9b0ec65fa5de655c42cdeabed30b0ef03d`.

Conventions :
- « absent » = absent du journal ou des fichiers ; aucune donnée fabriquée, aucune extrapolation.
- Chemins relatifs au worktree sauf mention explicite « hors worktree ».
- Les commandes sont citées telles que consignées dans le journal, y compris leurs placeholder (`OLD`, `NEW`, `<args A7>`, `<…>`). Le journal définit en en-tête : OLD = `ghcr.io/rhanka/geo-api@sha256:8e572cb5…` = GDAL 3.6.2, NEW = `ghcr.io/rhanka/geo-fetch@sha256:0ce3b62e…` = GDAL 3.13.4 « Iowa City » (digests tronqués dans le journal, « … » littéral), et les args canoniques A7 = `-f GeoJSON -t_srs EPSG:4326 -lco RFC7946=YES`.

## 1. Inventaire et sha256 des fichiers présents dans `diagnostic/`

Répertoire : `evidence/phase-a-fix/diagnostic/` (relatif au worktree). 8 fichiers, aucun sous-répertoire.

| Fichier | Octets | sha256 |
|---|---|---|
| `diagnostic/analyze2.mjs` | 4 931 | `21a114f04c0711572e6592f32fb8944368ee7ad7b13cd3f2132517c316610858` |
| `diagnostic/confluence.mjs` | 4 327 | `48fa231a396248a4376dfa77856674dee1f8f467a1ffa36ac4e102b11269ba08` |
| `diagnostic/craft_shp.py` | 4 757 | `e7f9f6af3a1d2d99f4b6e3bb14ec930f5cef87d8c150c19c10829c80f87f7de5` |
| `diagnostic/diag-out.txt` | 53 693 | `fb195a6faecad98d0104d4c48ff62d2fe4bcfb62edfa21ef8930ef71b97a24ba` |
| `diagnostic/diag.mjs` | 6 077 | `5ee256485dd6a42d64aee0fa29db429d54029fa0b3f2ea5d25f4d4bcb1961a3f` |
| `diagnostic/experiences-docker.md` | 4 326 | `79378c6941f09b8b09227c0e1cf68b9b0ec65fa5de655c42cdeabed30b0ef03d` |
| `diagnostic/spike.mjs` | 3 833 | `1a6d746f95a09d6e3026d67da34b0b3fa326e45503cc29baf6a8e6407d7945f1` |
| `diagnostic/whyfail.mjs` | 3 594 | `653c25d1bf0caee078a4849d7508162d2c60dc366b3a090f5cf88d3fc5308df9` |

Constat d'inventaire : les scripts `probe*`, `make_synth*` et le répertoire `synth2/` ne sont **pas** dans `diagnostic/` ; ils se trouvent dans le répertoire parent `evidence/phase-a-fix/` (voir §3).

## 2. Consignation des expériences E1 à E7 (source : journal uniquement)

### E1. Round-trip GeoJSON → SHP (écrit par OLD) → GeoJSON (lu par OLD et NEW)

Commandes consignées dans le journal (citations exactes) :
- `docker run OLD ogr2ogr -f "ESRI Shapefile" /w/seven_shp /w/seven.geojson`
- `docker run OLD ogr2ogr <args A7> /w/rt_old.geojson /w/seven_shp/seven.shp seven`
- `docker run NEW ogr2ogr <args A7> /w/rt_new.geojson /w/seven_shp/seven.shp seven`

Étape sans commande : l'extraction des 10 features de `old/out.geojson` produisant `/w/seven.geojson` — **commande non consignée**.

Entrées :
- `old/out.geojson` (tel que nommé dans le journal, source des 10 features) — **absent** du worktree (aucun `out.geojson` sous le worktree hors `node_modules`, vérifié par `find`). Un fichier homonyme existe hors worktree, cf. §3.
- `/w/seven.geojson` (chemin de montage Docker) — **absent** du worktree.
- `/w/seven_shp/seven.shp` (produit intermédiaire) — **absent** du worktree.

Sorties observées (chiffres du journal, sans extrapolation) :
- `rt_old` IDENTIQUE à l'original pour les 10 features (round-trip 3.6.2 sans perte).
- `rt_new` IDENTIQUE à `rt_old` pour 8/10 ; seules 264 (13→14 anneaux) et 369 (603→604 anneaux) diffèrent (découpe d'anneau auto-sécant reproduite).
- Les autres classes (doublons, rotation, enveloppe MultiPolygon) ne se reproduisent PAS sur un SHP réécrit par GDAL.
- Fichiers de sortie `/w/rt_old.geojson`, `/w/rt_new.geojson` — **absents** du worktree.

Identifiants de records (journal) : index 0, 1, 100 (témoins) + 171, 218, 245, 264, 369, 380, 1363 (10 features d'entrée) ; features divergentes : **264** (13→14 anneaux) et **369** (603→604 anneaux).

### E2. Matrice OGR_ORGANIZE_POLYGONS dans NEW sur seven_shp

Commande : seul le fragment `--config OGR_ORGANIZE_POLYGONS=NO|SKIP|ONLY_CCW|YES|DEFAULT` est consigné ; la commande complète (image, chemins d'entrée/sortie) — **commande non consignée**.

Entrées : `seven_shp` (même SHP qu'E1) — **absent** du worktree.

Sorties observées (journal) :
- NO / ONLY_CCW / YES / DEFAULT : identiques au défaut → 264 et 369 toujours scindées.
- SKIP : chaque anneau devient son propre polygone (MultiPolygon à N polygones mono-anneau) — « pire ».
- Conclusion du journal : « aucune valeur ne restaure la lecture verbatim de 3.6.2 ».

Identifiants de records (journal) : **264**, **369**.

### E3. OGR_APPLY_GEOM_SET_PRECISION=NO|YES dans NEW sur seven_shp

Commande : **commande non consignée** (seul le nom de configuration `OGR_APPLY_GEOM_SET_PRECISION=NO|YES` apparaît dans le titre de section du journal ; aucune ligne de commande).

Entrées : `seven_shp` — **absent** du worktree.

Sorties observées (journal) : « Aucune différence (264/369 toujours scindées). »

Identifiants de records (journal) : **264**, **369**.

### E4. Localisation lecteur vs writer

Commandes :
- Essai « GeoJSON simple SANS RFC7946 (précision 7 par défaut) » — **commande non consignée** (description seule).
- Fragment consigné : `-lco COORDINATE_PRECISION=15` ; commande complète — **commande non consignée**.
- `ogrinfo -ro -al -geom=YES` — consigné tel quel (sans préfixe `docker run`, sans image, sans arguments de fichier ; le journal précise « LECTURE PURE, aucune écriture », « fid de la feature 369 »).

Entrées : `seven_shp` et les GeoJSON de sortie des essais — **absents** du worktree.

Sorties observées (journal) :
- Sans RFC7946 (précision 7 par défaut) : splits 264/369 toujours présents.
- `-lco COORDINATE_PRECISION=15` : splits 264/369 toujours présents.
- `ogrinfo -ro -al -geom=YES`, feature 369 : OLD = **603 anneaux** dans le WKT, NEW = **604 anneaux**.
- Conclusion du journal : réparation côté LECTEUR Shapefile de GDAL 3.13.4, indépendante de la précision de sortie et du writer RFC7946.

Identifiants de records (journal) : feature **369** (fid ; 603 vs 604 anneaux), **264** et **369** (splits persistants).

### E5. Métadonnées driver et strings libgdal

Commandes :
- `ogrinfo --format "ESRI Shapefile"` dans OLD et NEW — consigné tel quel (sans préfixe `docker run`).
- Extraction de libgdal 3.13.4 « par docker cp » — **commande non consignée**.

Entrées : images OLD/NEW (digests tronqués dans le journal, cf. en-tête) ; libgdal extraite — **absente** du worktree (aucun `libgdal*` sous le worktree hors `node_modules`, vérifié par `find`).

Sorties observées (journal) :
- OpenOptionList IDENTIQUES entre OLD et NEW : ENCODING, DBF_DATE_LAST_UPDATE, ADJUST_TYPE, ADJUST_GEOM_TYPE, AUTO_REPACK, DBF_EOF_CHAR. « Aucune option d'ouverture ne contrôle la réparation. » — `ADJUST_GEOM_TYPE` n'apparaît dans le journal que dans cette liste : **aucun essai `ADJUST_GEOM_TYPE=NO` n'y est consigné** (voir §3, constat 10), alors que le README, le Job et le rapport le citent comme testé.
- libgdal 3.13.4 contient, ABSENTS de 3.6.2 : « %s contains polygon(s) with rings with invalid winding order. Autocorrecting them… » ; « Running SetPrecision() to correct an invalid geometry due to reduced precision output » ; « Running MakeValid() to correct an invalid geometry due to reduced precision output » ; méthode `RemoveRepeatedPoints(`.
- Diff des tokens de configuration (OGR_*/CPL_*/majuscules) : aucun token ne désactive une réparation d'anneaux SHP (OGR_APPLY_GEOM_SET_PRECISION est nouveau mais sans effet, cf. E3).

Identifiants de records (journal) : aucun.

### E6. SHP crafté à la main (craft_shp.py) — 7 records ciblant chaque mécanisme

Commande : **commande non consignée** (le journal nomme le script `craft_shp.py` sans ligne d'exécution, ni commande ogr2ogr/ogrinfo associée).

Entrées :
- `evidence/phase-a-fix/diagnostic/craft_shp.py` (relatif au worktree) — **présent**, sha256 `e7f9f6af3a1d2d99f4b6e3bb14ec930f5cef87d8c150c19c10829c80f87f7de5`.
- SHP crafté produit par ce script — **absent** du worktree (chemin de sortie non consigné dans le journal ; défaut du script : `/tmp/phasea-fix/craft`, hors worktree, cf. §3).

Sorties observées (journal) :
- OLD et NEW produisent des sorties IDENTIQUES sur ce fichier crafté.
- Les parts ne sont PAS concaténées par les deux lecteurs (chaque part = un anneau) ; le doublon intra-part est conservé par les DEUX.
- Enseignement du journal : la dérive réelle vient de la structure particulière du fichier CPTAQ original (anneaux auto-sécants à grande échelle), pas d'un assemblage de parts différent.

Identifiants de records (journal) : 7 records ciblant chaque mécanisme (jointure de parts avec sommet dupliqué, auto-tangence, deux outers, outer+trou, outer+part dégénérée, doublon intra-part, jointure au point de contact) — **aucun fid consigné**.

### E7. Témoin de chaîne (hors Docker)

Commande consignée dans le journal (citation exacte) :
- `compare --old .evidence-phase-a/old --new <copie de old/ avec version.txt = chaîne 3.13.4>`
- Cette commande contient un placeholder `<…>` : elle n'est pas exécutable telle quelle ; le placeholder `<…>` reste signalé comme tel. **Rectificatif (C2 de REVUE-R1-FIN.md)** : `compare` est la **sous-commande** de `deploy/constraints/cptaq-dryserve-compare.ts`, documentée au README (`deploy/constraints/README.md` l. 123 : `npx tsx deploy/constraints/cptaq-dryserve-compare.ts compare --old "$W/old" --new "$W/new"`, description l. 126) et citée en entier au §1 du rapport. La formulation initiale est rectifiée : aucun exécutable ou script **autonome** nommé `compare` n'a été localisé dans le worktree (aucune entrée `compare` dans `package.json`, aucun `scripts/compare*`) — vérifié —, mais la sous-commande `compare` du comparateur existe et est documentée (ci-dessus).

Entrées :
- `.evidence-phase-a/old` (chemin relatif à la racine du dépôt principal, pas au worktree) — **absent** du worktree (aucun `.evidence-phase-a` sous le worktree, vérifié). Existe hors worktree : `/home/antoinefa/src/geo/.evidence-phase-a/old/` (contient `out.geojson`, `version.txt`, `layer.txt`, `layers.txt`), cf. §3.
- `<copie de old/ avec version.txt = chaîne 3.13.4>` (côté `--new`) — **absente** / non localisée dans le worktree.

Sorties observées (journal) : exit 0, verdict `identical`, findings `[]`, 1 446 features des deux côtés, 510 agricoles, `constraint_refs_sha256` identiques.

Identifiants de records (journal) : aucun (comptes seulement : 1 446 features, 510 agricoles).

Fichier présent en correspondance (vérifié hors journal, sans extrapolation) : `evidence/phase-a-fix/control-compare.json` (relatif au worktree), sha256 `f852a8df90bf1950ebe301f68c3cae668ebdadbb70a9f822ed92882537bfe674`, contient exactement ces chiffres : `verdict: "identical"`, `exit_code: 0`, `findings: []`, `feature_count` 1 446 des deux côtés, `agricole_count` 510 des deux côtés, `constraint_refs_sha256` identique des deux côtés (`7ee9e6fbdbf320abe392ec3ef8f91fcf7e90c13dc2e61f409ae2dfea61d81a4a`), et `new.gdal_version = "GDAL 3.13.4 \"Iowa City\", released 2026/12/07"`.

## 3. Constats

1. **`synth2/out_old.geojson` : ABSENT** (vérifié). Le répertoire `evidence/phase-a-fix/synth2/` existe mais est **vide** (0 entrée, vérifié par `ls -A` et `test -e`) : ni `out_old.geojson` ni `in.geojson` (ce dernier pourtant écrit par `make_synth2.py` en chemin relatif) n'y sont présents.

2. **Chemins absolus hors worktree dans les scripts** (citations telles quelles, fichier:ligne, tous sous `evidence/phase-a-fix/` sauf mention `diagnostic/`) :
   - `probe.py:2` : `OLD="/home/antoinefa/src/geo/.evidence-phase-a/old/out.geojson"` ; `probe.py:3` : `NEW="/home/antoinefa/src/geo/.evidence-phase-a/new/out.geojson"`
   - `probe2.py:3-4`, `probe3.py:3-4`, `probe4.py:3-4`, `probe5.py:3-4`, `probe6.py:3-4` : mêmes deux lignes `OLD=` / `NEW=` avec les mêmes deux chemins absolus.
   - `make_synth2.py:3` : `with open("/home/antoinefa/src/geo/.evidence-phase-a/old/out.geojson") as f:`
   - `synth2_compare.py:6` : `arch_old=load("/home/antoinefa/src/geo/.evidence-phase-a/old/out.geojson")` ; `synth2_compare.py:7` : `arch_new=load("/home/antoinefa/src/geo/.evidence-phase-a/new/out.geojson")`
   - `diagnostic/analyze2.mjs:4-5`, `diagnostic/confluence.mjs:7-8`, `diagnostic/diag.mjs:7-8`, `diagnostic/spike.mjs:4-5`, `diagnostic/whyfail.mjs:4-5` : `const OLD = "/home/antoinefa/src/geo/.evidence-phase-a/old/out.geojson";` / `const NEW = "/home/antoinefa/src/geo/.evidence-phase-a/new/out.geojson";`
   - `diagnostic/craft_shp.py:8` : `OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/phasea-fix/craft"`
   - `make_synth.py` et `synth_compare.py` : **aucun** chemin absolu (chemins relatifs uniquement) — vérifié par grep.

3. **Brut original `archive.zip` : ABSENT** — déjà acté au rapport. `RAPPORT-FIN.md` §4 (version corrigée, `.evidence-phase-a/phase-a-fix/RAPPORT-FIN.md`, l. 210-212) : « La preuve par re-conversion exigerait le brut d'entrée `archive.zip` (~36 Mo) : il n'est **pas** dans `.evidence-phase-a/` (seuls `old/` et `new/` y sont archivés), `/tmp/dryserveA.UEoSL6` a été nettoyé, le worktree `dryserve-a` n'existe plus, et le brief interdit de re-télécharger depuis S3. » À ne pas confondre avec `evidence/phase-a-fix/synth/archive.zip` (relatif au worktree), **présent**, 2 583 octets, sha256 `8acbe9a4dbe1646e202e934c543dacd561764e9ca8c9f283e80d1f77c847f600` : c'est une archive synthétique contenant `in.dbf`, `in.prj`, `in.shp`, `in.shx` (datés 2026-12-28 12:13, vérifié par `unzip -l`) — pas le brut original CPTAQ (~36 Mo).

4. **Localisation réelle des scripts `probe*` / `make_synth*` / `synth2/`** : ils ne sont pas dans `diagnostic/` mais dans le répertoire parent `evidence/phase-a-fix/` (relatif au worktree). sha256 calculés :
   - `probe.py` `396ca41cb3829d2aba269870a32e445dcf49f35dfdaca11f52344aebb0549301` ; `probe2.py` `16894abd10bc2f3d50c767f2cfabebfae8f4a327a8ec0c1a1021fadbecb29006` ; `probe3.py` `911d2701d6a0e97ceb1e3a3a62b76699f66f958adc01ebcb8091857155e19087` ; `probe4.py` `143b5862157c0bb040dbe3f406e6aeff2c491e5af4991edafc657bb90d317696` ; `probe5.py` `ad3af616ea734ef47ad3093095f0b453ee8812db0bcbfe7860f1a0b4ef4386ed` ; `probe6.py` `746d7eeab9708846b791b6da7e6d2caee3cc3a2f525bfd4ddec399ae8bf5fd7d`
   - `make_synth.py` `bd5a322574a468bddfd76795baabe6867299e400acd3847a0262cd0c010d3a93` ; `make_synth2.py` `bcebdfd9224bc454f1c8223ffb976f994292e40f61376437604292a645570e5f` ; `synth_compare.py` `1cb30740d4de16436524c919bb656a92183824b9ee162524db1b8441e1028aa2` ; `synth2_compare.py` `18825fa87e5a2f900082e3460ad7eb8d84fffe5d367d01b16dd6c8c29419a30c`

5. **Fichiers hors worktree référencés par ces scripts, présents** (chemins absolus, hors worktree) :
   - `/home/antoinefa/src/geo/.evidence-phase-a/old/out.geojson` — 56 663 612 octets, sha256 `60e2d5341fb3bd88ae7e9a2983d6c52f99dd26460b15439d00c449faca55f05d`. Ce sha256 est identique au `old.geojson_sha256` enregistré dans `control-compare.json` (vérifié).
   - `/home/antoinefa/src/geo/.evidence-phase-a/new/out.geojson` — 48 784 250 octets, sha256 `5a98279e7cc37ca3e61f2ef60f51762525c4e7838467d1b5e6a90684629c81cb`.
   - Le journal E1 nomme son entrée « old/out.geojson » sans chemin absolu ; l'identification à ces fichiers hors worktree repose sur les scripts `probe*.py`/`diag*.mjs` qui définissent `OLD`/`NEW` avec ces chemins absolus — le journal lui-même ne l'établit pas.

6. **Fichiers d'E1 absents du worktree** (vérifié par `find`, hors `node_modules`) : `seven.geojson`, `seven_shp/` (dont `seven.shp`), `rt_old.geojson`, `rt_new.geojson`, et tout `out.geojson`. Les chemins `/w/…` du journal sont des montages Docker, sans contrepartie dans le worktree.

7. **Sortie présente dans `diagnostic/`** : `diag-out.txt` (53 693 octets, sha256 en §1) — sortie de diagnostic dont le contenu commence par « features: old=1446 new=1446 » et liste 7 features avec diff (index 171, 218, 245, 264, 369, 380, 1363). Consignée ici comme fichier présent ; ses chiffres ne sont pas repris dans §2, qui ne retient que les chiffres du journal.

8. **Journal non mis à jour** : `experiences-docker.md` a un mtime 2026-12-28 12:09 et conserve les formulations non bornées signalées en observation O3 de REVUE-DOC-FIN.md (E2 « lecture verbatim de 3.6.2 », E7 « le seul bloqueur est la dérive géométrique du lecteur GDAL sur 7 features ») — reprises telles quelles en §2 car le journal est la source consignée.

9. **GPKG : absent du journal, commande non consignée** (C1 de REVUE-R1-FIN.md). Le rapport corrigé affirme en §2 (l. 83) que « la découpe persiste via GPKG intermédiaire relu en 3.6.2 » et en §3.2 (l. 137) qu'« un intermédiaire GPKG produit **après** la lecture candidate conserve la transformation déjà effectuée ». Le journal `diagnostic/experiences-docker.md` ne mentionne **ni `GPKG` ni `.gpkg` nulle part** (vérifié par grep) : aucune commande GPKG n'y est consignée. Fichier présent, inventorié ici : `evidence/phase-a-fix/synth/out_new.gpkg` (relatif au worktree) — 106 496 octets, mtime 2026-12-28 12:13:25 -0500, sha256 `28b25e090907b9142c5255da05b6488d49131524a914e0f655ccbfbb7ddcdeb0`. Inventorié comme fichier présent uniquement : **aucun lien établi** entre ce fichier et l'essai GPKG affirmé par le rapport ; l'essai du rapport n'est pas attribué à ce fichier.

10. **`ADJUST_GEOM_TYPE=NO` : option listée dans le journal, aucun essai consigné** (C1 de REVUE-R1-FIN.md). Le README (`deploy/constraints/README.md` l. 61 : « the tested list (E2/E3 matrices, `ADJUST_GEOM_TYPE=NO`, evaluated output options) »), le Job (`deploy/constraints/cptaq-dryserve-job.yaml` l. 63) et le rapport (§2 l. 85, §3.1 l. 124) citent `ADJUST_GEOM_TYPE=NO` comme testé. Le journal E5 ne fait que **lister l'option** `ADJUST_GEOM_TYPE` dans l'OpenOptionList du driver (citation exacte : « OpenOptionList IDENTIQUES (ENCODING, DBF_DATE_LAST_UPDATE, ADJUST_TYPE, ADJUST_GEOM_TYPE, AUTO_REPACK, DBF_EOF_CHAR) ») ; **aucune commande ni aucun essai `ADJUST_GEOM_TYPE=NO` n'y est consigné** — une seule occurrence de `ADJUST_GEOM_TYPE` dans tout le journal, dans cette liste (vérifié par grep). État consigné tel quel, sans inventer d'essai.

DONE
