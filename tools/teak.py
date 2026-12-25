"""Annie and Clarabel. Common four-wheel stock with different end faces and lettering."""
start('17   Annie',(22,-5.55,0))
teak=paint('Honey teak','CA783D',.36,0,.24)
bead=paint('Varnished moulding','DA8F4E',.33,0,.27)
recess=paint('Door reveal','804221')
endgrain=paint('Stained coach ends','894626')
ash=paint('Pale roof canvas','C6C7CC',.67)
rim=paint('Coach wheel rims','737781',.38,.58)
axle_y=2.8
radius=.57

# The floor clears the flanges. Only the axle and its two wheels turn.
group('TeakCoach')
box('Floor',(0,0,1.311),(2.984,9.96,.14),walnut,.016)
archroof(0,1.605,10.16,4.629,.257,ash)
box('Ceiling',(0,0,4.263),(2.82,9.83,.061),lining)
for i in range(8):
    y=(i-3.5)*1.21
    cyl('Vent neck',(0,y,4.652),.107,.097,slate,Z,.008,16)
    cyl('Vent cap',(0,y,4.707),.158,.065,ash,Z,.019,20)
for s in (-1,1):
    box('Solebar',(s*1.347,0,1.145),(.227,9.898,.248),graphite,.014)
    box('Solebar flange',(s*1.354,0,1.047),(.243,9.792,.043),gun)
    box('Headstock',(0,s*4.952,1.07),(2.99,.18,.358),black,.018)
    # Buffer faces come within 2 mm of the coupling plane at 5.55 m.
    for x in (-1,1):
        cyl('Housing',(x,s*5.125,.92),.137,.278,graphite,Y,.013,20)
        cyl('Spindle',(x,s*5.347,.92),.088,.359,gun,Y,.008,16)
        cyl('Buffer face',(x,s*5.505,.92),.208,.086,black,Y,.016,24)
    box('Hook plate',(0,s*5.05,.997),(.324,.06,.298),gun,.012)
    wire('Draw hook',[(0,s*y,z) for y,z in ((5.063,.99),(5.32,.99),(5.43,1.11),(5.47,1.06))],.056,black)
    wire('Coupling link',[(.093*cos(a),s*5.34,.798+.199*sin(a)) for a in arc(0,tau,18)[:-1]],.033,gun,True)
    for y in (-axle_y,axle_y):
        for k in (-1,1):
            link('Axle guard',(s*1.276,y+.484*k,1.064),(s*1.276,y+.143*k,.342),.056,graphite,0,8)
            box('Spring shackle',(s*1.361,y+.855*k,.966),(.135,.11,.214),gun,.01)
        for j in range(3):
            wire('Leaf spring',[(s*1.366,y+(.87-.124*j)*t,.783+.052*j+.154*t*t)
                for t in arc(-1,1,8)],.036,graphite if j!=1 else gun)
        box('Axlebox',(s*1.343,y,radius),(.27,.347,.351),black,.036)
        box('Oil box',(s*1.488,y,radius),(.068,.27,.249),gun,.019)
        box('Oil lid',(s*1.5,y,.711),(.113,.29,.05),graphite,.008)
    box('Waist panel',(s*1.43,0,1.974),(.133,9.877,1.217),teak,.008)
    box('Fascia',(s*1.433,0,4.044),(.135,9.881,.502),teak,.009)
    for h in (1.42,2.532,3.874,4.217):
        box('Beading',(s*1.504,0,h),(.046,9.91,.042),bead,.005)
    for j in range(13):
        y=(j-6)*.8
        box('Window pier',(s*1.431,y,3.19),(.13,.317 if j in (0,12) else .303,1.237),teak,.008)
        if j%3!=0:
            box('Door reveal',(s*1.501,y,2.642),(.024,.037,2.392),recess)
    # Four three-light compartments with a central door and a recessed lower panel.
    for j in range(4):
        y=(j-1.5)*2.4
        for k in (-1,1):
            box('Door stile',(s*1.519,y+k*.373,2.646),(.065,.057,2.388),bead,.006)
        for z in (1.548,2.41):
            box('Door rail',(s*1.518,y,z),(.054,.721,.052),bead,.004)
        box('Door handle',(s*1.556,y+.289,2.641),(.084,.071,.317),steel,.014)
        for offset in (-.8,0,.8):
            u=y+offset
            for k in (-1,1):
                box('Glazing bar',(s*1.502,u+k*.268,3.19),(.062,.054,1.268),bead,.005)
                box('Window rail',(s*1.509,u,3.19+k*.607),(.066,.527,.061),bead,.004)
            box('Sill',(s*1.526,u,2.599),(.083,.552,.038),walnut,.004)
