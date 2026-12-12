"""blender -b art/models/Ammo_Storage_Mobile.blend -P tools/blender/export_ammo_storage.py"""
from pathlib import Path
from math import pi
import bpy
from mathutils import Matrix

scene = bpy.context.scene
output = Path(__file__).resolve().parents[2] / 'public/assets/models/ammo-storage.glb'
basis = Matrix.Rotation(-pi/2, 4, 'X')
scene.frame_set(1)
objects = [o for o in scene.objects if o.type == 'MESH' and o.active_material]
samples = {}
for o in objects:
    if o.name.startswith('Scrap_'):
        start = {80:24, 60:52, 40:80, 20:108, 0:136}[int(o['release_hp_percent'])]
        samples[o] = range(start-1, min(start+58,194))
    elif o.name in ('Soda_Button','Soda_Dispensed'):
        samples[o] = range(1,73)
    elif o.name.startswith('Feeder_Track_'):
        if o.name.endswith('_00'):
            samples[o] = range(49,145)
    elif o.name.startswith('Feeder_') and o.name != 'Feeder_Housing':
        samples[o] = range(1,174)

# Store just two track cycles. All slats and carriers share the same path with a phase offset.
poses = {o: [] for o in samples}
for frame in range(1,194):
    scene.frame_set(frame)
    for o, frames in samples.items():
        if frame not in frames:
            continue
        transform = o.matrix_basis if o.name.startswith('Scrap_') else o.matrix_world
        p,q,s = (basis @ transform @ basis.transposed()).decompose()
        poses[o].extend(round(v,5) for v in (*p,q.x,q.y,q.z,q.w,*s))

scene.frame_set(1)
bpy.ops.object.select_all(action='DESELECT')
for o in objects:
    m = o.matrix_world.copy()
    o.animation_data_clear()
    o.parent = None
    o.matrix_world = Matrix.Identity(4) if o in samples else m
    for key in list(o.keys()):
        del o[key]
    if o in samples:
        o['poses'] = poses[o]
        o['start'] = samples[o].start
    o.hide_set(False)
    o.select_set(True)

for mat in {o.active_material for o in objects}:
    nodes = mat.node_tree.nodes
    image = next((n.image for n in nodes if n.type=='TEX_IMAGE'),None)
    nodes.clear()
    shader = nodes.new('ShaderNodeBsdfPrincipled')
    out = nodes.new('ShaderNodeOutputMaterial')
    link = mat.node_tree.links.new
    link(shader.outputs[0],out.inputs['Surface'])
    if image:
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = image
        link(tex.outputs[0],shader.inputs['Base Color'])
    else:
        shader.inputs['Base Color'].default_value = (.12,.68,.9,1)
        shader.inputs['Alpha'].default_value = .18
        mat.surface_render_method = 'BLENDED'
    mat.use_backface_culling = False
bpy.ops.export_scene.gltf(filepath=str(output),export_format='GLB',use_selection=True,
    export_extras=True,export_animations=False,export_image_format='JPEG',export_jpeg_quality=94)
print(output,output.stat().st_size)
