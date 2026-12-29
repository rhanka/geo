import json, sys
OLD="/home/antoinefa/src/geo/.evidence-phase-a/old/out.geojson"
NEW="/home/antoinefa/src/geo/.evidence-phase-a/new/out.geojson"
IDX=[171,218,245,264,369,380,1363]
def load(p):
    with open(p) as f: return json.load(f)
def polys(g):
    if g["type"]=="Polygon": return [g["coordinates"]]
    return g["coordinates"]
def signed_area(ring):
    s=0.0
    for (x1,y1),(x2,y2) in zip(ring, ring[1:]):
        s+=(x2-x1)*(y2+y1)
    return s/2
def ring_summary(r):
    return {"n":len(r),"first":r[0],"signed_area_deg2":round(signed_area(r),10)}
old=load(OLD); new=load(NEW)
print("counts", len(old["features"]), len(new["features"]))
for i in IDX:
    fo, fn = old["features"][i], new["features"][i]
    go, gn = fo["geometry"], fn["geometry"]
    print(f"\n=== feature {i} zonage_old={fo['properties'].get('zonage')} props_equal={fo['properties']==fn['properties']}")
    print(" type old",go["type"],"new",gn["type"])
    po, pn = polys(go), polys(gn)
    print(" polygons old",len(po),"new",len(pn),"rings per poly old",[len(p) for p in po],"new",[len(p) for p in pn])
    print(" ring sizes old",[len(r) for p in po for r in p])
    print(" ring sizes new",[len(r) for p in pn for r in p])
    print(" old rings:")
    for pi,p in enumerate(po):
        for ri,r in enumerate(p): print(f"  p{pi} r{ri}", ring_summary(r))
    print(" new rings:")
    for pi,p in enumerate(pn):
        for ri,r in enumerate(p): print(f"  p{pi} r{ri}", ring_summary(r))
    # multiset of vertices comparison
    def verts(polys_):
        out=[]
        for p in polys_:
            for r in p: out.extend(tuple(v) for v in r)
        return out
    vo, vn = verts(po), verts(pn)
    print(" total verts old",len(vo),"new",len(vn),"same_multiset",sorted(vo)==sorted(vn))
    if sorted(vo)!=sorted(vn):
        from collections import Counter
        co,cn=Counter(vo),Counter(vn)
        print("  only_old_sample",list((co-cn).elements())[:5])
        print("  only_new_sample",list((cn-co).elements())[:5])
        print("  count_only_old",sum((co-cn).values()),"count_only_new",sum((cn-co).values()))