for y in (-2.4,0,2.4):
    box('Partition',(0,y,2.807),(2.748,.087,2.887),walnut)
for j in range(4):
    for k in (-1,1):
        y=(j-1.5)*2.4+k*.984
        box('Upholstered back',(0,y,2.316),(2.674,.206,1.116),seat,.052)
        box('Bench seat',(0,y-k*.22,1.796),(2.681,.63,.183),seat,.042)

group('TeakCoachGlass')
light_inner,light_outer=.841,1.145
light_bottom=2.633
for s in (-1,1):
    for j in range(12):
        coach_pane(0,s*1.489,(j-5.5)*.8,3.19,.505,1.187,s)
    # The shared glazing turns end for end on Clarabel.
    coach_pane(1,-4.918,s*(light_inner+light_outer)/2,3.283,.312,1.32,1)

# The player mirrors the longitudinal pivot to fit the second wheelset.
group('TeakAxle',(0,-axle_y,radius))
cyl('Axle',(0,-axle_y,radius),.082,2.667,graphite,X,0,16)
for s in (-1,1):
    ring('Tread',(s*1.065,-axle_y,radius),radius,.487,.18,rim,X,.009,48)
    ring('Flange',(s*.961,-axle_y,radius),radius+.049,.485,.047,graphite,X,.007,48)
    cyl('Boss',(s*1.073,-axle_y,radius),.146,.225,graphite,X,.013,20)
    for j in range(10):
        a=j*tau/10
        box('Spoke',(s*1.067,-axle_y+.307*cos(a),radius+.307*sin(a)),(.088,.388,.067),gun,.007,(a,0,0))

# Linked copies keep both vehicles complete in the editable library.
def fit_stock(keys,dy=0):
    fitted=collection('Linked carriage parts',assembly)
    for key in keys:
        for obj in models[key]:
            copy=obj.copy()
            fitted.objects.link(copy)
            copy.parent=root
            copy.location.y+=dy
            if key=='TeakCoachGlass': copy.rotation_euler.z=pi
fit_stock(['TeakAxle'],2*axle_y)

# Signwriting as strokes in the panel plane keeps the lettering editable
# in Blender without requiring a script font on the build machine.
def signwriting(name,s):
    strokes={
        'A': [[(-.15,.04),(.06,.05),(.39,.84),(.55,1),(.62,.84),(.65,.02),(.78,.16)],
              [(-.02,.35),(.34,.4),(.77,.42)]],
        'C': [[(.59,.68),(.68,.97),(.45,1.02),(.09,.69),(.04,.18),(.28,.03),(.66,.27)]],
        'a': [[(.43,.42),(.25,.5),(.04,.22),(.09,.02),(.39,.24),(.44,.49)],
              [(.44,.49),(.44,.04),(.58,.14)]],
        'b': [[(0,.15),(.18,.69),(.16,.98),(.04,.83),(.04,.05),(.19,.02),(.4,.26),
               (.34,.5),(.23,.44),(.33,.25),(.54,.18)]],
        'e': [[(0,.19),(.31,.43),(.23,.51),(.04,.29),(.1,.05),(.27,.03),(.49,.2)]],
        'i': [[(0,.15),(.125,.49),(.15,.047),(.33,.16)],[(.124,.73),(.138,.79)]],
        'l': [[(0,.16),(.23,.77),(.17,.99),(.05,.81),(.06,.09),(.15,.02),(.36,.2)]],
        'n': [[(0,.14),(.09,.5),(.08,.02)],[(.08,.04),(.34,.49),(.42,.42),(.44,.05),(.58,.16)]],
        'r': [[(0,.17),(.11,.54),(.21,.41),(.31,.42),(.24,.04),(.44,.16)]]
    }
    widths={'A':.77,'C':.65,'a':.58,'b':.54,'e':.49,'i':.33,'l':.36,'n':.58,'r':.44}
    length=sum(widths[c] for c in name)
    scale=1.38/length
    u=-length/2-.14
    for c in name:
        for stroke in strokes[c]:
            wire(name+' script',[(s*1.511,s*scale*(u+x+.29*h),1.761+.451*h) for x,h in stroke],
                 .022,ivory,curved=True)
        u+=widths[c]

