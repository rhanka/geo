#!/usr/bin/env python3
"""Genere le SHP temoin du sondage GDAL, en stdlib pure (aucun GDAL requis).

L'anneau temoin cumule les deux defauts cherches :
- un sommet consecutif duplique exact ;
- une auto-intersection simple (anneau en 8 simplifie, noeud papillon).

Sortie dans le repertoire donne (defaut .) :
- temoin.shp / temoin.shx / temoin.dbf : le shapefile (DBF minimal, 1 champ) ;
- temoin-attendu.json : les comptes VERBATIM du fichier source (anneaux,
  sommets) qui servent de reference a scripts/gdal-sondage-compare.py.

Deterministe : coordonnees fixees, date DBF figee, aucun horodatage — deux
executions produisent des octets identiques (sha256 imprimes en sortie).

Usage : python3 scripts/gdal-sondage-temoin.py [repertoire-sortie]
"""

import hashlib
import json
import os
import struct
import sys

SHAPE_TYPE_POLYGON = 5

# Anneau en 8 simplifie (noeud papillon : les deux diagonales se croisent en
# (1, 1)) avec un sommet consecutif duplique exact. Le dernier point repete le
# premier : fermeture d'anneau imposee par le format SHP.
RING = [
    (0.0, 0.0),
    (2.0, 2.0),
    (2.0, 2.0),  # duplicata consecutif exact
    (0.0, 2.0),
    (2.0, 0.0),
    (0.0, 0.0),  # fermeture (= premier point)
]
PARTS = [0]  # un seul anneau


def bbox(points):
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    return min(xs), min(ys), max(xs), max(ys)


def polygon_content(ring):
    """Contenu de l'enregistrement polygone (type 5), little-endian."""
    content = struct.pack("<i", SHAPE_TYPE_POLYGON)
    content += struct.pack("<4d", *bbox(ring))
    content += struct.pack("<i", len(PARTS))
    content += struct.pack("<i", len(ring))
    content += struct.pack("<%di" % len(PARTS), *PARTS)
    content += struct.pack("<%dd" % (2 * len(ring)), *[c for pt in ring for c in pt])
    return content


def header(file_length_words, box):
    """En-tete de 100 octets, commun au .shp et au .shx."""
    head = struct.pack(">i", 9994)                  # file code
    head += struct.pack(">5i", 0, 0, 0, 0, 0)       # inutilise
    head += struct.pack(">i", file_length_words)    # longueur en mots de 16 bits
    head += struct.pack("<i", 1000)                 # version
    head += struct.pack("<i", SHAPE_TYPE_POLYGON)   # shape type
    head += struct.pack("<4d", *box)                # Xmin Ymin Xmax Ymax
    head += struct.pack("<4d", 0.0, 0.0, 0.0, 0.0)  # Zmin Zmax Mmin Mmax
    assert len(head) == 100
    return head


def write_shp(shp_path, contents):
    box = bbox(RING)
    records = b""
    shx_entries = b""
    offset_words = 50  # en-tete de 100 octets = 50 mots de 16 bits
    for number, content in enumerate(contents, start=1):
        content_words = len(content) // 2
        records += struct.pack(">2i", number, content_words) + content
        shx_entries += struct.pack(">2i", offset_words, content_words)
        offset_words += 4 + content_words  # + en-tete d'enregistrement (8 octets)
    with open(shp_path, "wb") as f:
        f.write(header((100 + len(records)) // 2, box))
        f.write(records)
    with open(os.path.splitext(shp_path)[0] + ".shx", "wb") as f:
        f.write(header((100 + len(shx_entries)) // 2, box))
        f.write(shx_entries)


def write_dbf(dbf_path, nb_records):
    """DBF dBASE III minimal : un champ texte `id`, enregistrements actifs."""
    field_name, field_len = b"id", 8
    head = bytearray()
    head.append(0x03)                             # version dBASE III
    head += bytes([0, 0, 0])                      # date figee (determinisme)
    head += struct.pack("<I", nb_records)
    head += struct.pack("<H", 32 + 32 + 1)        # taille d'en-tete
    head += struct.pack("<H", 1 + field_len)      # taille d'enregistrement
    head += bytes(20)                             # reserve
    field = bytearray(32)
    field[0:len(field_name)] = field_name
    field[11] = ord("C")                          # type caractere
    field[16] = field_len
    head += field
    head.append(0x0D)                             # terminateur de descripteurs
    record = b" " + b"1".ljust(field_len, b" ")   # 0x20 = non supprime
    with open(dbf_path, "wb") as f:
        f.write(bytes(head))
        f.write(record * nb_records)
        f.write(b"\x1a")                          # fin de fichier


def selfcheck(shp_path):
    """Relit le .shp ecrit et verifie les comptes verbatim (preuve par construction)."""
    with open(shp_path, "rb") as f:
        data = f.read()
    assert struct.unpack(">i", data[0:4])[0] == 9994, "file code"
    assert struct.unpack(">i", data[24:28])[0] == len(data) // 2, "longueur du fichier"
    assert struct.unpack("<i", data[32:36])[0] == SHAPE_TYPE_POLYGON, "shape type"
    content_words = struct.unpack(">i", data[104:108])[0]
    content = data[108:108 + content_words * 2]
    assert struct.unpack("<i", content[0:4])[0] == SHAPE_TYPE_POLYGON, "type record"
    num_parts, num_points = struct.unpack("<2i", content[36:44])
    assert (num_parts, num_points) == (len(PARTS), len(RING)), "comptes relus"
    return num_parts, num_points


def main():
    outdir = sys.argv[1] if len(sys.argv) > 1 else "."
    os.makedirs(outdir, exist_ok=True)
    shp_path = os.path.join(outdir, "temoin.shp")
    write_shp(shp_path, [polygon_content(RING)])
    write_dbf(os.path.join(outdir, "temoin.dbf"), 1)

    rings, vertices = selfcheck(shp_path)
    with open(os.path.join(outdir, "temoin-attendu.json"), "w") as f:
        json.dump({"rings": rings, "vertices": vertices}, f, indent=2)
        f.write("\n")

    for name in ("temoin.shp", "temoin.shx", "temoin.dbf", "temoin-attendu.json"):
        with open(os.path.join(outdir, name), "rb") as f:
            digest = hashlib.sha256(f.read()).hexdigest()
        print("%s sha256=%s" % (name, digest))
    print("temoin : 1 polygone, anneau invalide (duplicata consecutif + auto-intersection)")
    print("comptes verbatim source : anneaux=%d sommets=%d" % (rings, vertices))


if __name__ == "__main__":
    main()
