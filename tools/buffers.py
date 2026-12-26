"""Buffer beams for the express and corridor coaches."""
glazing=paint('Carriage glass','C3E5ED',.064)
bsdf=glazing.node_tree.nodes.get('Principled BSDF')
bsdf.inputs['Transmission Weight'].default_value=.92
bsdf.inputs['IOR'].default_value=1.5
bsdf.inputs['Alpha'].default_value=.32
glazing.diffuse_color=(*glazing.diffuse_color[:3],.32)

def beams(y,s,front=False):
    global C
    fixed=C
    if not front:
        group('TenderBuffer' if y>10 else 'CoachFrontBuffer' if s<0 else 'CoachRearBuffer')
        moving=C
        C=fixed
    box('Beam',(0,y,.975),(3.16,.19,.552),red if front else graphite,.022)
    for x in (-1.04,1.04):
        if front:
            cyl('Socket',(x,y+s*.168,.962),.166,.218,red,Y,.016)
            # Straight bearing faces and four independent corner radii.
            outline=[]
            for corner,(u,v) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
                for a in arc(corner*pi/2,(corner+1)*pi/2,8):
                    outline.append((x+u*.247+.108*cos(a),.962+v*.108+.108*sin(a)))
            slab('Rectangular buffer head',outline,y+s*.262,y+s*.361,black,1,.018)
        else:
            cyl('Socket',(x,y+s*.134,.962),.146,.121,gun,Y,.01,24)
            cyl('Packing ring',(x,y+s*.188,.962),.127,.036,graphite,Y,.006,24)
            C=moving
            cyl('Polished ram',(x,y+s*.23,.962),.087,.199,steel,Y,.005,20)
            reach=.37 if y>10 else .375
            cyl('Buffer head',(x,y+s*(reach-.0375),.962),.204,.075,graphite,Y,.014,32)
            C=fixed
        for z in (.772,1.186):
            cyl('Rivet',(x*.73,y+s*.105,z),.033,.026,gun,Y,0,6)
    box('Draw hook',(0,y+s*.197,.933),(.116,.38,.16),black,.015)
    wire('Link',[(.113*cos(a),y+s*.316,.776+.191*sin(a)) for a in arc(0,tau,22)],.034,gun)
