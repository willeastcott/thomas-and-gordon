"""Footplate figures. Each pair shares one body mesh, with separate neck pivots."""

denim = paint('Blue drill', '24579B', .68)
indigo = paint('Indigo drill', '203F79', .65)
seam = paint('Folded cuff', '3C70A8', .63)
cap_blue = paint('Railway cap blue', '2456A0', .53)
peak = paint('Black leather peak', '11131B', .24)
scarf = paint('Cotton neckerchief', 'A93C27', .72)

def loft(name,sections,material,n=14):
    """Closed oval sections, each with a centre and two half axes."""
    verts = [centre + u*cos(i*tau/n) + v*sin(i*tau/n)
             for centre,u,v in sections for i in range(n)]
    faces = [(a+i,a+(i+1)%n,a+n+(i+1)%n,a+n+i)
             for a in range(0,len(verts)-n,n) for i in range(n)]
    faces.extend([list(reversed(range(n))),list(range(len(verts)-n,len(verts)))])
    geo(name,verts,faces,material,smooth=True,fix=True)

def sleeve(name,shoulder,elbow,wrist,cloth):
    # Sweep the sleeve around a circular bend tangent to both arm segments.
    # Round off the shoulder, ease the fabric into the elbow and taper the wrist.
    a,b,c = map(Vector,(shoulder,elbow,wrist))
    upper,lower = (b-a).normalized(),(c-b).normalized()
    axis = upper.cross(lower).normalized()
    angle = upper.angle(lower)
    radius = .10
    offset = radius*math.tan(angle/2)
    assert offset < min((b-a).length,(c-b).length-.086), name
    start = b - upper*offset
    centre = start + axis.cross(upper)*radius
    sections = []
    def section(point,tangent,r):
        sections.append((point,axis*r,tangent.cross(axis)*r))
    for along,r in [(-.083,.032),(-.061,.074),(-.03,.096),(0,.101)]:
        section(a + upper*along,upper,r)
    for i in range(9):
        d = Quaternion(axis,angle*i/8) @ upper
        section(centre + d.cross(axis)*radius,d,.092-.006*i/8)
    for back,r in [(.085,.075),(.073,.078),(.06,.069),(.039,.063)]:
        section(c - lower*back,lower,r)
    loft(name,sections,cloth)
    sections = []
    for back,r in [(.056,.068),(.055,.075),(.049,.078),(.011,.074),(.003,.071),(0,.061)]:
        section(c - lower*back,lower,r)
    loft(name+' cuff',sections,seam)

def window_hand(p,reach,skin):
    # Rest the heel of the palm on the brass. The thumb lies along the
    # inside of the sill and the four knuckles turn over its outer edge.
    def point(x,y,z):
        return Vector(p(x,reach+y,z))
    across,up = Vector((.78,.626,0)),Vector((0,0,1))
    palm = [(point(x,y,z),across*width,up*height) for x,y,z,width,height in [
        (.018,.03,.08,.04,.042),(.007,-.009,.063,.049,.049),
        (.011,-.048,.04,.063,.043),(.032,-.078,.031,.067,.036),
        (.04,-.092,.024,.059,.03),(.043,-.099,.017,.038,.019)]]
    loft('Palm on sill',palm,skin)
    for i,depth in enumerate([.043,.061,.056,.035]):
        r = .017 if i!=3 else .015
        x,y = .012+.02*i,-.107+.023*i
        sections = []
        for dx,dy,z,tilt,scale in [(-.01,.016,.034,.2,1.08),(0,0,.03,.59,1.1),
                                  (.008,-.022,.013,1.06,1),(.008,-.033,-depth*.47,1.5,.95),
                                  (.003,-.035,-depth+.009,1.78,.82),(-.001,-.033,-depth,1.9,.45)]:
            normal = up*cos(tilt) + Vector((.626,-.78,0))*sin(tilt)
            sections.append((point(x+dx,y+dy,z-.003),across*r*scale,normal*r*scale))
        loft('Resting finger',sections,skin,8)
    oval('Left thumb',point(-.033,-.065,.027),(.026,.054,.024),skin,12,(0,0,-.23))

