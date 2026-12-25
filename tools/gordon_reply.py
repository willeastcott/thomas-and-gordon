"""Shape keys for Gordon, retaining the actual casting and UV chart from Railway.blend."""
import bpy
import numpy as np

# Half width, upper lip level, corner lift, opening, purse, enamel, asymmetry.
# Gordon holds a low, tight mouth. His final smile anticipates the next faceplate.
POSES = {
    'Basis':   (.343, -.494, -.123, .041,  .000, .000, .000),
    'Hurry':   (.347, -.454, -.116, .195,  .005, .031, .000),
    'Spread':  (.378, -.474, -.078, .106, -.001, .042, .004),
    'Up':      (.300, -.452, -.103, .218,  .020, .000, .000),
    'Press':   (.322, -.510, -.094, .005,  .017, .000, .000),
    'You':     (.174, -.460, -.081, .173,  .051, .000, .000),
    'Oh':      (.239, -.463, -.079, .182,  .033, .000, .005),
    'Tongue':  (.332, -.485, -.054, .081,  .009, .032, .009),
    'Worry':   (.337, -.469, -.058, .166,  .011, .026, .009),
    'Aside':   (.380, -.539,  .029, .028,  .004, .000, .028),
    'I':       (.369, -.466, -.044, .224,  .005, .041, .018),
    'Will':    (.390, -.490,  .011, .128,  .000, .055, .019),
    'Finish':  (.403, -.521,  .047, .099,  .002, .051, .022),
    'Smirk':   (.431, -.565,  .108, .096,  .000, .068, .015),
    'Laugh':   (.424, -.495,  .055, .215,  .007, .063, .011),
    'Broad':   (.402, -.482,  .033, .172,  .008, .043, .020),
    'Bite':    (.351, -.493, -.011, .051,  .000, .045, .013),
    'Closed':  (.356, -.526,  .031, .005,  .019, .000, .015),
    'Hum':     (.367, -.548,  .061, .007,  .034, .000, .021),
    'Heave':   (.235, -.445, -.087, .246,  .033, .000, .000),
    'Weary':   (.302, -.528, -.077, .089,  .003, .000, .000),
    'Rest':    (.313, -.551, -.051, .025,  .001, .000, .000),
    'Gasp':    (.234, -.473, -.015, .212,  .019, .000, .000),
    'Grin':    (.456, -.557,  .124, .136,  .000, .101, .000)
}

def ease(x):
    t = np.clip(x, 0, 1)
    return t*t*(3-2*t)

