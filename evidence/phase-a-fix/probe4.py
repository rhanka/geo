import json, sys
from collections import Counter
OLD="/home/antoinefa/src/geo/.evidence-phase-a/old/out.geojson"
NEW="/home/antoinefa/src/geo/.evidence-phase-a/new/out.geojson"
def load(p):
    with open(p) as f: return json.load(f)
def polys(g): return [g["coordinates"]] if g["type"]=="Polygon" else g["coordinates"]
def rings(g): return [r for p in polys(g) for r in p]
def open_pts(r):
    pts=[tuple(v) for v in r]
    return pts[:-1] if len(pts)>1 and pts[0]==pts[-1] else pts
old=load(OLD); new=load(NEW)
AFFECTED={171,218,245,264,369,380,1363}
def pathology_stats(data,label):
    consec_dup_rings=[]; repeated_vertex_rings=[]; spike_rings=[]
    for i,f in enumerate(data["features"]):
        for ri,r in enumerate(rings(f["geometry"])):
            pts=open_pts(r)
            n=len(pts)
            if any(pts[j]==pts[(j+1)%n] for j in range(n)): consec_dup_rings.append((i,ri))
            c=Counter(pts)
            if any(v>1 for v in c.values()): repeated_vertex_rings.append((i,ri))
            if any(pts[j-1]==pts[(j+1)%n] for j in range(n)): spike_rings.append((i,ri))
    print(f"{label}: rings_with_consecutive_dup={len(consec_dup_rings)} feats={sorted(set(i for i,_ in consec_dup_rings))[:20]}")
    print(f"{label}: rings_with_repeated_vertex={len(repeated_vertex_rings)} feats={sorted(set(i for i,_ in repeated_vertex_rings))[:20]}")
    print(f"{label}: rings_with_spike_return(prev==next)={len(spike_rings)} feats={sorted(set(i for i,_ in spike_rings))[:20]}")
pathology_stats(old,"OLD")
pathology_stats(new,"NEW")
print()
# 1363 detail
for idx in (1363,245):
    go=old["features"][idx]["geometry"]; gn=new["features"][idx]["geometry"]
    print(f"=== {idx} old {go['type']} polys={len(polys(go))}")
    for pi,p in enumerate(polys(go)):
        for ri,r in enumerate(p): print(f"  old p{pi}r{ri} n={len(r)} first={r[0]}")
    print(f"    new {gn['type']} polys={len(polys(gn))}")
    for pi,p in enumerate(polys(gn)):
        for ri,r in enumerate(p): print(f"  new p{pi}r{ri} n={len(r)} first={r[0]}")
    # flatten new and compare ring sequences to old
    fo=[open_pts(r) for r in rings(gn)]; fo_old=[open_pts(r) for r in rings(go)]
    print("  flattened ring multisets equal:", Counter(tuple(x) for x in fo)==Counter(tuple(x) for x in fo_old))
    print("  flattened ring order equal:", fo==fo_old)
print()
# removed-point contexts for known subseq cases: 218 holes (rotation 0), 171 ext, 245 ext
def context(feat_idx, ring_idx_old, removed_pts):
    pts=open_pts(rings(old["features"][feat_idx]["geometry"])[ring_idx_old])
    print(f"-- feature {feat_idx} old ring {ring_idx_old} n={len(pts)}")
    for rp in removed_pts:
        occ=[j for j,p in enumerate(pts) if p==rp]
        for j in occ:
            print(f"   removed {rp} at idx {j}: prev={pts[j-1]} next={pts[(j+1)%len(pts)]} prev==next:{pts[j-1]==pts[(j+1)%len(pts)]} occurrences_in_ring={len(occ)}")
context(218,64,[(-73.0950923,46.2490187),(-73.0961432,46.2506317)])
context(218,65,[(-73.0157473,46.2232244),(-73.0213694,46.2249741),(-73.0224719,46.2251517)])
context(218,82,[(-73.5746427,45.9415183)])
context(171,0,[(-79.4338622,47.1089009),(-79.4308677,47.1089037),(-79.0127878,47.3786177),(-79.4172848,47.1892619)])
context(245,0,[(-71.2300796,46.5690856),(-71.2304489,46.5681314),(-71.2306375,46.5676519)])
print()
# rotation special points: 171 old[3783], 245 old[335]
for idx,off in ((171,3783),(245,335)):
    pts=open_pts(rings(old["features"][idx]["geometry"])[0])
    p=pts[off]
    print(f"feature {idx} rotation start old[{off}]={p} occurrences_in_ring={pts.count(p)} prev={pts[off-1]} next={pts[(off+1)%len(pts)]}")
    lats=[q[1] for q in pts]; lons=[q[0] for q in pts]
    print(f"  is_min_lat={p[1]==min(lats)} is_max_lat={p[1]==max(lats)} is_min_lon={p[0]==min(lons)} is_max_lon={p[0]==max(lons)} old_first={pts[0]}")
print()
# split cases: pinch point occurrences, old first vs pinch
for idx in (218,264,369):
    pts=open_pts(rings(old["features"][idx]["geometry"])[0])
    pinch = {218:(-71.3960189,46.7689091),264:(-75.4062844,46.6563662),369:(-72.4175965,45.335538)}[idx]
    occ=[j for j,p in enumerate(pts) if p==pinch]
    print(f"feature {idx} pinch {pinch} occurrences={occ} old_first={pts[0]} old_first_occurrences={pts.count(pts[0])} n={len(pts)}")
    newpts=open_pts(rings(new["features"][idx]["geometry"])[0])
    print(f"  new0 first={newpts[0]} n={len(newpts)} last_ring_n={[len(r) for r in rings(new['features'][idx]['geometry'])][-1]}")
sys.stdout.flush()
