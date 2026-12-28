"""Build both dialogue rigs with blender -b --factory-startup --python tools/reply.py."""
import bpy
import math
import sys
from math import exp, sin, cos, pi, sqrt
from pathlib import Path
import numpy as np

root = Path(__file__).resolve().parents[1]
preview = root / 'previews'
preview.mkdir(exist_ok=True)
(root / '.work').mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0

# All distances are in units of Thomas's face radius. The corners, cutting
# edges and lip rolls have the same vertex indices throughout the performance.
#               half width, height, corner fall, opening, purse, teeth, bias
poses = {
    'Basis':     (.384, -.470, -.143, .030,  .000, .000, .000),
    'Hurry':     (.348, -.421, -.111, .191,  .011, .000, .008),
    'Spread':    (.387, -.438, -.091, .096, -.001, .039, .011),
    'Up':        (.318, -.412, -.109, .217,  .025, .000, .005),
    'Press':     (.348, -.478, -.110, .006,  .021, .000, .006),
    'Round':     (.220, -.435, -.074, .163,  .051, .000, .004),
    'Sibilant':  (.361, -.448, -.077, .068,  .003, .046, .003),
    'Self':      (.396, -.401, -.127, .213,  .000, .043, .020),
    'Tongue':    (.363, -.427, -.105, .121,  .005, .029, .012),
    'LipBite':   (.341, -.442, -.099, .049,  .001, .045, .008),
    # Keep lifted corners even on closed consonants when teasing Gordon.
    'Cheeky':    (.412, -.526,  .125, .043,  .002, .004, .048),
    'Grin':      (.455, -.500,  .126, .112,  .000, .094, .006),
    'Laugh':     (.434, -.441,  .067, .238,  .005, .051, .017),
    'Bright':    (.413, -.472,  .061, .167,  .003, .042, .025),
    'Closed':    (.387, -.506,  .074, .005,  .018, .000, .023),
    'Who':       (.193, -.442, -.033, .148,  .055, .000, .005),
    'Oh':        (.203, -.390, -.099, .233,  .047, .000, .002),
    'Yawn':      (.208, -.325, -.100, .315,  .034, .000, .000),
    'Shout':     (.355, -.371, -.095, .295,  .011, .023, .008),
    'Gasp':      (.192, -.411, -.124, .264,  .025, .000, .000),
    'Weary':     (.305, -.452, -.123, .091,  .005, .000, .000),
    'Pant':      (.287, -.394, -.132, .212,  .024, .000, .000),
    'Sigh':      (.283, -.413, -.104, .135,  .015, .000, .004),
    'SleepSmile':(.317, -.474,  .062, .034,  .007, .000, .000),
    'Sip':       (.163, -.494, -.018, .046,  .051, .000, .000)
}
def g(x, y, w, h):
    return exp(-(x/w)**2 - (y/h)**2)

def smooth(t):
    t = max(0, min(1, t))
    return t*t*(3-2*t)

def spent_lids(a):
    # The upper lid slopes away from the nose on the worn-out casting.
    u = a-.405
    return .284-.505*u-.112*u*u, .021+1.35*u*u+.08*u

def spent_surface():
    # Keep the worn-out cheeks, brow ridge and folds. Undo the aperture
    # from faces.py at the original vertices, before resampling the grid.
    # The moving rim loops below will cut the new opening.
    with bpy.data.libraries.load(str(root/'models'/'Thomas.blend')) as (_, data):
        data.meshes = ['Faceplate exhausted']
    original=data.meshes[0]
    assert len(original.vertices)==145*145+8*144
    radius,front,height=original['face_fit']
    heights=[]
    for v in original.vertices[:145*145]:
        a,z = abs(v.co.x)/radius,(v.co.z-height)/radius
        top,bottom = spent_lids(a)
        aperture = smooth((top-z+.014)/.05)*smooth((z-bottom+.02)/.055)*smooth((a-.123)/.066)
        heights.append((front-v.co.y)/radius+.212*aperture*smooth((.936-a)/.273))
    bpy.data.meshes.remove(original)
    def depth(x,z):
        d=2+x*x-z*z
        u=math.copysign(sqrt(max(0,(d-sqrt(max(0,d*d-8*x*x)))/2)),x)
        i=72*(1+u)
        j=72*(1+z/sqrt(1-.5*u*u))
        a,b=min(int(i),143),min(int(j),143)
        s,t=i-a,j-b
        k=b*145+a
        return (1-t)*((1-s)*heights[k]+s*heights[k+1])+t*((1-s)*heights[k+145]+s*heights[k+146])
    return depth,radius,front,height

