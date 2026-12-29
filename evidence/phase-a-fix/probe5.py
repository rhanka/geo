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
def near_dup_count(pts,eps):
    n=len(pts); c=0
    for i in range(n):
        a=pts[i]; b=pts[(i+1)%n]
        if a!=b and abs(a[0]-b[0])<=eps and abs(a[1]-b[1])<=eps: c+=1
    return c
def stats(data,label,feat_filter=None):
    rows=[]
    for i,f in enumerate(data["features"]):
        if feat_filter and i not in feat_filter: continue
        ext=open_pts(rings(f["geometry"])[0])
        exact=sum(1 for j in range(len(ext)) if ext[j]==ext[(j+1)%len(ext)])
        nd7=near_dup_count(ext,1e-7); nd6=near_dup_count(ext,1e-6)
        rep=[p for p,c in Counter(ext).items() if c>1]
        rows.append((i,exact,nd7,nd6,len(rep)))
    return rows
print("OLD exterior stats, features with exactdup or near1e-6 or repeated:")
for r in stats(old,"old"):
    if r[1] or r[3] or r[4]: print(" ",r, "AFFECTED" if r[0] in AFFECTED else "")
print("\nNEW exterior stats (first ring), same filter:")
for r in stats(new,"new"):
    if r[1] or r[3] or r[4]: print(" ",r, "AFFECTED" if r[0] in AFFECTED else "")
print("\nOLD all-ring near-dup (1e-7) per affected feature:")
for i in sorted(AFFECTED):
    tot7=sum(near_dup_count(open_pts(r),1e-7) for r in rings(old["features"][i]["geometry"]))
    tot6=sum(near_dup_count(open_pts(r),1e-6) for r in rings(old["features"][i]["geometry"]))
    print(f"  {i}: near1e-7={tot7} near1e-6={tot6} rings={len(rings(old['features'][i]['geometry']))}")
print("\nOLD features (unaffected) with any-ring near1e-7 count>0:")
cnt=0
for i,f in enumerate(old["features"]):
    if i in AFFECTED: continue
    t=sum(near_dup_count(open_pts(r),1e-7) for r in rings(f["geometry"]))
    if t: cnt+=1; print(f"  {i}: {t}")
print("  total unaffected with near1e-7:",cnt)
print("\n218 old exterior repeated vertices:")
ext218=open_pts(rings(old["features"][218]["geometry"])[0])
for p,c in Counter(ext218).items():
    if c>1: print("  ",p,c)
print("\n1363 old exterior repeated + first pts around pinch cluster:")
ext1363=open_pts(rings(old["features"][1363]["geometry"])[0])
for p,c in Counter(ext1363).items():
    if c>1: print("  repeated",p,c)
pinch=(-71.2654739,48.3966177)
for j,p in enumerate(ext1363):
    if abs(p[0]-pinch[0])<1e-6 and abs(p[1]-pinch[1])<1e-6: print("  near pinch idx",j,p)
print("\n380 ring order mapping old->new (match by size+first point approx):")
ro=rings(old["features"][380]["geometry"]); rn=rings(new["features"][380]["geometry"])
print(" old sizes[:12]",[len(r) for r in ro[:12]])
print(" new sizes[:12]",[len(r) for r in rn[:12]])
# build key: (len, first point) may collide after split/strip; use sorted multiset of points hash via tuple of first 3 pts normalized rotation? simple: match by (size approx, set overlap) greedy for first 12 new rings
def ptsig(r):
    p=open_pts(r); return p[0]
old_by_first={}
for k,r in enumerate(ro): old_by_first.setdefault(ptsig(r),[]).append(k)
for j in range(10):
    print(f"  new{j} n={len(rn[j])} first={ptsig(rn[j])} old_candidates={old_by_first.get(ptsig(rn[j]))}")
sys.stdout.flush()
