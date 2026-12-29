# Journal des expériences Docker — lot phase-a-fix (2026-12-28)

Poste : lectures ciblées uniquement. Images locales :
- OLD = ghcr.io/rhanka/geo-api@sha256:8e572cb5… = GDAL 3.6.2 (image de production actuelle, côté « old/ » des archives)
- NEW = ghcr.io/rhanka/geo-fetch@sha256:0ce3b62e… = GDAL 3.13.4 « Iowa City » (candidate, côté « new/ »)

Toutes les commandes ogr2ogr ci-dessous utilisent les args canoniques A7 du README
(`-f GeoJSON -t_srs EPSG:4326 -lco RFC7946=YES`) sauf mention contraire. Un processus à la fois.

## E1. Round-trip GeoJSON → SHP (écrit par OLD) → GeoJSON (lu par OLD et NEW)
Entrée : 10 features extraites de old/out.geojson (index 0, 1, 100 témoins + 171, 218, 245, 264, 369, 380, 1363).
- `docker run OLD ogr2ogr -f "ESRI Shapefile" /w/seven_shp /w/seven.geojson`
- `docker run OLD ogr2ogr <args A7> /w/rt_old.geojson /w/seven_shp/seven.shp seven`
- `docker run NEW ogr2ogr <args A7> /w/rt_new.geojson /w/seven_shp/seven.shp seven`
Résultat : rt_old IDENTIQUE à l'original pour les 10 features (le round-trip 3.6.2 est sans perte).
rt_new IDENTIQUE à rt_old pour 8/10 ; seules 264 (13→14 anneaux) et 369 (603→604 anneaux) diffèrent
(découpe d'anneau auto-sécant reproduite). Les autres classes (doublons, rotation, enveloppe
MultiPolygon) ne se reproduisent PAS sur un SHP réécrit par GDAL : la structure du fichier
original CPTAQ est donc déterminante.

## E2. Matrice OGR_ORGANIZE_POLYGONS dans NEW sur seven_shp
`--config OGR_ORGANIZE_POLYGONS=NO|SKIP|ONLY_CCW|YES|DEFAULT`
- NO / ONLY_CCW / YES / DEFAULT : identiques au défaut → 264 et 369 toujours scindées.
- SKIP : chaque anneau devient son propre polygone (MultiPolygon à N polygones mono-anneau) — pire.
Conclusion : aucune valeur ne restaure la lecture verbatim de 3.6.2.

## E3. OGR_APPLY_GEOM_SET_PRECISION=NO|YES dans NEW sur seven_shp
Aucune différence (264/369 toujours scindées).

## E4. Localisation lecteur vs writer
- GeoJSON simple SANS RFC7946 (précision 7 par défaut) : splits 264/369 toujours présents.
- `-lco COORDINATE_PRECISION=15` : splits 264/369 toujours présents.
- `ogrinfo -ro -al -geom=YES` (LECTURE PURE, aucune écriture), fid de la feature 369 :
  OLD = 603 anneaux dans le WKT, NEW = 604 anneaux.
Conclusion : la réparation a lieu côté LECTEUR Shapefile de GDAL 3.13.4, indépendante de la
précision de sortie et du writer RFC7946.

## E5. Métadonnées driver et strings libgdal
- `ogrinfo --format "ESRI Shapefile"` dans OLD et NEW : OpenOptionList IDENTIQUES
  (ENCODING, DBF_DATE_LAST_UPDATE, ADJUST_TYPE, ADJUST_GEOM_TYPE, AUTO_REPACK, DBF_EOF_CHAR).
  Aucune option d'ouverture ne contrôle la réparation.
- libgdal 3.13.4 (extrait par docker cp) contient, ABSENTS de 3.6.2 :
  - « %s contains polygon(s) with rings with invalid winding order. Autocorrecting them… »
  - « Running SetPrecision() to correct an invalid geometry due to reduced precision output »
  - « Running MakeValid() to correct an invalid geometry due to reduced precision output »
  - méthode `RemoveRepeatedPoints(`
- Diff des tokens de configuration (OGR_*/CPL_*/majuscules) entre les deux libgdal :
  aucun token ne désactive une réparation de anneaux SHP (OGR_APPLY_GEOM_SET_PRECISION est
  nouveau mais sans effet, cf. E3).

## E6. SHP crafté à la main (craft_shp.py) — 7 records ciblant chaque mécanisme
(jointure de parts avec sommet dupliqué, auto-tangence, deux outers, outer+trou,
outer+part dégénérée, doublon intra-part, jointure au point de contact)
Résultat : OLD et NEW produisent des sorties IDENTIQUES sur ce fichier crafté.
Enseignement : les parts ne sont PAS concaténées par les deux lecteurs (chaque part = un anneau) ;
le doublon intra-part est conservé par les DEUX. La dérive réelle vient donc de la structure
particulière du fichier CPTAQ original (anneaux auto-sécants à grande échelle), pas d'un
assemblage de parts différent.

## E7. Témoin de chaîne (hors Docker)
`compare --old .evidence-phase-a/old --new <copie de old/ avec version.txt = chaîne 3.13.4>`
→ exit 0, verdict identical, findings [], 1446 features des deux côtés, 510 agricoles,
constraint_refs_sha256 identiques. La chaîne parse+classify+verdict est saine ; le seul bloqueur
est la dérive géométrique du lecteur GDAL sur 7 features.
