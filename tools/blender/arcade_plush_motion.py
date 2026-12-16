"""Bake a self-contained rigid-body preview in cabinet coordinates.
Blender -b art/models/Arcade_High.blend -P tools/blender/arcade_plush_motion.py
"""
from pathlib import Path
import tempfile, random, json, math
from mathutils import Vector as V, Euler, Quaternion
import bpy

if not bpy.app.background:raise RuntimeError('Run in background')
S=bpy.context.scene
path=Path(tempfile.gettempdir())/('arcade-bake-'+str(Path(bpy.data.filepath).stat().st_mtime_ns))
path.mkdir(exist_ok=True)
source=list(bpy.data.collections['06 • Plush collection'].objects)
geometry={o['collectible_id']:[v.co.copy() for v in o.data.vertices] for o in source}
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene
S.render.fps=24
S.frame_end=190
bpy.ops.rigidbody.world_add()
world=S.rigidbody_world
world.substeps_per_frame=12
world.solver_iterations=25
world.point_cache.frame_end=190

def rigid(o,passive=False):
    bpy.context.view_layer.objects.active=o
    bpy.ops.rigidbody.object_add()
    rb=o.rigid_body
    rb.type='PASSIVE' if passive else 'ACTIVE'
    rb.collision_shape='BOX' if passive else 'CONVEX_HULL'
    rb.mass=.31
    rb.friction=.66
    rb.use_margin=True
    rb.collision_margin=.002
    rb.restitution=.145
    rb.angular_damping=.43
    rb.linear_damping=.28

def box(x,y,z,w,d,h):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z))
    o=bpy.context.object
    o.dimensions=(w,d,h)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    rigid(o,True)

# Glass case with a raised lip around the left hand prize chute.
box(.37,0,1.237,2.62,1.55,.11)
box(-1.315,.36,1.237,.75,.73,.11)
box(-.935,-.4,1.61,.038,.77,.64)
box(-1.307,-.008,1.61,.74,.038,.64)
for x in [-1.72,1.72]:box(x,0,2.1,.10,1.73,2.7)
for y in [-.83,.702]:box(0,y,2.1,3.48,.074,2.7)

rng=random.Random(140)
kinds=['Panda','Moonbun','Cub','Bear','Alien','Mochi','Star','Bot',
       'Mochi','Bot','Cub','Panda','Moonbun','Alien','Bear','Star']
kinds+=kinds[:8]
bodies=[]
origins=[]
def pose(o,f,loc,q):
    o.location=loc
    o.rotation_quaternion=q
    for prop in ['location','rotation_quaternion']:o.keyframe_insert(data_path=prop,frame=f)

for i,kind in enumerate(kinds):
    scale=.842
    offset=V((0,0,.28 if kind=='Star' else .31))
    origins.append(offset*scale)
    me=bpy.data.meshes.new(kind)
    me.from_pydata([(v-offset)*scale for v in geometry[kind]],[],[])
    o=bpy.data.objects.new(kind,me)
    S.collection.objects.link(o)
    x,y=[(-1.38,.31),(-.83,.31),(-.28,.34),(.25,.33),(.81,.324),(1.36,.33),
         (-.67,-.39),(-.126,-.39),(.411,-.38),(.885,-.27),(1.395,-.32),(.17,.015)][i%12]
    z=1.69+(i//12)*.72+(.68 if i%12==11 else 0)
    o.location=(x+rng.uniform(-.041,.041),y+rng.uniform(-.05,.05),z)
    o.rotation_mode='QUATERNION'
    o.rotation_quaternion=Euler((rng.uniform(-1.35,.15),rng.uniform(-.7,.7),rng.uniform(-.85,.85))).to_quaternion()
    if i==12:
        # Drop the second layer clear of the open prize return.
        o.location=(-.43,.04,3.21)
    if i==23:
        o.location=(.20,-.194,3.456)
        o.rotation_quaternion=Euler((-.25,.25,-.13)).to_quaternion()
    rigid(o)
    bodies.append(o)

def advance(f):
    S.frame_set(f)
    dg=bpy.context.evaluated_depsgraph_get()
    return [o.evaluated_get(dg).matrix_world.copy() for o in bodies]

frames=[advance(f) for f in range(1,63)]
def score(i):
    m=frames[-1][i]
    p=m.translation
    if abs(p.x)>.69 or abs(p.y)>.405:return -20
    return p.z-.25*abs(p.x-.15)-.13*abs(p.y+.19)+.05*(kinds[i]=='Star')
idx=max(range(len(bodies)),key=score)
obj=bodies[idx]
start=frames[-1][idx]
focus=start.translation.copy()
rot=start.to_quaternion()
print('Selected',idx,kinds[idx],focus,'rotation',rot)
assert focus.z>1.58
for f,value in [(1,False),(62,False),(63,True),(113,True),(114,False)]:
    obj.rigid_body.kinematic=value
    obj.keyframe_insert(data_path='rigid_body.kinematic',frame=f)
# Grip is directed. While constrained the toy shakes free of the rest of the pile.
for f,point,q in [(1,frames[0][idx].translation,frames[0][idx].to_quaternion()),(62,focus,rot),(64,focus,rot),(81,(focus.x,focus.y,2.366),Euler((-.20,.15,-.08)).to_quaternion()),
                  (88,(focus.x-.12,focus.y,2.357),Euler((-.083,-.22,.13)).to_quaternion()),
                  (104,(-1.311,-.397,2.36),Euler((-.11,.14,-.095)).to_quaternion()),
                  (111,(-1.311,-.397,2.36),Quaternion()),(113,(-1.311,-.397,2.36),Quaternion())]:
    if q.dot(rot)<0:q.negate()
    pose(obj,f,point,q)
S.frame_set(1)
frames=[advance(f) for f in range(1,150)]
for f in [51,62,63,69,81,104,113,120,128,149]:print(f,frames[f-1][idx].translation)
assert (frames[61][idx].translation-focus).length<.09
for f in range(63,68):
    a=(f-62)/6
    frames[f-1][idx]=frames[61][idx].lerp(frames[67][idx],a*a)
for i,pose_at_end in enumerate(frames[-1]):
    if i!=idx:assert pose_at_end.translation.z>1.28,(i,pose_at_end.translation)
assert frames[120][idx].translation.z<2.1
assert frames[136][idx].translation.z<.4
result=[]
for i,o in enumerate(bodies):
    motion=[]
    last=Quaternion()
    for f,poses in enumerate(frames,1):
        m=poses[i]
        q=m.to_quaternion()
        if q.dot(last)<0:q.negate()
        last=q
        pos=m.translation-q@origins[i]
        motion.append([*pos,*q])
    result.append(dict(kind=kinds[i],motion=motion))
(path/'plush.json').write_text(json.dumps(dict(index=idx,center=list(focus),toys=result)))