def gordon(root, mouth_pocket):
    # Read a copy of the sculpt. No edits to the master, its eyes or its AO.
    with bpy.data.libraries.load(str(root/'models'/'Railway.blend')) as (_, data):
        data.meshes = ['Gordon  •  '+mood for mood in ('sour','tired')]
    original, tired = data.meshes
    radius, front, centre = 1.183, -5.651, 3.246
    side = 145
    n = side*side
    coords = np.array([v.co[:] for v in original.vertices])
    tint = np.array([v.color[:] for v in original.color_attributes['Tint'].data])
    x0, z0, h0 = ((coords[:n] - [0,front,centre]) / radius).T[[0,2,1]].reshape(3,side,side)
    h0 = -h0
    assert len(coords)==n+8*(side-1) and abs(x0[72,72])<1e-5
    rim = [tuple(p.vertices) for p in list(original.polygons)[144*144:]]
    def depth(source):
        return (front-np.array([v.co.y for v in source.vertices[:n]]).reshape(side,side))/radius
    tired_h = depth(tired)
    bpy.data.meshes.remove(original)
    bpy.data.meshes.remove(tired)

    # Invert the original square-to-disc projection to sample the casting
    # beneath the moving lip rolls. Only the skin around the mouth is remeshed.
    def sample(field,x,z):
        diff = x*x-z*z
        u = np.sign(x)*np.sqrt(np.maximum(0,(2+diff-np.sqrt(np.maximum(0,(2+diff)**2-8*x*x)))/2))
        v = z/np.sqrt(1-.5*u*u)
        i = np.interp(u, x0[72], np.arange(side))
        j = np.interp(v, z0[:,72], np.arange(side))
        a,b = np.minimum(i.astype(int),143),np.minimum(j.astype(int),143)
        s,t = i-a,j-b
        return (1-t)*((1-s)*field[b,a]+s*field[b,a+1])+t*((1-s)*field[b+1,a]+s*field[b+1,a+1])

    def lips(p,x):
        w,high,bend,gap,_,_,tilt = p
        k = np.minimum(1,abs(x/w))
        smile = ease((bend+.035)/.15)
        crest = .019*np.exp(-((k-.346)/.286)**2)-.009*np.exp(-(k/.23)**2)
        arch = -.007*np.exp(-(k/.124)**2)+.013*np.exp(-((k-.875)/.105)**2)-.009*k**16
        line = high+bend*k**(2+.28*smile)+tilt*np.clip(x/w,-1,1)
        rounding = ease((.31-w)/.12)
        cupid = (1-smile)*crest*(1-.88*rounding)+smile*arch
        if p == POSES['Rest']: cupid *= .25
        # Keep the twin peaks characteristic of Gordon on his upper lip.
        # Release the chin in a continuous arc as the jaw comes down.
        opening = gap*(1-k*k)**(.86+.63*smile-.32*rounding)
        lower = line-opening+cupid*(1-.94*ease((gap-.041)/.084)*(1-k**6))
        return line+cupid,lower

    def sculpt(p,x,z):
        w,_,bend,gap,purse,_,_ = p
        u,l = lips(p,x)
        end = lips(p,np.sign(x)*w)[0]
        t = x/w
        smile = ease((bend+.035)/.15)
        f = -.043*np.exp(-((abs(x)-w)/.071)**2-((z-end)/.048)**2)
        f += .016*np.exp(-((z-u-.029)/.031)**2-(t/.87)**8)
        f -= .022*np.exp(-((z-u+.013)/.041)**2-(t/1.03)**12)
        f += (.045+.045*smile)*np.exp(-((z-l+.055)/.060)**2-(t/.811)**6)
        f -= (.029-.013*ease((gap-.041)/.115))*np.exp(-((z-l+.122)/.035)**2-(t/.773)**8)
        f -= .018*smile*np.exp(-((abs(x)-w-.023)/.064)**2-((z-end+.043-.43*(abs(x)-w))/.019)**2)
        f -= .034*np.exp(-(x/.019)**2-((z+.437)/.165)**2)*ease((z-u+.011)/.048)
        f += purse*np.exp(-(t/.94)**4-((z-(u+l)/2)/.142)**4)
        return f

    rest = POSES['Basis']
    neutral = h0-sculpt(rest,x0,z0)
    # Duplicate only the vertices between the two corners. Adjacent polygons
    # continue to share their normals across the cheeks and around the chin.
    row, span = 32, 37
    left,right = 72-span,72+span
    ids = np.arange(n).reshape(side,side)
    lower = ids[row,left:right+1]
    upper = lower.copy()
    upper[1:-1] = len(coords)+np.arange(2*span-1)
    upper_grid = ids[row:].copy()
    upper_grid[0,left:right+1] = upper
    u0 = x0[row]
    k = np.clip(u0/u0[right],-1,1)
    edge = 1-ease((abs(u0)-u0[right])/.25)
    # The old socket was painted black where the sphere hid the surface.
    # That skin now rolls over the eye, so carry the cheek tone over it.
    a = abs(x0)
    socket = ease((a-.155)/.102)*ease((.885-a)/.126)*ease((z0-.158)/.081)*ease((.699-z0)/.145)
    around = np.hypot(a-.469,z0-.245)
    shade = 1-.22*np.exp(-((around-.306)/.080)**2)
    rgb = tint[:n,:3].reshape(side,side,3)
    rgb += socket[:,:,None]*(shade[:,:,None]*[.326,.324,.368]-rgb)
    colors = np.vstack((tint,tint[lower[1:-1]]))
    def section(p,top):
        start,stop = (row,48) if top else (8,row+1)
        x,z = x0[start:stop],z0[start:stop]
        weight = (1-abs(np.arange(start,stop)-row)/(15 if top else 24))[:,None]
        # Smoothly clamp movement around the roots of the nose and chin.
        weight = (weight*.62+ease(weight)*.38)*edge
        dst = lips(p,k*p[0])[0 if top else 1]
        xx = x+weight*(p[0]-u0[right])*k
        zz = z+weight*(dst-z0[row])
        hh = sample(neutral,xx,zz)+sculpt(p,xx,zz)
        hh += .019*(p[3]-.041)/.18*np.exp(-((abs(xx)-.33)/.19)**2-((zz+.447)/.092)**2)
        # Remap the seam in the original AO so the dark line sits in the pocket.
        pad = (1-ease((abs(k)-.77)/.23))*.023
        vz = z+weight*(lips(rest,k*rest[0])[0 if top else 1]-z0[row]+(pad if top else -pad))
        vx = x+weight*(rest[0]-u0[right])*k
        return (upper_grid[:stop-start] if top else ids[start:stop]), xx,zz,hh,vx,vz

    # Keep the nasal fold, then fade its shadow over the closing lids.
    # Project onto clean skin either side of the fold in the fixed AO.
    lift = ease((z0-.082)/.292)
    brow_v = .5+.482*np.minimum(z0,.112)
    bridge_u = .418+.402*x0*(1-.63*lift)
    cheek_u = .418+.402*(x0+np.sign(x0)*lift*np.maximum(0,.456-a)*.64)
    def eye_uvs(mesh,layer):
        for poly in mesh.polygons:
            if max(poly.vertices)>=n or poly.center.z<centre+.07*radius: continue
            if abs(poly.center.x)/radius<.215: continue
            for i in poly.loop_indices:
                v=mesh.loops[i].vertex_index
                layer.data[i].uv=(cheek_u.flat[v],brow_v.flat[v])

    # Roll the lid down over just the exposed part of the working sphere.
    # The cheek ledge stays proud of it, at precisely its original depth.
    r2 = (a-.469)**2+(z0-.245)**2
    sphere = .052+np.sqrt(np.maximum(0,.291**2-r2))
    shell = sphere+.020
    ledge = .242+.014*np.cos((a-.489)*9)-.026*np.exp(-((a-.219)/.112)**2)
    overlap = ease((z0-ledge+.061)/.026)*ease((.094-r2)/.016)
    delta = shell-h0
    cap = .5*(delta+np.sqrt(delta**2+.00082))*overlap
    top = .41-.666*(a-.469)**2
    eyelids = {'Heavy':tired_h}
    for level,name in [(.65,'Drowsy'),(.35,'Droop'),(0,'Sleeping')]:
        margin = ledge-.08+level*(top-ledge+.08)
        amount = ease((z0-margin+.014)/.041)
        eyelids[name] = np.maximum(h0+cap*amount,h0+level*(tired_h-h0))
    # When alert, Gordon's forehead stays still. Roll the same shell from
    # the top of the open eye without raising the tired brow ridge.
    region = ease((z0-.173)/.046)*ease((a-.12)/.055)*ease((.935-a)/.105)
    blink = {}
    for level,name in [(.22,'BlinkLow'),(.56,'BlinkMid'),(.8,'BlinkHigh')]:
        margin = ledge+level*(.471-.78*(a-.469)**2-ledge)
        blink[name] = h0+region*cap*ease((z0-margin+.024)/.041)
    for name in eyelids:
        # Keep the lower face and the wedge of the nose rigid.
        eyelids[name] = h0+(eyelids[name]-h0)*region

    # The overhanging brow is convex. A straight interpolation from the
    # lowest to the highest position would travel through the porcelain.
    arches = {f'Arch{side}{step}': (sign,step/3)
              for side,sign in [('Left',-1),('Right',1)] for step in (1,2,3)}
    def shape(name):
        p = POSES.get(name,rest)
        xyz = np.vstack((coords,coords[lower[1:-1]]))
        relief = eyelids.get(name,h0)
        if name in eyelids or name in blink:
            xyz[:n,1] = front-radius*blink.get(name,relief).ravel()
        tex = np.full((len(xyz),2),(.421,.924))
        tex[:n] = np.column_stack((bridge_u.ravel(),brow_v.ravel()))
        for top in (False,True):
            ix,x,z,h,vx,vz = section(p,top)
            dx,dz = np.diff(x,axis=1)[:-1],np.diff(z,axis=1)[:-1]
            determinant = dx*np.diff(z,axis=0)[:,:-1]-dz*np.diff(x,axis=0)[:,:-1]
            assert determinant.min()>0, f'Fold in the lip surface of {name}'
            xyz[ix] = np.stack((radius*x,front-radius*h,centre+radius*z),axis=-1)
            tex[ix] = np.stack((.418+.402*vx,.5+.482*vz),axis=-1)
        verts,uv,paint = xyz.tolist(),tex.tolist(),colors.tolist()
        faces = list(rim)
        def patch(lines,reverse=False):
            for first,last in zip(lines,lines[1:]):
                for i in range(len(first)-1):
                    q = (first[i],first[i+1],last[i+1],last[i])
                    faces.append(q[::-1] if reverse else q)
        if name=='Basis':
            patch(ids[:row+1].tolist())
            patch(upper_grid.tolist())
        def add(x,z,h,color,tex=(.421,.924)):
            verts.append((radius*x, front-radius*h, centre+radius*z))
            uv.append(tex)
            paint.append((*color,1))
            return len(verts)-1
        def border(indices):
            return ((xyz[indices]-[0,front,centre])/[radius,-radius,radius])[:,[0,2,1]]
        mouth_pocket(add,patch,border(lower),border(upper),p[0],p[3],p[5],name in ('Tongue','Finish'),(.418,.249))
        brow_start = len(verts)
        for sign in (-1,1):
            strips = []
            t = np.linspace(0,1,33)
            x = sign*(.227+.308*t)
            crest = .032*np.sin(np.pi*t)**1.11+.012*np.sin(2*np.pi*t)
            thick = .002+.062*np.sin(np.pi*t)**.97*(1.09-.25*t)
            for s in (-1,-.77,0,.77,1):
                z = .575+crest+.144*(t-.5)-.071*(1-t)+.5*thick*s
                if name == 'Knit': z -= .034-.023*t
                if name in arches and sign==arches[name][0]:
                    z += (.136-.110*t)*arches[name][1]
                if name=='Surprise':
                    z=.669+crest-.036*(t-.5)+.5*thick*s
                if name in eyelids:
                    u = {'Heavy':0, 'Drowsy':.39, 'Droop':.73, 'Sleeping':1}[name]
                    x = sign*(.227+.308*t+u*(.012+.011*t))
                    z=(.639+crest-.174*(t-.5)+.5*thick*s)*(1-u)
                    z+=(.713+.024*np.sin(np.pi*t)-.048*t+.5*s*(.004+.049*np.sin(np.pi*t)**.59))*u
                depth = sample(relief,x,z)+.014-.016*abs(s)**6
                strips.append([add(a,b,c,(.0152,.011,.0152)) for a,b,c in zip(x,z,depth)])
            patch(strips, sign<0)
        return verts,faces,paint,uv,brow_start
    return shape, [*list(POSES)[1:],'Knit',*arches,'Surprise',*blink], eyelids, eye_uvs
