"""Blender -b --factory-startup --python-exit-code 1 -P tools/blender/bake_arcade.py -- --reuse --preview
--capture prepares the baked views only. --clips renders the two independent review cuts.
"""
import bpy
import numpy as np
import sys, tempfile, math, json
from pathlib import Path
from math import tau, sin, cos
from mathutils import Vector as V, Matrix

if not bpy.app.background:
    raise RuntimeError('Build a copy in background Blender')
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(Path(__file__).resolve().parent))
from arcade_preview import BURSTS, build_effects, build_catcher, energy_visibility
ART=ROOT/'art/models'
SRC=ART/'Arcade_High.blend'
OUT=ART/'Arcade_Mobile.blend'
TEX=ART/'Arcade_Textures'
PRE=ROOT/'docs/previews'
TMP=Path(tempfile.gettempdir())/('arcade-bake-'+str(SRC.stat().st_mtime_ns))
TMP.mkdir(exist_ok=True)
TEX.mkdir(exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(SRC),load_ui=False)
if not (TMP/'plush.json').is_file() or '--simulate' in sys.argv:
    import runpy
    runpy.run_path(str(Path(__file__).with_name('arcade_plush_motion.py')))
    bpy.ops.wm.open_mainfile(filepath=str(SRC),load_ui=False)
S=bpy.context.scene
O=S.objects
S.frame_set(1)
W,L=10.56,12.54
X,Y,Z=[V(v) for v in Matrix.Identity(3)]
def gpu():
    prefs=bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type='OPTIX'
        prefs.get_devices()
        if any(d.type=='OPTIX' for d in prefs.devices):
            for d in prefs.devices:d.use=d.type=='OPTIX'
            S.cycles.device='GPU'
    except TypeError:pass

def named(*prefix):
    return [o for o in O if o.type=='MESH' and o.name.startswith(prefix)]
def triangles():
    dg=bpy.context.evaluated_depsgraph_get()
    return sum(len(o.evaluated_get(dg).data.loop_triangles) for o in O if o.type=='MESH' and not o.hide_render)

views={}
class View:
    def __init__(self,key,parent,objs,pos,u,v,width,height,density):
        self.key=key
        self.path=TMP/(key+'.png')
        self.obj=set(objs)
        self.mat=parent.matrix_world.copy()
        self.center=V(pos)
        self.u,self.v=u,v
        self.d=density
        self.w,self.h=(2*math.ceil(x*density/2) for x in (width,height))
        views[key]=self
    def capture(self,cam):
        for o in O:
            if o.type=='MESH':o.visible_camera=o in self.obj
        rot=Matrix((self.u,self.v,self.u.cross(self.v))).transposed().to_4x4()
        rot.translation=self.center+self.u.cross(self.v)*4
        cam.matrix_world=self.mat@rot
        cam.data.ortho_scale=max(self.w,self.h)/self.d
        r=S.render
        r.resolution_x,r.resolution_y=self.w,self.h
        r.filepath=str(self.path)
        print('Baking',self.key,self.w,self.h,flush=True)
        bpy.ops.render.render(write_still=True)
    def uv(self,point):
        delta=V(point)-self.center
        u=max(.5,min(self.w-.5,self.w*.5+delta.dot(self.u)*self.d))
        v=max(.5,min(self.h-.5,self.h*.5+delta.dot(self.v)*self.d))
        return ((self.x+u)/self.atlas_w,(self.y+v)/self.atlas_h)

