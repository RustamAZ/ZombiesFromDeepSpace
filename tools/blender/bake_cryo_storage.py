"""Blender -b art/models/Cryo_Storage_High.blend --python-exit-code 1 -P tools/blender/bake_cryo_storage.py -- --preview

Use --capture to prepare Cycles projections only, --reuse to rebuild meshes from the same source.
"""
import math
import sys
import tempfile
from pathlib import Path
from math import cos, sin, tau, pi

import bpy
import numpy as np
from mathutils import Matrix, Vector as V
from mathutils.geometry import normal

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'art/models'
TEX = ART / 'Cryo_Storage_Textures'
OUT = ART / 'Cryo_Storage_Mobile.blend'
SRC = ART / 'Cryo_Storage_High.blend'
PRE = ROOT / 'docs/previews'
if not bpy.app.background or Path(bpy.data.filepath) != SRC:
    raise RuntimeError('Open Cryo_Storage_High.blend in background mode')
CACHE = Path(tempfile.gettempdir()) / ('cryo-projections-' + str(SRC.stat().st_mtime_ns))
CACHE.mkdir(exist_ok=True)
S = bpy.context.scene
O = S.objects
S.frame_set(1)
X,Y,Z = [V(v) for v in Matrix.Identity(3)]
sides = (-1,1)
meshes = [o for o in O if o.type=='MESH']
views = {}


def named(*prefix):
    return [o for o in S.objects if o.type=='MESH' and o.name.startswith(prefix)]


def gpu():
    prefs=bpy.context.preferences.addons['cycles'].preferences
    for device in ('OPTIX','CUDA','METAL','HIP'):
        try:
            if any(d.type==device for d in prefs.get_devices_for_type(device)):
                prefs.compute_device_type=device
                for d in prefs.devices: d.use=d.type==device
                S.cycles.device='GPU'
                return
        except (RuntimeError,TypeError):
            continue


class Projection:
    def __init__(self,key,objects,center,u,v,w,h,density,local=None):
        self.objects=set(objects)
        assert self.objects,key
        self.path=CACHE/(key+'.png')
        self.p=V(center)
        self.u,self.v=u,v
        self.d=density
        self.w,self.h=(2*math.ceil(a*density/2) for a in (w,h))
        self.local=local.matrix_world.copy() if local else Matrix.Identity(4)
        views[key]=self

    def capture(self,cam):
        for o in meshes:
            o.visible_camera=o in self.objects
        axis=self.u.cross(self.v)
        b=Matrix((self.u,self.v,axis)).transposed().to_4x4()
        b.translation=self.p+axis*4
        cam.matrix_world=self.local@b
        cam.data.ortho_scale=max(self.w,self.h)/self.d
        S.render.resolution_x,S.render.resolution_y=self.w,self.h
        S.render.filepath=str(self.path)
        bpy.ops.render.render(write_still=True)

    def uv(self,p):
        d=V(p)-self.p
        x=max(.5,min(self.w-.5,self.w*.5+self.d*self.u.dot(d)))
        y=max(.5,min(self.h-.5,self.h*.5+self.d*self.v.dot(d)))
        return ((self.x+x)/2048,(self.y+y)/2048)


def projections():
    Projection('Deck',named('Subfloor','Cold rolled','Drainage','Socket •'),(0,0,0),X,Y,20.1,20.1,101)
    Projection('Roof',list(bpy.data.collections['02 • Ceiling and evaporators'].objects),(0,0,5),X,-Y,20.1,20.1,67)
    for k in sides:
        wall=next(o for o in O if o.name.startswith('Insulated side') and o.location.x*k>0)
        panels=[o for o in wall.children if o.name.startswith(('Bay ','Side column'))]
        Projection('Side'+str(k),panels,(0,0,2.38),X,Z,20.6,4.82,94,wall)
        end=O['Port_Reactor' if k>0 else 'Port_Boarding']
        Projection('End'+str(k),[o for o in end.children if o.name.startswith('End wall')],
                   (0,0,3),X,Z,20.1 if k>0 else 11.1,6.1,94 if k>0 else 82,end)
        Projection('Door'+str(k),named('Observation' if k>0 else 'Standard'),(0,0,1.5),X,Z,4.56,3.06,180,end)
    cab=O['Cola • enamel']
    Projection('Cola',[cab,O['Frost'],O['Cola']],(0,0,1.78),X,Z,2.32,3.64,272,cab)
    for k in sides:
        Projection('ColaEdge'+str(k),[cab],(0,-.1,1.78),k*Y,Z,1.86,3.64,155,cab)
    for key,name,center,w,h,d in [('Bottle','FrostCola_Bottle',0,.28,.62,630),
                                   ('Button','FrostCola_Button',0,.32,.32,456),
                                   ('Control','Controller shell',.48,1.38,.88,228),
                                   ('Clamp','Release • thermal lock',0,.51,.63,250)]:
        obj=O[name]
        Projection(key,[obj],(0,0,center),X,Z,w,h,d,obj)
    for key in ('steak','fish'):
        obj=O['Showcase • '+key]
        Projection(key,[obj],(0,0,1.73),X,Z,2.08,3.56,174,obj)
    obj=O['Showcase • fish']
    Projection('CoolerEdge',[obj],(0,-.21,1.73),Y,Z,1.58,3.56,128,obj)
    for key in ('sealed','pizza','lettuce'):
        obj=O['Supply • '+key+('.001' if key=='sealed' else '')]
        w=1.36 if key!='lettuce' else 1.94
        Projection(key,[obj],(0,0,.445),X,Z,w,.94,172,obj)
        if key!='lettuce':
            Projection(key+'Top',[obj],(0,0,.5),X,Y,w,1.22,175,obj)
            Projection(key+'Side',[obj],(0,0,.445),Y,Z,1.22,.94,154,obj)
    pump=O['Cryo • suspended pump']
    Projection('Lid',[pump],(0,0,2),X,Y,2.52,2.52,192)
    Projection('Base',[O['Compressor • base']],(0,0,0),X,Y,3.78,3.78,146)
    Projection('Spill',views['Deck'].objects,(0,0,0),X,Y,8,8,101)


