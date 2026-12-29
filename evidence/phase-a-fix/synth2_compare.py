import json
def load(p):
    with open(p) as f: return json.load(f)
def polys(g): return [g["coordinates"]] if g["type"]=="Polygon" else g["coordinates"]
def rings(g): return [r for p in polys(g) for r in p]
arch_old=load("/home/antoinefa/src/geo/.evidence-phase-a/old/out.geojson")
arch_new=load("/home/antoinefa/src/geo/.evidence-phase-a/new/out.geojson")
so=load("evidence/phase-a-fix/synth2/out_old.geojson")
sn=load("evidence/phase-a-fix/synth2/out_new.geojson")
IDX=[171,218,245,264,369,380,1363]
for k,i in enumerate(IDX):
    ao=arch_old["features"][i]["geometry"]; an=arch_new["features"][i]["geometry"]
    ro=so["features"][k]["geometry"]; rn=sn["features"][k]["geometry"]
    print(f"=== {i}: archived old {ao['type']} rings={len(rings(ao))} sizes0={[len(r) for r in rings(ao)][:4]}")
    print(f"  synth old {ro['type']} rings={len(rings(ro))} sizes0={[len(r) for r in rings(ro)][:4]} equal_arch_old={ro==ao}")
    print(f"  archived new {an['type']} rings={len(rings(an))} sizes0={[len(r) for r in rings(an)][:4]}")
    print(f"  synth new {rn['type']} rings={len(rings(rn))} sizes0={[len(r) for r in rings(rn)][:4]} equal_arch_new={rn==an} equal_synth_old={rn==ro}")
