"""Clean gloss enamel, keeping the original livery colours and all unpainted hardware."""
def gloss_enamel(base,roughness,coat):
    mat=base.copy()
    mat.name=base.name+' | Locomotive enamel'
    mat.metallic=0
    mat.roughness=roughness
    bsdf=mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value=roughness
    bsdf.inputs['Metallic'].default_value=0
    bsdf.inputs['Coat Weight'].default_value=coat
    bsdf.inputs['Coat Roughness'].default_value=.165
    return mat

livery={
    blue:gloss_enamel(blue,.245,.31),
    azure:gloss_enamel(azure,.245,.31),
    rimblue:gloss_enamel(rimblue,.302,.23),
    shade:gloss_enamel(shade,.285,.23),
    stripe:gloss_enamel(stripe,.254,.29),
    red:gloss_enamel(red,.255,.29),
    ivory:gloss_enamel(ivory,.294,.20),
    black:gloss_enamel(black,.351,.13)
}
liveried={n for n in models if n in ('Thomas','Gordon','Gframe','TLid') or n.startswith(('Tw','Gw','Gcarry','Tr')) and n[-1].isdigit()}
for name in liveried:
    for obj in models[name]:
        if not obj.material_slots: continue
        slot=obj.material_slots[0]
        if slot.material in livery:
            new=livery[slot.material]
            # Standard bolts and fittings can share their mesh with other vehicles.
            slot.link='OBJECT'
            slot.material=new
