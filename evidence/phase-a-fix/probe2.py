import json
from collections import Counter
OLD="/home/antoinefa/src/geo/.evidence-phase-a/old/out.geojson"
NEW="/home/antoinefa/src/geo/.evidence-phase-a/new/out.geojson"
IDX=[171,218,245,264,369,380,1363]
def load(p):
    with open(p) as f: return json.load(f)
def polys(g): return [g["coordinates"]] if g["type"]=="Polygon" else g["coordinates"]
def rings(g): return [r for p in polys(g) for r in p]
def canon_rot(r):
    # rotation-invariant representation of open ring (drop closing dup)
    pts=[tuple(v) for v in r[:-1]] if r[0]==r[-1] else [tuple(v) for v in r]
    return pts
def seq_equal(a,b): return a==b
def is_rotation(a,b):
    if len(a)!=len(b) or not a: return False
    aa=a+a
    return any(aa[i:i+len(b)]==b for i in range(len(a)))
def is_reversed_rotation(a,b):
    return is_rotation(a, list(reversed(b)))
old=load(OLD); new=load(NEW)
for i in IDX:
    go=old["features"][i]["geometry"]; gn=new["features"][i]["geometry"]
    ro, rn = rings(go), rings(gn)
    print(f"\n=== {i} old {go['type']} polys={len(polys(go))} rings={len(ro)} | new {gn['type']} polys={len(polys(gn))} rings={len(rn)}")
    used=set()
    for j,rnew in enumerate(rn):
        pn=canon_rot(rnew)
        found=None
        for k,rold in enumerate(ro):
            po=canon_rot(rold)
            if pn==po: found=(k,"identical"); break
            if len(pn)==len(po) and is_rotation(pn,po): found=(k,"rotation"); break
            if len(pn)==len(po) and is_reversed_rotation(pn,po): found=(k,"rev-rotation"); break
        if found:
            used.add(found[0])
            if found[1]!="identical": print(f"  newring{j} n={len(rnew)} -> old{found[0]} {found[1]} first_old={ro[found[0]][0]} first_new={rnew[0]}")
        else:
            # closest old ring by size diff / multiset diff
            best=None
            cn=Counter(pn)
            for k,rold in enumerate(ro):
                po=canon_rot(rold); co=Counter(po)
                d=sum((cn-co).values())+sum((co-cn).values())
                if best is None or d<best[0]: best=(d,k,po)
            d,k,po=best
            print(f"  newring{j} n={len(rnew)} NO exact match; closest old{k} n={len(ro[k])} multiset_diff={d} first_new={rnew[0]} first_old={ro[k][0]} last_old={ro[k][-2] if len(ro[k])>1 else None}")
            # check subsequence: is pn a subsequence / rotation of subsequence?
            # report points in new not in old and vice versa for this pair
            cn2=Counter(pn); co2=Counter(po)
            print(f"    only_new={list((cn2-co2).elements())[:8]}")
            print(f"    only_old={list((co2-cn2).elements())[:8]}")
    unused=[k for k in range(len(ro)) if k not in used]
    if unused: print("  old rings unmatched:", [(k,len(ro[k]),ro[k][0]) for k in unused])
    # check whole-feature order of Polygon vs MultiPolygon flattening
    if go["type"]!=gn["type"]:
        print("  flatten ring order old sizes",[len(r) for r in ro])
        print("  flatten ring order new sizes",[len(r) for r in rn])
