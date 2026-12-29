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
print("218 old exterior repeated vertices (point,count,indices):")
ext=open_pts(rings(old["features"][218]["geometry"])[0])
for p,c in Counter(ext).items():
    if c>1:
        idxs=[j for j,q in enumerate(ext) if q==p]
        print(" ",p,c,idxs[:6])
print("\n218 new tiny ring1 pts:")
print(" ", open_pts(rings(new["features"][218]["geometry"])[1]))
print("218 old ext points near (-71.3960195,46.7689091):")
for j,q in enumerate(ext):
    if abs(q[0]+71.3960195)<2e-6 and abs(q[1]-46.7689091)<2e-6: print("  idx",j,q)
print("\n1363 old exterior: repeated vertices + near pinch:")
ext=open_pts(rings(old["features"][1363]["geometry"])[0])
for p,c in Counter(ext).items():
    if c>1: print("  repeated",p,c,[j for j,q in enumerate(ext) if q==p])
pinch=(-71.2654739,48.3966177)
for j,p in enumerate(ext):
    if abs(p[0]-pinch[0])<3e-6 and abs(p[1]-pinch[1])<3e-6: print("  near idx",j,p)
print("1363 new tiny ring pts:")
print(" ", open_pts(rings(new["features"][1363]["geometry"])[2]))
print("1363 new ext first 3:", open_pts(rings(new["features"][1363]["geometry"])[0])[:3])
print("\n380 permutation: match new rings to old rings by exact point-set signature (frozenset of open pts may differ due to stripped pts; use first-point+size approx then verify overlap)")
ro=rings(old["features"][380]["geometry"]); rn=rings(new["features"][380]["geometry"])
def sig(r):
    p=open_pts(r); return (len(p), p[0])
old_sigs={}
for k,r in enumerate(ro): old_sigs.setdefault(sig(r),[]).append(k)
perm=[]
unmatched_new=[]
for j,r in enumerate(rn):
    cand=old_sigs.get(sig(r))
    if cand: perm.append(cand[0])
    else:
        # try match by size only among remaining
        unmatched_new.append(j); perm.append(None)
print(" new0..19 -> old idx:", perm[:20])
print(" unmatched new (first 20):", unmatched_new[:20], "total unmatched:", len(unmatched_new))
print(" perm[:60]:", perm[:60])
# check if perm[1:] is sorted by something: old ring sizes in new order
sizes_new_order=[len(rn[j]) for j in range(len(rn))]
print(" new sizes[:15]:", sizes_new_order[:15])
print(" is new[1:] sizes descending?", all(sizes_new_order[j]>=sizes_new_order[j+1] for j in range(1,30)))
# signed areas old rings 1..
def signed_area(r):
    pts=open_pts(r); s=0.0; n=len(pts)
    for i in range(n):
        x1,y1=pts[i]; x2,y2=pts[(i+1)%n]; s+=(x2-x1)*(y2+y1)
    return s/2
print(" old ring signs[:15]:", [('%.2e'%signed_area(r)) for r in ro[:15]])
print(" new ring signs[:15]:", [('%.2e'%signed_area(r)) for r in rn[:15]])
sys.stdout.flush()
