"""Cab lining and the original seeded coal loads, independent of build order."""
azure=enamel('Express blue','257FCA')
# Through the glass, the paint on the inside of a cab sheet is visible.
# Keep both colours on the same mesh, including the bevel around the opening.
def cab_lining(sheet,axis,outward):
    tint=sheet.data.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='POINT')
    inside=rgb('233341')
    outside=sheet.data.materials[0].diffuse_color
    for v in sheet.data.vertices:
        tint.data[v.index].color=outside if v.co[axis]*outward>0 else inside


coals=[paint('Anthracite  '+str(i),v,.39+i*.04,.17) for i,v in enumerate(('191C23','252831','13141A','20242A'))]

def coal_load(tender,front=2.643,rise=0):
    # The original models were dressed from one sequence, bunker first.
    # Advance the same sequence locally, without building the other engine.
    rng=random.Random(871)
    for i in range(175):
        x=rng.uniform(-1.208,1.208)
        y=rng.uniform(front,3.057)
        z=rise+rng.uniform(3.128,3.55)+.15*(1-x*x/1.55)
        material=rng.choice(coals)
        shape=rng.randrange(10)
        rotation=tuple(rng.random()*pi for _ in range(3))
        scale=(rng.uniform(.099,.183),rng.uniform(.077,.141),rng.uniform(.074,.131))
        if not tender:
            rock=std('Coal',('rock',shape),(x,y,z),rotation,material,0,
                     lambda bm:bmesh.ops.create_icosphere(bm,subdivisions=1,radius=1))
            rock.scale=scale
    if tender:
        for i in range(165):
            x=rng.uniform(-1.134,1.134)
            y=rng.uniform(7.325,11.813)
            z=4.288+.325*(1-x*x*.704)*sin((y-7.15)*.64)
            rock=std('Coal',('lump',i%3),(x,y,z),(0,rng.random()*pi,rng.random()*pi),rng.choice(coals),0,
                     lambda bm:bmesh.ops.create_icosphere(bm,subdivisions=1,radius=1))
            rock.scale=(.318,.334,.204)