def capture():
    gpu()
    cam=bpy.data.objects.new('Projector',bpy.data.cameras.new('Bake'))
    S.collection.objects.link(cam)
    S.camera=cam
    cam.data.type='ORTHO'
    r=S.render
    r.use_persistent_data=True
    r.resolution_percentage=100
    r.film_transparent=True
    r.image_settings.file_format='PNG'
    r.image_settings.color_mode='RGBA'
    S.cycles.samples=14
    S.cycles.max_bounces=4
    S.cycles.use_denoising=True
    for key,v in views.items():
        if key=='Spill':
            S.frame_set(82)
        print('Project',key,v.w,v.h,flush=True)
        v.capture(cam)
    # Reload so none of the projection visibility flags survive in the copy.
    bpy.ops.wm.open_mainfile(filepath=str(SRC),load_ui=False)


def triangle_count():
    deps=bpy.context.evaluated_depsgraph_get()
    return sum(len(o.evaluated_get(deps).data.loop_triangles) for o in S.objects if o.type=='MESH' and not o.hide_render)


projections()
print('Source triangles',triangle_count(),flush=True)
if '--reuse' not in sys.argv:
    capture()
    S=bpy.context.scene
    O=S.objects
    S.frame_set(1)
    meshes=[o for o in O if o.type=='MESH']
if '--capture' in sys.argv:
    sys.exit(0)


def image_material(name):
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    nodes.clear()
    tex=nodes.new('ShaderNodeTexImage')
    tex.location=(-480,0)
    em=nodes.new('ShaderNodeEmission')
    em.location=(-174,0)
    out=nodes.new('ShaderNodeOutputMaterial')
    mat.node_tree.links.new(tex.outputs[0],em.inputs[0])
    mat.node_tree.links.new(em.outputs[0],out.inputs[0])
    nodes.active=tex
    return mat,tex


class Atlas:
    def __init__(self,name,tiles):
        self.name='Cryo'+name
        self.mat,self.tex=image_material(self.name)
        self.rgb=np.zeros((2048,2048,4),'f')
        self.used=[]
        for key,x,y in tiles:
            v=views[key]
            v.x,v.y=x+4,y+4
            v.mat=self.mat
            end=x+v.w+8
            top=y+v.h+8
            assert end<=2048 and top<=2048,key
            for a,b,c,d in self.used:
                assert a>=end or b>=top or x>=c or y>=d,key
            self.used.append((x,y,end,top))
            im=bpy.data.images.load(str(v.path),check_existing=False)
            im.colorspace_settings.name='Non-Color'
            assert tuple(im.size)==(v.w,v.h),key
            p=np.empty((v.h,v.w,4),'f')
            im.pixels.foreach_get(p.ravel())
            bpy.data.images.remove(im)
            # Spread edge colors into cutouts and the padding used by bilinear filtering.
            valid=p[:,:,3]>.35
            for _ in range(8):
                if valid.all(): break
                for axis in (0,1):
                    for step in (1,-1):
                        a=valid.swapaxes(axis,0)[::step]
                        b=p.swapaxes(axis,0)[::step]
                        fill=a[:-1]&~a[1:]
                        b[1:][fill]=b[:-1][fill]
                        a[1:]|=fill
            self.rgb[y:top,x:end]=np.pad(p,((4,4),(4,4),(0,0)),mode='edge')

    def save(self):
        path=TEX/(self.name+'.png')
        temp=bpy.data.images.new(self.name,2048,2048,alpha=False)
        temp.colorspace_settings.name='Non-Color'
        self.rgb[:,:,3]=1
        temp.pixels.foreach_set(self.rgb.ravel())
        temp.file_format='PNG'
        temp.filepath_raw=str(path)
        temp.save()
        bpy.data.images.remove(temp)
        im=bpy.data.images.load(str(path),check_existing=False)
        im.pack()
        im.filepath='//'+TEX.name+'/'+path.name
        self.tex.image=im
        self.rgb=None
        print('Atlas',self.name,path.stat().st_size)


TEX.mkdir(exist_ok=True)
deck=Atlas('Deck',[('Deck',0,0)])
hull=Atlas('Hull',[('Side-1',0,0),('Side1',0,464),('End1',0,928),('End-1',0,1512)])
roof=Atlas('Overhead',[('Roof',0,0),('Door1',0,1360),('Door-1',832,1360),
                       ('fish',1360,0),('steak',1360,630),('CoolerEdge',1732,0)])
prop=Atlas('Details',[('Cola',0,0),('ColaEdge1',642,0),('ColaEdge-1',942,0),
                     ('Base',1250,0),('Lid',1250,562),('Spill',0,1010),
                     ('Control',642,576),('Bottle',1812,0),('Button',1812,404),('Clamp',968,576),
                     ('sealed',826,1060),('sealedTop',1072,1060),('sealedSide',1324,1060),
                     ('pizza',826,1288),('pizzaTop',1072,1288),('pizzaSide',1324,1288),('lettuce',1528,1060)])
assert all(hasattr(v,'mat') for v in views.values())
swatches={}


