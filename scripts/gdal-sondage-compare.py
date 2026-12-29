#!/usr/bin/env python3
"""Compare la sortie GeoJSON d'ogr2ogr au temoin verbatim du SHP source.

Compte les anneaux et les sommets du PREMIER polygone du GeoJSON et les
compare aux comptes attendus (temoin-attendu.json ecrit par
scripts/gdal-sondage-temoin.py) :

- comptes identiques -> lecture verbatim, exit 0 ;
- tout ecart -> reparation detectee par le lecteur, exit 1 avec le detail
  (c'est le signal cherche par le workflow gdal-sondage : le job echoue).

Usage : python3 scripts/gdal-sondage-compare.py <sortie.geojson> <temoin-attendu.json>
"""

import json
import sys


def first_polygon_rings(document):
    """Anneaux (listes de positions) du premier polygone du document GeoJSON."""
    if document.get("type") == "FeatureCollection":
        features = document.get("features") or []
        if not features:
            raise ValueError("FeatureCollection vide : aucun polygone a compter")
        geometry = features[0].get("geometry")
    elif document.get("type") == "Feature":
        geometry = document.get("geometry")
    else:
        geometry = document
    if not geometry:
        raise ValueError("aucune geometrie trouvee")
    kind = geometry.get("type")
    coordinates = geometry.get("coordinates")
    if kind == "Polygon":
        return coordinates
    if kind == "MultiPolygon":
        if not coordinates:
            raise ValueError("MultiPolygon vide")
        return coordinates[0]
    raise ValueError("type de geometrie inattendu : %r (Polygon/MultiPolygon attendu)" % kind)


def main():
    if len(sys.argv) != 3:
        print("usage: gdal-sondage-compare.py <sortie.geojson> <temoin-attendu.json>",
              file=sys.stderr)
        return 1
    geojson_path, attendu_path = sys.argv[1], sys.argv[2]
    with open(geojson_path) as f:
        document = json.load(f)
    with open(attendu_path) as f:
        attendu = json.load(f)

    try:
        rings = first_polygon_rings(document)
    except ValueError as error:
        print("ERREUR de lecture du GeoJSON : %s" % error)
        return 1
    nb_rings = len(rings)
    nb_vertices = sum(len(ring) for ring in rings)

    print("fichier compare : %s" % geojson_path)
    print("anneaux : %d (attendu verbatim %d)" % (nb_rings, attendu["rings"]))
    print("sommets : %d (attendu verbatim %d)" % (nb_vertices, attendu["vertices"]))

    if nb_rings == attendu["rings"] and nb_vertices == attendu["vertices"]:
        print("RESULTAT : lecture verbatim - aucun ecart, le lecteur n'a pas repare l'anneau")
        return 0
    print("RESULTAT : REPARATION DETECTEE - ecart sur les comptes (obtenu/attendu) :")
    print("  anneaux %d/%d, sommets %d/%d"
          % (nb_rings, attendu["rings"], nb_vertices, attendu["vertices"]))
    return 1


if __name__ == "__main__":
    sys.exit(main())