varnish=paint('Varnished teak ends','AD6032',.36,0,.24)
ink=paint('Painted lashes and lips','201416',.44)
peach=paint('Warm eyelids','EDBA91',.39)
ivory_paint=paint('Ivory eye paint','F4EBE3',.38)
eye_edge=paint('Lower lid shadow','613527',.42)

def coach_ends(end):
    # Annie looks towards Thomas. Clarabel looks back along the line.
    # Keep the grab irons and dark end posts only on their coupled ends.
    crown=[(x,4.549-.257*(x/1.605)**2) for x in arc(-1.493,1.493,28)]
    slab('End panel',crown+[(1.493,1.363),(-1.493,1.363)],-end*4.917-.067,-end*4.917+.067,endgrain,1,.012)
    for k in (-1,1):
        box('End post',(k*1.418,-end*4.983,2.833),(.116,.061,2.917),walnut,.009)
        wire('Grab rail',[(k*1.236,-end*y,z) for y,z in
            ((4.976,1.688),(5.079,1.714),(5.079,3.124),(4.976,3.156))],.025,graphite)

    # Narrow, recessed end lights have sloped heads following the roof.
    def panel(points):
        slab('Teak face panel',points,end*4.917-.067,end*4.917+.067,varnish,1)
    a,b=light_inner,light_outer
    panel(crown+[(1.493,3.817),(b,3.817),(a,3.936),(-a,3.936),(-b,3.817),(-1.493,3.817)])
    panel([(-1.493,light_bottom),(1.493,light_bottom),(1.493,1.363),(-1.493,1.363)])
    panel([(-a,3.936),(a,3.936),(a,light_bottom),(-a,light_bottom)])
    for k in (-1,1):
        panel([(k*b,3.817),(k*1.493,3.817),(k*1.493,light_bottom),(k*b,light_bottom)])
    edge=[(x,4.629-.257*(x/1.605)**2) for x in arc(-1.596,1.596,32)]
    slab('Roof end trim',edge+[(x,z-.105) for x,z in reversed(edge)],end*5.077-.023,end*5.077+.023,graphite,1,.009)

def wooden_nose(end):
    # Horizontal sections run from the panel up over a softened ridge
    # and back down. Turn the tip under sharply to catch a triangle of shade.
    sections=[(3.748,.129,0),(3.681,.136,.006),(3.566,.148,.029),
              (3.463,.16,.069),(3.332,.176,.134),(3.149,.201,.237),
              (2.981,.227,.332),(2.937,.234,.353),(2.907,.238,.354),
              (2.881,.242,.337),(2.84,.249,.261),(2.749,.264,.039),(2.734,.267,0)]
    ridge=[(-1,0),(-.872,.022),(-.756,.113),(-.35,.76),(-.19,.924),
           (-.08,.985),(0,1),(.08,.985),(.19,.924),(.35,.76),(.756,.113),(.872,.022),(1,0)]
    vs=[(-end*x*w,end*(4.981+d*r),z) for z,w,d in sections for x,r in ridge]
    n=len(ridge)
    fs=[(j,j+n,j+n+1,j+1) for row in range(len(sections)-1)
        for j in range(row*n,row*n+n-1)]
    geo('Carved coach nose',vs,fs,varnish,smooth=True)