def swatch(rgb):
    if rgb not in swatches:
        i=len(swatches)
        x,y=8*(i%254),1832+8*(i//254)
        assert y+8<=2048
        prop.rgb[y:y+8,x:x+8,:3]=np.array(tuple(bytes.fromhex(rgb)))/255
        swatches[rgb]=((x+4)/2048,(y+4)/2048)
    return swatches[rgb]


class Low:
    def __init__(self):
        self.verts=[]
        self.ids={}
        self.faces=[]
        self.uv=[]
        self.mats=[]
        self.indices=[]

    def face(self,points,key,project=None,uvs=None):
        if not key:return
        points=[V(p) for p in points]
        if isinstance(key,dict):
            n=normal(points)
            i=max(range(3),key=lambda j:abs(n[j]))
            key=key.get((i+1)*(1 if n[i]>0 else -1),key.get(0))
            if not key:return
        if key in views:
            v=views[key]
            mat=v.mat
            uv=[v.uv(project(p) if project else p) for p in points]
        elif isinstance(key,str):
            mat=prop.mat
            uv=[swatch(key)]*len(points)
        else:
            mat=key
            uv=[(0,0)]*len(points)
        if uvs is not None:uv=uvs
        if mat not in self.mats:self.mats.append(mat)
        face=[]
        for pt,pair in zip(points,uv):
            p=tuple(round(q,6) for q in pt)
            if p not in self.ids:
                self.ids[p]=len(self.verts)
                self.verts.append(p)
            face.append(self.ids[p])
        if len(set(face))<len(face):return
        self.faces.append(face)
        self.uv.extend(uv)
        self.indices.append(self.mats.index(mat))

    def band(self,a,b,key,project=None):
        for i in range(len(a)):
            self.face([a[i-1],a[i],b[i],b[i-1]],key,project)

    def box(self,a,b,key,project=None):
        x,y,z=a
        w,d,h=b
        lower=[(x,y,z),(w,y,z),(w,d,z),(x,d,z)]
        upper=[(i,j,h) for i,j,_ in lower]
        self.band(lower,upper,key,project)
        self.face(lower[::-1],key,project)
        self.face(upper,key,project)

    def front(self,x,y,z,w,h,depth,key,trim,cut=0,project=None):
        a,b=x-w/2,x+w/2
        c,d=z-h/2,z+h/2
        outline=[(a,c),(b,c),(b,d),(a,d)]
        t=cut
        if t:
            outline=[(a+t,c),(b-t,c),(b,c+t),(b,d-t),(b-t,d),(a+t,d),(a,d-t),(a,c+t)]
        pts=[(u,y,v) for u,v in outline]
        self.face(pts,key,project)
        if depth:self.band([(u,y+depth,v) for u,v in outline],pts,trim)

    def data(self,name):
        me=bpy.data.meshes.new(name+' • mobile')
        me.from_pydata(self.verts,[],self.faces)
        for mat in self.mats:me.materials.append(mat)
        me.polygons.foreach_set('material_index',np.asarray(self.indices,'i'))
        layer=me.uv_layers.new(name='Atlas')
        layer.data.foreach_set('uv',np.asarray(self.uv,'f').ravel())
        me.update()
        assert not me.validate(),name
        return me

    def swap(self,obj):
        obj.modifiers.clear()
        obj.data=self.data(obj.name)
        return obj


def remove(objects):
    for o in objects:bpy.data.objects.remove(o,do_unlink=True)


def circle(n,r,z,x=0,y=0):
    return [(x+cos(tau*i/n)*r,y+sin(tau*i/n)*r,z) for i in range(n)]


def cylinder(m,x,y,z,r,h,key,n=10,top=None):
    a=circle(n,r,z-h/2,x,y)
    b=circle(n,r,z+h/2,x,y)
    m.band(a,b,key)
    m.face(b,top or key)
    m.face(a[::-1],key)


def oval(m,center,radii,colors,n=6,rounded=False):
    x,y,z=center
    w,d,h=radii
    a=[(x+w*cos(tau*i/n),y+d*sin(tau*i/n),z) for i in range(n)]
    b=[(x+(u-x)*.67,y+(v-y)*.67,z+.8*h) for u,v,_ in a]
    m.band(a,b,colors[1])
    m.face(b,colors[2])
    if rounded:
        base=[(x+(u-x)*.64,y+(v-y)*.64,z-.78*h) for u,v,_ in a]
        m.band(base,a,colors[0])
        m.face(base[::-1],colors[0])
    else:
        for i in range(n):m.face([a[i],a[i-1],(x,y,z-h)],colors[0])


snow=('7195CC','A9D7FF','D5E9FF')
dark='25395B'
steel='567397'
teal='175077'
pearl='CEE1FF'
glass=bpy.data.materials['Low iron • sky']
plasma=bpy.data.materials['Cryo • active plasma']
coolant=bpy.data.materials['Cryo • coolant']


def animate(socket,values):
    for frame,value in values:
        socket.default_value=value
        socket.keyframe_insert(data_path='default_value',frame=frame)


def floor_and_roof():
    m=Low()
    m.face([(-5.5,-10,0),(5.5,-10,0),(10,10,0),(-10,10,0)],'Deck')
    m.swap(O['Subfloor'])
    remove(named('Cold rolled','Drainage','Socket •'))
    # Both captures use the same number of texels per metre. Only the centre changes.
    # Feather the transition where the projection meets the rest of the floor.
    v=views['Spill']
    yy,xx=np.mgrid[-1:1:808j,-1:1:808j]
    ramp=np.clip((1-np.maximum(abs(xx),abs(yy)))*5,0,1)
    ramp=(ramp*ramp*(3-2*ramp))[:,:,None]
    center=deck.rgb[620:1428,620:1428,:3]
    patch=prop.rgb[v.y:v.y+808,v.x:v.x+808,:3]
    patch[:]=center*(1-ramp)+patch*ramp
    glow=Low()
    glow.face([(-4,-4,.003),(4,-4,.003),(4,4,.003),(-4,4,.003)],'Spill')
    o=bpy.data.objects.new('Cryo • reflected light',glow.data('Spill'))
    O['Subfloor'].users_collection[0].objects.link(o)
    mat=prop.mat.copy()
    mat.name='Cryo • floor wash'
    o.data.materials[0]=mat
    nodes=mat.node_tree.nodes
    mix=nodes.new('ShaderNodeMixShader')
    transparent=nodes.new('ShaderNodeBsdfTransparent')
    transparent.location=(-190,180)
    mix.location=(60,0)
    nodes.get('Material Output').location=(310,0)
    link=mat.node_tree.links.new
    link(transparent.outputs[0],mix.inputs[1])
    link(nodes.get('Emission').outputs[0],mix.inputs[2])
    link(mix.outputs[0],nodes.get('Material Output').inputs[0])
    animate(mix.inputs[0],[(1,0),(48,0),(54,1),(138,1),(145,0),(240,0)])
    mat.surface_render_method='BLENDED'
    # Material copy was made before packing the atlas.
    prop.spill=next(n for n in nodes if n.type=='TEX_IMAGE')
    top=Low()
    def path(y):
        w=7.75+.225*y
        return [(-w,y,4.35),(-w+1.65,y,5.72),(-1.5,y,5.72),(-1.5,y,5.55),
                (1.5,y,5.55),(1.5,y,5.72),(w-1.65,y,5.72),(w,y,4.35)]
    near,far=path(-10),path(10)
    for i in range(len(near)-1):
        top.face([near[i],far[i],far[i+1],near[i+1]],'Roof' if i not in (2,4) else steel)
    pieces=named('Overhead cassette','Roof • transverse')
    top.swap(pieces[0])
    remove(pieces[1:])


def shell():
    floor_and_roof()
    for k in sides:
        wall=next(o for o in O if o.name.startswith('Insulated side') and o.location.x*k>0)
        pieces=[o for o in wall.children if o.type=='MESH' and o.users_collection[0].name.startswith('01')]
        key='Side'+str(k)
        m=Low()
        bay=20*math.sqrt(1+.225**2)/6
        m.front(0,-.224,2.38,6*bay,4.76,0,key,None)
        for z,y,h in [(.515,-.396,1.03),(4.44,-.456,.73)]:
            m.front(0,y,z,6*bay,h,-.22-y,key,dark)
        for j in range(7):
            x=(j-3)*bay
            m.front(x,-.48,2.54,.313,3.54,.26,key,dark)
            if j==6:continue
            u=x+bay*.5
            m.front(u,-.608,4.34,1.68,.434,.166,key,teal,.096)
            m.front(u,-.558,.554,1.44,.37,.17,key,dark,.084)
            if j in (1,4):m.front(u,-.36,3.326,1.719,.657,.15,key,steel,.10)
            for i in range(4):
                oval(m,(u-1.2+.8*i,-.41,.016),(.48,.36,.13+.04*sin(i+u)),snow,5)
        # Keep the original unequal icicle lengths on both sides.
        for o in pieces:
            if not o.name.startswith('Frost • lower'):continue
            for f in o.data.polygons:
                if len(f.vertices)!=7 or not 3.7<f.center.z<4.59:continue
                p=f.center+o.location
                base=circle(5,.082,4.716,p.x,p.y-.04)
                for i in range(5):m.face([base[i],base[i-1],p],('82BBFC','B2DFFF')[i%2])
        m.swap(pieces[0])
        pieces[0].location=(0,0,0)
        pieces[0].name='Insulated liner '+str(k)
        remove(pieces[1:])
        end=O['Port_Reactor' if k>0 else 'Port_Boarding']
        key='End'+str(k)
        w=10 if k>0 else 5.5
        p=Low()
        p.front(0,-.61,4.5,2*w,3,0,key,None)
        for d in sides:
            p.front(d*(w+2.10)/2,-.61,1.5,w-2.10,3,0,key,None)
            p.front(d*2.47,-.915,1.66,.74,3.32,.305,key,steel)
            p.front(d*2.46,-1.126,1.64,.49,1.51,.22,key,'BC642F',.076)
        p.front(0,-.958,3.443,5.57,.886,.348,key,steel,.19)
        # The tunnel starts at local Y=0. Line the entire recess, including the
        # part behind the sliding leaves that becomes visible when they open.
        for d in sides:
            x=d*2.10
            p.face([(x,-.61,0),(x,0,0),(x,0,3),(x,-.61,3)][::-d],dark)
        p.face([(-2.10,-.61,3),(-2.10,0,3),(2.10,0,3),(2.10,-.61,3)],dark)
        # Flush sill with a bevel on the room side, clear of the collision floor.
        for a,b,h1,h2,color in [(-.915,-.855,0,.008,steel),(-.855,0,.008,.008,dark)]:
            p.face([(-2.10,a,h1),(2.10,a,h1),(2.10,b,h2),(-2.10,b,h2)],color)
        p.front(0,-1.176,3.42,2.24,.49,.23,key,teal,.10)
        p.front(0,-.83,4.901,3.04,1.35,.24,key,dark,.18)
        p.swap(next(o for o in end.children if o.name.startswith('End wall')))
        for o in end.children:
            if not o.get('voxel_grid'):continue
            # UV coordinates stay in the closed pose while each leaf travels independently.
            q=Low()
            skin='Door'+str(k)
            def slab(a,b,c,d):
                q.box((a,-.375,c),(b,.375,d),{-2:skin,2:skin,0:'7B483A'},lambda v:v+o.location)
            if k>0:
                u=-math.copysign(.125,o.location.x)
                slab(-1.123,1.123,0,1.25)
                slab(-1.123,1.123,1.75,3)
                slab(-1.123,u-.75,1.25,1.75)
                slab(u+.75,1.123,1.25,1.75)
            else:slab(-1.123,1.123,0,3)
            q.swap(o)
    for o in named('Inspection • blue glass'):
        q=Low()
        q.front(-math.copysign(.125,o.parent.location.x),0,1.5,1.502,.502,0,glass,None)
        q.swap(o)


def recess(m,key,x,y,z,w,h,depth,t,trim):
    # Four frame pieces surround a real, recessed cavity.
    for k in sides:
        m.front(x+k*(w-t)/2,y,z,t,h,depth,key,trim)
        m.front(x,y,z+k*(h-t)/2,w-2*t,t,depth,key,trim)


def stock():
    for o in named('Showcase •'):
        m=Low()
        if 'pane' in o.name:
            m.front(0,-.779,1.58,1.46,2.36,0,glass,None,.066)
        else:
            tile='fish' if 'fish' in o.name else 'steak'
            m.box((-.955,-.70,0),(.955,.48,3.28),{-2:tile,-1:'CoolerEdge',1:'CoolerEdge',3:pearl,0:steel})
            recess(m,tile,0,-.81,1.58,1.72,2.63,.13,.115,teal)
            for k in sides:
                m.front(k*.769,-.926,1.59,.094,.569,.14,tile,steel,.025)
            for i in range(4):
                z=.416+i*.567
                m.front(0,-.748,z,1.49,.074,.059,tile,steel)
                for k in sides:
                    # Raised fronts give the stock depth behind the transparent pane.
                    m.front(k*.343,-.743,z+.238,.58,.346 if tile=='steak' else .285,.05,tile,teal,.109)
            m.front(0,-.889,3.04,.835,.42,.20,tile,teal,.065)
            for i in range(7):oval(m,(i*.26-.78,-.59,3.28),(.209,.249,.145),snow)
        m.swap(o)
    for o in named('Supply •'):
        m=Low()
        if 'sealed' in o.name:
            m.box((-.571,-.5,0),(.571,.5,.89),{-2:'sealed',3:'sealedTop',0:'sealedSide'})
            m.front(0,-.577,.425,.541,.499,.09,'sealed',dark,.053)
        elif 'pizza' in o.name:
            for j in range(4):
                u=.096*sin(j*4)
                z=.202*j
                m.box((u-.52,-.45,z+.01),(u+.52,.45,z+.201),{-2:'pizza',3:'pizzaTop' if j==3 else pearl,0:'pizzaSide'})
        else:
            m.box((-.884,-.49,.013),(.884,.49,.79),{-2:'lettuce',0:teal})
            m.box((-.923,-.518,.71),(.923,.518,.865),{-2:'lettuce',3:'91BBE9',0:steel})
            for i in range(2):
                for j in range(3):
                    x,y,z=(j-1)*.551+.063*i,.206-.43*i,.959+.026*(1-i)
                    if 'lettuce' in o.name:
                        oval(m,(x,y,z+.095),(.176,.156,.184),('468036','75BD3C','B6EC60'),7,True)
                        for k in range(4):
                            oval(m,(x+.125*cos(k*pi/2),y+.125*sin(k*pi/2),z+.032+.03*cos(k*4)),
                                 (.122,.122,.19),('387645','6BBE34','9DDC53'),5,True)
                    elif 'fish' in o.name:
                        oval(m,(x,y,z),(.277,.174,.182),('86AFE0','5785BE','96C3F7'),8,True)
                        oval(m,(x-.136,y-.14,z+.01),(.039,.042,.044),(dark,)*3,5)
                        m.face([(x+.14,y,z),(x+.34,y,z-.154),(x+.34,y,z+.167)],steel)
                    else:
                        oval(m,(x,y,z),(.281,.218,.204),('B4294E','D9415A','FC8798'),8,True)
                        oval(m,(x,y-.195,z),(.206,.061,.118),('F1B8A0','CE365C','FFACA0'),8,True)
                        oval(m,(x,y-.215,z),(.059,.046,.048),(pearl,)*3)
            for j in range(7):
                oval(m,(.27*j-.81,-.453,.87),(.19,.168,.104),snow,5)
        m.swap(o)
    for o in named('Hook rail'):
        m=Low()
        m.box((-1,-.068,2.845),(1,.068,2.975),{-2:steel,3:pearl,0:dark})
        for k in sides:
            m.box((k*.91-.084,0,2.82),(k*.91+.084,.45,3),steel)
        for i in (-1,0,1):
            x=.631*i
            cylinder(m,x,0,2.751,.029,.387,steel,6)
            if 'fish' in o.name:
                oval(m,(x,0,2.17),(.206,.161,.51),('5482BA','77ACDD','C2DCFD'),9,True)
                oval(m,(x+.066,-.061,2.15),(.135,.119,.404),('94B5E5','BDDEFF','E9F8FF'),7,True)
                oval(m,(x-.052,-.15,2.39),(.046,.036,.05),(dark,)*3)
                m.face([(x,0,1.94),(x-.177,-.05,1.491),(x,0,1.555),(x+.177,.05,1.491)],steel)
            else:
                oval(m,(x,0,2.18),(.266,.216,.423),('9F224B','D64259','F86976'),10,True)
                cylinder(m,x,0,2.43,.107,.253,'C33954')
                cylinder(m,x,0,2.56,.116,.048,'FFC37B')
                for r,y,col in [(.227,-.174,pearl),(.186,-.197,'D73B59'),(.042,-.23,pearl)]:
                    oval(m,(x,y,2.047),(r,.076,r),(col,)*3,9,True)
        m.swap(o)


def soda():
    # The display and pickup pocket use the back plane for the art.
    # Split the front panel around them so the bottles are visible from oblique views.
    m=Low()
    m.box((-1.03,-.39,.012),(1.03,.633,2.78),{-2:'Cola',1:'ColaEdge1',-1:'ColaEdge-1',0:teal})
    for a,b in [(-1.03,-.824),(.266,1.03)]:
        m.front((a+b)/2,-.739,1.469,b-a,2.53,.355,'Cola','AEC6DB')
    for a,b in [(.20,.42),(.862,1.052),(2.396,2.73)]:
        m.front(-.279,-.739,(a+b)/2,1.09,b-a,.355,'Cola',teal)
    m.front(0,-.789,.176,2.11,.34,.402,'Cola',dark,.061)
    m.front(0,-.88,2.937,1.963,.824,.974,'Cola',teal,.16)
    m.front(.642,-.939,1.814,.473,1.47,.208,'Cola',dark,.064)
    recess(m,'Cola',-.279,-.856,1.726,1.433,1.697,.133,.173,teal)
    recess(m,'Cola',-.279,-.876,.643,1.127,.615,.492,.076,dark)
    m.front(-.279,-.737,.637,.982,.461,.35,'Cola',dark)
    m.front(-.279,-.963,.442,.97,.068,.245,'Cola',steel)
    for z in (1.046,1.731,2.411):
        m.front(-.279,-.817,z,1.124,.064,.446,'Cola','70B2EE')
    for i in range(9):oval(m,(i*.214-.856,-.685,3.326),(.171,.224,.128),snow)
    for i in range(3):oval(m,(-.862+i*.164,-.779,.036),(.171,.152,.126),snow)
    m.swap(O['Cola • enamel'])
    remove([O['Frost'],O['Cola'],*named('Snow • cola')])
    q=Low()
    q.front(-.279,-.861,1.727,1.088,1.352,0,glass,None,.061)
    q.swap(O['Cola • enamel • pane'])
    q=Low()
    def ring(rad,t):
        return [(x,t,z) for x,z,_ in circle(12,rad,0)]
    q.band(ring(.142,0),ring(.142,-.09),'237ED7')
    q.band(ring(.142,-.09),ring(.12,-.125),'Button')
    q.face(ring(.12,-.125),'Button')
    q.swap(O['FrostCola_Button'])
    q=Low()
    profile=[(.088,-.279),(.12,-.209),(.12,.046),(.101,.135),(.06,.194),(.07,.238),(.07,.28)]
    for (r,z),(r2,z2) in zip(profile,profile[1:]):
        q.band(circle(12,r,z),circle(12,r2,z2),'Bottle')
    q.face(circle(12,.07,.28),'4290F1')
    q.face(circle(12,.088,-.279)[::-1],'155CB5')
    bottle=q.data('FrostCola_Bottle')
    for o in named('FrostCola_Bottle','FrostCola_Dispensed'):
        o.modifiers.clear()
        o.data=bottle


def flake(m,x,y,z,r):
    for i in range(6):
        c,s=cos(tau*i/6),sin(tau*i/6)
        def line(t,k,u,v,width):
            dx,dz=u-t,v-k
            f=width/math.hypot(dx,dz)
            pts=[]
            for a,b,h in [(t,k,-1),(u,v,-1),(u,v,1),(t,k,1)]:
                w,l=a-h*f*dz,b+h*f*dx
                pts.append((x+r*(c*w-s*l),y,z+r*(s*w+c*l)))
            m.face(pts if y<0 else pts[::-1],plasma)
        line(0,0,1,0,.07)
        for k in sides:line(.48,0,.8,k*.27,.054)


drum_tiles={}


def drum(m,a,b,color,material=None):
    # Compact wrap textures for the cylindrical parts. Both sides face a doorway.
    # Highlights and contact darkening are stored in the spare part of CryoDetails.
    if color not in drum_tiles:
        i=len(drum_tiles)
        assert i<12
        x,y=832+300*(i%4),1516+102*(i//4)
        v,u=np.mgrid[0:1:94j,0:1:292j]
        t=tau*u
        if material:
            glow=np.exp(-9*v)+np.exp(-9*(1-v))
            stripes=np.maximum(0,np.cos(8*t))**18
            gain=.50+.32*v+.29*glow+.14*stripes
        else:
            gain=.81+.09*np.cos(2*t)+.06*np.cos(6*t)+.085*v-.24*np.exp(-15*(1-v))-.11*np.exp(-18*v)
            gain+=.08*np.exp(-((v-.93)/.044)**2)
        rgb=np.array(tuple(bytes.fromhex(color)))/255
        patch=np.clip(rgb*gain[:,:,None],0,1)
        prop.rgb[y:y+102,x:x+300,:3]=np.pad(patch,((4,4),(4,4),(0,0)),mode='edge')
        drum_tiles[color]=(x+4.5,y+4.5)
    x,y=drum_tiles[color]
    for i in range(len(a)):
        j=(i+1)%len(a)
        uv=[((x+291*u/len(a))/2048,(y+93*v)/2048)
            for u,v in [(i,0),(i+1,0),(i+1,1),(i,1)]]
        m.face([a[i],a[j],b[j],b[i]],material or prop.mat,uvs=uv)


def lathe(m,profile,tile):
    # Map top-facing ledges onto the high model. Side bands use shaded atlas chips.
    for (r,z,_),(r2,z2,key) in zip(profile,profile[1:]):
        a,b=circle(24,r,z),circle(24,r2,z2)
        if z==z2:
            m.band(a,b,tile if r2<r else dark)
        else:
            drum(m,a,b,key)
    m.face(b,tile)
    m.face(circle(24,*profile[0][:2])[::-1],dark)


def generator():
    m=Low()
    lathe(m,[(1.81,.004,None),(1.81,.15,dark),(1.85,.15,None),(1.85,.27,'7B9BC4'),
             (1.68,.27,None),(1.68,.592,'226487'),(1.55,.592,None),(1.55,.72,pearl),
             (1.15,.72,None),(1.15,.85,steel),(1.05,.85,None),(1.05,.926,'3295C1')],'Base')
    m.swap(O['Compressor • base'])
    m=Low()
    lathe(m,[(1.074,1.99,None),(1.074,2.14,teal),(1.22,2.14,None),(1.22,2.456,'FAE6CF'),
             (1.191,2.48,pearl),(1.083,2.48,None),(1.083,2.552,'7296BD'),(.764,2.552,None),
             (.66,2.752,steel),(.58,2.752,None),(.58,2.842,'FF9037'),(.49,2.842,None),(.49,2.891,dark)],'Lid')
    for i in range(4):
        t=i*tau/4+pi/4
        x,y=1.08*cos(t),1.08*sin(t)
        drum(m,circle(10,.173,.915,x,y),circle(10,.173,1.965,x,y),'7FBBE5')
        for h in (.94,1.932):cylinder(m,x,y,h,.222,.218,steel,8)
    for k in sides:
        m.box((-.452,k*1.193-.075,2.206),(.452,k*1.193+.075,2.442),teal)
    m.swap(O['Cryo • suspended pump'])
    m=Low()
    m.band(circle(24,.917,.89),circle(24,.917,2.044),glass)
    m.swap(O['Compressor • base • pane'])
    for o in named('Cold return'):
        k=1 if max(v.co.x for v in o.data.vertices)>0 else -1
        m=Low()
        # Sweep a single octagonal elbow instead of overlapping spheres and segments.
        def profile(x,z,a):
            return [(k*(x+.175*sin(t)*sin(a)),.175*cos(t),z+.175*sin(t)*cos(a))
                    for t in (tau*i/8 for i in range(8))]
        a=profile(1.04,1.91,0)
        for x,z,t in [(1.46+.33*sin(t),1.58+.33*cos(t),t) for t in [i*pi/8 for i in range(5)]]+[(1.79,.335,pi/2)]:
            b=profile(x,z,t)
            for i,c in enumerate(('5086B5','72C4EB','ADE4FF','83CBF1','5789B4','2A537D','24527A','316592')):
                face=[a[i-1],a[i],b[i],b[i-1]]
                m.face(face if k>0 else face[::-1],c)
            a=b
        for z,r,h,c in [(.23,.318,.43,dark),(.465,.258,.1,steel),(1.39,.202,.16,teal)]:
            cylinder(m,k*1.79,0,z,r,h,c,10)
        m.swap(o)
    for prefix,tiers in [('Snow cap',[(1.318,.73,.182),(1.735,.055,.286)]),
                         ('Cryo • upper frost',[(1.05,2.51,.17)])]:
        parts=named(prefix)
        m=Low()
        for radius,height,size in tiers:
            for i in range(4):
                for j in range(6):
                    a=i*pi/2+j*.158+.14
                    oval(m,(radius*cos(a),radius*sin(a),height),(size*1.12,size,.125+.033*sin(i+5*j)),snow,6)
        m.swap(parts[0])
        remove(parts[1:])
    for o in named('Controller shell'):
        m=Low()
        m.front(0,-.309,.48,1.337,.829,.522,'Control',steel,.123)
        m.swap(o)
    for o in named('Release • thermal lock'):
        m=Low()
        m.front(0,-.175,0,.47,.58,.319,'Clamp','D3652A',.069)
        m.front(0,.144,0,.47,.58,0,'B25327',None,.069)
        for j in (-1,0,1):m.front(0,-.185,.083*j,.19,.037,0,plasma,None)
        m.swap(o)
    for o in named('Cryo • diagnostics'):
        m=Low()
        flake(m,-.281,-.333,.48,.156)
        for j in range(5):m.front(-.049+.108*j,-.33,.48,.07,.309,0,plasma,None,.017)
        m.swap(o)
    m=Low()
    for k in sides:cylinder(m,k*1.79,0,1.08,.187,.433,plasma,12)
    m.swap(O['LED • coils and status'])
    m=Low()
    drum(m,circle(24,.709,.894),circle(24,.709,2.045),'32CFFF',coolant)
    for i in range(20):
        a=i*tau/20
        x,y,z=.792*cos(a),.792*sin(a),1.468+.37*sin(7*a+.25)
        r=.014+.01*cos(3*a)
        m.face([(x+r*sin(a),y-r*cos(a),z),(x,y,z-r),(x-r*sin(a),y+r*cos(a),z),(x,y,z+r)],plasma)
    for z in (.963,1.986):m.band(circle(24,.873,z-.045),circle(24,.873,z+.045),plasma)
    for k in sides:
        flake(m,0,k*.939,1.475,.411)
        m.box((-.378,k*1.282-.017,2.267),(.378,k*1.282+.017,2.381),plasma)
    m.swap(O['Cryo • illuminated drum'])
    # Keep the existing status tracks, with a low ambient term for the unlit preview.
    for mat,tint in [(plasma,(.06,.86,1,1)),(coolant,(.015,.32,.88,1))]:
        tree=mat.node_tree
        src=next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
        out=next(n for n in tree.nodes if n.type=='OUTPUT_MATERIAL')
        em=tree.nodes.new('ShaderNodeEmission')
        em.inputs[0].default_value=tint
        if mat==coolant:
            prop.cool=tree.nodes.new('ShaderNodeTexImage')
            prop.cool.location=(-352,0)
            tree.links.new(prop.cool.outputs[0],em.inputs[0])
        old=src.inputs['Emission Strength']
        values=[]
        for f in (1,48,54,82,109,130,145,180,192):
            S.frame_set(f)
            values.append((f,.07+.78*old.default_value))
        tree.animation_data_clear()
        tree.nodes.remove(src)
        animate(em.inputs[1],values)
        tree.links.new(em.outputs[0],out.inputs[0])
    S.frame_set(1)
    # A thin, blue-tinted film visible in both Cycles and Material Preview.
    glass.node_tree.nodes.clear()
    tree=glass.node_tree
    tr=tree.nodes.new('ShaderNodeBsdfTransparent')
    tr.location=(-300,120)
    em=tree.nodes.new('ShaderNodeEmission')
    em.inputs[0].default_value=(.105,.52,1,1)
    em.location=(-300,-80)
    mix=tree.nodes.new('ShaderNodeMixShader')
    mix.inputs[0].default_value=.103
    out=tree.nodes.new('ShaderNodeOutputMaterial')
    out.location=(240,0)
    tree.links.new(tr.outputs[0],mix.inputs[1])
    tree.links.new(em.outputs[0],mix.inputs[2])
    tree.links.new(mix.outputs[0],out.inputs[0])
    glass.surface_render_method='BLENDED'
    glass.use_transparency_overlap=True
    breath=bpy.data.materials['Cryo • cold breath']
    next(n for n in breath.node_tree.nodes if n.type=='EMISSION').inputs[1].default_value=.86


def batch_stock():
    # One opaque stock mesh and one pane group per wall, in the wall's local space.
    stock=bpy.data.collections['04 • Cold chain']
    for parent in {o.parent for o in stock.objects}:
        for pane in (False,True):
            parts=[o for o in stock.objects if o.parent==parent and ('pane' in o.name)==pane]
            if len(parts)<2:continue
            parts.sort(key=lambda o:o.name)
            bpy.ops.object.select_all(action='DESELECT')
            for o in parts:o.select_set(True)
            bpy.context.view_layer.objects.active=parts[0]
            bpy.ops.object.join()
            parts[0].name=('Glazing • ' if pane else 'Stock • ')+parent.name


def verify():
    sys.path.insert(0,str(Path(__file__).resolve().parent))
    import cryo_motion
    cryo_motion.validate(S)
    assert len([o for o in O if o.get('slotOnly')])==4
    button=O['FrostCola_Button']
    drink=O['FrostCola_Dispensed']
    assert len([o for o in O if o.type=='MESH' and o.data==drink.data])==7
    S.frame_set(1)
    orig=button.location.copy()
    assert drink.scale.x==0
    S.frame_set(10)
    assert abs(button.location.y-orig.y-.076)<.001
    S.frame_set(38)
    assert drink.scale.x==1 and abs(drink.location.z-.6)<.001
    S.frame_set(82)
    assert drink.scale.x==0
    assert len(named('Inspection • blue glass'))==2
    assert len(named('Release • thermal lock'))==4
    assert not any(o.type=='LIGHT' for o in O)
    active=triangle_count()
    assert active<25000,active
    for o in O:
        if o.type=='MESH':
            assert o.data.uv_layers.active and not o.modifiers,o.name
            for m in o.data.materials:
                for n in m.node_tree.nodes:
                    if n.type=='TEX_IMAGE':assert n.image and n.image.packed_file,o.name
    led=next(n for n in plasma.node_tree.nodes if n.type=='EMISSION')
    assert led.inputs[1].default_value>2
    S.frame_set(168)
    assert led.inputs[1].default_value<.1
    assert all(o.location.z<.31 for o in named('Release • thermal lock'))
    S.frame_set(216)
    leaves=[o for o in O if o.get('voxel_grid')]
    assert len(leaves)==4 and all(abs(o.location.x)>3.2 for o in leaves)
    S.frame_set(240)
    assert all(abs(abs(o.location.x)-1.125)<.001 for o in leaves)
    S.frame_set(82)
    print('VERIFY triangles',active,'objects',len(O),'materials',len(bpy.data.materials),flush=True)


def finish():
    S.name='Cryo Storage • Mobile'
    S.camera=O['01 • From core']
    S.frame_set(82)
    S.compositing_node_group=None
    S.view_settings.view_transform='Standard'
    S.view_settings.exposure=0
    S.render.resolution_x,S.render.resolution_y=1600,900
    S.render.resolution_percentage=100
    S.render.filepath='//'
    S.render.film_transparent=False
    S.cycles.samples=24
    S.cycles.preview_samples=2
    S.cycles.use_denoising=False
    S.cycles.use_preview_denoising=False
    S.cycles.max_bounces=1
    S.cycles.transparent_max_bounces=18
    S.cycles.device='CPU'
    S.render.image_settings.color_mode='RGB'
    for screen in bpy.data.screens:
        for a in screen.areas:
            if a.type!='VIEW_3D':continue
            space=a.spaces.active
            space.camera=S.camera
            space.region_3d.view_perspective='CAMERA'
            space.region_3d.view_camera_zoom=8
            space.region_3d.view_camera_offset=(0,0)
            space.overlay.show_overlays=False
            space.shading.type='MATERIAL'
            space.shading.use_scene_world=True
            space.shading.use_scene_lights=True
            space.shading.show_cavity=False
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active=None
    bpy.data.orphans_purge(do_recursive=True)
    bpy.context.view_layer.update()
    verify()
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT),compress=True)


def previews():
    gpu()
    S.render.use_persistent_data=True
    for key,index,f in [('entry',1,82),('reverse',2,82),('unit',5,82),('cola',3,38),
                        ('window',4,82),('aisle',6,82),('broken',5,168),('open',2,217)]:
        S.camera=next(o for o in O if o.type=='CAMERA' and o.name.startswith(f'{index:02} •'))
        S.frame_set(f)
        S.render.resolution_x,S.render.resolution_y=(1056,1280) if index==3 else (1440,810)
        S.render.filepath=str(PRE/f'cryo-mobile-{key}.png')
        bpy.ops.render.render(write_still=True)


remove([o for o in O if o.type=='LIGHT'])
shell()
stock()
batch_stock()
soda()
generator()
for sheet in (deck,hull,roof,prop):sheet.save()
prop.spill.image=prop.tex.image
prop.cool.image=prop.tex.image
finish()
if '--preview' in sys.argv:previews()
