# RAPPORT-FIN — Lot « phase-a-fix » : les écarts du verdict blocking Phase A (dry-serve CPTAQ) — 7 features distinctes, 11 occurrences feature×classe

Date : 2026-12-28 · Worktree : `.h2a/worktrees/phase-a-fix` · sha : `dc7d473490f657e98494b6aee2d44f0ea487f96b` · node : v22.22.1
Rien n'a été commité. Aucune tolérance ni aucun seuil du compare n'a été modifié (`deploy/constraints/cptaq-dryserve-compare.ts` intact).
Annexe (exigence R2(a) ; renvoi ajouté en correction C4 de REVUE-R1-FIN.md) : `ANNEXE-CONSIGNATION.md`, archivée avec ce rapport dans le même répertoire — source `.evidence-phase-a/phase-a-fix/ANNEXE-CONSIGNATION.md`, copie worktree `evidence/phase-a-fix/ANNEXE-CONSIGNATION.md`. Elle consigne les expériences E1–E7 (source unique : journal `diagnostic/experiences-docker.md`), l'inventaire sha256 des fichiers de preuve et les états « non consigné », dont GPKG et `ADJUST_GEOM_TYPE=NO` (ses constats 9 et 10).

## 0. Avertissement liminaire — attribution des versions dans le brief

Le brief indique « l'ancien moteur tournait sous GDAL 3.13.4 ; l'image dry-serve actuelle est sous GDAL 3.6.2 ».
Les preuves archivées et le repo disent l'inverse, et c'est ce qui a été utilisé partout ici :

| côté compare | image | GDAL | rôle (repo) |
|---|---|---|---|
| `old/` | `geo-api@sha256:8e572cb5…` | 3.6.2 | production actuelle, conteneur « ancienne » (témoin) — `cptaq-dryserve-job.yaml:35`, `cptaq-serve-job.yaml:39` |
| `new/` | `geo-fetch@sha256:0ce3b62e…` | 3.13.4 | candidate d'origine, conteneur « nouvelle » — bloquée, pin remplacé par `geo-api` en §3.3 (`cptaq-dryserve-job.yaml`, image ligne 57 après correctif) |

(`old/version.txt` = « GDAL 3.6.2 », `new/version.txt` = « GDAL 3.13.4 », `a4.log`, `compare.json`.)
Le gate GO/NO-GO du README exige que la **candidate reproduise la production actuelle** : le correctif
devrait donc faire produire à nouveau (3.13.4) la sortie de ancien (3.6.2). Les deux directions ont été
examinées ; avec les options essayées, aucune n'a rétabli la sortie de référence (§3, conclusion bornée).

## 1. Reproduction des écarts du verdict blocking (faite, exit 1) — 7 features, 11 occurrences feature×classe

Commande (depuis la racine du worktree, sample déjà archivé, aucun téléchargement S3) :

```bash
npx tsx deploy/constraints/cptaq-dryserve-compare.ts compare \
  --old /home/antoinefa/src/geo/.evidence-phase-a/old \
  --new /home/antoinefa/src/geo/.evidence-phase-a/new
```

Résultat : **exit 1, verdict `blocking`**, findings **strictement identiques** à `compare.json` archivé
(octet pour octet sur `findings`, `old`, `new`) — voir `evidence/phase-a-fix/repro-compare.json` :
- `blocking:geometry-type` count 4 → features 171, 245, 380, 1363 ;
- `blocking:constraint-ref` added 5 / lost 5 / changed_features 5 → features 171, 218, 264, 369, 1363, tous « vertex structure differs » ;
- `blocking:geometry-unclassified` count 2 → features 245, 380 (ref null des deux côtés) ;
- `neutral:ogrinfo-text`.

