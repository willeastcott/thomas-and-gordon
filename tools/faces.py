"""Interchangeable sculpted faceplates and pivoting eyes."""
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
        sph('Eye',center,radius*er,white,40)
        # Convex iris, recessed in the eye and centred on the pivot.
        oval('Iris',point(sign*ex,ez,ed+er*.885),(radius*.118,radius*.037,radius*.118),pupil)
        sph('Glint',point(sign*ex-.041,ez+.047,ed+er*1.013),radius*.014,lightdot,12)
    shapes = dict(grin=(.455,-.50,.126,.112),sour=(.384,-.47,-.143,.031),
                  gasp=(.193,-.415,-.116,.236),doze=(.317,-.474,.062,.037),
                  tired=(.305,-.452,-.123,.091),smug=(.412,-.526,.125,.043))
    for mood,(width,high,bend,gap) in shapes.items():
        group(tag+mood)
        sleeping=mood=='doze'
        def crease(a):
            return -.174-.234*min(1,max(0,(a-.214)/.48))**.81
        def lips(t):
            k=min(1,abs(t))
            curve=high+bend*k*k
            if mood=='smug': curve+=.055*t
            if mood=='gasp':
                oval=sqrt(max(0,1-k*k))
                return high-.131+.132*oval,high-.131-.132*oval
            return curve,curve-gap*(max(0,1-k*k))**(.28 if sleeping else .94)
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
            de=math.hypot(a-ex,z-ez)
            h-=.091*exp(-(de/.287)**4)
            h+=.024*exp(-((de-.312)/.059)**2)
            h+=.038*g(a-ex,z-.55,.28,.13)
            h+=.052*g(x,z+.706,.36,.15)
            h+=.134*g(a-.553,z+.202,.275,.222)+.039*g(a-.345,z+.275,.25,.20)
            h+=.092*g(x,z-.078,.132,.24)
            r=(x/.235)**2+((z+.089)/.176)**2
            h+=.218*sqrt(.5*(1-r+sqrt((1-r)**2+.035)))
            h+=.038*g(a-.173,z+.139,.082,.07)-.024*g(a-.136,z+.209,.047,.025)
            h-=.023*g(x,z+.263,.149,.032)
            t=x/width
            upper,lower=lips(t)
            h-=.042*g(a-width,z-lips(1 if x>=0 else -1)[0],.066,.062)
            h-=(.013 if mood=='gasp' else .043)*exp(-((z-upper+.017)/.042)**2-(abs(t)/1.01)**16)
            h+=.035*exp(-((z-lower+.054)/.05)**2-(abs(t)/.86)**8)
            return h
        def fp(x,z,lift=0):
            return point(x,z,relief(x,z)+lift)
        vs=[]; fs=[]; colors=[]
        N=88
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
                if sleeping:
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
                if sleeping:
                    # The sleeping Thomas casting has peaked triangular brows.
                    a=.179+.379*t
                    lower=.515+.039*sin(pi*t)+.014*t
                    top=.525+.014*t+.142*min(t/.458,(1-t)/.542)
                    z=.5*(top+lower)
                    thick=top-lower
                else:
                    a=.208+.373*t
                    slope={'sour':.177,'tired':-.176,'gasp':-.088,'smug':.11*s,'grin':-.046}[mood]
                    z=.661+slope*(t-.5)+.04*sin(pi*t)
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
        inset(dark if gap>.15 or sleeping else mouth,1,-.068,1.128,.016 if mood=='gasp' else .009)
        if mood=='grin': inset(tooth,.924,.074,.812,.016)
        if mood != 'grin':
            C['spare']=True
