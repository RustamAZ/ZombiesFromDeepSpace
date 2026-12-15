"""Blender -b art/models/Arcade_Mobile.blend -P tools/blender/export_arcade.py"""
from pathlib import Path
import bpy

scene=bpy.context.scene
assert bpy.app.background and scene.name=='Arcade • Mobile'
scene.frame_set(1)
target=Path(__file__).resolve().parents[2]/'public/assets/models/arcade.glb'
keep=[]
toys=set()
for obj in list(scene.objects):
    if obj.type not in ('MESH','EMPTY') or obj.get('previewOnly'):continue
    if not any(c.name[:2] in ('01','02','04','05','06','07','08','09','11') for c in obj.users_collection):continue
    if obj.name.startswith('Radar_Echo'):continue
    obj.animation_data_clear()
    if obj.name.startswith('Prize_') and 'collectible_id' in obj:
        kind=obj['collectible_id']
        if kind in toys:continue
        toys.add(kind)
        obj.name='Plush_'+kind
        obj.location=(0,0,0)
        obj.rotation_mode='XYZ'
        obj.rotation_euler=(0,0,0)
        obj.scale=(1,1,1)
    keep.append(obj)
assert len(toys)==8 and sum(o.name.startswith('TrophySlot_') for o in keep)==12
for mat in {m for obj in keep if obj.type=='MESH' for m in obj.data.materials}:
    tree=mat.node_tree
    image=next((n.image for n in tree.nodes if n.type=='TEX_IMAGE'),None)
    tree.nodes.clear()
    sh=tree.nodes.new('ShaderNodeBsdfPrincipled')
    tree.links.new(sh.outputs[0],tree.nodes.new('ShaderNodeOutputMaterial').inputs[0])
    if image:
        tex=tree.nodes.new('ShaderNodeTexImage')
        tex.image=image
        tree.links.new(tex.outputs[0],sh.inputs['Base Color'])
    else:
        assert mat.name.startswith('Glass'),mat.name
        sh.inputs['Base Color'].default_value=(.39,.66,1,1)
        sh.inputs['Alpha'].default_value=.063
        mat.surface_render_method='BLENDED'
    mat.use_backface_culling=False
bpy.ops.object.select_all(action='DESELECT')
for o in keep:
    o.hide_set(False)
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',use_selection=True,
    export_animations=False,export_image_format='AUTO')
print('Arcade',sorted(toys),target.stat().st_size)