Présentation des écarts : **4 changements de type + 5 changements de référence**, avec
2 signalements `geometry-unclassified` supplémentaires sur 245/380 déjà comptées dans le type,
soit **7 features distinctes et 11 occurrences feature×classe bloquantes**. Mesures complémentaires
sur les captures : 1446 features des deux côtés, 510 agricoles, propriétés identiques sur les 1446,
1439 features géométriquement identiques (JSON canonique), écart d'octets mesuré 56 663 612 vs
48 784 250 (~7,9 Mo). L'attribuer purement au formatage n'est pas établi, puisque sept géométries
parsées diffèrent ; le comparateur ne rend pas `geojson-formatting` sur cette paire, car les hashes
canoniques diffèrent — le seul finding neutre du rejeu est `ogrinfo-text`.

## 2. Cause racine par classe (prouvée sur les features)

**Attribution bornée — divergence avant le writer établie sur la découpe reproduite, rôle du lecteur
plausible sur les autres cas** : E1/E4 établissent une divergence avant le writer GeoJSON pour la
découpe reproduite sur un SHP reconstruit — le même SHP donne 603 contre 604 anneaux sur 369 en
lecture `ogrinfo`, et la conversion reproduit aussi la découpe de 264 (13 → 14), avec persistance
des deux découpes sans RFC7946 et à précision 15 selon le journal. Sur ces géométries, le **lecteur
ESRI Shapefile de GDAL 3.13.4 a réassemblé les parties** (suppression de sommets répétés/colinéaires,
découpe des anneaux auto-sécants avec insertion de points d'intersection calculés, redémarrage des
anneaux au point de coupure, ré-enveloppement en MultiPolygon), alors que le lecteur de **GDAL 3.6.2
a suivi le comportement de référence observé sur ces géométries** (anneaux lus tels quels). Pour les
cinq autres features affectées, le rôle du lecteur reste une attribution plausible à partir des
sorties, faute de lecture comparative des records bruts originaux ; E6 conserve le doublon
intra-part dans les deux versions.

Preuves du mécanisme et leurs limites (détail complet dans `evidence/phase-a-fix/diagnostic/`,
journal Docker dans `diagnostic/experiences-docker.md`) :
- **Côté lecteur, pas writer (découpe reproduite)** : en lecture pure `ogrinfo -ro -al -geom=YES` sur
  un SHP reconstruit, l'image candidate affiche 604 anneaux contre 603 pour l'ancienne (feature 369) ;
  les découpes persistent en GeoJSON simple et à `COORDINATE_PRECISION=15`.
- **Nouveautés 3.13.4** (strings de `libgdal.so.39.3.13.4`, absentes de `libgdal.so.32.3.6.2`) :
  « …rings with invalid winding order. Autocorrecting them… », « Running MakeValid() to correct an
  invalid geometry… », « Running SetPrecision()… », méthode `RemoveRepeatedPoints(`. Ces chaînes
  orientent l'enquête ; les messages `SetPrecision` / `MakeValid` citent la réduction de précision
  en sortie et ne tracent pas l'exécution du lecteur. Les deux images embarquent aussi des
  dépendances différentes.
- **Aucune option testée n'a rétabli la sortie 3.6.2 sur le SHP reconstruit** : `OpenOptionList` du
  driver identique entre versions ; matrice `OGR_ORGANIZE_POLYGONS=NO|SKIP|ONLY_CCW|YES|DEFAULT`
  testée (SKIP aggrave : un polygone par anneau) ; `OGR_APPLY_GEOM_SET_PRECISION=NO|YES` sans effet ;
  aucun token de config dans le diff des deux libgdal. La liste d'options et le relevé de chaînes
  ne ferment pas tous les chemins du driver.
