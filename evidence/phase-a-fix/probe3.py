import json, sys
from collections import Counter, defaultdict
OLD="/home/antoinefa/src/geo/.evidence-phase-a/old/out.geojson"
NEW="/home/antoinefa/src/geo/.evidence-phase-a/new/out.geojson"
IDX=[171,218,245,264,369,380,1363]
def load(p):
    with open(p) as f: return json.load(f)
def polys(g): return [g["coordinates"]] if g["type"]=="Polygon" else g["coordinates"]
def rings(g): return [r for p in polys(g) for r in p]
def open_pts(r):
    pts=[tuple(v) for v in r]
    return pts[:-1] if len(pts)>1 and pts[0]==pts[-1] else pts
def rotation_offset(a,b):
    # return k such that b == a rotated by k, or None (efficient via occurrence index)
    if len(a)!=len(b) or not a: return None
    occ=[i for i,p in enumerate(a) if p==b[0]]
    for k in occ:
        if a[k:]+a[:k]==b: return k
    return None
def is_subseq_rotated(a,b):
    # is b a subsequence of rotation of a? check b points appear in a in same cyclic order
    # align on b[0] occurrences in a
    occ=[i for i,p in enumerate(a) if p==b[0]]
    for k in occ:
        aa=a[k:]+a[:k]
        it=iter(aa); ok=True
        pos=[]
        idx=0
        # greedy scan
        j=0
        for i,p in enumerate(aa):
            if j<len(b) and p==b[j]:
                pos.append(i); j+=1
        if j==len(b):
            removed=[aa[i] for i in range(len(aa)) if True]
            keep=set(pos)
            return k, [aa[i] for i in range(len(aa)) if i not in keep]
    return None
old=load(OLD); new=load(NEW)
from collections import Counter as C
print("type counts old", C(f["geometry"]["type"] for f in old["features"]))
print("type counts new", C(f["geometry"]["type"] for f in new["features"]))
# global: single-member multipolygons in new whose old was Polygon
sm=[i for i,(a,b) in enumerate(zip(old["features"],new["features"])) if a["geometry"]["type"]=="Polygon" and b["geometry"]["type"]=="MultiPolygon"]
print("Polygon->MultiPolygon", sm)
for i in sm:
    print(" ", i, "new polys", len(polys(new["features"][i]["geometry"])), "rings/poly", [len(p) for p in polys(new["features"][i]["geometry"])], "old rings", len(rings(old["features"][i]["geometry"])))
print()
for i in IDX:
    go=old["features"][i]["geometry"]; gn=new["features"][i]["geometry"]
    ro, rn = rings(go), rings(gn)
    print(f"=== {i} old {go['type']} polys={[len(p) for p in polys(go)]} rings={len(ro)} | new {gn['type']} polys={[len(p) for p in polys(gn)]} rings={len(rn)}")
    # index old rings by their first point and by size
    for j,rnew in enumerate(rn):
        pn=open_pts(rnew)
        done=False
        for k,rold in enumerate(ro):
            po=open_pts(rold)
            if pn==po:
                if j!=k: print(f"  new{j} == old{k} identical seq (moved)")
                done=True; break
            if len(pn)==len(po):
                off=rotation_offset(po,pn)
                if off is not None:
                    print(f"  new{j} vs old{k}: ROTATION offset={off} oldfirst={po[0]} newfirst={pn[0]}")
                    done=True; break
                offr=rotation_offset(po, list(reversed(pn)))
                if offr is not None:
                    print(f"  new{j} vs old{k}: REVERSED ROTATION offset={offr}")
                    done=True; break
        if done: continue
        # try subsequence-of-rotation against same-sized-ish old rings
        best=None
        for k,rold in enumerate(ro):
            po=open_pts(rold)
            if abs(len(po)-len(pn))>30: continue
            r=is_subseq_rotated(po,pn)
            if r:
                off,removed=r
                print(f"  new{j} n={len(pn)} vs old{k} n={len(po)}: SUBSEQ rotation_offset={off} removed={len(removed)} removed_pts={removed[:10]}")
                done=True; break
        if not done:
            print(f"  new{j} n={len(pn)} UNMATCHED first={pn[0]} pts={pn[:6]}")
    sys.stdout.flush()
