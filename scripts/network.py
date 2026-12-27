"""Build the German extract of the PyPSA-Eur OSM network. ODbL 1.0, see SOURCES.md."""
import csv
import io
import json
import re
import urllib.request
from pathlib import Path

OUT = Path("public")
OUT.mkdir(exist_ok=True)
URLS = ("https://data.pypsa.org/workflows/eur/osm/0.8/", "https://zenodo.org/records/23896564/files/")
def read(name):
    for base in URLS:
        try:
            with urllib.request.urlopen(base+name+".csv",timeout=30) as f:
                txt=f.read().decode("utf-8-sig")
            dialect=csv.Sniffer().sniff(txt[:4096], delimiters=",;\t")
            table=list(csv.DictReader(io.StringIO(txt),dialect=dialect))
            if len(table)>100:
                print(name,len(table),str(table[0])[:280])
                return table
        except Exception as error:
            print(name,str(error)[:160])
    raise ValueError(f"{name} not available")

def build():
    buses=read("buses")
    lines=read("lines")
    def trim(x):
        return str(x or "").strip("' \"")
    def xy(row):
        return [round(float(row[k]),3) for k in ("x","y")]
    points={trim(b.get("bus_id",b.get("name"))):xy(b) for b in buses if trim(b.get("country"))=="DE"}
    grid=[]
    for row in lines:
        a,b=[trim(row[k]) for k in ("bus0","bus1")]
        if a not in points or b not in points: continue
        if trim(row.get("under_construction")).lower() in ["t","true","1"]: continue
        kv=round(float(row.get("voltage",row.get("v_nom",0))))
        if kv>=1000: kv=round(kv/1000)
        if kv < 200: continue
        geom=row.get("geometry") or ""
        coords=[[round(float(x),3),round(float(y),3)] for x,y in re.findall(r"([0-9.]+) +([0-9.]+)",geom)]
        if len(coords)<2: coords=[points[a],points[b]]
        if (coords[0][0]-points[a][0])**2+(coords[0][1]-points[a][1])**2 > (coords[-1][0]-points[a][0])**2+(coords[-1][1]-points[a][1])**2:
            coords.reverse()
        if coords[0]!=points[a]: coords.insert(0,points[a])
        if coords[-1]!=points[b]: coords.append(points[b])
        grid.append([kv,coords,round(float(row["x"]),5)])
    if len(grid)<300: raise ValueError(f"Only {len(grid)} lines")
    (OUT/"network.json").write_text(json.dumps(grid,separators=(",",":")))
    print("Network:",len(grid),"lines")
if __name__=="__main__":
    try: build()
    except Exception as exc:
        print("Network extract unavailable",exc)
        (OUT/"network-status.json").write_text(json.dumps({"available":False,"reason":str(exc)[:160]}))
