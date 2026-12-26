"""Shared cast. Build the toys in their rest pose, splitting only at animated joints."""
cast = json.loads((here/'people/cast.json').read_text(encoding='utf-8'))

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

def sleeve(name,shoulder,elbow,wrist,cloth,cuff=seam):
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
    steps = 8 if angle > .6 else 3
    for i in range(steps+1):
        d = Quaternion(axis,angle*i/steps) @ upper
        section(centre + d.cross(axis)*radius,d,.092-.006*i/steps)
    for back,r in [(.085,.075),(.073,.078),(.06,.069),(.039,.063)]:
        section(c - lower*back,lower,r)
    loft(name,sections,cloth)
    sections = []
    for back,r in [(.056,.068),(.055,.075),(.049,.078),(.011,.074),(.003,.071),(0,.061)]:
        section(c - lower*back,lower,r)
    loft(name+' cuff',sections,cuff)


def hand(p,side,flesh):
    oval('Hand',p,(.069,.074,.086),flesh,12)
    oval('Thumb',Vector(p)+Vector((-.029*side,-.053,.018)),(.033,.039,.044),flesh,8)

def complexion(key):
    return (paint(key+' complexion',cast[key]['skin'],.6),paint(key+' hair',cast[key]['hair'],.65))

def railway_cap(h,pivot,crown,band,badge):
    # A soft crown above a narrow band. Only the curved leather
    # peak projects forwards, leaving the ears and the nape uncovered.
    turn('Cap crown',h(0,-.009,.316),[(.203,0),(.235,.059),(.234,.085),
         (.209,.112),(.133,.128),(.038,.135)],crown,(.089,0,0),24)
    cyl('Cap band',h(0,0,.319),.211,.064,band,Z,.008,24)
    outline = [(.194*sin(t),-.076-.216*cos(t)) for t in arc(-pi/2,pi/2,22)]
    visor = slab('Black peak',outline,.282,.309,peak,2,.006)
    for v in visor.data.vertices:
        x,y,_ = v.co+visor.location
        v.co.z += .128*(y+.17)-.026*(x/.194)**2
    visor.location += Vector(pivot)
    for side in (-1,1):
        cyl('Cap stud',h(side*.205,-.05,.319),.016,.016,brass,X,.002,10)
    if badge:
        cyl('Badge',h(0,-.249,.357),.033,.026,brass,Y,.003,12)

