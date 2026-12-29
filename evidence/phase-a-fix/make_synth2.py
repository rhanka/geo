import json, os
os.makedirs("evidence/phase-a-fix/synth2", exist_ok=True)
with open("/home/antoinefa/src/geo/.evidence-phase-a/old/out.geojson") as f:
    old=json.load(f)
IDX=[171,218,245,264,369,380,1363]
feats=[]
for i in IDX:
    f=old["features"][i]
    feats.append({"type":"Feature","properties":{**f["properties"],"idx":i},"geometry":f["geometry"]})
with open("evidence/phase-a-fix/synth2/in.geojson","w") as f:
    json.dump({"type":"FeatureCollection","features":feats},f)
print("wrote",[f["properties"]["idx"] for f in feats])
