"""Export the current Automatic Turret scene with every multi-object Action.

Run in Blender after create_automatic_turret_mk1.py. Temporary NLA tracks are
removed again so the editable scene keeps its normal animation preview state.
"""
from pathlib import Path
import json
import struct
import bpy


locations = [globals().get('__file__'), bpy.data.filepath]
project_root = next((parent for location in locations if location
                     for parent in Path(location).resolve().parents
                     if (parent / 'tools' / 'blender').is_dir()
                     and (parent / 'public' / 'assets' / 'models').is_dir()), None)
if project_root is None:
    raise RuntimeError('Open the project turret .blend or run the exporter from tools/blender')
assets = project_root / 'public' / 'assets' / 'models'
source = project_root / 'art' / 'models' / 'Automatic_Turret_Mk1.blend'
clips={
    'Turret_Idle':['Turret_Head_Idle_Pivot'],
    'Turret_Antenna_Blink':['Antenna_Beacon'],
    'Turret_Attack':['Turret_Head_Attack_Pivot','Barrel_Pivot'],
    'Turret_Boost':['Turret_Head_Boost_Pivot','Turret_Mount_Boost_Pivot','Turret_Base_Boost_Pivot'],
    'Turret_Death':['Turret_Head_Death_Pivot'],
    'Turret_Respawn':['Turret_Base_Respawn_Pivot','Turret_Mount_Respawn_Pivot','Turret_Head_Respawn_Pivot'],
}
root=bpy.data.objects['Turret_Root']
barrel=bpy.data.objects['Barrel_Pivot']
barrel_rest=tuple(barrel['rest_local_position'])
scene=bpy.context.scene
if bpy.context.screen and bpy.context.screen.is_animation_playing:
    bpy.ops.screen.animation_cancel(restore_frame=False)
scene.frame_set(1)
assigned=[]
tracks=[]
for names in clips.values():
    for name in names:
        obj=bpy.data.objects[name]
        obj.animation_data_create()
        assigned.append((obj,obj.animation_data.action,obj.animation_data.action_slot))
        obj.animation_data.action=None
try:
    for clip,names in clips.items():
        action=bpy.data.actions[clip]
        for name in names:
            obj=bpy.data.objects[name]
            track=obj.animation_data.nla_tracks.new()
            track.name=clip
            strip=track.strips.new(clip,1,action)
            strip.action_slot=next(slot for slot in action.slots
                if slot.target_id_type=='OBJECT' and slot.identifier=='OB'+name)
            # Outside the strip the object must keep its assembled rest pose.
            # In particular Respawn starts with three parts raised above the base.
            strip.extrapolation='NOTHING'
            tracks.append((obj,track))
    # glTF writes the current scene pose as the nodes' default transforms.
    # Frame 1 is the first Respawn key, so export from a frame before all strips.
    scene.frame_set(0)
    # Barrel_Pivot has a non-zero rest offset. Removing its Action above leaves
    # it at the previous evaluated pose, which can be the retracted position.
    barrel.location=barrel_rest
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='DESELECT')
    for obj in [root]+list(root.children_recursive):obj.select_set(True)
    bpy.context.view_layer.objects.active=root
    bpy.ops.export_scene.gltf(
        filepath=str(assets / 'Automatic_Turret_Mk1.glb'),
        export_format='GLB',use_selection=True,export_animations=True,
        export_animation_mode='NLA_TRACKS',export_nla_strips=True,
        export_extras=True,export_cameras=False,export_lights=False)
    # Blender's NLA exporter omits the default transform of an animated Empty
    # even when its rest location is set in the scene. The Attack keys contain
    # the correct barrel offset, but Idle has no barrel keys, so the GLB node
    # needs the same offset as its default transform.
    glb_path=assets / 'Automatic_Turret_Mk1.glb'
    glb=glb_path.read_bytes()
    json_length,chunk_type=struct.unpack_from('<I4s',glb,12)
    if chunk_type!=b'JSON':raise RuntimeError('Unexpected GLB JSON chunk')
    document=json.loads(glb[20:20+json_length])
    barrel_node=next(node for node in document['nodes'] if node['name']=='Barrel_Pivot')
    barrel_node['translation']=[barrel_rest[0],barrel_rest[2],-barrel_rest[1]]
    payload=json.dumps(document,separators=(',',':'),ensure_ascii=False).encode('utf-8')
    payload+=b' '*((-len(payload))%4)
    tail=glb[20+json_length:]
    glb_path.write_bytes(struct.pack('<4sII',b'glTF',2,20+len(payload)+len(tail))
        +struct.pack('<I4s',len(payload),b'JSON')+payload+tail)
finally:
    for obj,track in tracks:obj.animation_data.nla_tracks.remove(track)
    for obj,action,slot in assigned:
        obj.animation_data.action=action
        if action and slot:obj.animation_data.action_slot=slot
    scene.frame_set(1)
    if barrel.animation_data.action is None:barrel.location=barrel_rest

bpy.ops.wm.save_as_mainfile(filepath=str(source))
print('Exported',assets / 'Automatic_Turret_Mk1.glb')
