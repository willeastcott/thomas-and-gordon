"""Walking, working, signalling, reading and watching the trains."""
stockings = paint('Wool stockings','443335',.77)
trousers = paint('Flannel trousers','404957',.75)
case_trim = paint('Case piping','472925',.55)
hip, shoulder = (.115,0,.845),(.234,0,1.397)

def skirt(hem,material):
    # Shallow, almost parallel sides. The ten pleats ease out below the hips.
    rings = [(hem,.284,.166),(hem+.018,.285,.167),(.61,.272,.163),
             (.76,.266,.177),(.84,.26,.174),(.93,.245,.152)]
    n = 40
    vertices = []
    for z,rx,ry in rings:
        for i in range(n):
            angle = tau*i/n
            r = 1+(.93-z)*.05*cos(10*angle)
            vertices.append((rx*r*cos(angle),ry*r*sin(angle),z))
    faces = [(a+i,a+(i+1)%n,a+n+(i+1)%n,a+n+i)
             for a in range(0,len(vertices)-n,n) for i in range(n)]
    faces.extend([list(reversed(range(n))),list(range(len(vertices)-n,len(vertices)))])
    geo('Pleats',vertices,faces,material,smooth=True,fix=True)

def jacket_body(coat,accent,flesh,hem,railway):
    # A narrower waist and a round shoulder above the straight skirt or trouser.
    rings = [(.858,.252,.165),(.874,.267,.181),(1.05,.25,.165),
             (1.29,.274,.184),(1.397,.278,.169),(1.456,.227,.144),(1.499,.123,.105)]
    loft('Jacket',[(Vector((0,0,z)),Vector((rx,0,0)),Vector((0,ry,0))) for z,rx,ry in rings],coat,20)
    if hem:
        skirt(hem,accent)
        cyl('Waistband',(0,0,1.01),.261,.047,accent,Z,.007,18).scale.y=.666
        box('Buckle',(0,-.179,1.01),(.068,.017,.05),brass,.007)
        sph('Brooch',(0,-.167,1.426),.033,gold,10)
    else:
        slab('Tie',[(-.035,1.436),(0,1.477),(.035,1.436),(.016,1.4),
                    (.044,1.242),(0,1.205),(-.044,1.242),(-.016,1.4)],-.2,-.146,accent,1,.003)
    for z in ([1.133,1.237,1.34] if hem else [.936,1.045,1.154]):
        sph('Button',(0,-(.183 if z>1.17 else .17),z),.018,brass,8)
    oval('Neck',(0,0,1.519),(.09,.089,.092),flesh,14)
    cyl('Shirt',(0,0,1.492),.126,.057,ivory,Z,.009,16)
    for s in (-1,1):
        # Turn down the collar from the neck band over the front of the coat.
        fold = [(s*.005,-.132,1.485),(s*.107,-.079,1.506),
                (s*.123,-.133,1.454),(s*.061,-.177,1.384),(s*.016,-.182,1.432)]
        verts = fold + [(x,y+.037,z-.014) for x,y,z in fold]
        faces = [(0,1,2),(0,2,4),(2,3,4),tuple(range(5,10))]
        faces.extend((i,(i+1)%5,(i+1)%5+5,5+i) for i in range(5))
        bevel(geo('Turned collar',verts,faces,ivory,fix=True),.004)
    if railway:
        box('Breast pocket',(-.154,-.148,1.33),(.098,.038,.087),coat,.011)
        box('Nameplate',(-.154,-.173,1.37),(.105,.014,.021),brass,.004)

def shoe(side,x,y,z):
    oval('Shoe',(side*x,y,z),(.125,.21,.096),black,12)

def leg(side,hem,cloth):
    x = side*hip[0]
    # The upper ends tuck under the coat, even midway up a carriage step.
    rings = [(.083,.084),(.117,.094),(.417,.09),(.531,.101),(.807,.105),(1.057,.079)]
    loft('Stocking' if hem else 'Trouser',[
        (Vector((x,0,z)),Vector((r,0,0)),Vector((0,r,0))) for z,r in rings],cloth,12)
    shoe(side,.117,-.056,.092)

def arm(side,coat,flesh):
    sleeve('Sleeve',(side*shoulder[0],0,shoulder[2]),(side*.296,.01,1.151),
           (side*.325,-.079,.954),coat,coat)
    hand((side*.328,-.096,.899),side,flesh)

def flag_arm(coat,flesh):
    sph('Shoulder',(.218,0,1.401),.111,coat,16)
    group('Flag',(.233,0,1.401))
    sleeve('Flag sleeve',(.233,0,1.401),(.482,.015,1.391),(.714,0,1.401),coat,coat)
    hand((.774,0,1.401),1,flesh)
    cyl('Stick',(.789,0,1.767),.026,1.081,wood,Z,.003,10)
    box('Flag',(1.18,0,2.031),(.805,.047,.525),paint('Go','13BA56'),.031)

def luggage(small):
    # Pack in shoulder space, so the handle stays in the same hand throughout.
    group('PersonBag' if small else 'PersonCase',shoulder)
    leather = paint('Handbag','522c27',.55) if small else paint('Suitcase','9c532c',.55)
    h,d = (.22,.32) if small else (.37,.57)
    z = shoulder[2]-.65-h/2
    for s in (-1,1):
        link('Handle',(.342,-.096+s*.052,.887),(.41,-.096+s*.097,.738),.018,case_trim,0,8)
        box('Strap',(.41,-.096+s*d*.322,z),(.163,.028,h+.012),case_trim,.005)
        box('Catch',(.495,-.096+s*d*.322,.691),(.013,.039,.041),brass,.002)
    box('Case',(.41,-.096,z),(.151,d,h),leather,.014)
    box('Frame',(.41,-.096,.737),(.157,d+.01,.032),case_trim,.004)