spent,face_radius,face_front,face_height = spent_surface()

# Heights at the centre of each eye (top, bottom), brow height and slope.
# The meeting line is below the pupil. The upper lid does most of the work.
lid_keys = {
    'Sleeping': (.111,.111,.582,-.030),
    'Stir':     (.157,.090,.612,-.036),
    'Waking':   (.232,.065,.658,-.076),
    'Rousing':  (.375,.020,.685,-.052),
    'Retract':  (.432,-.009,.669,-.048)
}

def eye_row(a, row, span, z, pose):
    # Reserve the same two loops for the lid rims in every key. The strip
    # between them folds behind the eye as the upper rim rolls upwards.
    # This moves the contour itself instead of fading between two reliefs.
    u = a-.411
    if abs(u)>=.314 or not 16<row<67: return z
    t = min(1,(u/.238)**2)
    arc = sqrt(max(.045,1-t))
    open_top,open_bottom = .229+.242*arc,.229-.238*arc
    if pose=='Spent':
        hi,lo = spent_lids(a)
        top = hi+.010
        bottom = min(lo-.004,top-.012)
    elif pose in ('Rousing','Retract'):
        # The corners withdraw first. Keep the centre of each margin on
        # the ball while the ends travel out past the circular opening.
        hi,lo,_,_ = lid_keys[pose]
        top = min(open_top,hi-(.100 if pose=='Rousing' else .073)*t)
        bottom = max(open_bottom,lo+.105*t)
    elif pose in lid_keys:
        hi,lo,_,_ = lid_keys[pose]
        corner = .174
        top = hi+(corner-hi)*t
        bottom = lo+(corner-lo)*t
        # A finite fold even with the lids shut keeps the normals stable.
        spacing = .004 if pose=='Sleeping' else .009
        top += spacing
        bottom -= spacing
    else:
        top,bottom = open_top,open_bottom
    if row<=30:
        start = span*(-.25+1.25*3/67)
        target = start+(bottom-start)*(row-16)/14
    elif row>=43:
        end = span*(-.25+1.25*54/67)
        target = top+(end-top)*(row-43)/24
    else:
        f = (row-30)/13
        target = bottom+(top-bottom)*(.16*f+.84*smooth(f))
    return z+(target-z)*smooth((.314-abs(u))/.073)

def cover_eye(a,z,h,row,pose):
    u = a-.403
    r2 = u*u+(z-.217)**2
    if r2>=.122 or not 16<row<67: return h
    # The upper and lower margins follow the .256-radius eye at depth .092.
    inset = min(row-30,43-row)
    if pose=='Spent':
        # Turn only the strip between the two rims behind the eye.
        fold = smooth((inset+.35)/4.3)*smooth((.258-abs(u))/.052)
        return h-.212*fold
    if pose in ('Rousing','Retract'):
        # Keep a thin, rounded edge up to the intersection of the ball
        # with the socket. The lower lid finishes its shorter arc first.
        clearance = .256**2-r2-(h-.092)**2
        shell = .092+sqrt(max(0,.268**2-r2))
        thickness = max(0,shell-h)*smooth((clearance+.007)/.010)
        if pose=='Retract':
            thickness *= smooth((.180-abs(u))/.059)*smooth((z-.217)/.10)
        fold = smooth((inset+.30)/3.7)
        return h+thickness*(1-fold)
    s = .276**2-r2
    dome = .092+sqrt(.5*(s+sqrt(s*s+.00036)))
    # Flatten the shell into the cheek instead of tracing the steep
    # underside of the sphere. Let the corners settle into the socket.
    cheek = smooth((.253-z)/.212)
    dome += (.25+.59*cheek)*(.371-1.11*r2-dome)
    d = dome-h
    pad = .5*(d+sqrt(d*d+.0021))*smooth((.122-r2)/.081)
    if pose=='Sleeping':
        # The closed crease is shallow enough to keep the sphere covered.
        return h+pad-.004*smooth(inset/6)*smooth((.24-abs(u))/.07)
    fold = smooth((inset+.3)/(6.6 if pose=='Stir' else 4.7))*smooth((.262-abs(u))/.058)
    rim = .003*g(u,inset+1,.194,2.1)
    return h+pad*(1-fold)+rim

