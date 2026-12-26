"""Footplate figures. Each pair shares one body mesh, with separate neck pivots."""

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
    model_extras[tag+'Crew'] = dict(driver=tag+'Driver', fireman=tag+'Fireman')
    bodies = C
    for s,role in ((1,'Driver'),(-1,'Fireman')):
        C = bodies
        driver = role == 'Driver'
        jacket = denim if driver != express else indigo
        flesh,hair = complexion(tag+role)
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
            hand(p(-.834,-.153,-.331),-1,flesh)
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
            for outside,elbow,grip in [(1,p(-.31,-.207,-.166),p(-.484,-.263,-.412)),
                                       (-1,p(-.746,.185,-.197),handle)]:
                shoulder = torso(-.522,.043,.144,.192*outside,0)
                cuff = Vector(elbow).lerp(Vector(grip),.82)
                sleeve('Fireman sleeve',shoulder,elbow,cuff,jacket)
                hand(grip,s*outside,flesh)

        pivot = p(lean,.027,.302 if driver else .279)
        link('Neck',p(lean,.028,.202),pivot,.094,flesh,.015,14)
        link('Shirt collar',p(lean,.032,.192),p(lean,.029,.244),.135,ivory,.011,16)
        cloth = scarf if driver else indigo
        link('Kerchief',p(lean,.03,.225),p(lean,.028,.278),.132,cloth,.016,16)
        sph('Knot',torso(lean,.029,.226,0,-.125),.044,cloth,12)

        group(tag+role,pivot)
        head(pivot,flesh,hair,'crew',moustache=driver,breadth=.202 if driver else .19)

for tag,name in (('T','Thomas'),('G','Gordon')):
    # Each crew has its own root in People.blend. In the linked layout
    # these roots sit at the origins of their respective locomotives.
    start(name+' crew',engine_positions[name])
    footplate(tag)
