import json, os
os.makedirs("evidence/phase-a-fix/synth", exist_ok=True)
def feat(i, geom):
    return {"type":"Feature","properties":{"id":i},"geometry":geom}
def ring(pts): return [list(p) for p in pts]
# coordinates near Quebec City lon/lat, degrees
base=-71.0
def P(x,y): return [base+x, 46.0+y]
cases=[]
# F0 control: square + hole (hole opposite winding in file; GeoJSON writer RFC7946 will fix)
cases.append(feat(0, {"type":"Polygon","coordinates":[
    ring([P(0,0),P(2,0),P(2,2),P(0,2),P(0,0)]),
    ring([P(0.5,0.5),P(0.5,1.5),P(1.5,1.5),P(1.5,0.5),P(0.5,0.5)]),
]}))
# F1 pinch exterior: two squares sharing corner (1,1)
cases.append(feat(1, {"type":"Polygon","coordinates":[
    ring([P(1,1),P(2,1),P(2,2),P(1,2),P(1,1),P(1,0),P(0,0),P(0,1),P(1,1)]),
]}))
# F2 spike on edge: (2,3) visited, spike to (2,4), back to (2,3)
cases.append(feat(2, {"type":"Polygon","coordinates":[
    ring([P(0,0),P(3,0),P(3,3),P(2,3),P(2,4),P(2,3),P(1,3),P(0,3),P(0,0)]),
]}))
# F3 hole with exact consecutive duplicate point
cases.append(feat(3, {"type":"Polygon","coordinates":[
    ring([P(0,0),P(3,0),P(3,3),P(0,3),P(0,0)]),
    ring([P(0.5,0.5),P(0.5,1.5),P(0.5,1.5),P(1.5,1.5),P(1.5,0.5),P(0.5,0.5)]),
]}))
# F4 two exteriors: big square, hole, island inside hole (flat ring list)
cases.append(feat(4, {"type":"Polygon","coordinates":[
    ring([P(0,0),P(4,0),P(4,4),P(0,4),P(0,0)]),
    ring([P(1,1),P(1,3),P(3,3),P(3,1),P(1,1)]),
    ring([P(1.5,1.5),P(2.5,1.5),P(2.5,2.5),P(1.5,2.5),P(1.5,1.5)]),
]}))
# F5 near-duplicate consecutive points (1e-7 apart) in exterior
cases.append(feat(5, {"type":"Polygon","coordinates":[
    ring([P(0,0),P(1,0),[base+1.0000001,46.0],P(1,0.5),P(0,0.5),P(0,0)]),
]}))
# F6 pinch where loop is a "tail": square plus loop segment leaving pinch and returning
cases.append(feat(6, {"type":"Polygon","coordinates":[
    ring([P(0,0),P(3,0),P(3,3),P(0,3),P(0,0)]),
]}))
# F6b: exterior visiting corner (3,3) twice with a small loop outside
cases.append(feat(7, {"type":"Polygon","coordinates":[
    ring([P(0,0),P(3,0),P(3,3),P(3.5,3.5),P(3,3),P(2,3),P(0,3),P(0,0)]) if False else
    ring([P(0,0),P(3,0),P(3,3),P(3.5,3.5),P(4,3),P(3,3),P(0,3),P(0,0)]),
]}))
fc={"type":"FeatureCollection","features":cases}
with open("evidence/phase-a-fix/synth/in.geojson","w") as f: json.dump(fc,f)
print("wrote", len(cases))