def captures():
    room=O['Arcade_Room']
    View('Floor',room,named('Hull','Lavender','Deck •'),(0,0,0),X,Y,W*2,L*2,81)
    View('Roof',room,named('Roof •'),(0,0,5),X,-Y,W*2,L*2,81)
    for i,port in enumerate(['Port_Reactor','Port_Boarding']):
        end=O[port]
        View('End'+str(i),end,[o for o in end.children if o.name.startswith(('Bulkhead','Neon'))],
             (0,0,3.05),X,Z,W*2,6.1,96)
        bay=O[['Bay','Bay.001'][i]]
        View('Side'+str(i),bay,[o for o in bay.children if o.name.startswith('Wall •')],
             (0,0,2.4),X,Z,L*2,4.8,81)
    end=O['Port_Reactor']
    View('Door',end,[o for o in end.children if o.name.startswith('Passage')],(0,0,1.5),X,Z,4.50,3,226)
    sat=O['Saturn • lightbox']
    View('Saturn',sat,[sat],(0,1,3.126),X,Z,3.34,2.08,294)
    for i,pod in enumerate(['Console pod','Console pod.001']):
        q=O[pod]
        View('CRT'+str(i),q,[o for o in q.children if o.name.startswith(('CRT','Arcade • display'))],
             (0,-.24,0),X,Z,.666,.51,700)
    View('Infinity',O['Pilot_Yaw'],named('Captain • dashboard','Unlimited'),(0,.32,1.531),X,Z,.48,.201,940)
    if '--reuse' in sys.argv and all(v.path.is_file() for v in views.values()):return
    gpu()
    S.timeline_markers.clear()
    cam=bpy.data.objects.new('Bake',bpy.data.cameras.new('Bake'))
    S.collection.objects.link(cam)
    S.camera=cam
    cam.data.type='ORTHO'
    S.render.film_transparent=True
    S.render.image_settings.color_mode='RGBA'
    S.render.resolution_percentage=100
    S.cycles.samples=18
    S.cycles.max_bounces=4
    S.render.use_persistent_data=True
    # Keep furniture bounce and contact shadows but exclude moving props from static reflections.
    for o in list(bpy.data.collections['13 • Turrets • preview only'].objects)+list(O['Pilot_Yaw'].children_recursive):
        if o.name.startswith(('Captain • dashboard','Unlimited','CRT','Arcade • display')):continue
        if o.type=='MESH':o.hide_render=True
    for v in views.values():
        if '--reuse' not in sys.argv or not v.path.exists():v.capture(cam)
    bpy.ops.wm.open_mainfile(filepath=str(SRC),load_ui=False)

before=triangles()
print('High',before,flush=True)
captures()
if '--capture' in sys.argv:sys.exit(0)
S=bpy.context.scene
O=S.objects
S.frame_set(1)


FRAME_DEPTH=.918
TRIM_W,TRIM_H=352,224

def bake_door_trim(canvas,view):
    # Reuse the empty doorway in the projected wall atlas, with room for mip bleed.
    x=view.x+(view.w-TRIM_W)//2
    y=view.y+32
    view.trim_origin=(x,y)
    span=np.linspace(-1,1,TRIM_W)
    depth=np.linspace(0,FRAME_DEPTH,TRIM_H)
    # Enamel lip, recessed seal, indigo liner and the shadow at the tunnel joint.
    stops=[(0,'ffbcaa'),(.015,'eda594'),(.066,'b16e6a'),(.075,'623f54'),
           (.08,'241f36'),(.109,'211e32'),(.115,'746580'),(.133,'514865'),
           (.38,'35314b'),(.41,'292a40'),(.42,'171829'),(.45,'171829'),
           (.46,'45435c'),(.47,'383a54'),(.87,'243246'),(.89,'182436'),(FRAME_DEPTH,'142131')]
    colors=np.array([list(bytes.fromhex(c)) for _,c in stops])/255
    profile=np.stack([np.interp(depth,[d for d,_ in stops],channel) for channel in colors.T],axis=-1)
    strip=profile[:,None,:]*(1-.32*span[None,:,None]**6)
    strip+=np.exp(-7*depth[:,None,None]-5*span[None,:,None]**2)*[.18,.065,.028]
    pad=16
    canvas[y-pad:y+TRIM_H+pad,x-pad:x+TRIM_W+pad,:3]=np.pad(
        np.clip(strip,0,1),((pad,pad),(pad,pad),(0,0)),mode='edge')