- **Confirmations de la reprise** (scripts `probe3.py`–`probe6.py`, `make_synth2.py`, `synth2_compare.py`
  dans ce dossier) : sur un SHP reconstruit depuis la sortie ancienne des 7 features, la reconversion
  GDAL 3.6.2 reproduit la sortie ancienne archivée **exactement 7/7** (`equal_arch_old=True`), tandis que
  GDAL 3.13.4 ne scinde que 264/369 (14/604 anneaux) — les 5 autres transformations archivées sont
  plausiblement liées à la disposition des parties dans le `.shp` d'origine (non archivée), sans
  lecture comparative des records bruts originaux ; la découpe persiste via GPKG intermédiaire relu
  en 3.6.2 (intermédiaire produit après la lecture candidate : il conserve la transformation déjà
  effectuée, §3.2) ; `RFC7946=NO`, `ADJUST_GEOM_TYPE=NO`,
  `OGR_ORGANIZE_POLYGONS=DEFAULT|ONLY_CCW|SKIP` (sur 264/369) : aucune option testée n'a rétabli la
  sortie 3.6.2 sur le SHP reconstruit dans ces essais (SKIP promeut même en MultiPolygon). Les points retirés sont des seconds exemplaires de
  doublons consécutifs exacts ou des sommets de jonction quasi-dupliqués (≤1e-6°, direction inversée) ;
  les points insérés (218, 1363) sont des intersections calculées absentes de la sortie ancienne.

Déclinaison par classe d'écart :

1. **`geometry-type` (171, 245, 380, 1363)** — l'écart observé change le conteneur géométrique :
   - 1363 : l'anneau externe auto-sécant est scindé en 2 anneaux externes → `Polygon` (2 anneaux,
     4885 sommets) devient `MultiPolygon` (2 polygones : 2 anneaux/4880 sommets + 1 anneau dégénéré de
     4 sommets) ;
   - 171, 245, 380 : enveloppe `MultiPolygon` à **un seul** polygone (11/1/460 anneaux) là où ancien
     écrivait `Polygon`. Histogramme : ancien = 1446 `Polygon` ; nouveau = 1442 `Polygon` + 4 `MultiPolygon`.
2. **`constraint-ref` (171, 218, 264, 369, 1363)** — l'écart observé change la structure de sommets, donc
   `sha256(canonicalJson(géométrie))` :
   - **suppression de sommets répétés** : prouvé sommet par sommet — les sommets retirés sont des
     doublons consécutifs exacts (`dupPrev=true`, produit vectoriel 0), ex. feature 218 anneau 64 :
     positions 127 et 241 ; feature 380 anneau 0 : 16 sommets retirés ;
   - **découpe d'auto-sécation avec insertion de point calculé** : prouvé sur 218 — le point
     `A=(-71.3960189, 46.7689091)` est **absent de la sortie ancienne** ; il est l'intersection
     paramétrique des segments `old54132→C` et `B→old54135` de l'ancien anneau ; nouveau = anneau
     principal redémarré en A + anneau « spike » `A→B→C→A` (aire −2,3e-13) ;
   - **redistribution exacte d'aire** lors des découpes, ex. 264 : aire ancienne 0,0310905603 =
     nouveau anneau principal 0,0313922656 + nouveau anneau détaché −0,0003017053 ;
   - **rotation** : les anneaux scindés redémarrent au point de coupure (premier sommet différent).
3. **`geometry-unclassified` (245, 380)** — même famille d'écarts observés sur des features **non servies** (attribution au lecteur plausible à partir des sorties, §2)
   (`zonage="Zone non agricole"`, ref null des deux côtés) : 245 perd 3 sommets (517→514) et passe en
   MultiPolygon mono-membre ; 380 a 28 anneaux altérés (doublons retirés + découpes). Bloquant par
   défaut car le plan ne liste pas ce cas.

Neutre constaté (non bloquant) : `ogrinfo-text` (champ `date_maj: Date (10.0)` vs `Date` dans
`layer.txt`, valeurs parsées identiques). Le formatage GeoJSON n'est pas un finding neutre sur
cette paire (§1).

## 3. Correctif — conclusion bornée : aucun correctif compatible démontré avec les options essayées

**3.1 Args ogr2ogr / configuration — testés, sans restauration.** Matrice complète en §2 et
`diagnostic/experiences-docker.md` (E2, E3, E5) : aucune option testée — valeurs de
`OGR_ORGANIZE_POLYGONS`, options d'ouverture du driver, `--config` connus, `ADJUST_GEOM_TYPE=NO` et
options de sortie évaluées — n'a rétabli la sortie 3.6.2 sur le SHP reconstruit, c'est-à-dire le
comportement de référence observé de 3.6.2 sur ces géométries. La liste testée ne ferme pas tous
les chemins du driver. Les args canoniques (`buildOgr2OgrArgs`, `packages/geo/src/acquire/gdal.ts:144` ;
replay `PHASE_A_OGR2OGR_FLAGS`, `deploy/constraints/cptaq-dryserve-compare.ts:40`) sont donc inchangés.

