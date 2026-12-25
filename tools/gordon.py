"""Gordon's cast faceplates. Normalized coordinates use the smokebox radius."""
lid_shadow=paint('Closed eyelid  •  soft grey','5B565F',.64)
def lid_curve(a,centre,span,level):
    t=max(-1.,min(1.,(a-centre)/span))
    return level+.032*t*t+.007*t

def lid_fold(a,z,centre,span,level):
    dz=z-lid_curve(a,centre,span,level)
    fade=max(0.,1-((a-centre)/span)**4)
    return fade*(.007*exp(-((dz-.039)/.035)**2)-.009*exp(-(dz/.022)**2))

def sleeping_lid(fp,sign,centre,span,level):
    # A thin tapered seam follows the casting, including its depth.
    vertices=[]
    for j in range(49):
        t=j/24-1
        x=sign*centre+t*span
        z=lid_curve(abs(x),centre,span,level)
        half=.001+.0075*(1-t*t)**.54
        for side in (-1,1):
            vertices.append(fp(x,z+half*side,.008))
    geo('Sleeping lid',vertices,[(i,i+2,i+3,i+1) for i in range(0,96,2)],lid_shadow,smooth=True)

def gordon_faces(radius, front, height):
    def point(x,z,d):
        return (radius*x,front-radius*d,height+radius*z)
    def g(x,y,w,h):
        return exp(-(x/w)**2-(y/h)**2)
    def roll(x,start,end):
        t=min(1.,max(0.,(x-start)/(end-start)))
        return t*t*(3-2*t)
    def softplus(x,e):
        return .5*(x+sqrt(x*x+e*e))
    ex,ez,ed,er = .469,.245,.052,.291
    porcelain=paint('Gordon  •  eye white','D7D6D1',.29)
    smile=paint('Gordon  •  smile','D8D6D4',.4)
    for s,label in ((-1,'L'),(1,'R')):
        center=point(s*ex,ez,ed)
        group('Geye'+label,center)
        sph('Porcelain eye',center,radius*er,porcelain,56)
        # A spherical painted cap, so the pupil stays round in a three-quarter view.
        vertices=[point(s*ex,ez,ed+er+.005)]
        faces=[]
        for j in range(1,7):
            r=j*.092/6
            for k in range(40):
                a=k*tau/40
                vertices.append(point(s*ex+r*cos(a),ez+r*sin(a),ed+sqrt(er**2-r*r)+.005))
                i=1+(j-1)*40+k
                b=1+(j-1)*40+(k+1)%40
                faces.append((0,i,b) if j==1 else (i-40,i,b,b-40))
        geo('Pupil',vertices,faces,pupil,smooth=True)
        sph('Catchlight',point(s*ex+.028,ez+.008,ed+er+.002),radius*.017,lightdot,16)

    # Mouth width, lip centre, corner lift, opening, brow height and pitch.
    plates = {
        'smug': (.436,-.570,.119,.096,.583,.046),
        'grin': (.458,-.557,.128,.136,.588,.054),
        'sour': (.343,-.494,-.123,.041,.575,.144),
        'gasp': (.234,-.473,-.015,.212,.669,-.036),
        'doze': (.313,-.551,-.051,.026,.713,-.048),
        'tired':(.302,-.528,-.077,.089,.639,-.174)
    }
    for mood,(width,base,bend,gap,br,slant) in plates.items():
        group('G'+mood)
        sleeping=mood=='doze'
        seam=(.484,.260,.128)
        pleased=mood in ('grin','smug')
        def lips(t):
            t=min(1,max(-1,t))
            k=abs(t)
            v=base+bend*k*k
            if mood=='smug': v+=.025*t
            if mood in ('gasp','tired','sour'):
                v+=(.011 if mood=="gasp" else .019)*exp(-((k-.346)/.286)**2)-.009*exp(-(k/.23)**2)
            elif not sleeping:
                v-=.007*exp(-(k/.124)**2)
            if pleased:
                # The smile flattens in the middle, then turns up into dimples.
                v+=bend*(k**2.28-k*k)+.013*exp(-((k-.875)/.105)**2)-.009*k**16
            return v,v-gap*max(0,1-k*k)**(1.49 if pleased else .86)
        def lid(a):
            # Nearly horizontal top edge of each cheek, slightly rolled at the ends.
            return .242+.014*cos((a-.489)*9)-.026*g(a-.219,0,.112,1)
        def cheek_edge(a,z):
            if sleeping:
                # The closed upper lid and cheek are one continuous casting.
                u=(a-.554+.119*z)/(.371-.054*roll(z,-.072,.42))
                v=softplus(z-.169,.062)/.387+softplus(-.026-z,.06)/.413
                return 1-u*u-v*v
            u=(a-.583-.050*z)/.379
            v=softplus(-.059-z,.047)/.378
            return 1-u*u-v*v
        def corner(a,z):
            # Two short creases running into the outer corner of each eye.
            return g(a-.803,z-.268+.57*(a-.803),.044,.013)+.77*g(a-.819,z-.226-.14*(a-.819),.045,.012)
        def relief(x,z):
            a=abs(x)
            h=.051+.188*max(0,1-x*x-z*z)**.49
            eye=math.hypot((a-ex)*.991,(z-ez)*1.009)
            # Deep horseshoe eye sockets under the projecting brow.
            edge=cheek_edge(a,z)
            if sleeping:
                h+=.041*g(a-.439,z-.634,.329,.135)
                h+=.221*sqrt(softplus(edge,.062))*roll(edge,-.123,.17)*roll(a,.954,.709)
                h-=.026*exp(-((edge+.078)/.184)**2)*roll(z,.105,.366)
                h+=lid_fold(a,z,*seam)
            else:
                h+=.087*g(a-.416,z-.587,.346,.134)
                h-=.127*exp(-(eye/.334)**6)
                h+=.015*exp(-((eye-.368)/.075)**2)
                # Slightly rolled lip over the inset eye, with a narrow reveal.
                h+=.020*exp(-((eye-.306)/.027)**2)*roll(z,.243,.323)
                if mood=='tired':
                    h+=.186*g(a-ex,z-.499,.268,.123)
                # The cheek continues under the eye, with a distinct shelf and a
                # curved lower edge. Blend the base into the casting at the rim.
                shelf=lid(a)-z
                pad=sqrt(softplus(edge,.060))
                cheek=.05+.191*max(0,1-x*x-z*z)**.53
                cheek+=pad*(.218+.018*exp(-((z-.011)/.211)**2))
                blend=roll(shelf,-.006,.032)*roll(edge,-.076,.19)*roll(a,.968,.691)
                h+=blend*(cheek-h)
                h+=.005*g(a-.468,shelf-.027,.238,.024)
                h-=.024*corner(a,z)
            h-=.018*exp(-((edge+.021)/.105)**2)*roll(-z,.079,.35)
            # Wedge-shaped bridge. The ridge broadens at the base, ending
            # in a projecting straight lower edge with a sharply cut underside.
            q=roll(.658-z,0,.985)
            foot=roll(.004-z,0,.305)
            breadth=.183+.021*q+.078*foot
            ridge=.042+.017*foot
            plane=softplus(1-softplus(a-ridge,.013)/(breadth-ridge),.069)
            bottom=-.239-.058*roll(a,.052,.264)
            h+=.042*g(x,z-.343,.204,.279)
            h-=.053*g(x,z+.306,.217,.048)
            # Two planes of the upper lip separated by the cast vertical groove.
            t=x/width
            upper,lower=lips(t)
            h+=.100*g(x,z+.449,.301,.175)
            h-=.034*g(x,z+.437,.019,.165)*roll(z,upper-.011,upper+.037)
            nose=.207+(.156+.270*q+.076*foot)*plane
            h+=softplus(nose-h,.017)*roll(a,breadth+.06,breadth-.017)*roll(z,bottom-.04,bottom+.004)*roll(z,.675,.396)
            h+=.057*g(x,z+.827,.361,.138)
            end=lips(1 if x>=0 else -1)[0]
            h-=.043*g(a-width,z-end,.071,.048)
            if pleased:
                h-=.025*g(a-width-.023,z-end+.043-.43*(a-width),.064,.019)
                h+=.019*g(a-width+.008,z-end+.073-.56*(a-width),.077,.026)
            h+=.016*exp(-((z-upper-.029)/.031)**2-(t/.87)**8)
            h-=.022*exp(-((z-upper+.013)/.041)**2-(t/1.03)**12)
            h+=(.100 if pleased else .045)*exp(-((z-lower+.055)/.060)**2-(t/.811)**6)
            h-=.029*exp(-((z-lower+.122)/.035)**2-(t/.773)**8)
            return h
        def fp(x,z,lift=0):
            return point(x,z,relief(x,z)+lift)

        verts=[]; faces=[]; tint=[]
        N=144
        for i in range(N+1):
            v=2*i/N-1
            v=v*(.90+.10*v*v)
            for j in range(N+1):
                u=2*j/N-1
                # Concentrate the same number of quads around the narrow
                # bridge and the two curved creases beside the cheeks.
                u=u*(.62+.38*u*u)
                x=u*sqrt(1-.5*v*v)
                z=v*sqrt(1-.5*u*u)
                depth=relief(x,z)
                verts.append(point(x,z,depth))
                k=i*(N+1)+j
                if i and j: faces.append((k-N-2,k-N-1,k,k-1))
                a=abs(x)
                eye=math.hypot(a-ex,z-ez)
                if sleeping:
                    shade=1-.19*exp(-((cheek_edge(a,z)+.065)/.195)**2)*roll(z,.12,.326)
                    shade-=.104*g(a-.484,z-lid_curve(a,*seam),.229,.028)
                else:
                    shade=1-.42*exp(-((eye-.291)/.084)**2)*roll(z,.222,.286)
                    shade-=.17*corner(a,z)
                    # Measure the actual gap to the sphere. The socket lining
                    # stays fixed when the pupil looks around the platform.
                    clearance=math.hypot(eye,depth-ed)-er
                    shade*=1-.88*roll(clearance,.051,.003)*roll(z,.221,.263)
                shade-=.153*g(a-.133,z-.056,.059,.36)
                shade-=.17*g(x,z+.313,.247,.043)+.255*g(x,z+.439,.021,.122)
                shade*=1-.855*g(x,z+.265+.053*roll(a,.052,.264),.26,.034)
                shade-=.206*exp(-((cheek_edge(a,z)+.02)/.125)**2)*roll(-z,.12,.34)
                shade-=.141*g(a-width,z-lips(1 if x>=0 else -1)[0],.071,.048)
                shade+=.04*g(a-.546,z-.009,.251,.277)
                if pleased:
                    shade-=.221*g(x,z-lips(x/width)[1]+.122,.31,.043)
                shade=max(.022,shade)
                tint.extend([.326*shade,.324*shade,.368*shade,1])
        edge=list(range(N))+[i*(N+1)+N for i in range(N)]+[N*(N+1)+j for j in range(N,0,-1)]+[(N+1)*i for i in range(N,0,-1)]
        for scale,depth in [(1,.012),(.976,-.054)]:
            first=len(verts)
            for k,j in enumerate(edge):
                x,y,z=verts[j]
                r=math.hypot(x,z-height)
                verts.append(point(x*scale/r,(z-height)*scale/r,depth))
                tint.extend([.24,.266,.293,1])
                faces.append((edge[(k+1)%len(edge)],j,first+k,first+(k+1)%len(edge)))
            edge=list(range(first,len(verts)))
        mask=geo('Gordon  •  '+mood,verts,faces,skin,smooth=True)
        attr=mask.data.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='POINT')
        attr.data.foreach_set('color',tint)
        for s in (-1,1):
            pts=[]
            for j in range(33):
                t=j/32
                a=.227+.308*t
                crest=.032*sin(pi*t)**1.11+.012*sin(2*pi*t)
                z=br+crest+slant*(t-.5)
                if mood=='smug': z+=s*.019
                if mood=='sour': z-=.071*(1-t)
                width2=.002+.062*sin(pi*t)**.97*(1.09-.25*t)
                if sleeping:
                    a=.239+.319*t
                    z=br+.024*sin(pi*t)+slant*t
                    width2=.004+.049*sin(pi*t)**.59
                for m in (-1,1): pts.append(fp(s*a,z+m*width2/2,.01))
            browmesh=geo('Shaped brow',pts,[(k,k+2,k+3,k+1) for k in range(0,64,2)],brow,smooth=True)
            browmesh.modifiers.new('Depth','SOLIDIFY').thickness=.009
            if sleeping: sleeping_lid(fp,s,*seam)
        def ribbon(m,w,lo,hi,d):
            pts=[]; polys=[]; colors=[]
            for j in range(81):
                t=(j/40-1)*w
                top,low=lips(t)
                for k in range(11):
                    v=k/10
                    z=low+(top-low)*(lo+(hi-lo)*v)
                    pts.append(fp(t*width,z,d))
                    if m==smile:
                        value=.711-.255*v**2-.38*t*t
                        colors.extend([value,value*.986,value*.955,1])
                    n=j*11+k
                    if j and k: polys.append((n-12,n-1,n,n-11))
            inset=geo('Lip inset',pts,polys,m,smooth=True)
            if colors:
                attr=inset.data.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='POINT')
                attr.data.foreach_set('color',colors)
        ribbon(dark,1.005,-.063,1.061,.012)
        if pleased: ribbon(smile,.816,.029,.662 if mood=='smug' else .708,.019)
        if mood!='smug': C['spare']=True