def atlas(name,w,h,regions):
    canvas=np.zeros((h,w,4),dtype='f')
    for key,x,y in regions:
        v=views[key]
        v.x,v.y,v.atlas_w,v.atlas_h=x+4,y+4,w,h
        im=bpy.data.images.load(str(v.path),check_existing=False)
        im.colorspace_settings.name='Non-Color'
        pixels=np.empty((v.h,v.w,4),'f')
        im.pixels.foreach_get(pixels.ravel())
        bpy.data.images.remove(im)
        valid=pixels[:,:,3]>.3
        for _ in range(5):
            if valid.all():break
            for axis in (0,1):
                for step in (1,-1):
                    a=valid.swapaxes(axis,0)[::step]
                    b=pixels.swapaxes(axis,0)[::step]
                    fill=a[:-1]&~a[1:]
                    b[1:][fill]=b[:-1][fill]
                    a[1:]|=fill
        canvas[y:y+v.h+8,x:x+v.w+8]=np.pad(pixels,((4,4),(4,4),(0,0)),mode='edge')
        if key in ('End0','End1'):bake_door_trim(canvas,v)
    canvas[:,:,3]=1
    return save_tex(name,canvas)

def save_tex(name,canvas):
    h,w,_=canvas.shape
    path=TEX/(name+'.png')
    temp=bpy.data.images.new(name,w,h,alpha=False)
    temp.colorspace_settings.name='Non-Color'
    temp.pixels.foreach_set(canvas.ravel())
    temp.file_format='PNG'
    temp.filepath_raw=str(path)
    temp.save()
    bpy.data.images.remove(temp)
    img=bpy.data.images.load(str(path),check_existing=False)
    img.pack()
    img.filepath='//'+TEX.name+'/'+path.name
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    nodes.clear()
    tex=nodes.new('ShaderNodeTexImage')
    tex.image=img
    tex.location=(-400,0)
    out=nodes.new('ShaderNodeOutputMaterial')
    em=nodes.new('ShaderNodeEmission')
    em.location=(-180,0)
    mat.node_tree.links.new(tex.outputs[0],em.inputs[0])
    mat.node_tree.links.new(em.outputs[0],out.inputs[0])
    nodes.active=tex
    return mat

floor=atlas('ArcadeDeck',1728,2048,[('Floor',0,0)])
roof=atlas('ArcadeRoof',1728,2048,[('Roof',0,0)])
walls=atlas('ArcadeWalls',2048,2048,[('Side0',0,0),('Side1',0,400),('End0',0,800),('End1',0,1400)])
detail=atlas('ArcadeSigns',2048,1088,[('Door',0,0),('Saturn',1040,0),('CRT0',0,700),('CRT1',486,700),('Infinity',980,700)])
def remove(o):
    bpy.data.objects.remove(o,do_unlink=True)

def replace(o,pts,faces,mats=None,ids=None,uv=None):
    data=bpy.data.meshes.new(o.name+' • low')
    data.from_pydata(pts,[],faces)
    for m in (mats or o.data.materials):data.materials.append(m)
    if ids is not None:data.polygons.foreach_set('material_index',np.asarray(ids,dtype=np.int32))
    if uv is not None:
        layer=data.uv_layers.new()
        layer.data.foreach_set('uv',np.asarray(uv,dtype='f').ravel())
    data.update()
    o.data=data
    o.modifiers.clear()

class Shell:
    def __init__(self,obj,mat,key,offset=(0,0,0)):
        self.obj,self.mat,self.v,self.offset=obj,mat,views[key],V(offset)
        self.pts,self.faces,self.uv=[],[],[]
    def face(self,points):
        start=len(self.pts)
        self.pts.extend(points)
        self.faces.append(tuple(range(start,len(self.pts))))
        self.uv.extend(self.v.uv(V(pt)+self.offset) for pt in points)
    def wall(self,l,r,b,t,d):
        self.face([(l,d,b),(r,d,b),(r,d,t),(l,d,t)])
    def side(self,x,b,t,d,e):
        self.face([(x,d,b),(x,e,b),(x,e,t),(x,d,t)])
    def trim(self,points):
        # A frontal XZ projection collapses the depth of a return to a single texel.
        # Unwrap along the length of the edge and the depth into the doorway.
        a,b,c,d=points
        x,y=self.v.trim_origin
        start=len(self.pts)
        self.pts.extend(points)
        self.faces.append((start,start+1,start+2,start+3))
        for u,pt in zip((0,1,1,0),(a,b,c,d)):
            depth=(pt[1]+FRAME_DEPTH)/FRAME_DEPTH
            self.uv.append(((x+.5+u*(TRIM_W-1))/self.v.atlas_w,
                            (y+.5+depth*(TRIM_H-1))/self.v.atlas_h))
    def finish(self):
        replace(self.obj,self.pts,self.faces,[self.mat],uv=self.uv)

