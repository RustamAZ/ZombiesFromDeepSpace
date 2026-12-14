"""Shared animation pass for the high cryo room. Operates on unmodified generator meshes."""
from math import cos, sin, tau, radians
import bpy
import bmesh
import numpy as np
from mathutils import Vector

START, STOP = 49, 143
FPS = 24


def separate(obj, name, moves):
    """Split only at closed component boundaries, preserving bevels and materials."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.verts.index_update()
    pending = set(bm.verts)
    moved = set()
    while pending:
        stack = [pending.pop()]
        island = []
        while stack:
            v = stack.pop()
            island.append(v)
            for e in v.link_edges:
                u = e.other_vert(v)
                if u in pending:
                    pending.remove(u)
                    stack.append(u)
        if moves(island):
            moved.update(v.index for v in island)
    assert 0 < len(moved) < len(bm.verts), obj.name
    dup = obj.copy()
    dup.data = obj.data.copy()
    dup.name = dup.data.name = name
    obj.users_collection[0].objects.link(dup)
    for target, part, keep in [(dup,bm.copy(),True), (obj,bm,False)]:
        part.verts.index_update()
        drop = [v for v in part.verts if (v.index in moved) != keep]
        bmesh.ops.delete(part, geom=drop, context='VERTS')
        part.to_mesh(target.data)
        target.data.update()
        part.free()
    return dup


def vibrate(scene, root):
    # The pump and its glass, snow, lamps and detachable clamps shake together.
    # The pedestal, lower snow, pipe bands and hard plumbing stay registered to the deck.
    col = root.users_collection[0]
    motor = bpy.data.objects.new('Cryo_Motor',None)
    col.objects.link(motor)
    motor.parent = root
    motor.empty_display_size = .22
    centre = Vector((0,0,1.51))
    motor.location = centre
    moving = [
        separate(scene.objects['Compressor • base'], 'Cryo • suspended pump',
                 lambda vs:max(v.co.z for v in vs) > .98),
        scene.objects['Compressor • base • pane'],
        separate(scene.objects['LED • coils and status'], 'Cryo • illuminated drum',
                 lambda vs:abs(vs[0].co.x)<1.50)
    ]
    for obj in list(col.objects):
        if obj.name.startswith('Snow cap'):
            moving.append(separate(obj,'Cryo • upper frost', lambda vs:vs[0].co.z>2))
        elif obj.get('breakaway') or obj.name.startswith(('Controller shell','Cryo • diagnostics')):
            moving.append(obj)
    for obj in moving:
        # Keep the existing breakaway trajectories in generator coordinates.
        obj.parent = motor
        obj.matrix_parent_inverse.translation = -centre
    frequency, amplitude = 6.0, .011
    for frame in range(START-1, STOP+1):
        gain = min(1., (frame-START+1)/6., (STOP-frame)/5.)
        gain = gain*gain*(3-2*gain)
        t = tau*(frame-START)/FPS
        dx = .007*sin(4.5*t+.28)+.0018*sin(8*t)
        dy = .004*cos(6*t+.7)
        dz = amplitude*sin(frequency*t+.45)+.0023*cos(3*t)
        motor.location = centre + Vector((dx,dy,dz))*gain
        motor.rotation_euler = (radians(.15)*gain*sin(6*t),radians(.19)*gain*cos(4.5*t),0)
        motor.keyframe_insert(data_path='location',frame=frame)
        motor.keyframe_insert(data_path='rotation_euler',frame=frame)
    motor.animation_data.action.name = 'Cryo • motor vibration'


def plume_texture():
    """A small reusable feathered mask with lobes and wisps, packed in the blend."""
    size = 128
    y,x = np.mgrid[-1:1:complex(size),-1:1:complex(size)]
    u = x + .08*np.sin(7*y+2*x) + .032*np.sin(16*y-5*x)
    v = y + .09*np.cos(8*x-1.6*y) + .025*np.cos(18*x+6*y)
    density = np.zeros_like(u)
    for a,b,w,h in [(-.42,-.19,.40,.44),(-.19,.18,.44,.55),
                     (.18,.26,.41,.42),(.43,-.11,.41,.48),(.03,-.21,.55,.44)]:
        density += np.exp(-1.65*(((u-a)/w)**2+((v-b)/h)**2))
    edge = np.clip((1-np.maximum(abs(x),abs(y)))*5,0,1)
    alpha = np.clip(density*.74,0,1)*edge**2
    rgba = np.ones((size,size,4),dtype=np.float32)
    rgba[:,:,3] = alpha
    mask = bpy.data.images.new('Cryo • frost wisp',width=size,height=size,alpha=True)
    mask.pixels.foreach_set(rgba.ravel())
    mask.update()
    mask.pack()
    return mask


def vapour_mesh():
    mat = bpy.data.materials.new('Cryo • cold breath')
    mat.use_nodes = True
    mat.diffuse_color = (.56,.86,1.,.34)
    mat.surface_render_method = 'BLENDED'
    mat.use_transparency_overlap = True
    tree = mat.node_tree
    tree.nodes.clear()
    def node(kind,x,y):
        n = tree.nodes.new('ShaderNode'+kind)
        n.location = x,y
        return n
    link = tree.links.new
    mask = node('TexImage',-705,305)
    mask.image = plume_texture()
    obj = node('ObjectInfo',-625,-10)
    factor = node('Math',-285,290)
    factor.operation = 'MULTIPLY'
    link(mask.outputs['Alpha'],factor.inputs[0])
    link(obj.outputs['Alpha'],factor.inputs[1])
    transparent = node('BsdfTransparent',-241,110)
    cold = node('Emission',-241,-30)
    cold.inputs['Color'].default_value = (.58,.878,1,1)
    cold.inputs['Strength'].default_value = 2.45
    mix = node('MixShader',0,200)
    link(factor.outputs[0],mix.inputs[0])
    link(transparent.outputs[0],mix.inputs[1])
    link(cold.outputs[0],mix.inputs[2])
    link(mix.outputs[0],node('OutputMaterial',213,200).inputs['Surface'])
    # Two crossed quads keep the effect visible from the side and through the window.
    mesh = bpy.data.meshes.new('Cryo • crossed mist')
    uv = [(0,0),(1,0),(1,1),(0,1)]
    points = []
    for a in (0,tau/4):
        for u,v in uv:
            points.append(((u-.5)*cos(a),(u-.5)*sin(a),v-.5))
    mesh.from_pydata(points,[],[(0,1,2,3),(4,5,6,7)])
    layer = mesh.uv_layers.new()
    for loop in mesh.loops:
        layer.data[loop.index].uv = uv[loop.vertex_index%4]
    mesh.materials.append(mat)
    mesh.update()
    return mesh

def emit(scene, root):
    col = bpy.data.collections['07 • Cold vapour']
    mesh = vapour_mesh()
    # Four outlets just outside the two pipe feet. Pulses overlap every 16 frames.
    for i,(sx,sy) in enumerate([(-1,-1),(1,-1),(1,1),(-1,1)]):
        for j in range(2):
            o = bpy.data.objects.new(f'Cryo_Mist_{i+1}_{j+1}',mesh)
            col.objects.link(o)
            o.parent = root
            o.display_type = 'WIRE'
            o.visible_shadow = False
            o.visible_diffuse = False
            o.visible_glossy = False
            o['outlet'] = i+1
            o['phase'] = 5*i+16*j
            for frame in range(START-1,STOP+10):
                age = (frame-START+o['phase'])%32
                t = age/32
                # No interpolated streak across the reset, even when scrubbing subframes.
                fade = sin(tau*.5*min(age/31,1))**2
                envelope = min(1.,(frame-START+1)/9.,(STOP+9-frame)/13.)
                o.color = (.65,.86,1.,.46*fade*envelope)
                drift = .11*sin(5*t+i+j)
                o.location = (sx*(1.72+.65*t+drift),sy*(.21+.76*t+.12*j),
                              .39-.19*t+.093*sin(tau*.5*t)+.06*j)
                o.rotation_euler = (0,.12*sin(5*t+i),sx*sy*(.28+.53*t+.35*j))
                radius = .84+1.07*t
                o.scale = (radius,radius,.36+.64*t)
                for prop in ['color','location','rotation_euler','scale']:
                    o.keyframe_insert(data_path=prop,frame=frame)
            for frame,hidden in [(1,True),(START,False),(STOP+9,True)]:
                o.hide_render = o.hide_viewport = hidden
                for prop in ['hide_render','hide_viewport']:
                    o.keyframe_insert(data_path=prop,frame=frame)
            o.animation_data.action.name = o.name+' • exhaust'
    # Unlink only the superseded volume proxies in the original high scene.
    for old in list(col.objects):
        if old.parent==root and old.name.startswith('Rime • drifting cloud'):
            col.objects.unlink(old)


def validate(scene):
    frame=scene.frame_current
    motor=scene.objects['Cryo_Motor']
    puffs=[o for o in scene.objects if o.name.startswith('Cryo_Mist_')]
    assert len(puffs)==8 and len({o.data for o in puffs})==1
    assert bpy.data.images['Cryo • frost wisp'].packed_file
    base=scene.objects['Compressor • base']
    line=scene.objects['Cold return']
    scene.frame_set(1)
    fixed=[o.matrix_world.copy() for o in (base,line)]
    rest=motor.matrix_world.copy()
    shifts=[]
    for f in [1,48,49,56,57,58,66,100,121,143,152,168,200]:
        scene.frame_set(f)
        assert [o.matrix_world for o in (base,line)]==fixed
        assert all(o.hide_render==(f<START or f>=STOP+9) for o in puffs)
        if f<=48 or f>=STOP:
            assert motor.matrix_world==rest
        else:
            shifts.append((motor.location-rest.translation).length)
        if 62<f<125:assert sum(o.color[3] for o in puffs)>1
    assert .009<max(shifts)<.02
    scene.frame_set(frame)
    print('Cryo motion verified. Max sampled delta in mm:',round(max(shifts)*1000,1))

def install(scene):
    root = scene.objects['CryoGenerator']
    if 'Cryo_Motor' in scene.objects:
        raise ValueError('Cryo motor is already installed')
    original = scene.frame_current
    scene.frame_set(1)
    vibrate(scene,root)
    emit(scene,root)
    validate(scene)
    scene.frame_set(original)
