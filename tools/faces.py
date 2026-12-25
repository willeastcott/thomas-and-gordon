"""Interchangeable sculpted faceplates and pivoting eyes."""
def polished_eye(center,radius,pupil_radius,porcelain):
    # Meet on one latitude of the sphere. Give both sides of the paint
    # boundary the same radial normals so a reflection can cross it.
    seam=math.asin(pupil_radius/radius)
    segments=48
    for name,material,start,end,rows in (
        ('Pupil',pupil,0,seam,5),('Eye white',porcelain,seam,pi,21)
    ):
        normals=[]
        faces=[]
        for row in range(rows+1):
            angle=end if row==rows else start+(end-start)*row/rows
            pole=angle==0 or angle==pi
            ring=len(normals)
            for i in range(1 if pole else segments):
                a=tau*i/segments
                normals.append((sin(angle)*cos(a),-cos(angle),sin(angle)*sin(a)))
            if row:
                for i in range(segments):
                    j=(i+1)%segments
                    if pole: faces.append((last+i,ring,last+j))
                    elif ring==1: faces.append((last,ring+i,ring+j))
                    else: faces.append((last+i,ring+i,ring+j,last+j))
            last=ring
        vertices=[Vector(n)*radius for n in normals]
        obj=geo(name,vertices,faces,material,center,smooth=True)
        obj.data.normals_split_custom_set_from_vertices(normals)