def architecture():
    for o in named('Deck •','Lavender','Neon • orbit','CRT • graphics'):remove(o)
    # Keep both rows of indicator lights. The infinity icon is already baked.
    lamps=O['Unlimited']
    verts,faces,ids=[],[],[]
    for p in lamps.data.polygons:
        if abs(p.center.x)<.22:continue
        faces.append(list(range(len(verts),len(verts)+len(p.vertices))))
        verts.extend(lamps.data.vertices[i].co[:] for i in p.vertices)
        ids.append(p.material_index)
    replace(lamps,verts,faces,ids=ids)
    m=Shell(O['Hull • keel'],floor,'Floor')
    m.face([(-W,-L,0),(W,-L,0),(W,L,0),(-W,L,0)])
    m.finish()
    m=Shell(O['Roof • girders'],roof,'Roof')
    def edge(r,z):
        return [(r*cos(i*tau/48),r*sin(i*tau/48),z) for i in range(48)]
    prev=None
    for radius,z in [(3.12,5.91),(3.12,5.25),(2.84,5.06),(2.6,4.87),(1.54,4.79)]:
        row=edge(radius,z)
        if prev is None:prev=[(W*x/max(abs(x),abs(y)),L*y/max(abs(x),abs(y)),z) for x,y,z in row]
        for j in range(len(row)):m.face([prev[j-1],row[j-1],row[j],prev[j]])
        prev=row
    m.face(row[::-1])
    m.finish()
    for i,port in enumerate(['Port_Reactor','Port_Boarding']):
        end=O[port]
        o=next(o for o in end.children if o.name.startswith('Bulkhead'))
        m=Shell(o,walls,'End'+str(i))
        # Terminate the backing inside the frame so its cut edge cannot
        # show through the perpendicular lining at grazing angles.
        m.wall(-W,-2.14,0,3.04,-.675)
        m.wall(2.14,W,0,3.04,-.675)
        m.wall(-W,W,3.04,6.1,-.675)
        # The corridor walls and ceiling begin at local Y=0. End both reveals
        # exactly there, without coplanar faces extending into the tunnel.
        front=-FRAME_DEPTH
        for t in [-1,1]:
            x=t*2.1
            m.trim([(x,front,0),(x,front,3),(x,0,3),(x,0,0)])
            outer=t*2.905
            m.wall(min(x,outer),max(x,outer),0,3,front)
            m.trim([(outer,front,0),(outer,front,3.664),(outer,-.675,3.664),(outer,-.675,0)])
        m.trim([(-2.1,front,3),(2.1,front,3),(2.1,0,3),(-2.1,0,3)])
        m.wall(-2.905,2.905,3,3.664,front)
        m.trim([(-2.905,front,3.664),(2.905,front,3.664),(2.905,-.675,3.664),(-2.905,-.675,3.664)])
        m.finish()
        for o in [o for o in end.children if o.name.startswith('Passage')]:
            m=Shell(o,detail,'Door',o.location)
            for d in [-.46,.46]:m.wall(-1.124,1.124,0,3,d)
            for x in [-1.124,1.124]:m.side(x,0,3,-.46,.46)
            m.finish()
        bay=O[['Bay','Bay.001'][i]]
        o=next(o for o in bay.children if o.name.startswith('Wall •'))
        m=Shell(o,walls,'Side'+str(i))
        for j in range(6):
            a=(j-3)*L/3
            b=a+L/3
            m.wall(a+.24,b-.24,0,4.8,-.128)
            for x,e in [(a,.24),(b,-.24)]:
                m.wall(min(x,x+e),max(x,x+e),0,4.8,-.53)
                m.side(x+e,0,4.8,-.53,-.128)
        m.finish()
    for o in named('Saturn • lightbox'):
        m=Shell(o,detail,'Saturn')
        m.wall(-1.662,1.662,2.0915,4.1605,1.03)
        for x in [-1.662,1.662]:m.side(x,2.0915,4.1605,1.03,1.38)
        m.finish()