**3.2 Normalisation post-traitement dans le code — aucun correctif compatible démontré en
post-traitement de la seule sortie candidate.** La limite de perte d'information vaut pour le
GeoJSON déjà réparé : la suppression de doublons rend une inversion générale exacte impossible
depuis cette seule sortie, car elle ne code plus la multiplicité ni les positions d'origine. En
revanche, l'insertion d'un point seule ne démontre pas cette perte : sur 218, l'intersection
recalculée des segments cités s'arrondit bien à `(-71.3960189, 46.7689091)`, le point apparu dans
la capture candidate — cela ne ferme pas une extraction à partir des records bruts par un lecteur
compatible ou un chemin de compatibilité côté driver. Un intermédiaire GPKG produit **après** la
lecture candidate conserve la transformation déjà effectuée ; un intermédiaire produit **avant**
cette lecture par un lecteur compatible reste à évaluer, avec une comparaison exacte des
références, de la structure et des métadonnées. Rejeu du prototype mesuré (`diagnostic/confluence.mjs`,
`whyfail.mjs`) : déduplication + découpe aux sommets répétés + rotation canonique + tri convergent
**1439/1446** features et échouent **exactement sur les 7** features réparées (résidus de 1-2 sommets
par anneau + points d'intersection insérés). Cette mesure n'impose pas de réimplémenter GEOS
exactement pour toute normalisation imaginable : une normalisation symétrique qui modifierait les
géométries de référence sortirait du contrat actuel, puisque le hash porte sur leur représentation
canonique exacte et que le témoin doit retrouver les snapshots servis. Conclusion bornée :
« aucun correctif compatible démontré avec les options essayées ou en post-traitement de la seule
sortie candidate ». Une normalisation dans `extractCptaqLayer`
(`packages/geo/src/constraints/cptaq.ts:588`) casserait en outre le témoin Phase B : elle modifierait
aussi la sortie de l'image actuelle, donc les `snapshot_sha256` servis aujourd'hui.

**3.3 Correctif exact — niveau image (pin appliqué ; reconstruction documentée, non construite).**
La correction fidèle retenue dans ce lot est une **image candidate à digest distinct embarquant un
GDAL dont le lecteur Shapefile suit, sur ces géométries, le comportement de référence observé de
3.6.2** (ex. `geo-fetch` reconstruit sur une base épinglant GDAL 3.6.2) ; la voie d'un intermédiaire
produit avant la lecture candidate reste à évaluer (§3.2).
Appliqué dans ce lot (session de reprise, mêmes conclusions de diagnostic) :
- `deploy/constraints/cptaq-dryserve-job.yaml` (conteneur `nouvelle`) : l'image candidate
  `geo-fetch@sha256:0ce3b62e…` (GDAL 3.13.4, bloquée — reproduction historique du blocage) est
  remplacée par le pin actuel `geo-api@sha256:8e572cb5…` (GDAL 3.6.2, dont la sortie reproduit les
  `constraint_ref` servis sur cet échantillon),
  avec un commentaire qui consigne le blocage et la condition de remplacement (digest `geo-fetch`
  reconstruit sur GDAL 3.6.2, puis rejeu Phase A). Tant que ce pin est en place, le dry-serve
  valide le runner dans l'image courante, pas un changement d'image — c'est un NO-GO encodé, pas un GO.
- `deploy/constraints/cptaq-dryserve-compare.test.ts` (test du Job) : l'attente épinglant le digest
  `geo-fetch` est remplacée par `expect(newImage).toBe(oldImage)` + commentaire du verdict.
- `deploy/constraints/README.md` : verdict Phase A et pin requis consignés dans la section dry-serve.
Non construit (consigne du lot : documenter sans construire sur poste saturé) : le rebuild de
`geo-fetch` sur base GDAL 3.6.2. **Piège à connaître** : la garde `same-gdal-version`
(`classifyDrift`, `cptaq-dryserve-compare.ts`) bloque si les deux côtés rapportent la même chaîne de
version GDAL — une candidate embarquant exactement GDAL 3.6.2 donnerait `blocking:same-gdal-version`
en Phase A. Il faut donc une version GDAL dont la lecture suit le comportement de référence
observé de 3.6.2 sur ces géométries **et** à chaîne de version distincte
(quelle version a introduit l'écart : non déterminable localement avec deux images — question
ouverte), ou un amendement owner de cette garde. La garde n'a pas été touchée dans ce lot.

**3.4 Changements repo effectivement faits (tests + pin §3.3).**
`deploy/constraints/cptaq-dryserve-compare.test.ts` : helper `compareSides` (lignes 102-109) et
3 cas de la première session (doublon consécutif supprimé sur feature servie → `blocking:constraint-ref`
« vertex structure differs » ; anneau scindé en deux → `blocking:constraint-ref` ; feature non servie
ré-enveloppée en MultiPolygon mono-membre → `blocking:geometry-type` + `blocking:geometry-unclassified`,
signature exacte des features 245/380), plus 4 cas ajoutés en reprise qui figent la **détection** des
classes restantes — rotation du premier sommet de l'anneau externe servi → `blocking:constraint-ref`
(delta numérique, ici 4 degrés) ; anneau externe visitant un sommet de pincement scindé+rotaté →
`blocking:constraint-ref` « vertex structure differs » ; réordonnancement d'anneaux sur feature non
servie → `blocking:geometry-unclassified` ; boucle minuscule détachée en second membre MultiPolygon
sur feature servie → `blocking:geometry-type` + `blocking:constraint-ref`. Correctif d'environnement
des tests CLI (même reprise) : `TMPDIR` du sous-processus `runCli` pointe sur un répertoire de cache
dédié — sans cela, tsx échoue ici (`/tmp` monté en lecture seule : `mkdir '/tmp/tsx-1000'` ENOENT,
6 tests CLI rouges avant correctif, 0 après ; aucun secret, l'isolation d'environnement remplacé est
préservée). Ce ne sont pas des tests de correctif GDAL (aucun correctif compatible démontré avec
les options essayées ou en post-traitement de la seule sortie candidate, §3.1-3.2) mais
des gardes anti-angle-mort (« vert par omission = rouge ») + le pin §3.3.

## 4. Preuves compare sur l'échantillon archivé

- **Reproduction du blocking** : exit 1, findings identiques à l'archive — `repro-compare.json` (§1).
- **Témoin de chaîne (control, pas une preuve de correctif)** : `compare --old old/ --new <copie
  identique de old/ dont seul version.txt porte la chaîne « GDAL 3.13.4 … »>` → **exit 0, verdict
  `identical`, findings [], 1446 features des deux côtés, 510 agricoles, `constraint_refs_sha256`
  identiques** — `control-compare.json`. Cela prouve que la chaîne complète hors-ligne (replay des
  captures via `extractCptaqLayer` → parse production → classify → verdict) rend exit 0 sur les 1446
  features lorsque les sorties parsées sont identiques. Ce contrôle vérifie le rejeu du parseur et
  le verdict sur entrées identiques ; il n'attribue pas à lui seul la cause au lecteur — cette
  attribution est réservée aux expériences de lecture, bornées en §2.
- **Preuve de correctif (exit 0 avec les écarts résolus par un correctif — 7 features distinctes,
  11 occurrences feature×classe) : non démontrée
  localement, et voici pourquoi précisément.** (a) Aucun correctif compatible démontré avec les
  options essayées ou en post-traitement de la seule sortie candidate (§3). (b) La preuve
  par re-conversion exigerait le brut d'entrée `archive.zip` (~36 Mo) : il n'est **pas** dans
  `.evidence-phase-a/` (seuls `old/` et `new/` y sont archivés), `/tmp/dryserveA.UEoSL6` a été nettoyé,
  le worktree `dryserve-a` n'existe plus, et le brief interdit de re-télécharger depuis S3. Conformément
  à la consigne « si une preuve te manque, écris-le dans le rapport », elle est consignée ici comme
  manquante. **À rejouer dès qu'une image candidate corrigée existe** : A2 (sample) + A4-A7 dans les
  deux images + `compare` — procédure README inchangée.

## 5. Tests

- Avant : **37/37 verts**. Après ajout des 3 cas de la première session : **40/40 verts**
  (`evidence/phase-a-fix/harness-tests.txt`). Après la reprise (+4 cas, pin §3.3, correctif TMPDIR
  §3.4) : **44/44 verts**, sortie archivée dans `evidence/phase-a-fix/vitest-output.txt` (exit 0).
- Reproduction du compare refaite en reprise : exit 1, findings et résumés `old`/`new` strictement
  identiques à l'archive (`evidence/phase-a-fix/compare-baseline.json`). Rendu du Job tenté en
  reprise : échec `AccessDenied` S3 (aucun credential dans cet environnement ; l'échantillon n'a pas
  été re-téléchargé, conformément au brief) — le rendu est couvert par le test unitaire du harnais
  (vert ci-dessus, clés synthétiques).
- Environnement : node **v22.22.1**, vitest 4.1.12, sha `dc7d47349…`, 2026-12-28 (en-tête du fichier
  de sortie). `node_modules` déjà présent dans le worktree (pas de `npm ci`, donc rien écrit dans
  `~/.npm`).
- Caveats (README §« Harness tests ») : le repo exige `engines.node >=26` et le README demande une
  exécution sous Node >=26 avant un GO ; la version disponible sur ce poste est v22.22.1 (l'exécution
  archivée dans `.evidence-phase-a/harness-tests.txt` tournait sous v24.18.0). CI ne type-check pas
  `deploy/**` : seul vitest a été exécuté ici.

## 6. Limites restantes / décisions owner

1. **Image corrigée à construire puis dry-serve à rejouer** (Phase A offline puis Phase B cluster) :
   c'est le chemin retenu dans ce lot vers un verdict `identical` légitime (la voie d'un
   intermédiaire produit avant la lecture candidate reste à évaluer, §3.2). En attendant, le pin
   appliqué (§3.3) garde la candidate sur GDAL 3.6.2, même image des deux côtés : aucun rollout
   d'image n'est validé par ce lot.
   Spécification de l'image à construire : lecteur SHP suivant le comportement de référence observé
   de 3.6.2 sur ces géométries + chaîne de
   version GDAL distincte de « GDAL 3.6.2, released 2023/01/02 » à cause de la garde
   `same-gdal-version`, ou amendement owner de cette garde.
2. **Question ouverte** : quelle version de GDAL a introduit l'écart attribué au lecteur (entre 3.6.2 et
   3.13.4) — non déterminable avec les deux seules images disponibles localement.
3. **Alternative owner** : accepter la dérive et re-stamper les 5 `constraint_ref` servis
   (171, 218, 264, 369, 1363) + les géométries non servies (245, 380) — c'est un NO-GO au plan
   actuel (« any constraint_ref change »), donc décision owner explicite requise ; ce lot ne l'a pas
   faite.
4. **Preuve de correctif manquante** (§4) : brut d'entrée non archivé ; à capturer dans
   `.evidence-phase-a/` (ou équivalent) lors de la prochaine campagne pour rendre la preuve rejouable
   sur checkout propre.
5. **Divergence brief/preuves** sur l'attribution des versions GDAL (§0) — à corriger dans le brief
   de la prochaine campagne.
6. Comparaison de géométrie et de référence **exacte** dans ce contexte — aucune tolérance
   `< 1e-7` ne décrit le code : le delta géométrique est un diagnostic arrondi, pas un seuil.
   Tolérances et seuils du compare : **inchangés** (aucune modification de
   `cptaq-dryserve-compare.ts`). Aucun secret dans les fichiers livrés.

FIN
