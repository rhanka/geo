#!/usr/bin/env python3
"""Craft a minimal ESRI Shapefile (Polygon) with records targeting each suspected
GDAL 3.13.4 reader behavior. Writes .shp/.shx/.dbf/.prj into the given directory."""
import struct
import sys
import os

OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/phasea-fix/craft"
os.makedirs(OUT, exist_ok=True)

# Each record: list of parts; each part = list of (x, y). Rings are implicitly closed in SHP
# (the writer does NOT repeat the first point; OGR adds the closing point on read).
# We include the closing point explicitly in some parts to mimic real-world files.
RECORDS = [
    # 1 join-dup: one logical square stored as 2 parts sharing the join vertex (1,1)
    [[(0, 0), (1, 0), (1, 1)], [(1, 1), (0, 1), (0, 0)]],
    # 2 selftouch: single part visiting D twice (spur D->E->D)
    [[(0, 0), (1, 0), (1, 1), (0, 1), (0.5, 0.5), (0, 1), (0, 0)]],
    # 3 two-outers: two disjoint CCW squares as 2 parts
    [[(0, 0), (1, 0), (1, 1), (0, 1), (0, 0)], [(3, 0), (4, 0), (4, 1), (3, 1), (3, 0)]],
    # 4 outer+hole: CCW square + CW hole
    [[(0, 0), (2, 0), (2, 2), (0, 2), (0, 0)], [(0.5, 0.5), (0.5, 1.5), (1.5, 1.5), (1.5, 0.5), (0.5, 0.5)]],
    # 5 outer+degenerate-part: CCW square + 4-point out-and-back part
    [[(0, 0), (2, 0), (2, 2), (0, 2), (0, 0)], [(1, 1), (1.2, 1.2), (1, 1), (1, 1)]],
    # 6 intra-dup: single part with an intra-part consecutive duplicate
    [[(0, 0), (1, 0), (1, 0), (1, 1), (0, 1), (0, 0)]],
    # 7 join-at-touch: 2 parts whose join vertex is also visited later (touch)
    [[(0, 0), (2, 0), (2, 2)], [(2, 2), (1, 1), (2, 2), (0, 2), (0, 0)]],
]

SHAPE_TYPE = 5  # Polygon


def bbox_of(points):
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    return min(xs), min(ys), max(xs), max(ys)


def build_shp():
    records = []
    all_points = []
    for parts in RECORDS:
        pts = [p for part in parts for p in part]
        all_points.extend(pts)
        content = struct.pack("<i", SHAPE_TYPE)
        xmin, ymin, xmax, ymax = bbox_of(pts)
        content += struct.pack("<4d", xmin, ymin, xmax, ymax)
        content += struct.pack("<i", len(parts))
        content += struct.pack("<i", len(pts))
        offset = 0
        for part in parts:
            content += struct.pack("<i", offset)
            offset += len(part)
        for (x, y) in pts:
            content += struct.pack("<2d", x, y)
        records.append(content)

    xmin, ymin, xmax, ymax = bbox_of(all_points)
    header = struct.pack(">i", 9994) + struct.pack(">5i", 0, 0, 0, 0, 0)
    total_words = (100 + sum(8 + len(c) for c in records)) // 2
    header += struct.pack(">i", total_words)
    header += struct.pack("<i", 1000)
    header += struct.pack("<i", SHAPE_TYPE)
    header += struct.pack("<8d", xmin, ymin, xmax, ymax, 0, 0, 0, 0)

    shp = header
    shx_records = []
    offset_words = 50  # 100 bytes header = 50 words
    for i, content in enumerate(records, start=1):
        rec_header = struct.pack(">i", i) + struct.pack(">i", len(content) // 2)
        shp += rec_header + content
        shx_records.append(struct.pack(">i", offset_words) + struct.pack(">i", len(content) // 2))
        offset_words += (8 + len(content)) // 2

    shx_header = struct.pack(">i", 9994) + struct.pack(">5i", 0, 0, 0, 0, 0)
    shx_header += struct.pack(">i", (100 + 8 * len(records)) // 2)
    shx_header += struct.pack("<i", 1000) + struct.pack("<i", SHAPE_TYPE)
    shx_header += struct.pack("<8d", xmin, ymin, xmax, ymax, 0, 0, 0, 0)
    shx = shx_header + b"".join(shx_records)
    return shp, shx


def build_dbf(n):
    # one numeric field "id" width 10
    header = bytearray()
    header.append(0x03)
    header += bytes([126, 12, 28])  # date YY MM DD (fiction-safe)
    header += struct.pack("<I", n)
    header_len = 32 + 32 + 1
    rec_len = 1 + 10
    header += struct.pack("<H", header_len)
    header += struct.pack("<H", rec_len)
    header += bytes(20)
    name = b"id" + bytes(9)
    header += name + b"N" + bytes(4) + bytes([10, 0]) + bytes(14)
    header.append(0x0D)
    body = bytearray()
    for i in range(1, n + 1):
        body.append(0x20)
        body += f"{i:>10d}".encode()
    body.append(0x1A)
    return bytes(header) + bytes(body)


PRJ = ('GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],'
       'PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]]')

shp, shx = build_shp()
with open(os.path.join(OUT, "craft.shp"), "wb") as f:
    f.write(shp)
with open(os.path.join(OUT, "craft.shx"), "wb") as f:
    f.write(shx)
with open(os.path.join(OUT, "craft.dbf"), "wb") as f:
    f.write(build_dbf(len(RECORDS)))
with open(os.path.join(OUT, "craft.prj"), "w") as f:
    f.write(PRJ)
print("wrote", len(RECORDS), "records to", OUT)
