"""Blender -b art/models/Canteen_Mobile.blend --python-exit-code 1 -P tools/blender/export_canteen.py"""
import bpy
from math import pi
from mathutils import Matrix
from pathlib import Path

scene=bpy.context.scene
assert bpy.app.background and scene.name=='Canteen • Mobile'
scene.frame_set(1)
target=Path(__file__).resolve().parents[2]/'public/assets/models/canteen.glb'
basis=Matrix.Rotation(-pi/2,4,'X')
anchors={}
groups={}
for obj in scene.objects:
    if obj.name.startswith(('Pick_','TurretSlot_','Island_')) or obj.name in ('CherryCola_Button','Kiosk_Use'):
        key='Pick_'+obj['ingredient'] if 'ingredient' in obj else obj.name
        anchors[key]=[round(v,5) for v in basis@obj.matrix_world.translation]
    if obj.type!='MESH' or obj.get('previewOnly'):continue
    tag='Hull'
    if obj.name.startswith('Canteen_Window_'):tag='Windows'
    if obj.name in ('CherryCola_Button','CherryCola_Glass') or obj.name.startswith(('Burger_','Kiosk_')):
        tag=obj.name
    if obj.name.startswith('Fresh • '):tag='Tray_'+obj.parent['ingredient']
    groups.setdefault(tag,[]).append(obj)

# Keep the world sample fully assembled on its plate. All seven hand meshes are local templates.
world={o:o.matrix_world.copy() for group in groups.values() for o in group}
keep=[]
for tag,group in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in group:
        o.animation_data_clear()
        o.parent=None
        o.matrix_world=world[o]
        o.hide_set(False)
        o.select_set(True)
    obj=group[0]
    bpy.context.view_layer.objects.active=obj
    bpy.context.view_layer.update()
    if len(group)>1:bpy.ops.object.join()
    if tag.startswith('Burger_'):
        obj['stackHeight']=obj['stack_height_m']
    elif tag=='Hull':
        for name,position in anchors.items():obj[name]=position
        if obj.data.users>1:obj.data=obj.data.copy()
        obj.data.transform(obj.matrix_world)
        obj.matrix_world=Matrix.Identity(4)
    obj.name=tag
    keep.append(obj)

for m in {mat for o in keep for mat in o.data.materials}:
    tree=m.node_tree
    image=next((n.image for n in tree.nodes if n.type=='TEX_IMAGE'),None)
    tree.nodes.clear()
    sh=tree.nodes.new('ShaderNodeBsdfPrincipled')
    tree.links.new(sh.outputs[0],tree.nodes.new('ShaderNodeOutputMaterial').inputs[0])
    if image:
        tex=tree.nodes.new('ShaderNodeTexImage')
        tex.image=image
        tree.links.new(tex.outputs[0],sh.inputs['Base Color'])
    else:
        sh.inputs['Base Color'].default_value=(.105,.52,1,1)
        sh.inputs['Alpha'].default_value=.06 if m.name.startswith('Glass') else .103
        m.surface_render_method='BLENDED'
    m.use_backface_culling=False

assert len(anchors)==15+int('Kiosk_Use' in anchors) and sum(tag.startswith('Burger_') for tag in groups)==7
bpy.ops.object.select_all(action='DESELECT')
for o in keep:o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',use_selection=True,
    export_extras=True,export_animations=False,export_image_format='AUTO')
print('Canteen',anchors,target.stat().st_size)
