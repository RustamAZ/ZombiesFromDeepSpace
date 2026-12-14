"""Blender -b --factory-startup -P tools/blender/preview_canteen_burger.py -- clip"""
import sys
import math
from pathlib import Path
import bpy
from mathutils import Vector

if not bpy.app.background:
    raise RuntimeError('Run in a new background process')
root = Path(__file__).resolve().parents[2]
art = root / 'art/models'
previews = root / 'docs/previews'
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.name = 'Canteen • Burger drop'
sc.render.engine = 'CYCLES'
sc.view_settings.view_transform = 'Standard'
sc.render.resolution_x = sc.render.resolution_y = 1080
sc.render.resolution_percentage = 100
sc.render.fps = 30
sc.cycles.samples = 8
sc.cycles.preview_samples = 2
sc.cycles.use_denoising = False
sc.cycles.max_bounces = 0
sc.render.image_settings.color_mode = 'RGB'
sc.sync_mode = 'FRAME_DROP'

def collection(title):
    c = bpy.data.collections.new(title)
    sc.collection.children.link(c)
    return c

burger = collection('01 • Burger')
studio = collection('02 • Preview only')
with bpy.data.libraries.load(str(art / 'Canteen_Mobile.blend')) as (src, dst):
    dst.objects = [n for n in src.objects if n.startswith('Burger_')]
for obj in dst.objects:
    burger.objects.link(obj)
grip = sc.objects['Burger_Grip']
grip.location = (0,0,0)
parts = sorted(grip.children, key=lambda o:o['stack_order'])
assert len(parts) == 7 and len({o.data for o in parts}) == 7
rest = [o.location.z for o in parts]
names = ['Основа','Котлета','Сыр','Помидор','Салат','Соус','Булочка']
# Each slice has an independent drop, contact and settling interval.
hits = [21,50,78,107,136,165,197]
sc.frame_start, sc.frame_end = 1, hits[-1]+52
for i, obj in enumerate(parts):
    sc.timeline_markers.new(str(i+1)+' · '+names[i], frame=hits[i]-20)
    obj['contact_frame'] = hits[i]
    obj['rest_z_m'] = rest[i]

def key(obj,frame):
    for prop in ['location','scale','rotation_euler']:
        obj.keyframe_insert(data_path=prop,frame=frame,group='Drop')

def interpolate(obj):
    for layer in obj.animation_data.action.layers:
        for track in layer.strips:
            for bag in track.channelbags:
                for curve in bag.fcurves:
                    for p in curve.keyframe_points:
                        p.interpolation='LINEAR'

# Timings in frames relative to first contact. The stack compresses downwards
# from the layer hit, with a much smaller impulse reaching the lower bun.
punch = [0,-.076,-.125,-.072,-.018,.022,.038,.023,.004,-.013,-.009,-.003,0]
bounces = [.054,.045,.02,.039,.037,.008,.075]
angles = [-.21,.23,-.27,.20,-.26,.14,.24]
softness = [1,.78,.85,.7,1.25,1.35,1.12]
for frame in range(1,sc.frame_end+1):
    base = 0.0
    for i, obj in enumerate(parts):
        f = frame-hits[i]
        # Keep future pieces out of the camera and collapse them only out of view.
        if f < -20:
            if frame in (1,hits[i]-21):
                obj.location=(0,0,2.4)
                obj.scale=(0,0,0)
                key(obj,frame)
            continue
        if f < 0:
            t = 1+f/20
            u = 1-t
            altitude = (1.51-rest[i])*(1-t*t)
            a = angles[i]
            obj.location = (a*.43*u, .055*math.sin(5*i+1)*u, rest[i]+altitude)
            obj.rotation_euler = (a*.91*u, a*1.35*u, a*2.35*u)
            obj.scale=(1,1,1)
            key(obj,frame)
            continue
        squash = 0
        for j in range(i,len(parts)):
            n = frame-hits[j]
            if 0<=n<len(punch):
                squash += punch[n]*softness[i]*(.58**(j-i))
        # Two short parabolic rebounds. Condiment settles without jumping.
        bounce = tilt = 0
        if 2<f<9:
            t=(f-2)/7
            bounce=bounces[i]*4*t*(1-t)
            tilt=-angles[i]*bounce*2.9
        elif 9<f<13:
            t=(f-9)/4
            bounce=bounces[i]*.16*4*t*(1-t)
            tilt=angles[i]*bounce*2
        obj.location = (0,0,base+bounce)
        obj.rotation_euler = (tilt,-tilt*.62,tilt*.7)
        # Fold the leaf under the sauce without pushing the next layer upwards.
        fold = min(1,max(0,(frame-hits[5]+2)/2)) if i==4 else 0
        obj.scale = (1-.42*squash,1-.42*squash,(1+squash)*(1-.215*fold))
        base += obj['stack_height_m']*(1+squash)
        if any(0<=frame-hit<=14 for hit in hits[i:]) or (i==4 and -2<=frame-hits[5]<0):
            key(obj,frame)