def head(pivot,flesh,hair,style,*,hat=None,trim=None,breadth=.198,moustache=False,
         laughing=False,tilt=0,scale=1):
    """Everyone faces -Y. Work relative to the neck, then pose the whole assembly."""
    before = set(C.objects)
    def h(x,y,z):
        return (pivot[0]+x,pivot[1]+y,pivot[2]+z)
    face = oval('Head',h(0,0,.18),(breadth,.188,.226),flesh,32 if laughing else 22)
    if laughing:
        # Lift the cheeks as part of the face itself, under the crescent eyes.
        face.data = face.data.copy()
        for v in face.data.vertices:
            x,y,z = v.co
            if y>=0: continue
            lift = exp(-((abs(x)-.105)/.053)**2-((z+.04)/.051)**2)
            v.co.y -= .019*lift
            v.co.z += .007*lift
        face.data.update()
    oval('Hair',h(0,.067,.219),(breadth+.003,.151,.178),hair,16)
    oval('Nose',h(0,-.183,.156),(.045,.054,.042),flesh,12)
    bonnet = style in ('bow','flower','band')
    for s in (-1,1):
        oval('Ear',h(s*(breadth-.004),0,.161),(.036,.039,.058),flesh,12)
        oval('Side lock',h(s*(breadth-.012),-.048,.249),(.029 if bonnet else .019,.046,.071),hair,10)
        if laughing:
            wire('Laughing eye',[h(s*(.082+.032*t),-.184+.015*t,.216-.014*t*t)
                                  for t in arc(-1,1,8)],.009,black)
        else:
            oval('Eye',h(s*.078,-.171,.199),(.017,.014,.021),dark,10)
        wire('Brow',[h(s*(.078+.035*t),-.167+.016*t,.25+.012*int(laughing)-.009*t*t-.003*t)
                     for t in arc(-1,1,4)],.009,hair)
        if moustache:
            oval('Moustache',h(s*.041,-.174,.107),(.054,.018,.021),hair,12,(0,.24*s,0))
    if not laughing:
        wire('Smile',[h(.063*t,-.169+.014*t*t,.079+.016*t*t) for t in arc(-1,1,8)],.007,mouth)
    if style in ('crew','uniform'):
        railway_cap(h,pivot,cap_blue if style=='crew' else hat,indigo if style=='crew' else peak,style=='uniform')
    elif style=='cap':
        oval('Flat cap',h(0,-.014,.343),(.229,.246,.109),hat,18,(.12,0,0))
        oval('Peak',h(0,-.155,.294),(.165,.134,.021),hat,14,(.12,0,0))
        sph('Cap button',h(0,.022,.45),.019,hat,8)
    elif bonnet:
        oval('Bun',h(0,.169,.153),(.14,.11,.123),hair,14)
        cyl('Brim',h(0,-.02,.332),.312 if style=='flower' else .278,.037,hat,Z,.009,24)
        cyl('Hat',h(0,0,.407),.22,.15,hat,Z,.038,24)
        cyl('Ribbon',h(0,0,.386),.226,.044,trim,Z,.004,24)
        if style=='flower':
            for i in range(5):
                a = i*tau/5
                sph('Petal',h(-.141+.04*cos(a),-.183,.403+.04*sin(a)),.03,ivory,8)
            sph('Centre',h(-.141,-.206,.403),.024,gold,8)
        if style=='bow':
            for s in (-1,1):
                oval('Bow',h(s*.061,.218,.388),(.069,.029,.045),trim,10)
            sph('Knot',h(0,.229,.388),.035,gold,8)
    else:
        cyl('Brim',h(0,-.01,.332),.264,.033,hat,Z,.008,24)
        if style=='whiskers':
            cyl('Trilby',h(0,0,.402),.212,.163,hat,Z,.027,20)
        else:
            oval('Bowler',h(0,0,.38),(.219,.212,.157),hat,20)
        cyl('Band',h(0,0,.381),.222,.049,peak,Z,.004,24)
        if style=='specs':
            for s in (-1,1):
                tor('Spectacles',h(s*.088,-.192,.203),.062,.007,brass,Y,18,6)
                link('Temple',h(s*.149,-.192,.203),h(s*.207,-.013,.191),.006,brass,0,6)
            link('Bridge',h(-.034,-.195,.209),h(.034,-.195,.209),.007,brass,0,8)
    if tilt or scale!=1:
        pose = Matrix.Translation(pivot) @ Matrix.Rotation(tilt,4,'X') @ Matrix.Scale(scale,4)
        pose @= Matrix.Translation(-Vector(pivot))
        for obj in set(C.objects)-before:
            obj.matrix_basis = pose @ obj.matrix_basis

def smile(title):
    group(title+'Smile',(0,-.182,1.641))
    arcx=arc(-1,1,24)
    shape=[(.082*t,1.665+.01*t*t) for t in arcx]+[(.082*t,1.592+.078*t*t) for t in reversed(arcx)]
    slab('Open smile',shape,-.197,-.143,mouth,1,.004)
    teeth=[(.068*t,1.662+.009*t*t) for t in arcx]+[(.068*t,1.646+.018*t*t) for t in reversed(arcx)]
    slab('Teeth',teeth,-.201,-.189,ivory,1)
    oval('Tongue',(0,-.198,1.607),(.035,.007,.01),lake,16)

detail('people/crew')
detail('people/poses')
