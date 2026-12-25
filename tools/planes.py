"""Audit same-facing triangle overlaps on the evaluated Blender parts."""
from pathlib import Path
import numpy as np
import shapely
import re
from collections import defaultdict

root=Path(__file__).resolve().parents[1]/'.work'/'surfaces'

def overlaps(v,f):
    tri=v[f].astype('d')
    n=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    area=np.linalg.norm(n,axis=1)
    n/=np.maximum(area[:,None],1e-14)
    d=np.sum(n*tri[:,0],axis=1)
    key=np.round(np.column_stack((n,d))*5000).astype('i').view('V16').ravel()
    ids=np.argsort(key)
    offsets=np.flatnonzero(key[ids[1:]]!=key[ids[:-1]])+1
    bounds=np.r_[0,offsets,len(ids)]
    starts=np.repeat(bounds[:-1],np.diff(bounds))
    order=np.arange(len(key))
    rows=np.repeat(order,order-starts)
    begin=np.cumsum(order-starts)-(order-starts)
    a=ids[rows]
    b=ids[starts[rows]+np.arange(len(rows))-begin[rows]]
    # Ignore coincident edges, backfaces and zero-area bevel triangles.
    ok=(area[a]>2e-7)&(area[b]>2e-7)
    a,b=a[ok],b[ok]
    for axis in range(3):
        hi=tri[:,:,axis].max(axis=1)
        lo=tri[:,:,axis].min(axis=1)
        ok=(np.abs(n[a,axis])>.99999)|(np.minimum(hi[a],hi[b])-np.maximum(lo[a],lo[b])>1e-6)
        a,b=a[ok],b[ok]
    if not len(a): return None
    # Use the same projection across the whole quantized plane. The two
    # triangles of a 45-degree face can differ by one rounding bit.
    axis=np.argmax(np.abs(np.rint(n*5000)),axis=1)
    t2=np.take_along_axis(tri,((axis[:,None]+[1,2])%3)[:,None,:],axis=2)
    overlap=shapely.area(shapely.intersection(shapely.polygons(t2[a]),shapely.polygons(t2[b])))
    indices=overlap>2e-7
    if not indices.any(): return None
    return a[indices],b[indices],overlap[indices],t2

def inspect(name,v,f,owner,labels):
    pairs=overlaps(v,f)
    if pairs is None: return
    a,b,overlap,_=pairs
    result=defaultdict(float)
    for i in range(len(a)):
        pair=sorted(re.sub(r'\.\d{3,}$','',str(labels[owner[j]])) for j in (a[i],b[i]))
        result[tuple(pair)]+=overlap[i]
    for (p,q),s in sorted(result.items(),key=lambda x:-x[1]):
        if s>2e-6: print(f'{name:14s} {s:10.6f}  {p} / {q}')

def trim(v,n,c,f):
    """Keep the later layer and cut its footprint out of the lower one.

    Both faces must be on the same plane and point in the same direction.
    No offsets on shared edges and no depth bias on the resulting meshes.
    """
    pairs=overlaps(v,f)
    if pairs is None: return v,n,c,f
    a,b,_,xy=pairs
    cuts=defaultdict(set)
    for low,high in zip(np.minimum(a,b),np.maximum(a,b)):
        cuts[low].add(high)
    keep=np.ones(len(f),bool)
    vertices=[]
    normals=[]
    colors=[]
    for i,occluders in cuts.items():
        keep[i]=False
        region=shapely.polygons(xy[i])
        masks=shapely.polygons(xy[sorted(occluders)])
        rest=region.difference(shapely.union_all(masks))
        if rest.area < 1e-8: continue
        tess=shapely.constrained_delaunay_triangles(rest)
        basis=np.column_stack([xy[i],np.ones(3)])
        for part in tess.geoms:
            if part.area < 1e-8: continue
            coords=shapely.get_coordinates(part)[:3]
            weights=np.column_stack([coords,np.ones(3)]) @ np.linalg.inv(basis)
            if np.linalg.det(weights)<0: weights=weights[::-1]
            vertices.append(weights@v[f[i]])
            normals.append(weights@n[f[i]])
            colors.append(weights@c[f[i]])
    if not vertices: return v,n,c,f[keep]
    new=np.arange(3*len(vertices),dtype=np.int32).reshape(-1,3)+len(v)
    def extend(x,extra):
        return np.concatenate([x,*extra]).astype('f')
    return extend(v,vertices),extend(n,normals),extend(c,colors),np.concatenate((f[keep],new))

if __name__=='__main__':
    for path in sorted(root.glob('*.npz')):
        data=np.load(path)
        inspect(path.stem, data['v'],data['f'],data['owner'],data['labels'])
