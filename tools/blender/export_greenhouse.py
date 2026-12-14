"""Blender -b art/models/Greenhouse_Mobile.blend -P tools/blender/export_greenhouse.py"""
from pathlib import Path
from math import pi
import bpy
from mathutils import Matrix

scene=bpy.context.scene
assert bpy.app.background and scene.name=='Greenhouse • Mobile'
output=Path(__file__).resolve().parents[2]/'public/assets/models/greenhouse.glb'
scene.frame_set(1)
objects=list(scene.objects)
parts={}
basis=Matrix.Rotation(-pi/2,4,'X')
station=scene.objects['PumpkinStation_4']
def sample(o,local):
    m=station.matrix_world.inverted() @ o.matrix_world if local else o.matrix_world
    p,q,s=(basis @ m @ basis.transposed()).decompose()
    return [round(v,5) for v in (*p,q.x,q.y,q.z,q.w,*s)]

motions={o:[] for o in objects if o.type=='MESH' and
         (o.name.startswith('Burst •') or o.name in ('Soda_Button','Soda_Dispensed'))}
for frame in range(1,181):
    if 73<=frame<120: continue
    scene.frame_set(frame)
    for o,poses in motions.items():
        local=o.name.startswith('Burst')
        if local and frame>=120 or not local and frame<=72:
            poses.extend(sample(o,local))
scene.frame_set(1)
keep=[]
def add(o,name,matrix):
    o.animation_data_clear()
    o.parent=None
    o.matrix_world=matrix
    o.hide_set(False)
    o.hide_render=False
    for k in list(o.keys()): del o[k]
    if o in motions:
        o['start']=120 if name.startswith('Fx') else 1
        o['poses']=motions[o]
    if o.data.shape_keys:
        o.data.shape_keys.animation_data_clear()
        for key in o.data.shape_keys.key_blocks[1:]: key.value=0
    parts.setdefault(name,[]).append(o)

# Keep the empty sockets as data rather than baking placements into the shell.
anchors={}
for o in objects:
    if o.name.startswith(('PlantSlot_','TurretSlot_')) or o.name=='Soda_Button':
        anchors[o.name]=[round(c,4) for c in basis @ o.matrix_world.translation]

prototype={'Planter • ceramic body':'Bed','Pumpkin • sprout':'Sprout',
           'Pumpkin • young tendril':'Sprout','Pumpkin • red foliage.002':'Fan',
           'PumpkinFruit_3':'Fruit','Pumpkin • curled stem.002':'Fruit',
           'Pumpkin • expression.002':'Face'}
# Compute transforms before detaching parents, including the curled stem.
batch=[]
for o in objects:
    n=o.name
    if o.type!='MESH' or o.get('previewOnly') or o.find_armature(): continue
    m=o.matrix_world.copy()
    if o in motions:
        tag='Fx_'+n.split(' • ')[1] if n.startswith('Burst') else n
        m=Matrix.Identity(4)
    elif n in prototype:
        tag=prototype[n]
        if tag in ('Fruit','Face'): m=scene.objects['PumpkinFruit_3'].matrix_world.inverted() @ m
        else: m=scene.objects['PumpkinStation_'+('3' if tag=='Fan' else '1')].matrix_world.inverted() @ m
    elif n.startswith('Bed •'):
        tag='Broken'
        m=o.matrix_basis.copy()
    elif n.startswith(('Pumpkin','Planter','Plant ','Burst','Fright','Visitor','head_','arm_','leg_','body_')): continue
    elif n.startswith(('Blue glass','Skylight • blue','Soda_Glass')): tag='Glass'
    else: tag='Atrium'
    batch.append((o,tag,m))
for o,name,m in batch: add(o,name,m)
for tag,group in parts.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in group: o.select_set(True)
    o=group[0]
    bpy.context.view_layer.objects.active=o
    if len(group)>1:
        bpy.ops.object.join()
    # Joined shapes are stored relative to an identity node.
    if not o.data.shape_keys and o not in motions:
        if o.data.users>1: o.data=o.data.copy()
        o.data.transform(o.matrix_world)
        o.matrix_world=Matrix.Identity(4)
    o.name=tag
    keep.append(o)
    if tag=='Atrium':
        for name,value in anchors.items(): o[name]=value

for mat in {m for o in keep for m in o.data.materials if m}:
    nodes=mat.node_tree.nodes
    image=next((n.image for n in nodes if n.type=='TEX_IMAGE'),None)
    mat.node_tree.animation_data_clear()
    nodes.clear()
    shader=nodes.new('ShaderNodeBsdfPrincipled')
    link=mat.node_tree.links.new
    link(shader.outputs[0],nodes.new('ShaderNodeOutputMaterial').inputs['Surface'])
    if image:
        tex=nodes.new('ShaderNodeTexImage')
        tex.image=image
        link(tex.outputs[0],shader.inputs['Base Color'])
    elif mat.name.startswith('Burst'):
        colors={'sorbet':(.69,.14,.23,1),'rind':(1,.23,.012,1),'citrus':(1,.76,.045,1),'glint':(1,.91,.35,1)}
        shader.inputs['Base Color'].default_value=colors[mat.name.split(' • ')[-1]]
    else:
        shader.inputs['Base Color'].default_value=(.13,.55,.86,1)
        shader.inputs['Alpha'].default_value=.085
        mat.surface_render_method='BLENDED'
    mat.use_backface_culling=False
bpy.ops.object.select_all(action='DESELECT')
for o in keep: o.select_set(True)
assert len(anchors)==11 and all(k in parts for k in ('Bed','Fruit','Face','Sprout','Fan','Broken'))
bpy.ops.export_scene.gltf(filepath=str(output),export_format='GLB',use_selection=True,
    export_extras=True,export_animations=False,export_morph=True,export_image_format='AUTO')
print(output,output.stat().st_size)