def face(pose):
    w, top, bend, gap, purse, tooth, tilt = poses.get(pose, poses['Basis'])
    alert = pose == 'Lift'
    cross = pose == 'Scowl'
    lidded = pose in lid_keys or pose=='Spent'
    verts, faces, colors, uv = [], [], [], []
    def add(x,z,h, color, tex=(.421,.924)):
        verts.append((face_radius*x, face_front-face_radius*h, face_height+face_radius*z))
        colors.append((*color, 1))
        uv.append(tex)
        return len(verts)-1

    # Start with the same relief as the master castings in tools/faces.py.
    def surface(x,z):
        a = abs(x)
        h = .05+.212*(max(0,1-x*x-z*z))**.45
        de = math.hypot(a-.403,z-.217)
        h -= .091*exp(-(de/.287)**4)
        h += .024*exp(-((de-.312)/.059)**2)
        h += .038*g(a-.403,z-.55,.28,.13)
        h += .052*g(x,z+.706,.36,.15)
        h += .134*g(a-.553,z+.202,.275,.222)+.039*g(a-.345,z+.275,.25,.20)
        h += .092*g(x,z-.078,.132,.24)
        r = (x/.235)**2+((z+.089)/.176)**2
        button = .218*sqrt(.5*(1-r+sqrt((1-r)**2+.035)))
        h += button
        h += .038*g(a-.173,z+.139,.082,.07)-.024*g(a-.136,z+.209,.047,.025)
        h -= .023*g(x,z+.263,.149,.032)
        h += .021*(gap/.21)*g(a-.487,z+.281,.203,.182)
        h += .008*cross*g(a-.364,z-.49,.205,.112)
        if pose=='Spent':
            # Carry the folds into his cheeks, tapering the transfer off
            # before the old mouth so that the lip rolls stay independent.
            nose=smooth((z+.287)/.113)
            cheeks=smooth((z+.706)/.272)*smooth((a-.218)/.184)
            weight=max(nose,cheeks)*smooth((.98-x*x-z*z)/.12)
            if weight: h+=weight*(spent(x,z)-h)
            h+=.051*g(x,z+.375,.234,.096)+.061*g(x,z+.609,.293,.177)
            h-=.038*g(a-.231+.305*(z+.196),z+.434,.051,.182)
        # Round the steep shoulder of the button into the bridge on both
        # sides. Apply the same correction to the resampled tired casting.
        blend = smooth((z+.14)/.14)*smooth(2.6-r)
        return h+blend*(.219/sqrt(1+r+8*r**3)-button)

    def eye_shift(x,z):
        # Move the skin under the painted brow with it, including its AO.
        t = min(1,max(0,(abs(x)-.208)/.373))
        line = .586+.177*(t-.5)+.04*sin(pi*t)
        rise = (.103-.069*t)*(1 if x>0 else .7)*alert - (.058-.031*t)*cross
        return z+rise*g(z-line,abs(x)-.39,.153,.322)*smooth((z-.37)/.12)

    def skin(x,z):
        a = abs(x)
        eye = math.hypot(a-.403,z-.217)
        shade = 1-.238*g(a-.403,z-.217,.262,.248)-.21*g(a-.384,z+.613,.072,.048)
        shade -= .061*exp(-((eye-.218)/.077)**2)+.32*g(x,z+.277,.166,.054)
        shade -= .125*g(a-.224,z+.122,.055,.123)
        warm = .061*g(a-.591,z+.209,.23,.153)
        return tuple(v*shade for v in (.506+warm,.524-warm*.4,.538-warm*.6))

    def patch(rows, reverse=False):
        for row, nxt in zip(rows,rows[1:]):
            for i in range(len(row)-1):
                f = (row[i], row[i+1], nxt[i+1], nxt[i])
                faces.append(f[::-1] if reverse else f)

    # Offset a split row on the lower face to make a real aperture. Intermediate
    # loops carry the two lip rolls into the cheeks while the nose stays put.
    columns, corner = 54, 14
    def column(i):
        u = (abs(i)-corner)/(columns-corner)
        s = 1 if i>=0 else -1
        k = sin(min(1,abs(i)/corner)*1.32)/sin(1.32)
        x0 = .384*k if u<=0 else .384+.616*sin(u*pi/2)
        pull = 1-smooth(u/.5)
        x = x0+(w-.384)*k*pull
        span = sqrt(max(0,1-x0*x0))
        aperture = max(0,1-k*k)**.72
        if pose=='Pant':
            # Ease the round opening into the downturned corners. A clipped
            # semicircle left a cusp on either side of the lower lip.
            aperture *= .16 + .84*exp(-(k/.55)**3)
        high = (top+bend*k*k+tilt*s*k)*pull - (1-pull)*span*.51
        if u>0:
            high += .07*smooth(u/.22)*pull
        rest = (-.47-.143*k*k)*pull-(1-pull)*span*.51
        low = high-gap*aperture
        return (s*x0,s*x,span,high,low,rest,rest-.03*aperture,k)
    def lip(x,z,edge,upper):
        a = abs(x)
        depth = surface(x,z)
        weight = smooth((w+.082-a)/.128)
        d = abs(z-edge)
        roll = (.016 if upper else .028)+purse
        if pose=='Pant' and not upper:
            # Keep the roll full in the middle and flatten it into the cheeks.
            roll -= purse*smooth((a/w-.26)/.64)
        if pose=='LipBite' and not upper: roll -= .026
        depth += weight*(roll*exp(-((d-.047)/.071)**2)-.026*exp(-(d/.029)**2))
        depth -= .043*g(a-w,z-top-bend,.068,.061)
        depth -= .007*weight*exp(-((d-.115)/.048)**2) if not upper else 0
        return depth
    edges = [[],[]]
    borders = [[],[]]
    joins = {}
    for upper in (False,True):
        grid = []
        count = 80 if upper else 26
        for row in range(count+1):
            line = []
            for i in range(-columns,columns+1):
                x0,x,span,hi,lo,rhi,rlo,k = column(i)
                edge,rest = (hi,rhi) if upper else (lo,rlo)
                if upper and row>=13:
                    x = x0
                    rest_z = span*(-.25+1.25*(row-13)/(count-13))
                    z0 = eye_row(abs(x),row,span,rest_z,'Basis')
                    z = eye_row(abs(x),row,span,rest_z,pose) if lidded else z0
                else:
                    t = row/(13 if upper else count)
                    f = t*(.53+.47*t)
                    dest = (-.25 if upper else -1)*span
                    z0 = rest+(dest-rest)*f
                    z = edge+(dest-edge)*f
                    x += (x0-x)*smooth(t)
                z = eye_shift(x,z)
                h = lip(x,z,edge,upper) if z<-.245 else surface(x,z)
                if upper and lidded:
                    h=cover_eye(abs(x),z,h,row,pose)
                if row==count or abs(i)==columns: h=.05
                # The original map has a dark line beneath the old lip inset.
                # Place that texel band inside the aperture on the new face.
                lip_mask = smooth((.432-abs(x0))/.09)*max(0,1-row/7)**2
                vz = z0 + (.022 if upper else -.023)*lip_mask
                # The sour AO includes a solid circle at each eye and the
                # painted brows. Sample the unobstructed cheek just below
                # them so the opening and brows can move independently.
                if z0>-.235:
                    vz = -.235 + .11*(1-exp(-(z0+.235)/.11))
                if row==0 and abs(i)>=corner and upper:
                    line.append(joins[i])
                    x,z,h=edges[0][i+columns]
                else:
                    line.append(add(x,z,h,skin(x0,z0),(.418+.402*x0,.5+.482*vz)))
                    if row==0: joins[i]=line[-1]
                if row==0: edges[upper].append((x,z,h))
                if row==count: borders[upper].append((x,z,h))
            grid.append(line)
        patch(grid, not upper)
    # The turned outer edge is rigid in every pose.
    for top_side,border in enumerate(borders):
        rings = []
        for r,d in [(1,.05),(1,.017),(.981,-.045)]:
            rings.append([add(x*r,z*r,d,(.377,.388,.396)) for x,z,h in border])
        patch(rings,not top_side)

    lower, upper = [edge[columns-corner:columns+corner+1] for edge in edges]
    mouth_pocket(add,patch,lower,upper,w,gap,tooth,pose=='Tongue')
    brow_start = len(verts)
    for sign in (-1,1):
        brow=[]
        for section in (-1,-.77,0,.77,1):
            row=[]
            for j in range(33):
                t = j/32
                a = .208+.373*t
                thick = .006+.069*(1-abs(2*t-1))**.8
                z = .586+.177*(t-.5)+.04*sin(pi*t)
                if pose in lid_keys:
                    _,_,level,slope=lid_keys[pose]
                    z=level+slope*(t-.5)+.04*sin(pi*t)
                elif pose=='Spent':
                    a,z=.312+.278*t,.555-.131*t-.019*sin(pi*t)
                    thick=.003+.034*sin(pi*t)**.76
                elif pose in ('Impish','Pleased','Alarm','Worried'):
                    slope={'Impish':.11*sign,'Pleased':-.046,'Alarm':-.088,'Worried':-.176}[pose]
                    z=(.712 if pose=='Alarm' else .661)+slope*(t-.5)+.04*sin(pi*t)
                x = sign*a
                z = eye_shift(x,z+section*thick/2)
                h = surface(x,z)+.014-.019*abs(section)**5
                row.append(add(x,z,h,(.0152,.011,.0152)))
            brow.append(row)
        patch(brow,sign<0)
    return verts,faces,colors,uv,brow_start