def footplate(tag):
    global C
    express = tag == 'G'
    # Work in the open part of each window, outwards from the sill.
    sill, aft, level = (1.533,5.208,3.297) if express else (1.443,crew_aft,3.256)
    group(tag+'Crew')
    bodies = C
    for s,role in ((1,'Driver'),(-1,'Fireman')):
        C = bodies
        driver = role == 'Driver'
        jacket = denim if driver != express else indigo
        skin_colour, hair_colour = {
            'TDriver': ('DEA079','55332A'), 'TFireman': ('F1B489','9B4A29'),
            'GDriver': ('D99568','564D49'), 'GFireman': ('A76242','322521')
        }[tag+role]
        flesh = paint(tag+role+' complexion',skin_colour,.6)
        hair = paint(tag+role+' hair',hair_colour,.65)
        def p(x,y,z):
            return (s*(sill+x),aft+y,level+z)

        # Perched on the seat, boots on the step below the regulator.
        box('Footrest',p(-.381,-.243,-1.23),(.412,.399,.052),graphite,.008)
        link('Step bracket',p(-.389,-.214,-1.259),p(-.389,.256,-1.517),.034,gun,0,8)
        for side in (-1,1):
            x = -.385+.097*side
            knee = p(x,-.295,-.532)
            link('Overall leg',p(x,.18,-.523),knee,.099,indigo,.031,12)
            sph('Knee',knee,.098,indigo,12)
            link('Trouser',knee,p(x,-.204,-1.103),.089,indigo,.015,12)
            oval('Boot',p(x,-.259,-1.129),(.096,.169,.08),black,12)

        # Both sit on the same seat centres. Above the waist the driver
        # leans towards the opening and the fireman turns to the backhead.
        lean = -.046 if driver else -.599
        shift = lean+.38
        rings = [(-.38,.13,-.588,.193,.139),(-.388,.117,-.47,.221,.162),
                 (-.37,.09,-.284,.216,.159),(-.38+.17*shift,.068,-.121,.225,.161),
                 (-.38+.42*shift,.059,.055,.238,.174),(-.38+.65*shift,.043,.177,.244,.164),
                 (-.38+.84*shift,.035,.23,.174,.132),(lean,.029,.255,.123,.103)]
        twist = 0 if driver else radians(47)
        def torso(x,y,z,rx,ry):
            a = twist * min(1,max(0,(z+.5)/.5))
            return p(x+rx*cos(a)+ry*sin(a),y-rx*sin(a)+ry*cos(a),z)
        n = 16
        vertices = [torso(x,y,z,rx*cos(i*tau/n),ry*sin(i*tau/n))
                    for x,y,z,rx,ry in rings for i in range(n)]
        quads = [(a*n+i,a*n+(i+1)%n,(a+1)*n+(i+1)%n,(a+1)*n+i)
                 for a in range(len(rings)-1) for i in range(n)]
        quads.extend([list(reversed(range(n))), list(range(len(vertices)-n,len(vertices)))])
        geo('Overalls',vertices,quads,jacket,smooth=True,fix=True)
        for x,y,z,_,ry in rings[3:6]:
            sph('Press stud',torso(x,y,z,0,-ry),.015,brass,8)
        if driver:
            sleeve('Regulator sleeve',p(-.373,.036,.154),p(-.554,.086,-.224),p(-.779,-.114,-.309),jacket)
            sph('Hand on regulator',p(-.834,-.153,-.331),.083,flesh,12)
            # Thomas has a gap below the sash. Rest the wrist on the forward
            # sill. Gordon's shorter opening supports the whole forearm.
            reach = -.091 if express else -.219
            elbow = p(.236,.137,.098) if express else p(.215,.185,-.053)
            sleeve('Window sleeve',p(-.044,.147 if express else .117,.164),elbow,p(.019,reach,.086),jacket)
            window_hand(p,reach,flesh)
        else:
            # One hand braces on the knee, the other tends the firing door.
            handle = p(-.97,.034,-.427)
            link('Firedoor lever',(-.216,4.457 if express else 1.727,2.4),handle,.024,gun,.006,12)
            for outside,elbow,hand in [(1,p(-.31,-.207,-.166),p(-.484,-.263,-.412)),
                                       (-1,p(-.746,.185,-.197),handle)]:
                shoulder = torso(-.522,.043,.144,.192*outside,0)
                link('Overall sleeve',shoulder,elbow,.098,jacket,.039,12)
                sph('Elbow',elbow,.097,jacket,12)
                cuff = Vector(elbow).lerp(Vector(hand),.82)
                link('Forearm',elbow,cuff,.082,jacket,.025,12)
                link('Turned cuff',Vector(elbow).lerp(Vector(hand),.69),cuff,.087,seam,.009,14)
                sph('Hand',hand,.081,flesh,12)

        pivot = p(lean,.027,.302 if driver else .279)
        link('Neck',p(lean,.028,.202),pivot,.094,flesh,.015,14)
        link('Shirt collar',p(lean,.032,.192),p(lean,.029,.244),.135,ivory,.011,16)
        cloth = scarf if driver else indigo
        link('Kerchief',p(lean,.03,.225),p(lean,.028,.278),.132,cloth,.016,16)
        sph('Knot',torso(lean,.029,.226,0,-.125),.044,cloth,12)

        group(tag+role,pivot)
        def h(x,y,z):
            return (pivot[0]+x,pivot[1]+y,pivot[2]+z)
        breadth = .202 if driver else .19
        oval('Head',h(0,0,.18),(breadth,.188,.226),flesh,24)
        oval('Hair',h(0,.067,.219),(breadth+.003,.151,.178),hair,18)
        oval('Nose',h(0,-.183,.156),(.045,.054,.042),flesh,14)
        for side in (-1,1):
            oval('Ear',h(side*(breadth-.004),0,.161),(.036,.039,.058),flesh,14)
            oval('Sideburn',h(side*(breadth-.012),-.048,.249),(.019,.046,.071),hair,12)
            oval('Eye',h(side*.078,-.171,.199),(.017,.014,.021),dark,12)
            link('Eyebrow',h(side*.043,-.175,.248),h(side*.11,-.144,.25),.011,hair,.004,10)
            if driver:
                oval('Moustache',h(side*.041,-.174,.107),(.054,.018,.021),hair,12,(0,.24*side,0))
        wire('Mouth',[h(.063*t,-.169+.014*t*t,.079+.016*t*t) for t in arc(-1,1,8)],.007,mouth)

        # A soft blue crown above a narrow band. Only the curved leather
        # peak projects forwards, leaving the ears and the nape uncovered.
        turn('Cap crown',h(0,-.009,.316),[(.203,0),(.235,.059),(.234,.085),
             (.209,.112),(.133,.128),(.038,.135)],cap_blue,(.089,0,0),24)
        cyl('Cap band',h(0,0,.319),.211,.064,indigo,Z,.008,24)
        outline = [(.194*sin(t),-.076-.216*cos(t)) for t in arc(-pi/2,pi/2,22)]
        visor = slab('Black peak',outline,.282,.309,peak,2,.006)
        for v in visor.data.vertices:
            x,y,_ = v.co+visor.location
            v.co.z += .128*(y+.17)-.026*(x/.194)**2
        visor.location += Vector(pivot)
        for side in (-1,1):
            cyl('Cap stud',h(side*.205,-.05,.319),.016,.016,brass,X,.002,10)

for tag,name in (('T','Thomas'),('G','Gordon')):
    root = models[name][0]
    while root.parent:
        root = root.parent
    assembly = root.users_collection[0]
    footplate(tag)