architecture()


# Keep props three-dimensional. Share a ramp of baked lilac/amber shades per source paint.
def palette(materials):
    rgba=np.ones((512,128,4),'f')
    rows={}
    for i,m in enumerate(materials):
        assert i<64
        base=np.array(m.diffuse_color[:3])
        shader=next((x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'),None) if m.node_tree else None
        power=shader.inputs['Emission Strength'].default_value if shader else 0
        for j in range(128):
            t=j/127
            rgb=base*(np.array([.34,.235,.51])+np.array([.85,.70,.44])*t)
            rgb+=np.array([.032,.005,.056])*(1-t)*.28
            if m.name=='Catcher lacquer':
                # Extra contrast and a warm highlight for the faceted lacquer.
                rgb=np.array([.112,.001,.012])+np.array([.982,.019,.042])*t**1.5
                rgb+=np.array([.34,.32,.28])*t**16
            if power>1:
                rgb=base*(1+min(2,power*.3))+np.array([.035,.004,.038])
            rgba[i*8:i*8+8,j,:3]=np.clip(rgb**(1/2.2),0,1)
        rows[m]=(i*8+4)/512
    return save_tex('ArcadePalette',rgba),rows

def shape(o,ratio):
    o.modifiers.clear()
    if ratio>=1:return
    modifier=o.modifiers.new('Preview reduction','DECIMATE')
    modifier.ratio=ratio
    dg=bpy.context.evaluated_depsgraph_get()
    mesh=bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear()
    o.data=mesh

def prop_faces(o,mat,rows):
    mesh=o.data
    while mesh.uv_layers:mesh.uv_layers.remove(mesh.uv_layers[0])
    source=list(mesh.materials)
    layer=mesh.uv_layers.new()
    mesh.materials.append(mat)
    mesh.materials.append(detail)
    project=None
    if o.name.startswith('Arcade • display'):
        project=views['CRT1' if o.name.endswith('.001') else 'CRT0']
    if o.name=='Captain • dashboard':project=views['Infinity']
    for f in mesh.polygons:
        paint=source[f.material_index]
        if project and paint.name=='CRT • blue' and f.normal.y<-.9:
            f.material_index=len(source)+1
            for j in f.loop_indices:
                p=mesh.vertices[mesh.loops[j].vertex_index].co
                if project.key.startswith('CRT'):p=project.center+(p-project.center)*.837
                layer.data[j].uv=project.uv(p)
        else:
            f.material_index=len(source)
            normal=f.normal
            shade=.44+.32*normal.z-.13*normal.y+.14*normal.x
            if o.name in ('Catcher_Stick','Catcher_Button'):
                shade=.26+.56*normal.z-.25*normal.y-.29*normal.x
            if o.name.startswith('Catcher_') or o.name=='Cabinet • base':
                for j in f.loop_indices:
                    v=mesh.vertices[mesh.loops[j].vertex_index].co
                    light=shade
                    if o.name=='Catcher_Button':light-=.55*v.x
                    elif o.name=='Catcher_Panel':light+=.42*v.y-.15
                    elif o.name=='Cabinet • base':light+=.16*(v.z-2.5)
                    layer.data[j].uv=(min(.99,max(.01,light)),rows[paint])
                continue
            if o.name.startswith('Prize'):shade+=.15
            for j in f.loop_indices:layer.data[j].uv=(min(.99,max(.01,shade)),rows[paint])
    for m in source:mesh.materials.pop(index=0)
    if project is None:mesh.materials.pop(index=1)

def optimize():
    keep=[o for c in S.collection.children if c.name[:2] in ['02','04','05','06','07','08','11','12','13']
          for o in c.objects if o.type=='MESH' and not o.name.startswith(('Cabinet • glass','Gumball dome','Roof •','Saturn •'))]
    mats=sorted({m for o in keep for m in o.data.materials},key=lambda m:m.name)
    mat,rows=palette(mats)
    reduced={}
    for o in keep:
        name=o.name.split('.')[0]
        key=o.get('collectible_id',o.data)
        if key in reduced:
            o.data=reduced[key]
            continue
        ratio={'Kentia':.29,'Cascading ivy':.24,'Chesterfield • plum':.19,'Movie night':.15,
               'Tokens • dispenser':.145,'Arcade cabinet':.64,'Pixel party':.36,
               'Radar_Echo_1':.044,'Radar_Echo_2':.044,'Radar_Echo_3':.044,
               'Lucky star':.15,'Trophy case':.55,'Cove • angled soffit':.72,
               'Captain • backrest':.49,'Arcade • turntable':.72}.get(name,1)
        if name.startswith('Radar_Dot'):ratio=.25
        if name.startswith('Prize_'):ratio=.225
        if name.startswith('Joystick_'):ratio=.6
        shape(o,ratio)
        prop_faces(o,mat,rows)
        reduced[key]=o.data
    for o in list(O):
        if o.type=='LIGHT':remove(o)
    # No per-frame transforms for these batches. Preserve all socket and animation nodes.
    for colnum,parts in [('01',named('Wall •','Bulkhead •')),
                         ('02',named('Cove •')),('11',named('Kentia','Cascading ivy')),
                         ('04',named('Chesterfield','Movie night','Arcade cabinet','Pixel party','Tokens •')),
                         ('04',named('Saturn •')),('08',named('Bumper','Arcade • turntable'))]:
        if not parts:continue
        parent=O['Pilot_Base' if colnum=='08' else 'Arcade_Room']
        dst=parts[0]
        materials=[]
        points,faces,indices,uvs=[],[],[],[]
        for o in parts:
            transform=parent.matrix_world.inverted()@o.matrix_world
            mesh=o.data
            start=len(points)
            points.extend([transform@v.co for v in mesh.vertices])
            data=mesh.uv_layers.active.data
            for f in mesh.polygons:
                material=mesh.materials[f.material_index]
                if material not in materials:materials.append(material)
                faces.append(tuple(start+j for j in f.vertices))
                indices.append(materials.index(material))
                uvs.extend([data[j].uv[:] for j in f.loop_indices])
        replace(dst,points,faces,materials,indices,uvs)
        dst.parent=parent
        dst.matrix_basis=Matrix.Identity(4)
        dst.name='Batch • '+dst.name
        for o in parts[1:]:remove(o)
    glass=O['Cabinet • glass'].data.materials[0]
    glass.surface_render_method='BLENDED'
    nodes=glass.node_tree.nodes
    nodes.clear()
    b=nodes.new('ShaderNodeBsdfTransparent')
    b.inputs[0].default_value=(.955,.986,1,1)
    glass.node_tree.links.new(b.outputs[0],nodes.new('ShaderNodeOutputMaterial').inputs[0])
    return mat,rows

palette_mat,rows=optimize()
S.name='Arcade • Mobile'
S.view_settings.view_transform='Standard'
S.view_settings.exposure=0
S.render.resolution_percentage=100
S.cycles.samples=6
S.cycles.max_bounces=1
S.cycles.transparent_max_bounces=12
S.cycles.use_denoising=False
S.cycles.use_preview_denoising=False
S.render.film_transparent=False
S.render.image_settings.color_mode='RGB'
S.render.filepath='//'
S.render.resolution_x,S.render.resolution_y=1600,900
S.world.color=(.3,.24,.45)
glare=next(n for n in S.compositing_node_group.nodes if n.type=='GLARE')
glare.inputs['Threshold'].default_value=.87
glare.inputs['Strength'].default_value=.24
glare.inputs['Size'].default_value=.41

def render(name,cam,frame,w=1200,h=675):
    S.frame_set(frame)
    S.camera=O[cam]
    S.render.resolution_x,S.render.resolution_y=w,h
    S.render.filepath=str(PRE/('arcade-mobile-'+name+'.png'))
    bpy.ops.render.render(write_still=True)

if '--test' in sys.argv:
    print('Mobile triangles',triangles(),flush=True)
    S.timeline_markers.clear()
    S.render.use_persistent_data=True
    for name,key,f in [('entry','01 • Arcade',1),('pilot','02 • Pilot',14),('claw','03 • Star catcher',134)]:
        render(name,key,f,960,540)
    sys.exit(0)

def rig_camera(name,parent,pos,target,lens):
    camera=bpy.data.objects.new(name,bpy.data.cameras.new(name))
    bpy.data.collections['10 • Lighting and cameras'].objects.link(camera)
    camera.parent=parent
    camera.location=pos
    camera.rotation_euler=(V(target)-V(pos)).to_track_quat('-Z','Y').to_euler()
    camera.data.lens=lens
    camera.data.clip_start=.035
    return camera

def key(o,prop,frame,value):
    setattr(o,prop,value)
    o.keyframe_insert(data_path=prop,frame=frame)

def prep():
    S.timeline_markers.clear()
    S.frame_end=386
    rig_camera('10 • Crossfire',O['Arcade_Room'],(-4.84,-3.18,2.52),(1.2,3.8,1.34),23)
    rig_camera('11 • Prize booth',O['Star_Catcher'],(0,-4.93,2.41),(0,0,2.165),39)
    rig_camera('12 • Winner',O['Star_Catcher'],(-1.61,-3.23,1.07),(-.28,-1,.74),44)
    for f,n in [(1,'01 • Arcade'),(14,'02 • Pilot'),(85,'09 • Radar'),(118,'08 • Flux'),
                (145,'10 • Crossfire'),(204,'11 • Prize booth'),(323,'12 • Winner'),
                (352,'04 • Trophy lounge'),(375,'01 • Arcade')]:
        S.timeline_markers.new(n,frame=f).camera=O[n]
    # Keep the original sliding door demonstration outside the firing cut.
    for leaf in named('Passage • leaf'):
        for track in leaf.animation_data.action.layers[0].strips[0].channelbags:
            for curve in track.fcurves:
                for point in curve.keyframe_points:
                    point.co_ui.x+=74
                curve.update()
    # The HUD belongs only to the pilot view.
    ui=O['Cockpit HUD • mockup']
    # Also retime HUD segments from previously saved high-detail scenes.
    for i in range(20):
        bar=O['Energy_%02d'%(i+1)]
        bar.animation_data_clear()
        for prop in ('hide_viewport','hide_render'):
            for f,hidden in energy_visibility(i):
                key(bar,prop,f,hidden)
    key(ui,'scale',84,tuple(ui.scale))
    key(ui,'scale',85,(0,0,0))
    key(ui,'scale',125,(0,0,0))
    # Reuse the two animated meshes from the high scene for the new review cut.
    for sign,name in [(-1,'Flux_L'),(1,'Flux_R')]:
        o=O[name]
        o.animation_data_clear()
        for start,count in BURSTS:
            for i in range(0,count,2):
                f=start+2*i+(2 if sign>0 else 0)
                for dt,y in [(-1,0),(0,-.255),(1,-.143)]:
                    key(o,'location',f+dt,(sign*.287,y,0))
            key(o,'location',f+3,(sign*.287,0,0))
    for f,yaw,tilt in [(120,0,0),(144,0,0),(159,.44,-.13),(180,-.47,.05),(192,-.22,.03),(203,0,0)]:
        key(O['Pilot_Yaw'],'rotation_euler',f,(0,0,yaw))
        key(O['Pilot_Pitch'],'rotation_euler',f,(tilt,0,0))
    for n in ('Joystick_L','Joystick_R'):
        for f,a in [(144,0),(151,-.32),(159,0),(170,.34),(180,0),(191,-.24),(203,0)]:
            key(O[n],'rotation_euler',f,(a*.3,a,0))
    cam=O['02 • Pilot']
    rest=cam.location.copy()
    for f in range(20,62):
        direction=(-1 if f%4==1 else 1)
        kick=V((.009*direction,-.015,.009)) if f%2 and f<60 else V((0,0,0))
        key(cam,'location',f,rest+kick)
    build_effects(S,key)
    build_catcher(S,key,json.loads((TMP/'plush.json').read_text()),palette_mat,rows)
    S.frame_set(1)
    S.camera=O['01 • Arcade']

prep()


def finish():
    S.frame_set(1)
    # Decimation can leave degenerate faces on props and shared plush meshes.
    for mesh in {o.data for o in O if o.type=='MESH'}:
        if mesh.validate():mesh.update()
    bpy.context.view_layer.update()
    count=triangles()
    sc=S
    sc['source_triangles']=before
    sc['preview_triangles']=count
    print('TRIANGLES',count,'meshes',sum(o.type=='MESH' for o in O),flush=True)
    assert count<80000
    assert len(bpy.data.collections['06 • Plush collection'].objects)==24
    assert len([o for o in O if o.name.startswith('TrophySlot_')])==12
    assert all(v.path.is_file() for v in views.values())
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type!='VIEW_3D':continue
            sp=area.spaces.active
            sp.camera=S.camera
            sp.region_3d.view_perspective='CAMERA'
            sp.region_3d.view_camera_zoom=8
            sp.region_3d.view_camera_offset=(0,0)
            sp.overlay.show_overlays=False
            sp.shading.type='MATERIAL'
            sp.shading.use_scene_world=True
            sp.shading.use_scene_lights=True
            sp.shading.show_cavity=False
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active=None
    bpy.data.orphans_purge(do_recursive=True)
    if '--draft' not in sys.argv:
        bpy.ops.wm.save_as_mainfile(filepath=str(OUT),compress=True)

def clip(start,end,label):
    S.frame_start,S.frame_end=start,end
    S.frame_set(start)
    S.render.resolution_x,S.render.resolution_y=1152,648
    S.cycles.samples=9
    S.render.image_settings.media_type='VIDEO'
    S.render.image_settings.file_format='FFMPEG'
    S.render.ffmpeg.format='MPEG4'
    S.render.ffmpeg.codec='H264'
    S.render.ffmpeg.constant_rate_factor='HIGH'
    S.render.filepath=str(PRE/('arcade-mobile-'+label+'.mp4'))
    bpy.ops.render.render(animation=True)

finish()
S.render.use_persistent_data=True
if '--preview' in sys.argv or '--draft' in sys.argv or '--fire-only' in sys.argv:
    markers=[(m.frame,m.camera.name) for m in S.timeline_markers]
    S.timeline_markers.clear()
    S.cycles.samples=4 if '--draft' in sys.argv else 16
    for name,camera,f in [('entry','01 • Arcade',1),('pilot','02 • Pilot',14),('fire','02 • Pilot',33),
                      ('trails','10 • Crossfire',160),('claw','11 • Prize booth',220),
                      ('grip','11 • Prize booth',267),('drop','11 • Prize booth',304),
                      ('prize','12 • Winner',337),('gallery','04 • Trophy lounge',360)]:
        if '--fire-only' in sys.argv and name not in ('fire','trails'):continue
        w=896 if '--draft' in sys.argv else 1600
        render(name,camera,f,w,w*9//16)
    for f,n in markers:
        S.timeline_markers.new(n,frame=f).camera=O[n]
if '--clips' in sys.argv or '--fire-only' in sys.argv:
    clip(14,202,'fire')
if '--clips' in sys.argv:
    clip(204,374,'claw')