def mouth_pocket(add,patch,lower,upper,w,gap,tooth,raised,occlusion=(.418,.266)):
    # Shaded mouth pocket. Include a restrained warm reflected light on
    # the floor, with a higher tongue on the L of "self".
    dark = (.0035,.0022,.0038)
    inside, teeth = [], []
    for j in range(19):
        f = j/18
        row = []
        for (x,l,d0),(_,h,d1) in zip(lower,upper):
            k = abs(x/w)
            width = max(0,1-k*k)
            recess = min(.156, .030+gap*1.1)*sin(pi*f)**.46*width**.45
            tongue = g(k,f-(.48 if raised else .23),.63,.19)
            height = d0*(1-f)+d1*f-recess*(1-(.58 if raised else .15)*tongue)
            warm = g(k,f-.23,.63,.18)
            # Use the occluded part of the frown's AO chart inside the mouth.
            row.append(add(x,l+(h-l)*f,height,(dark[0]+.041*warm,dark[1]+.008*warm,dark[2]+.009*warm),occlusion))
        inside.append(row)
    patch(inside)
    # A single curved porcelain edge recedes behind the upper lip when closed.
    for f in (0,.16,.68,1):
        row=[]
        for x,h,d in upper:
            k=abs(x/w)
            extent = (1-smooth((k-.48)/.45))
            exposed = (tooth+.035)*extent
            z = h+.035-exposed*(1-f)
            shade = max(.08,.81-.41*f-.36*k*k)
            row.append(add(x,z,d-.029-.019*k*k-.010*(2*f-1)**2,(shade,shade*.972,shade*.884)))
        teeth.append(row)
    patch(teeth)