def read_paper(coat,flesh):
    paper = paint('Newsprint','eee7d4',.85)
    ink = paint('Printer ink','4c4941',.84)
    photo = paint('Halftone','847f6e',.84)
    for s in (-1,1):
        x = .127*s
        knee = (x,-.4,.958)
        link('Thigh',(x,-.04,.958),knee,.099,trousers,.018,12)
        sph('Knee',knee,.101,trousers,12)
        link('Trouser',knee,(x,-.47,.36),.098,trousers,.02,12)
        shoe(s,.127,-.541,.321)
        sleeve('Sleeve',(s*.234,0,1.397),(s*.315,-.162,1.104),(s*.339,-.402,1.085),coat,coat)
        hand((s*.344,-.467,1.098),s,flesh)
        # Rule the two leaves in their flat coordinates before folding them.
        fold = Matrix.Rotation(.32,4,'X') @ Matrix.Rotation(s*.38,4,'Z')
        def page(u,v,w,h,material=ink,depth=.007):
            position = Vector((0,-.611,1.18)) + fold @ Vector((s*u,-depth,v))
            box('Newspaper',position,(w,.003 if depth else .01,h),material,0,fold.to_euler())
        page(.19,0,.38,.505,paper,0)
        page(.19,.208,.332,.034)
        page(.19,.175,.344,.006)
        page(.19,.143,.286,.015)
        page(.13,.054,.213,.124,photo)
        for col in range(3):
            for row in range(0 if col==2 else 5,13):
                page(.074+.115*col,.109-.027*row,.078 if row%5==2 else .098,.009)

def bridge_boy(coat,accent,flesh,hair,hat):
    shorts = paint('School shorts','332c28',.72)
    for s in (-1,1):
        x = .116*s
        cyl('Knee',(x,0,.457),.075,.434,flesh,Z,.013,12)
        oval('Shoe',(x,-.052,.082),(.085,.17,.082),black,12)
        cyl('Sock',(x,0,.204),.079,.209,stockings,Z,.013,12)
        link('Short trousers',(x,0,.557),(x,-.018,.923),.113,shorts,.009,14)
        sleeve('Sleeve',(.162*s,-.067,1.332),(.276*s,-.297,1.265),(.238*s,-.543,1.354),coat,accent)
        hand((.238*s,-.586,1.346),s,flesh)
    loft('School jacket',[(Vector((0,y,z)),Vector((rx,0,0)),Vector((0,ry,0)))
         for y,z,rx,ry in [(-.008,.89,.237,.168),(-.012,.913,.242,.171),(-.055,1.16,.206,.158),
                           (-.083,1.34,.213,.148),(-.11,1.421,.11,.09)]],coat)
    link('Collar',(0,-.099,1.396),(0,-.119,1.452),.119,ivory,.011,14)
    head((0,-.12,1.431),flesh,hair,'cap',hat=hat,tilt=.25,scale=.84)

def build_person(key,actor,index):
    pose = actor['pose']
    title = 'Person'+key.capitalize()
    start('10   '+key.capitalize(),((index%8)*2,-25-2*(index//8),0))
    group(title)
    # Store only the parts that move with this particular body. The player
    # can assemble the rig without loading any of the modelling palette.
    rig = {}
    model_extras[title] = dict(figure=rig)
    flesh,hair = complexion(key)
    coat = paint(key+' jacket',actor['coat'],.7)
    accent = paint(key+' trim',actor['accent'],.67)
    hat = paint(key+' hat',actor['hat'],.66) if 'hat' in actor else coat
    hem = actor.get('hem')
    if pose=='lean':
        bridge_boy(coat,accent,flesh,hair,hat)
        return
    jacket_body(coat,accent,flesh,hem,actor['style']=='uniform')
    walking = pose in ('walk','laugh','work')
    if pose=='read':
        read_paper(coat,flesh)
    else:
        moving = set()
        for side in (-1,1):
            # Keep both sides in the editable Blender model. Export just
            # one of each pair for PlayCanvas, mirrored at the joints.
            fixed = set(C.objects)
            leg(side,hem,stockings if hem else trousers)
            legs = set(C.objects)-fixed
            if pose!='signal' or side<0:
                arm(side,coat,flesh)
            if walking:
                limbs = set(C.objects)-fixed
                moving.update(limbs)
                if side==1:
                    leg_name = 'PersonStockingLeg' if hem else 'PersonTrouserLeg'
                    if leg_name not in models:
                        register(leg_name,[o for o in C.objects if o in legs],hip)
                    register(title+'Arm',[o for o in C.objects if o in limbs and o not in legs],shoulder)
    separate = pose in ('laugh','work')
    body = C
    if separate:
        group(title+'Head',(0,0,1.539))
    head((0,0,1.539),flesh,hair,actor['style'],hat=hat,trim=coat,
         breadth=actor.get('breadth',.198),
         moustache=actor.get('moustache',False),
         laughing=pose=='laugh',tilt=.35 if pose=='read' else 0)
    if walking:
        register(title,[o for o in body.objects if o not in moving])
        rig.update(arm=title+'Arm', leg=leg_name)
    if pose=='walk':
        rig.update(passenger=True, skirt=bool(hem), bag='PersonBag' if hem else 'PersonCase')
    if separate:
        rig['head'] = title+'Head'
    if pose=='laugh':
        smile(title)
        rig['smile'] = title+'Smile'
    if pose=='signal':
        flag_arm(coat,flesh)
        rig['flag'] = 'Flag'
    if key in ('tweed','rose'):
        luggage(bool(hem))

for index,(key,actor) in enumerate(cast.items()):
    if 'pose' in actor:
        build_person(key,actor,index)