def thomas_face(radius, front, height):
    tag = 'T'
    def point(x,z,d):
        return (radius*x,front-radius*d,height+radius*z)
    def g(x,y,w,h):
        return exp(-(x/w)**2-(y/h)**2)
    ex,ez,ed,er = (.403,.217,.092,.256)
    for sign,label in ((-1,'L'),(1,'R')):
        center = point(sign*ex,ez,ed)
        group(tag+'eye'+label,center)
        polished_eye(center,radius*er,radius*.118,white)
    shapes = dict(grin=(.455,-.50,.126,.112),sour=(.384,-.47,-.143,.031),
                  gasp=(.193,-.415,-.116,.236),doze=(.317,-.474,.062,.037),
                  tired=(.305,-.452,-.123,.091),smug=(.412,-.526,.125,.043),
                  exhausted=(.288,-.394,-.132,.216),yawn=(.202,-.321,-.074,.304))
    def ease(t):
        t=max(0,min(1,t))
        return t*t*(3-2*t)
    def soft(x,w):
        return .5*(x+sqrt(x*x+w*w))
    def button_nose(x,z,h):
        a=abs(x)
        h+=.092*g(x,z-.078,.132,.24)
        r=(x/.235)**2+((z+.089)/.176)**2
        h+=.218*sqrt(.5*(1-r+sqrt((1-r)**2+.035)))
        h+=.038*g(a-.173,z+.139,.082,.07)-.024*g(a-.136,z+.209,.047,.025)
        return h-.023*g(x,z+.263,.149,.032)
    for mood,(width,high,bend,gap) in shapes.items():
        group(tag+mood)
        sleeping=mood=='doze'
        yawning=mood=='yawn'
        lidded=yawning or mood=='exhausted'
        def eyelids(a):
            u=a-.405
            if yawning:
                # The lower lid is still high, revealing a sliver of each iris.
                return .397-1.37*u*u, .248+.72*u*u
            # A steep, heavy upper lid pinched at the nose.
            return .284-.505*u-.112*u*u, .021+1.35*u*u+.08*u
        def brow_crease(a):
            return .767+.091*(1-exp(-(a/.192)**2))
        def crease(a):
            return -.174-.234*min(1,max(0,(a-.214)/.48))**.81
        def lips(t):
            k=min(1,abs(t))
            curve=high+bend*k*k
            if mood=='smug': curve+=.055*t
            if mood=='gasp':
                oval=sqrt(max(0,1-k*k))
                return high-.131+.132*oval,high-.131-.132*oval
            if yawning:
                # A broad upper lip tapering to a round lower lip.
                edge=1-sqrt(1-k*k)
                return curve-.028*edge,curve-.028*edge-gap*sqrt(1-k*k)*(1-.408*k*k)
            if mood=='exhausted':
                # The narrow corners continue past the round panting mouth.
                opening=sqrt(soft(1-(k/.506)**2,.065))
                curve+=.009*g(k-.265,0,.181,1)
                return curve,curve-(.034+.179*opening)*sqrt(1-k*k)
            return curve,curve-gap*(max(0,1-k*k))**(.28 if sleeping else .94)
        def lids(a,z,h,top,bottom):
            # Model the lids over the working eyeball. Let the sphere
            # show through only in the opening between the two rims.
            r2=(a-ex)**2+(z-ez)**2
            sphere=ed+sqrt(soft(er*er-r2,.006))
            aperture=ease((top-z+.014)/.05)*ease((z-bottom+.02)/.055)*ease((a-.123)/.066)
            h+=soft(sphere+.041-h,.021)*ease((.133-r2)/.049)
            return h-.212*aperture
        def waking(x,z,h):
            a=abs(x)
            casting=h
            top,bottom=eyelids(a)
            # Curved brow ridge and a shallow crease across the forehead.
            h+=.057*g(a-.384,z-.649,.244,.106)
            h-=.034*g(a-.427,z-.512,.247,.104)
            h-=.033*g(x,z-brow_crease(a),.267,.034)
            h+=.021*g(x,z-brow_crease(a)-.041,.286,.042)
            # Blend the cheek into the lower lid before fitting the eye.
            h+=.182*g(a-.491,z+.018,.292,.276)*(.21+.79*ease((a-.086)/.169))
            h=lids(a,z,h,top,bottom)
            h+=.088*g(a-.404,z-top-.041,.297,.057)
            h-=.029*g(a-.414,z-top-.123,.273,.041)
            h+=.036*g(a-.422,z-bottom+.042,.276,.039)
            h-=.009*g(a-.414,z-bottom+.089,.236,.042)
            h-=.039*g(a-.67,z-.297,.106,.028)
            # Full cheeks draw up towards the eyes as the jaw drops.
            fold=.212+.54*soft(-z-.094,.03)
            h-=.057*g(a-fold,z+.247,.048,.207)
            h=casting+(h-casting)*ease((.936-a)/.273)
            h=button_nose(x,z,h)
            upper,lower=lips(x/width)
            h+=.077*g(x,z+.381,.259,.157)+.078*g(x,z+.693,.23,.124)
            h+=.052*g(x,z-upper-.026,.195,.041)
            h+=.058*g(x,z-lower+.022,.148,.037)
            h-=.067*ease((width-a)/.084)*ease((upper-z+.01)/.066)*ease((z-lower+.014)/.07)
            return h
        def worn_out(x,z,h):
            a=abs(x)
            casting=h
            top,bottom=eyelids(a)
            h+=.042*g(a-.407,z-.454,.287,.167)
            h+=.032*g(a-.466,z-.19,.274,.212)
            h=lids(a,z,h,top,bottom)
            h+=.016*g(a-.43,z-top-.038,.269,.047)
            h+=.031*g(a-.418,z-bottom+.047,.238,.05)
            h-=.039*g(a-.719,z-.142+.34*(a-.719),.114,.024)
            # Raised pads end in two long, hollow folds beside the muzzle.
            fold=.213+.331*soft(-z-.157,.026)
            h+=.165*g(a-.515,z+.218,.282,.229)
            h+=.035*g(a-.652,z+.088,.196,.163)
            h-=.065*g(a-fold,z+.432,.057,.224)
            h-=.048*g(a-.536,z+.528,.159,.178)
            h-=.026*g(a-.263,z+.067-.68*(a-.259),.106,.037)
            # Fade the pads smoothly back into the circular casting at the
            # temples. Only the lids and cheeks change around Thomas's nose.
            h=casting+(h-casting)*ease((.936-a)/.273)
            h=button_nose(x,z,h)
            h+=.094*g(x,z+.371,.228,.094)
            h-=.027*g(x,z+.272,.038,.06)
            h+=.094*g(x,z+.612,.359,.207)
            upper,lower=lips(x/width)
            h-=.057*g(a-width,z-high-bend,.068,.075)
            h-=.044*ease((width-a)/.086)*ease((upper-z+.02)/.08)*ease((z-lower+.021)/.069)
            h+=.081*g(x,z-lower+.036,.157,.038)
            h-=.061*g(x,z+.687,.131,.05)
            return h
        def asleep(x,z,h):
            # Smooth domed lids settle into the cheeks without an ink line.
            a=abs(x)
            u=(a-.413)/.272
            v=(z-.243)/(.247 if z>.243 else .334)
            edge=1-u*u-v*v
            pad=sqrt(.5*(edge+sqrt(edge*edge+.059)))
            blend=min(1,max(0,(z+.134)/.32))
            h+=.143*pad*blend*blend*(3-2*blend)
            h-=.017*exp(-((edge+.103)/.301)**2)*min(1,max(0,(z-.074)*8))
            h-=.009*g(a-.426,z-.049,.209,.029)
            h+=.036*g(a-.407,z-.541,.265,.123)
            # The round cheeks end in a diagonal crease either side of the nose.
            h+=.144*g(a-.564,z+.107,.312,.257)+.041*g(a-.54,z-.058,.29,.145)
            h-=.035*g(a-.471,z-crease(a),.191,.061)
            h+=.158*g(x,z-.096,.124,.279)
            r=(x/.238)**2+((z+.100)/.151)**2
            h+=.173*sqrt(.5*(1-r+sqrt((1-r)**2+.04)))
            h-=.023*g(x,z+.257,.175,.038)+.039*g(a-.238,z+.123,.064,.151)
            h+=.086*g(x,z+.376,.274,.151)+.043*g(x,z+.679,.311,.172)
            t=x/width
            upper,lower=lips(t)
            h-=.026*g(a-width,z-high-bend,.068,.062)
            h-=.039*exp(-((z-upper+.017)/.039)**2-(t/.98)**10)
            h+=.022*exp(-((z-lower+.045)/.061)**2-(t/.827)**6)
            return h
        def relief(x,z):
            a=abs(x)
            h=.05+.212*(max(0,1-x*x-z*z))**.45
            if sleeping: return asleep(x,z,h)
            if yawning: return waking(x,z,h)
            if mood=='exhausted': return worn_out(x,z,h)
            de=math.hypot(a-ex,z-ez)
            h-=.091*exp(-(de/.287)**4)
            h+=.024*exp(-((de-.312)/.059)**2)
            h+=.038*g(a-ex,z-.55,.28,.13)
            h+=.052*g(x,z+.706,.36,.15)
            h+=.134*g(a-.553,z+.202,.275,.222)+.039*g(a-.345,z+.275,.25,.20)
            h=button_nose(x,z,h)
            t=x/width
            upper,lower=lips(t)
            h-=.042*g(a-width,z-lips(1 if x>=0 else -1)[0],.066,.062)
            h-=(.013 if mood=='gasp' else .043)*exp(-((z-upper+.017)/.042)**2-(abs(t)/1.01)**16)
            h+=.035*exp(-((z-lower+.054)/.05)**2-(abs(t)/.86)**8)
            return h
        def fp(x,z,lift=0):
            return point(x,z,relief(x,z)+lift)
        vs=[]; fs=[]; colors=[]
        N=144 if lidded else 88
        for i in range(N+1):
            v=2*i/N-1
            for j in range(N+1):
                u=2*j/N-1
                x=u*sqrt(1-.5*v*v)
                z=v*sqrt(1-.5*u*u)
                vs.append(fp(x,z))
                k=i*(N+1)+j
                if i and j: fs.append((k-N-2,k-N-1,k,k-1))
                a=abs(x)
                eye=math.hypot(a-ex,z-ez)
                if yawning:
                    top,bottom=eyelids(a)
                    shade=.968-.392*g(a-.409,z-top+.01,.319,.032)-.265*g(a-.411,z-bottom-.017,.268,.03)
                    shade-=.31*g(a-.414,z-top-.13,.279,.068)+.131*g(x,z-brow_crease(a),.245,.039)
                    shade-=.125*g(a-.414,z-bottom+.085,.26,.034)
                    shade-=.222*g(a-.212-.54*soft(-z-.094,.03),z+.247,.061,.215)
                    shade-=.281*g(x,z+.267,.173,.045)+.176*g(x,z+.707,.145,.044)
                elif mood=='exhausted':
                    top,bottom=eyelids(a)
                    shade=.916-.465*g(a-.435,z-top+.014,.333,.032)-.34*g(a-.421,z-bottom-.018,.252,.035)
                    shade-=.093*g(a-.154,z-.216,.049,.153)
                    shade-=.159*g(a-ex,z-ez,.308,.162)
                    shade-=.21*g(a-.71,z-.145+.34*(a-.719),.107,.023)
                    shade-=.32*g(x,z+.277,.166,.054)+.27*g(x,z+.695,.124,.052)
                    shade-=.222*g(a-.441,z+.486,.147,.207)
                    shade-=.202*g(a-width,z-high-bend,.066,.052)
                elif sleeping:
                    shade=.945-.16*g(a-width,z-high-bend,.071,.062)
                    shade-=.131*g(a-.46,z-crease(a),.231,.058)+.228*g(x,z+.254,.182,.046)
                    shade-=.064*g(a-.413,z-.213,.219,.173)
                else:
                    shade=1-.36*g(a-ex,z-ez,.296,.29)-.21*g(a-width,z-lips(1)[0],.072,.048)
                    shade-=.25*exp(-((eye-.233)/.063)**2)+.32*g(x,z+.277,.166,.054)
                shade-=.125*g(a-.224,z+.122,.055,.123)
                warm=.061*g(a-.591,z+.209,.23,.153)
                colors.extend([(.506+warm)*shade,(.524-warm*.4)*shade,(.538-warm*.6)*shade,1])
        edge=list(range(N))+[i*(N+1)+N for i in range(N)]+[N*(N+1)+j for j in range(N,0,-1)]+[(N+1)*i for i in range(N,0,-1)]
        for scale,depth in [(1,.017),(.981,-.045)]:
            first=len(vs)
            for k,j in enumerate(edge):
                x,y,z=vs[j]
                length=math.hypot(x,z-height)
                vs.append(point(x*scale/length,(z-height)*scale/length,depth))
                colors.extend([.377,.388,.396,1])
                fs.append((edge[(k+1)%len(edge)],j,first+k,first+(k+1)%len(edge)))
            edge=list(range(first,len(vs)))
        mask=geo('Faceplate '+mood,vs,fs,skin,smooth=True)
        tint=mask.data.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='POINT')
        tint.data.foreach_set('color',colors)
        for s in (-1,1):
            pts=[]
            for i in range(25):
                t=i/24
                if yawning:
                    a=.285+.258*t
                    z=.692-.044*t+.066*sin(pi*t)
                    thick=.004+.041*sin(pi*t)**.86
                elif mood=='exhausted':
                    a=.312+.278*t
                    z=.555-.131*t-.019*sin(pi*t)
                    thick=.003+.034*sin(pi*t)**.76
                else:
                    a=.208+.373*t
                    slope={'sour':.177,'tired':-.176,'gasp':-.088,'smug':.11*s,'grin':-.046,'doze':-.03}[mood]
                    z=.661+slope*(t-.5)+.04*sin(pi*t)
                    if sleeping: z-=.079
                    if mood=='sour': z-=.075
                    if mood=='gasp': z+=.051
                    thick=.006+.069*(1-abs(2*t-1))**.8
                for d in (-1,1):
                    pts.append(fp(s*a,z+d*thick/2,.016))
            mod=geo('Brow',pts,[(k,k+2,k+3,k+1) for k in range(0,48,2)],brow,smooth=True).modifiers.new('Depth','SOLIDIFY')
            mod.thickness=.008
        def inset(material,w,lo,hi,d):
            verts=[]; faces=[]
            for i in range(65):
                t=(i/32-1)*w
                top,bottom=lips(t)
                for j in range(9):
                    v=lo+(hi-lo)*j/8
                    verts.append(fp(t*width,bottom+v*(top-bottom),d))
                    k=i*9+j
                    if i and j: faces.append((k-10,k-1,k,k-9))
            geo('Mouth',verts,faces,material,smooth=True)
        if lidded:
            inset(dark,1,-.006,1.038,.011)
        else:
            inset(dark if gap>.15 or sleeping else mouth,1,-.068,1.128,.016 if mood=='gasp' else .009)
        if mood=='grin': inset(tooth,.924,.074,.812,.016)
        if mood != 'grin':
            C['spare']=True