for obj in parts:
    obj.animation_data.action.name = 'Drop • '+obj['ingredient']
    interpolate(obj)

def rgb(h):
    return tuple((v/255)**2.2 for v in bytes.fromhex(h))+(1,)

def surface(name,colors):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes,links = mat.node_tree.nodes,mat.node_tree.links
    nodes.clear()
    out = nodes.new('ShaderNodeOutputMaterial')
    em = nodes.new('ShaderNodeEmission')
    em.location.x=-210
    links.new(em.outputs[0],out.inputs[0])
    if isinstance(colors,str):
        em.inputs[0].default_value=rgb(colors)
        return mat
    uv = nodes.new('ShaderNodeTexCoord')
    uv.location.x=-1080
    dist=nodes.new('ShaderNodeVectorMath')
    dist.operation='LENGTH'
    dist.location.x=-820
    links.new(uv.outputs['Object'],dist.inputs[0])
    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.location.x=-570
    cr = ramp.color_ramp
    cr.interpolation='EASE'
    cr.elements.remove(cr.elements[1])
    for n,(pos,col) in enumerate(colors):
        e=cr.elements.new(pos) if n else cr.elements[0]
        e.position=pos
        e.color=rgb(col)
    links.new(dist.outputs['Value'],ramp.inputs[0])
    links.new(ramp.outputs[0],em.inputs[0])
    return mat

def mesh(name,verts,faces,materials,indices):
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    for m in materials:data.materials.append(m)
    for poly,idx in zip(data.polygons,indices):poly.material_index=idx
    obj=bpy.data.objects.new(name,data)
    studio.objects.link(obj)
    return obj

floor=surface('Midnight • contact',[(0,'071325'),(.46,'081427'),(.57,'163552'),(.78,'264f69'),(1,'17324e')])
mesh('Studio', [(-40,-40,-.095),(40,-40,-.095),(40,40,-.095),(-40,40,-.095)],[(0,1,2,3)],[floor],[0])
# Low porcelain serving dish with a fine turquoise line around the lip.
ceramic=surface('Porcelain',[(0,'a36146'),(.265,'cd8462'),(.355,'ffe2bc'),(.48,'fff4de')])
profile=[(.396,-.094),(.422,-.086),(.495,-.03),(.51,.012),(.51,.025),(.505,.032),(.493,.036),(.478,.036),(.469,.036),(.454,.031),(.415,.012),(.367,0)]
mats=[surface('Base','985751'),surface('Glaze','df966e'),surface('Rim','ffc89a'),
      surface('Edge','fff4db'),surface('Stripe','1ba7ae'),ceramic]
verts,faces,indices=[],[],[]
n=64
for j,(r,h) in enumerate(profile):
    for k in range(n):
        angle=math.tau*k/n
        verts.append((r*math.cos(angle),r*math.sin(angle),h))
        if j:
            u=j*n+k
            v=j*n+(k+1)%n
            faces.append((u-n,v-n,v,u))
            indices.append([0,0,1,2,2,3,3,3,4,3,5,5][j])
