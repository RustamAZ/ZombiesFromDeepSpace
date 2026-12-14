"""Blender -b art/models/Cryo_Storage_Mobile.blend -P tools/blender/export_cryo_storage.py"""
from math import pi
from pathlib import Path
import bpy
import numpy as np
from mathutils import Matrix

scene=bpy.context.scene
assert bpy.app.background and scene.name=='Cryo Storage • Mobile'
output=Path(__file__).resolve().parents[2]/'public/assets/models'
basis=Matrix.Rotation(-pi/2,4,'X')
scene.frame_set(1)
objects=list(scene.objects)
motor=scene.objects['Cryo_Motor']


def inspection_skin():
    # Match the 18 x 12 voxel grid, 45 texels per cell in the high projection.
    source=bpy.data.images['CryoOverhead.png']
    buf=np.empty((2048,2048,4),'f')
    source.pixels.foreach_get(buf.ravel())
    rgba=np.ones((576,864,4),'f')
    rgba[:540,:810]=buf[1370:1910,10:820]
    # One solid column at the centre seam, two at the outside of each leaf.
    rgba[225:315,90:360,3]=0
    rgba[225:315,450:720,3]=0
    for i,c in enumerate(((.46,.12,.04),(.58,.14,.05),(.68,.18,.06))):
        rgba[544:,810+18*i:828+18*i,:3]=c
    im=bpy.data.images.new('Inspection',864,576,alpha=True)
    im.pixels.foreach_set(rgba.ravel())
    im.filepath_raw=str(output/'cryo-inspection.png')
    im.file_format='PNG'
    im.save()


def pose(m):
    p,q,s=(basis@m@basis.transposed()).decompose()
    return [round(v,5) for v in (*p,q.x,q.y,q.z,q.w,*s)]


inspection_skin()
anchors={o.name:list(basis@o.matrix_world.translation) for o in objects
         if o.name.startswith('TurretSlot_') or o.name=='FrostCola_Button'}
groups={}
tracks={}
for o in objects:
    if o.type!='MESH' or o.get('previewOnly'):continue
    name=o.name
    # Game +Z faces the opposite way to Blender +Y. Preserve readable sign lettering.
    if name=='Cola • enamel':
        uv=o.data.uv_layers.active.data
        for poly in o.data.polygons:
            if all(uv[i].uv.x*2048<640 and 700<uv[i].uv.y*2048<1002 for i in poly.loop_indices):
                for i in poly.loop_indices:
                    uv[i].uv.x=640/2048-uv[i].uv.x
    if name.startswith('Cryo_Mist_'):
        tag=name
        tracks[o]=(49,151)
    elif name in ('FrostCola_Button','FrostCola_Dispensed'):
        tag=name
        tracks[o]=(1,58)
    elif o.get('breakaway'):
        tag='Lock'+str(len([g for g in groups if g.startswith('Lock')]))
        tracks[o]=(143,192)
    elif name.startswith('Cryo • diagnostics'):tag='Diagnostics'
    elif name=='Cryo • reflected light':tag='Spill'
    elif o.parent==motor:tag='Pump'
    elif o.parent and o.parent.name=='CryoGenerator':tag='Pedestal'
    elif o.data.materials[0].name=='Low iron • sky':tag='Glass'
    else:tag='Hull'
    groups.setdefault(tag,[]).append(o)

motion={o:[] for o in tracks}
alpha={o:[] for o in tracks if o.name.startswith('Cryo_Mist_')}
pump=[]
for frame in range(1,193):
    scene.frame_set(frame)
    if 49<=frame<=143:
        pump.extend(pose(motor.matrix_world@Matrix.Translation((0,0,-1.51))))
    for o,(start,end) in tracks.items():
        if start<=frame<=end:
            motion[o].extend(pose(o.matrix_world))
            if o in alpha:alpha[o].append(round(o.color[3],4))

scene.frame_set(1)
transforms={o:o.matrix_world.copy() for group in groups.values() for o in group}
keep=[]
for tag,group in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in group:
        o.animation_data_clear()
        o.parent=None
        o.hide_viewport=o.hide_render=False
        o.hide_set(False)
        o.matrix_world=Matrix.Identity(4) if o in tracks else transforms[o]
        for k in list(o.keys()):del o[k]
        o.select_set(True)
    o=group[0]
    bpy.context.view_layer.objects.active=o
    bpy.context.view_layer.update()
    if len(group)>1:bpy.ops.object.join()
    if o not in tracks:
        if o.data.users>1:o.data=o.data.copy()
        o.data.transform(o.matrix_world)
        o.matrix_world=Matrix.Identity(4)
    else:
        o['start']=tracks[o][0]
        o['poses']=motion[o]
        if o in alpha:o['opacity']=alpha[o]
    if tag=='Pump':
        o['start']=49
        o['poses']=pump
    if tag=='Hull':
        for name,value in anchors.items():o[name]=value
    o.name=tag
    keep.append(o)

for m in {m for o in keep for m in o.data.materials}:
    tree=m.node_tree
    image=next((n.image for n in tree.nodes if n.type=='TEX_IMAGE'),None)
    tree.animation_data_clear()
    tree.nodes.clear()
    sh=tree.nodes.new('ShaderNodeBsdfPrincipled')
    tree.links.new(sh.outputs[0],tree.nodes.new('ShaderNodeOutputMaterial').inputs[0])
    if image:
        tex=tree.nodes.new('ShaderNodeTexImage')
        tex.image=image
        tree.links.new(tex.outputs[0],sh.inputs['Base Color'])
        if m.name=='Cryo • cold breath':
            tree.links.new(tex.outputs['Alpha'],sh.inputs['Alpha'])
            m.surface_render_method='BLENDED'
    elif m.name=='Low iron • sky':
        sh.inputs['Base Color'].default_value=(.105,.52,1,1)
        sh.inputs['Alpha'].default_value=.103
        m.surface_render_method='BLENDED'
    else:sh.inputs['Base Color'].default_value=(.06,.86,1,1)
    m.use_backface_culling=False

bpy.ops.object.select_all(action='DESELECT')
for o in keep:o.select_set(True)
assert len(anchors)==5 and len(alpha)==8 and len(tracks)==14
bpy.ops.export_scene.gltf(filepath=str(output/'cryo-storage.glb'),export_format='GLB',use_selection=True,
    export_extras=True,export_animations=False,export_image_format='AUTO')
print('Cryo',anchors,groups.keys())