def casting(tag,face,keys,lids,adjust_uvs=None):
    v,f,colors,tex,brow_start = face('Basis')
    mesh = bpy.data.meshes.new(tag+' • porcelain')
    mesh.from_pydata(v,[],f)
    mesh.update()
    for poly in mesh.polygons: poly.use_smooth=True
    obj = bpy.data.objects.new(tag+'reply',mesh)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    layer=mesh.uv_layers.new(name='AO')
    for loop in mesh.loops:
        layer.data[loop.index].uv=tex[loop.vertex_index]
    if adjust_uvs: adjust_uvs(mesh,layer)
    tint=mesh.color_attributes.new(name='Paint', type='FLOAT_COLOR', domain='POINT')
    tint.data.foreach_set('color',np.asarray(colors,'f').ravel())
    mesh.color_attributes.active_color=tint
    obj.shape_key_add(name='Basis')
    def store(name,points):
        key=obj.shape_key_add(name=name,from_mix=False)
        key.data.foreach_set('co',np.asarray(points,'f').ravel())
    for name in [*keys,*lids]:
        points = face(name)[0]
        if name in lids:
            # Keep the original resting brow on a separate channel. A blink
            # can now use the same moving lids over any speaking expression.
            store('Brow'+name,v[:brow_start]+points[brow_start:])
            points[brow_start:] = v[brow_start:]
        store(name,points)
    return tint, colors

sys.path.insert(0,str(root/'tools'))
from gordon_reply import gordon
finishes = [casting('T',face,[*list(poses)[1:],'Lift','Scowl','Impish','Pleased','Alarm','Worried','Spent'],lid_keys),
            casting('G',*gordon(root, mouth_pocket))]
bpy.ops.wm.save_as_mainfile(filepath=str(preview/'Expressions.blend'))
# Match the gamma-encoded vertex paint consumed by RailwayMaterial.
for tint,colors in finishes:
    tint.data.foreach_set('color',(np.asarray(colors,'f')**(1/2.2)).ravel())
bpy.ops.export_scene.gltf(filepath=str(root/'.work'/'reply.glb'), export_format='GLB',
    export_materials='NONE', export_vertex_color='ACTIVE', export_texcoords=True,
    export_animations=False, export_morph=True, export_morph_normal=True, export_normals=True)