faces.append(tuple(range(len(verts)-n,len(verts))))
indices.append(5)
plate=mesh('Serving dish',verts,faces,mats,indices)
# The plate shadow appears as the first bun approaches.
ramp=next(node for node in ceramic.node_tree.nodes if node.type=='VALTORGB')
for element in list(ramp.color_ramp.elements)[:2]:
    color=tuple(element.color)
    for fr,c in [(1,rgb('ffe2bc')),(11,rgb('ffe2bc')),(16,color)]:
        element.color=c
        element.keyframe_insert(data_path='color',frame=fr)

cam = bpy.data.objects.new('Burger • close-up',bpy.data.cameras.new('Studio'))
studio.objects.link(cam)
sc.camera=cam
cam.data.type='ORTHO'
for frame,focus,size,elevation in [(1,.448,1.39,22),(155,.468,1.41,19),(191,.489,1.44,18),(228,.352,1.205,17)]:
    ang=math.radians(elevation)
    target=Vector((0,0,focus))
    cam.location=target+Vector((-1.4,-3.3,3.586*math.tan(ang)))
    cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.ortho_scale=size
    cam.data.keyframe_insert(data_path='ortho_scale',frame=frame)
    for prop in ['location','rotation_euler']:cam.keyframe_insert(data_path=prop,frame=frame)
sc.timeline_markers.new('Готово',frame=206)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type!='VIEW_3D':continue
        sp=area.spaces.active
        sp.camera=cam
        sp.region_3d.view_perspective='CAMERA'
        sp.region_3d.view_camera_zoom=8
        sp.overlay.show_overlays=False
        sp.shading.type='MATERIAL'
        sp.shading.use_scene_world=True
        sp.shading.use_scene_lights=True

for i,hit in enumerate(hits):
    sc.frame_set(hit)
    assert abs(parts[i].location.z-rest[i])<1e-5
    sc.frame_set(hit+14)
    for j in range(i+1):
        assert abs(parts[j].location.z-rest[j])<1e-5
        expected = .785 if j==4 and i>=5 else 1
        assert abs(parts[j].scale.z-expected)<1e-5
    for part in parts[i+1:]:assert part.scale.z==0 or part.location.z>1.25
sc.frame_set(226)
assert all(o.data.materials[0].name=='CanteenBurger' for o in parts)
assert bpy.data.images['CanteenBurger.png'].packed_file
bpy.context.preferences.filepaths.save_version=0
sc.render.filepath='//../../docs/previews/canteen-burger-drop.mp4'
sc.render.image_settings.media_type='VIDEO'
sc.render.image_settings.file_format='FFMPEG'
sc.render.ffmpeg.format='MPEG4'
sc.render.ffmpeg.codec='H264'
sc.render.ffmpeg.constant_rate_factor='HIGH'
bpy.ops.wm.save_as_mainfile(filepath=str(art/'Canteen_Burger_Drop.blend'),compress=True)

def gpu():
    prefs=bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type='OPTIX'
        prefs.get_devices()
        if any(d.type=='OPTIX' for d in prefs.devices):
            for d in prefs.devices:d.use=d.type=='OPTIX'
            sc.cycles.device='GPU'
    except TypeError:pass

gpu()
sc.render.use_persistent_data=True
if 'clip' in sys.argv:
    sc.frame_set(1)
    sc.render.filepath=str(previews/'canteen-burger-drop.mp4')
    bpy.ops.render.render(animation=True)
if 'check' in sys.argv:
    import tempfile
    sc.render.image_settings.media_type='IMAGE'
    sc.render.image_settings.file_format='PNG'
    sc.render.resolution_percentage=54
    for frame in (1,12,69,125,178,192,228):
        sc.frame_set(frame)
        sc.render.filepath=str(Path(tempfile.gettempdir())/f'burger-shot-{frame}.png')
        bpy.ops.render.render(write_still=True)
