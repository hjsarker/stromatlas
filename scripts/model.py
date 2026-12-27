"""Generate two unit transfer patterns for a transparent offshore-only scenario.

Input: German AC lines from network.py. Output: kV, geometry, North and Baltic
unit factors. Physical coordinates are never converted into live line readings.
"""
from pathlib import Path
import math
import json
import sys
import numpy as np

def simplify(p,eps=.009):
    if len(p)<3: return p
    x,y=p[0]
    dx,dy=p[-1][0]-x,p[-1][1]-y
    max_d=eps**2
    best=0
    for i,(a,b) in enumerate(p[1:-1],1):
        a,b=a-x,b-y
        f=min(1,max(0,(a*dx+b*dy)/(dx*dx+dy*dy or 1)))
        dist=(a-f*dx)**2+(b-f*dy)**2
        if dist>max_d: best=i;max_d=dist
    if not best: return [p[0],p[-1]]
    return simplify(p[:best+1])[:-1]+simplify(p[best:])

def build(data):
    # Collapse voltage layers at the same station. Exclude islands from the solve.
    adj={}
    edges=[]
    for kv,points,reactance in data:
        a,b=tuple(points[0]),tuple(points[-1])
        if reactance<=0 or a==b: continue
        adj.setdefault(a,set()).add(b)
        adj.setdefault(b,set()).add(a)
        edges.append((a,b,kv,kv**2/reactance,points))
    unseen=set(adj)
    components=[]
    while unseen:
        group=set()
        todo=[unseen.pop()]
        while todo:
            i=todo.pop()
            group.add(i)
            todo.extend(unseen & adj[i])
            unseen-=adj[i]
        components.append(group)
    core=max(components,key=len)
    nodes=sorted(core)
    ix={a:k for k,a in enumerate(nodes)}
    n=len(nodes)
    print(f"{n} of {len(adj)} nodes in largest connected component")
    L=np.zeros((n,n))
    for a,b,_,g,_ in edges:
        if a not in core: continue
        i,j=ix[a],ix[b]
        L[i,i]+=g
        L[j,j]+=g
        L[i,j]-=g
        L[j,i]-=g
    # Uniform withdrawal across connected buses. Equal shares at representative
    # coastal substations. This is a sensitivity experiment, not load estimation.
    p=np.full((n,2),-1/n)
    for k,locations in enumerate([[(7.23,53.42),(7.94,53.53),(9.15,53.93)],[(12.6,54.15),(13.58,54.1)]]):
        for x,y in locations:
            here=min(nodes,key=lambda c:((c[0]-x)*.6)**2+(c[1]-y)**2)
            p[ix[here],k]+=1/len(locations)
            print("Coastal proxy",here)
    theta=np.zeros_like(p)
    theta[1:]=np.linalg.solve(L[1:,1:],p[1:])
    assert np.max(abs(L@theta-p))<1e-6
    out=[]
    for a,b,kv,g,points in edges:
        factors=(theta[ix[a]]-theta[ix[b]])*g if a in core else [0,0]
        if not all(map(math.isfinite,factors)):raise ValueError("Non-finite transfer")
        out.append([kv,simplify(points),*[round(float(f),6) for f in factors]])
    print(len(out),"lines,",sum(bool(a or b) for _,_,a,b in out),"on modeled network")
    return out

if __name__=="__main__":
    result=build(json.loads(Path(sys.argv[1] if len(sys.argv)>1 else 'public/network.json').read_text()))
    Path('public/grid.json').write_text(json.dumps(result,separators=(',',':')))