def coach_details(name,end):
    group(name)
    coach_ends(end)
    wooden_nose(end)
    annie=name=='Annie'
    # Hand-painted details use the same viewer-relative coordinates at
    # opposite ends of the train. Keep the paint flat against the wood.
    def brush(label,outline,material,depth=4.989):
        vs=[(-end*x,end*depth,z) for x,z in outline]
        area=sum(x*h-z*u for (x,z),(u,h) in zip(outline,outline[1:]+outline[:1]))
        face=list(range(len(vs)))
        geo(label,vs,[face if area>0 else face[::-1]],material)

    for s in (-1,1):
        signwriting(name,s)
        cx=s*(.516 if annie else .49)
        cz=3.416 if annie else 3.4
        slope=-s*((.294-.064*s) if annie else .51)
        def lid(x):
            return cz+slope*(x-cx)+(.008 if annie else .022)

        # Clip both the oval white and the pupil at the very same lash.
        def oval_paint(label,x,z,w,h,material,depth,upper=False):
            loop=[(x+w*cos(t),z+h*sin(t)) for t in arc(0,tau,40)[:-1]]
            outline=[]
            for p,q in zip(loop,loop[1:]+loop[:1]):
                u=p[1]-lid(p[0])
                v=q[1]-lid(q[0])
                if (u>0)==upper: outline.append(p)
                if u*v<0:
                    cross=p[0]+(q[0]-p[0])*u/(u-v)
                    outline.append((cross,lid(cross)))
            brush(label,outline,material,depth)
        oval_paint('Lower eye rim',cx,cz,.2,.349,eye_edge,4.988)
        oval_paint('Ivory eye',cx,cz,.174,.307,ivory_paint,4.992)
        oval_paint('Coach pupil',cx-.074,cz-.082,.091,.139,pupil,4.996)
        oval_paint('Painted eyelid',cx,cz,.184,.333,peach,4.988,True)
        lash=[(-.248,.004),(-.225,.018),(-.08,.024),(.157,.022),(.233,.012),
              (.245,-.007),(.175,-.023),(-.143,-.017),(-.238,-.013)]
        brush('Lash line',[(cx+s*x,lid(cx+s*x)+z) for x,z in lash],ink,5)

    width=1 if annie else .89
    lips=[(-.267,.048),(-.16,.018),(-.114,.012),(-.078,.044),(-.058,.048),
          (-.033,.041),(0,.018),(.033,.043),(.057,.048),(.079,.042),(.119,.014),
          (.162,.019),(.273,.066),(.205,.007),(.151,-.025),(.082,-.05),
          (.009,-.056),(-.074,-.048),(-.155,-.023),(-.222,.014)]
    brush('Painted smile',[(x*width,2.212+z) for x,z in lips],ink)
    for k in (-1,1):
        crease=[(.277,.128),(.292,.149),(.311,.111),(.354,-.046),
                (.366,-.118),(.326,-.062),(.287,.025),(.275,.083)]
        brush('Smile crease',[(k*x*width,2.237+z) for x,z in crease],ink)
    brush('Chin stroke',[(x*width,1.949+z) for x,z in
          [(-.102,-.012),(-.057,.017),(.009,.028),(.067,.017),(.098,-.001),(.016,-.006)]],ink)

coach_details('Annie',-1)
start('18   Clarabel',(22,5.55,0))
fit_stock(['TeakCoach','TeakCoachGlass','TeakAxle'])
fit_stock(['TeakAxle'],2*axle_y)
coach_details('Clarabel',1)
