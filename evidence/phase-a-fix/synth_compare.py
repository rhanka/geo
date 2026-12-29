import json,sys
def load(p):
    with open(p) as f: return json.load(f)
def polys(g): return [g["coordinates"]] if g["type"]=="Polygon" else g["coordinates"]
def short(r): return [(round(x+71,7),round(y-46,7)) for x,y in r]
old=load("evidence/phase-a-fix/synth/out_old.geojson")
new=load("evidence/phase-a-fix/synth/out_new.geojson")
norfc=load("evidence/phase-a-fix/synth/out_newnorfc.geojson")
for fo,fn,fr in zip(old["features"],new["features"],norfc["features"]):
    i=fo["properties"]["id"]
    print(f"\n=== synth feature id={i}")
    print(" old ",fo["geometry"]["type"], [[short(r) for r in p] for p in polys(fo["geometry"])])
    print(" new ",fn["geometry"]["type"], [[short(r) for r in p] for p in polys(fn["geometry"])])
    if fr["geometry"]!=fn["geometry"]:
        print(" norfc",fr["geometry"]["type"], [[short(r) for r in p] for p in polys(fr["geometry"])])
    else:
        print(" norfc == new")
