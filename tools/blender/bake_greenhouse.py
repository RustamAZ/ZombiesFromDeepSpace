"""Blender -b art/models/Greenhouse_High.blend -P tools/blender/bake_greenhouse.py -- --preview
--capture prepares the projection cache only. --reuse skips capture on an unchanged source.
"""
import bpy
import sys
import math
import tempfile
import numpy as np
from math import sin,cos,tau,pi
from pathlib import Path
from mathutils import Vector as V, Matrix
from mathutils.geometry import normal

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(Path(__file__).resolve().parent))
ART=ROOT/'art/models'
OUT=ART/'Greenhouse_Mobile.blend'
TEX=ART/'Greenhouse_Textures'
PREVIEW=ROOT/'docs/previews'
SC=bpy.context.scene
if not bpy.app.background or 'PumpkinStation_4' not in SC.objects or Path(bpy.data.filepath)==OUT:
    raise RuntimeError('Load the high-detail greenhouse in background mode.')
SC.frame_set(1)
src=Path(bpy.data.filepath)
CACHE=Path(tempfile.gettempdir())/('greenhouse-3d-projections-'+str(src.stat().st_mtime_ns))
CACHE.mkdir(exist_ok=True)
TEX.mkdir(exist_ok=True)
obs=SC.objects
source=[o for o in obs if o.type=='MESH']
def named(*prefix):
    return [o for o in source if o.name.startswith(prefix)]
X,Y,Z=[V(v) for v in Matrix.Identity(3)]
sides=(-1,1)
views={}
class View:
    def __init__(self,key,group,center,u,v,w,h,density,local=None):
        self.key=key
        self.group=set(group)
        assert self.group,key
        self.path=CACHE/(key+'.png')
        self.p=V(center)
        self.u,self.v=u,v
        self.w,self.h=[2*math.ceil(a*density/2) for a in (w,h)]
        self.d=density
        self.local=local.matrix_world.copy() if local else Matrix.Identity(4)
        views[key]=self

    def uv(self,p):
        d=V(p)-self.p
        return self.tile(.5+self.u.dot(d)*self.d/self.w,.5+self.v.dot(d)*self.d/self.h)

    def capture(self,cam):
        for o in source:
            o.visible_camera=o in self.group
        b=Matrix((self.u,self.v,self.u.cross(self.v))).transposed().to_4x4()
        b.translation=self.p+self.u.cross(self.v)*4
        cam.matrix_world=self.local@b
        cam.data.ortho_scale=max(self.w,self.h)/self.d
        SC.render.resolution_x,SC.render.resolution_y=self.w,self.h
        SC.render.filepath=str(self.path)
        bpy.ops.render.render(write_still=True)

View('Deck',named('Deck •','Turret 0'),(0,0,0),X,Y,18.1,24.1,83)
View('Stencil',[obs['Plant 02 • floor stencil']],(-5.1,0,0),X,Y,2.52,2.85,105)
for s in sides:
    end='Reactor' if s>0 else 'Boarding'
    wall=named(end+' • portal')
    View(end,wall,(0,12*s,3.5),s*X,Z,18.12,7.14,80)

    View('Sill'+str(s),[obs['Sill • '+str(s)]],(9*s,0,.56),-s*Y,Z,24.04,1.18,81)
    View('Roof'+str(s),[obs['Ceiling • coffer '+str(s)]],(s*4.62,0,6.7),Y,X,24.1,3.81,75)

cab=obs['Soda_Cabinet']
View('Citrus',[cab],(0,0,1.33),X,Z,1.88,2.71,270,cab)
for s in sides:
    View('Side'+str(s),[cab],(0,-.08,1.33),s*Y,Z,1.13,2.71,149,cab)
for key,name,w,h,d in [('Button','Soda_Button',.36,.55,392),('Can','Soda_Can',.21,.32,590)]:
    o=obs[name]
    View(key,[o],(0,0,0),X,Z,w,h,d,o)
station=obs['PumpkinStation_4']
bed=[o for o in source if o.parent==obs['Pumpkin • intact'] and o.name.startswith('Planter')]
View('Bed',bed,(0,0,1.05),X,Z,2.17,2.16,326,station)
View('Earth',bed,(0,0,0),X,Y,2.22,1.86,241,station)
fruit=obs['PumpkinFruit_4']
View('Red',[fruit],(0,0,.03),X,Z,1.09,.79,404,fruit)
View('Crown',[fruit],(0,0,0),X,Y,1.08,.94,284,fruit)
for key,name in [('Fan','Pumpkin • red foliage'),('Sprout','Pumpkin • sprout')]:
    o=next(o for o in source if o.name.startswith(name) and o.parent.name==('Growth • 4' if key=='Fan' else 'Growth • 1'))
    View(key,[o],(0,0,.44),X,Z,1.66,.97,232,o)

def gpu():
    prefs=bpy.context.preferences.addons['cycles'].preferences
    for device in ('OPTIX','CUDA','METAL','HIP'):
        try:
            if any(d.type==device for d in prefs.get_devices_for_type(device)):
                prefs.compute_device_type=device
                for d in prefs.devices: d.use=d.type==device
                SC.cycles.device='GPU'
                return
        except (RuntimeError,TypeError):
            continue

def capture():
    gpu()
    cam=bpy.data.objects.new('Projector',bpy.data.cameras.new('Bake'))
    SC.collection.objects.link(cam)
    SC.camera=cam
    cam.data.type='ORTHO'
    cam.data.clip_start=.01
    r=SC.render
    r.use_persistent_data=True
    r.resolution_percentage=100
    r.film_transparent=True
    r.image_settings.file_format='PNG'
    r.image_settings.color_mode='RGBA'
    SC.cycles.samples=12
    SC.cycles.max_bounces=4
    SC.cycles.use_denoising=True
    # Leave movable parts out of architectural shadows. Restore them for their own views.
    movable=[o for o in source if any(c.name[0:2] in ('1 ','2 ','3 ','4 ') for c in o.users_collection)]
    for o in movable: o.hide_render=True
    for v in views.values():
        if v.key=='Bed':
            # Project only the soil. All flowers and rosettes have their own geometry.
            import bmesh
            soil=next(o for o in bed if 'daisies' in o.name)
            soil.data=soil.data.copy()
            bm=bmesh.new()
            bm.from_mesh(soil.data)
            bm.faces.ensure_lookup_table()
            bmesh.ops.delete(bm,geom=bm.faces[88*10*6:],context='FACES')
            bm.to_mesh(soil.data)
            bm.free()
            for o in movable: o.hide_render=o.name.startswith('Pumpkin • expression')
        if v.key=='Earth':
            for o in bed:
                if 'canopy' in o.name or 'Crown' in o.name: o.hide_render=True
        if v.key=='Red':
            for o in bed: o.hide_render=False
        v.capture(cam)

    # Reload before building so none of the temporary visibility changes can leak.
    bpy.ops.wm.open_mainfile(filepath=str(src))
    bpy.context.scene.frame_set(1)

if '--reuse' not in sys.argv:
    capture()
if '--capture' in sys.argv:
    sys.exit(0)
SC=bpy.context.scene
obs=SC.objects
source=[o for o in obs if o.type=='MESH']

def dilate(p):
    # Pad the artwork without expanding the cutout silhouette.
    mask=p[:,:,3]>.4
    rgb=p[:,:,:3]
    for _ in range(6):
        if mask.all(): break
        for axis in (0,1):
            m=mask.swapaxes(axis,0)
            a=rgb.swapaxes(axis,0)
            for direction in (1,-1):
                q=m[::direction]
                c=a[::direction]
                fill=q[:-1]&~q[1:]
                c[1:][fill]=c[:-1][fill]
                q[1:]|=fill


def baked_mat(im,cutout=False):
    m=bpy.data.materials.new(im.name+(' • leaves' if cutout else ' • lit'))
    m.use_nodes=True
    nd=m.node_tree.nodes
    link=m.node_tree.links.new
    nd.clear()
    tex=nd.new('ShaderNodeTexImage')
    tex.image=im
    tex.location=(-600,200)
    em=nd.new('ShaderNodeEmission')
    em.location=(-260,190)
    link(tex.outputs[0],em.inputs[0])
    output=nd.new('ShaderNodeOutputMaterial')
    output.location=(240,210)
    if cutout:
        t=nd.new('ShaderNodeBsdfTransparent')
        t.location=(-260,0)
        mix=nd.new('ShaderNodeMixShader')
        link(tex.outputs['Alpha'],mix.inputs[0])
        link(t.outputs[0],mix.inputs[1])
        link(em.outputs[0],mix.inputs[2])
        link(mix.outputs[0],output.inputs[0])
    else:
        link(em.outputs[0],output.inputs[0])
    nd.active=tex
    return m


class Page:
    def __init__(self,name,size=2048):
        self.size=size
        self.pixels=np.zeros((size,size,4),'f')
        self.used=[]
        self.image=bpy.data.images.new(name,size,size,alpha=True)
        self.image.colorspace_settings.name='Non-Color'
        self.solid=baked_mat(self.image)
        self.cutout=baked_mat(self.image,True)

    def put(self,key,x,y,turn=False):
        v=views[key]
        img=bpy.data.images.load(str(v.path),check_existing=False)
        img.colorspace_settings.name='Non-Color'
        assert tuple(img.size)==(v.w,v.h),key
        p=np.empty((v.h,v.w,4),'f')
        img.pixels.foreach_get(p.ravel())
        bpy.data.images.remove(img)
        dilate(p)
        if turn: p=p.transpose(1,0,2)
        r=x+p.shape[1]+8
        t=y+p.shape[0]+8
        assert r<=self.size and t<=self.size,(key,r,t)
        for a,b,c,d in self.used:
            assert x>=c or r<=a or y>=d or t<=b,(key,a,b,c,d)
        self.used.append((x,y,r,t))
        self.pixels[y:t,x:r]=np.pad(p,((4,4),(4,4),(0,0)),mode='edge')
        def tile(u,w):
            i=max(.5,min(v.w-.5,u*v.w))
            j=max(.5,min(v.h-.5,w*v.h))
            if turn: i,j=j,i
            return ((x+4+i)/self.size,(y+4+j)/self.size)
        v.tile=tile
        v.page=self

    def save(self):
        im=self.image
        has_alpha=im.name=='GreenhouseGarden'
        if not has_alpha:
            self.pixels[:,:,3]=1
        path=TEX/(im.name+('.png' if has_alpha else '.jpg'))
        im.pixels.foreach_set(self.pixels.ravel())
        im.filepath_raw=str(path)
        im.file_format='PNG' if has_alpha else 'JPEG'
        im.save()
        # A file image keeps the embedded PNG compressed and uses sRGB sampling.
        file=bpy.data.images.load(str(path),check_existing=False)
        file.pack()
        file.filepath='//'+TEX.name+'/'+path.name
        im.user_remap(file)
        bpy.data.images.remove(im)
        self.pixels=None


deck=Page('GreenhouseDeck')
deck.put('Deck',0,0)
deck.put('Roof-1',1514,0,True)
deck.put('Sill-1',1810,0,True)
deck.put('Sill1',1916,0,True)
hull=Page('GreenhouseHull')
for i,name in enumerate(('Boarding','Reactor')):
    hull.put(name,0,i*582)
hull.put('Roof1',0,1166)
hull.put('Citrus',0,1464,True)
hull.put('Side-1',744,1464)
hull.put('Side1',924,1464)
hull.put('Earth',1104,1464)
hull.put('Crown',1650,1464)
hull.put('Red',1462,666)
plants=Page('GreenhouseGarden',1024)
plants.put('Bed',0,0)
plants.put('Fan',0,720)
plants.put('Sprout',400,720)
plants.put('Stencil',720,0)
plants.put('Can',720,318)
plants.put('Button',860,318)

swatches={}
def tone(color):
    if color not in swatches:
        i=len(swatches)
        x,y=8*(i%250),1984+8*(i//250)
        assert y+8<=2048
        hull.pixels[y:y+8,x:x+8]=(*[v/255 for v in bytes.fromhex(color)],1)
        swatches[color]=((x+4)/2048,(y+4)/2048)
    return swatches[color]


class Mesh:
    def __init__(self):
        self.v=[]
        self.ids={}
        self.f=[]
        self.uv=[]
        self.materials=[]
        self.idx=[]

    def face(self,points,key,cut=False,project=None):
        if key in views:
            v=views[key]
            mat=v.page.cutout if cut else v.page.solid
            uv=[v.uv(project(p) if project else p) for p in points]
        else:
            mat=hull.solid
            uv=[tone(key)]*len(points)
        if mat not in self.materials: self.materials.append(mat)
        face=[]
        pairs=[]
        for p,q in zip(points,uv):
            p=tuple(round(c,6) for c in p)
            if p not in self.ids:
                self.ids[p]=len(self.v)
                self.v.append(p)
            i=self.ids[p]
            if i not in face:
                face.append(i)
                pairs.append(q)
        if len(face)<3: return
        self.f.append(face)
        self.idx.append(self.materials.index(mat))
        self.uv.extend(pairs)

    def bridge(self,bottom,top,key,caps=True):
        faces=[(bottom[j-1],bottom[j],top[j],top[j-1]) for j in range(len(top))]
        if caps: faces.extend((bottom[::-1],top))
        for face in faces:
            ink=key
            if isinstance(key,dict):
                n=normal([V(p) for p in face])
                a=max(range(3),key=lambda j:abs(n[j]))
                ink=key.get((a+1)*(1 if n[a]>0 else -1),key.get(0))
            if ink: self.face(face,ink)

    def box(self,a,b,key,cut=0):
        x,y,z=a
        w,d,h=b
        pts=[(x,y),(w,y),(w,d),(x,d)]
        if cut:
            k=cut
            pts=[(x+k,y),(w-k,y),(w,y+k),(w,d-k),(w-k,d),(x+k,d),(x,d-k),(x,y+k)]
        self.bridge([(u,v,z) for u,v in pts],[(u,v,h) for u,v in pts],key)

    def beam(self,a,b,w,d,color):
        a,b=V(a),V(b)
        axis=(b-a).normalized()
        u=(Y if abs(axis.y)<.9 else X)*(.5*w)
        v=axis.cross(u).normalized()*(d*.5)
        points=[a-u-v,a+u-v,a+u+v,a-u+v]
        self.bridge(points,[p+(b-a) for p in points],color)

    def data(self,name):
        me=bpy.data.meshes.new(name+' • mobile')
        me.from_pydata(self.v,[],self.f)
        me.update()
        for mat in self.materials: me.materials.append(mat)
        me.polygons.foreach_set('material_index',np.array(self.idx,'i'))
        layer=me.uv_layers.new(name='Atlas')
        layer.data.foreach_set('uv',np.asarray(self.uv,'f').ravel())
        assert not me.validate(),name
        return me

    def swap(self,o,world=False):
        o.modifiers.clear()
        if world:
            o.matrix_world=Matrix.Identity(4)
        o.data=self.data(o.name)
        return o

def drop(group):
    for o in group:
        source.remove(o)
        bpy.data.objects.remove(o,do_unlink=True)

def panel(m,x,y,z,w,h,key,along=X,cut=True,project=None):
    a=V((x,y,z))
    u=along*w*.5
    v=Z*h*.5
    m.face([a-u-v,a+u-v,a+u+v,a-u+v],key,cut,project)

def architecture():
    from greenhouse_passage import install_doors
    install_doors(SC,bpy.data.collections['11 • Preview doors | detachable'],mobile=True)
    m=Mesh()
    m.box((-9,-12,-.16),(9,12,0),{3:'Deck',0:'343443'})
    m.swap(named('Deck •')[0],True)
    drop(named('Deck • grated','Turret 0'))
    for o in named('Plant 0'):
        m=Mesh()
        m.face([(-1.26,-1.425,0),(1.26,-1.425,0),(1.26,1.425,0),(-1.26,1.425,0)],
               'Stencil',True,lambda p:V(p)-5.1*X)
        m.swap(o)
    for s in sides:
        # Keep the 4.2 m opening and both independent moving leaves.
        name='Reactor' if s>0 else 'Boarding'
        m=Mesh()
        def wall(u,v,d): return (s*u,s*(12-d),v)
        def block(x,a,w,h,d=.2):
            ring=[(x,a),(w,a),(w,h),(x,h)]
            front=[wall(u,v,d) for u,v in ring]
            back=[wall(u,v,-.22) for u,v in ring]
            m.face(front,name)
            m.bridge(back,front,'284850',False)
        for t in sides:
            block(t*2.1,0,t*2.63,3.0,.48)
            block(t*2.63,0,t*9,3.0)

        block(-9,3,9,3.92)
        outline=[(9,3.92),(8.46,5.19),(7.16,6.49),(6.22,6.96)]
        for (x,z),(q,h) in zip(outline,outline[1:]):
            m.face([wall(-x,z,.2),wall(x,z,.2),wall(q,h,.2),wall(-q,h,.2)],name)
        # Follow the full header outline so the light strip stays on one plane.
        rim=[(-2.59,3),(2.59,3),(2.59,3.25),(2.16,3.72),(-2.16,3.72),(-2.59,3.25)]
        back=[wall(x,z,.19) for x,z in rim]
        front=[wall(x,z,.48) for x,z in rim]
        m.face(front,name)
        m.bridge(back,front,'385258',False)
        m.swap(obs[name+' • portal and wall plating'],True)

        m=Mesh()
        def span(a,b,c,d,e,f,tex):
            m.box((min(s*a,s*d),b,c),(max(s*a,s*d),e,f),tex)
        span(8.67,-12,-.03,9.12,12,1.02,{0:'243D48',-s:'Sill'+str(s)})
        span(8.23,-12,.958,9.08,12,1.12,{0:'BA9589',-s:'Sill'+str(s),3:'FFD9BD'})
        m.swap(obs['Sill • '+str(s)],True)
        m=Mesh()
        span(2.94,-12,6.68,6.46,12,7.03,{0:'29434D',-3:'Roof'+str(s)})
        for x in (3.02,6.23):
            span(x-.16,-12,6.52,x+.16,12,6.71,{0:'DFAE99',-3:'Roof'+str(s)})
        m.swap(obs['Ceiling • coffer '+str(s)],True)
        m=Mesh()
        profile=[(9,1.04)]+outline
        for x,z in profile+[(9,3.19)]:
            span(x-.064,-12,z-.066,x+.06,12,z+.066,'425065')
        for i in range(17):
            y=i*1.5-12
            big=i%2==0
            for j,((x,z),(q,h)) in enumerate(zip(profile,profile[1:])):
                a=V((s*x,y,z)); b=V((s*q,y,h))
                if not big:
                    m.beam(a,b,.073,.085,'526178')
                    continue
                inward=V((s*(z-h),0,q-x)).normalized()
                m.beam(a,b,.26,.33,{0:'23565A',-3:'3E8381',-s:'377576'})
                if j==2:
                    u=(b-a).normalized()
                    pt=(a+b)*.5+inward*.198
                    m.beam(pt-u*.55,pt+u*.55,.39,.13,'CB7040')
                    pt+=inward*.076
                    m.beam(pt-u*.46,pt+u*.46,.29,.031,'FFEB96')
            for w,h,x,d,c in [(.19,.52,8.72,9.06,'E7B096'),(.138,.41,8.65,8.73,'BD682F'),
                              (.115,.388,8.628,8.66,'FF9B1A'),(.082,.352,8.609,8.64,'FFF6A3')]:
                k=w*.51
                rim=[(-w,-h+k),(-w+k,-h),(w-k,-h),(w,-h+k),(w,h-k),(w-k,h),(-w+k,h),(-w,h-k)]
                def edge(depth):
                    return [(s*depth,y+u,3.19+v) for u,v in rim]
                m.bridge(edge(d),edge(x),{0:'D68D61' if x==8.72 else c,-s:c},False)
                m.face(edge(x),c)
        m.swap(obs['Glazing • crossbars '+str(s)],True)
    drop(named('Glasshouse rib'))
    m=Mesh()
    for x in (-1.5,0,1.5):
        m.box((x-.066,-12,6.82),(x+.066,12,7.02),'455365')
    for i in range(-8,9):
        w=.059 if i%2 else .128
        m.box((-3,i*1.5-w,6.75),(3,i*1.5+w,6.98),'527376' if i%2==0 else '374457')
    m.swap(obs['Skylight • lattice'],True)

def pigment(mat,light):
    # Quantised lighting for small facets, using the existing opaque atlas.
    light=max(.3,round(light*12)/12)
    return bytes(min(255,round(255*(v*light)**(1/2.2))) for v in mat.diffuse_color[:3]).hex()


def foliage(o):
    # Read the blade strips in build_greenhouse.Foliage in their original local space.
    # Preserve the fold and arch of each leaf, the cup of each bloom and all stems.
    m=Mesh()
    me=o.data
    coords=[v.co.copy() for v in me.vertices]
    faces=[[coords[k] for k in f.vertices] for f in me.polygons]
    mats=[me.materials[f.material_index] for f in me.polygons]
    def strip(i):
        if i+7>=len(faces) or len(faces[i])!=4: return False
        a,b=faces[i:i+2]
        return a[3]==b[0] and a[2]==b[1]
    i=petals=pollen=0
    while i<len(faces):
        f=faces[i]
        mat=mats[i]
        if strip(i):
            base,mid,tip=f[3],faces[i+2][2],faces[i+6][2]
            if mat.name.startswith('Petal |'):
                petals+=1
                left,right=faces[i+4][1],faces[i+5][2]
                # Wider curved rim at the outer end of each petal.
                a,b=faces[i+6][1],faces[i+7][2]
                m.face([base,left,mid],pigment(mat,.89))
                m.face([base,mid,right],pigment(mat,.98))
                m.face([left,a,b,right,mid],pigment(mat,1.12))
            else:
                left,right=faces[i+2][1],faces[i+3][2]
                bright=.78+.15*(tip-base).normalized().z
                m.face([base,left,mid],pigment(mat,bright-.18))
                m.face([base,mid,right],pigment(mat,bright-.035))
                m.face([left,tip,mid],pigment(mat,bright+.10))
                m.face([mid,tip,right],pigment(mat,bright+.25))
            i+=8
            if i+2<len(faces) and mats[i].name=='Leaves | D3ED50' and not strip(i):
                i+=3
        elif mat.name=='Pollen':
            pollen+=1
            m.face(f,'FFB225' if i%8<4 else 'FFDF57')
            i+=1
        else:
            assert mat.name.startswith('Leaves |'),(o.name,i,mat.name)
            m.face(f,pigment(mat,.78))
            i+=1
    assert pollen%8==0 and petals*8==pollen*5,(o.name,petals,pollen)
    m.swap(o)
    o['flower_count']=pollen//8
    return pollen//8


def tank_badge(o):
    # Subdivide just the sprout along the seams of the 12-sided tank.
    import bmesh
    s=1 if o.name.startswith('Reactor') else -1
    bm=bmesh.new()
    bm.from_mesh(o.data)
    cx=-s*4.256-o.location.x
    def badge():
        return [f for f in bm.faces if o.data.materials[f.material_index].name=='Glow | mint'
                and abs(f.calc_center_median().x-cx)<.4]
    seams=sorted({round(v.co.x-cx,6) for f in bm.faces
                  if o.data.materials[f.material_index].name=='Glow | seedling'
                  for v in f.verts})
    for dx in seams[1:-1]:
        faces=badge()
        geom=faces+list({e for f in faces for e in f.edges})+list({v for f in faces for v in f.verts})
        bmesh.ops.bisect_plane(bm,geom=geom,plane_co=(cx+dx,0,0),plane_no=X,dist=.00001)
    for v in {v for f in badge() for v in f.verts}:
        x=abs(v.co.x-cx)
        depth=min((.443*cos(pi/12)-x*sin(a))/cos(a) for a in (0,pi/6,pi/3))
        v.co.y+=s*(.458-depth-.004)
    bm.to_mesh(o.data)
    bm.free()
    o.data.update()


def watering_handle(o):
    # Connect the four short cylinders with one continuous octagonal grip.
    import bmesh
    bm=bmesh.new()
    bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table()
    ends=[f for f in bm.faces if len(f.verts)==8 and abs(f.calc_center_median().y)<.005]
    assert len(ends)==8
    path=[f.calc_center_median() for f in ends[::2]]+[ends[-1].calc_center_median()]
    slot=ends[0].material_index
    bmesh.ops.delete(bm,geom=[v for f in ends for v in f.verts],context='VERTS')
    last=None
    for i,p in enumerate(path):
        a=(p-path[i-1]).normalized() if i else (path[1]-p).normalized()
        b=(path[i+1]-p).normalized() if i+1<len(path) else a
        tangent=(a+b).normalized()
        axis=tangent.cross(Y)/tangent.dot(a)
        row=[bm.verts.new(p+.052*(Y*cos(j*pi/4)+axis*sin(j*pi/4))) for j in range(8)]
        if last:
            for j in range(8):
                bm.faces.new([last[j-1],last[j],row[j],row[j-1]]).material_index=slot
        last=row
    bm.normal_update()
    bm.to_mesh(o.data)
    bm.free()
    o.data.update()


def garden_light(group,glow):
    # Sample nearby surfaces once. A small colour ramp per swatch stores the
    # resulting vertex shading in the existing hull UVs without a runtime light.
    from mathutils.bvhtree import BVHTree
    points=[]
    polygons=[]
    for o in group:
        offset=len(points)
        points.extend(o.matrix_world@v.co for v in o.data.vertices)
        polygons.extend(tuple(offset+i for i in p.vertices) for p in o.data.polygons)
    tree=BVHTree.FromPolygons(points,polygons)
    rays=[V((cos(t*2.4),sin(t*2.4),(t+.5)/8-1)).normalized() for t in range(16)]
    reverse={tuple(round(u*2048) for u in uv):k for k,uv in swatches.items()}
    offsets={}
    def ramp(color):
        if color not in offsets:
            i=len(offsets)
            x,y=744+24*(i%54),1928+8*(i//54)
            assert y+8<=1984 and all(x>=c or y>=d or y+8<=b or x+24<=a for a,b,c,d in hull.used)
            rgb=np.array(list(bytes.fromhex(color)))/255
            for j in range(24):
                t=np.clip((j-3)/17,0,1)
                hull.pixels[y:y+8,x+j,:3]=rgb*(.45+.55*t)
            offsets[color]=(x+3.5,y+4)
        return offsets[color]
    offset=0
    for o in group:
        me=o.data
        weight=.098 if 'flower_count' in o else .052
        if 'watering can' in o.name: weight=.036
        light=[]
        for v in me.vertices:
            p=points[offset+v.index]
            shade=0
            for d in rays:
                dist=tree.ray_cast(p+d*.003,d,.315)[3]
                if dist is not None: shade+=(1-dist/.315)**2*(1+.58*d.z)
            light.append(max(0,1.05-shade*weight))
        offset+=len(me.vertices)
        layer=me.uv_layers.active
        for f in me.polygons:
            if f.index in glow.get(o.name,()): continue
            key=tuple(round(u*2048) for u in layer.data[f.loop_start].uv)
            x,y=ramp(reverse[key])
            for i in f.loop_indices:
                a=light[me.loops[i].vertex_index]
                layer.data[i].uv=((x+17*min(1,a))/2048,y/2048)
    print('Garden shading ramps:',len(offsets))


def gardens():
    groups=named('Window garden ','Balcony blossoms','Reactor • nursery',
                 'Boarding • nursery','Corner • daisies')
    print('Flowers from high scene:',sum(foliage(o) for o in groups))
    # Keep the actual radial profiles, handles, shelves, pots and railings.
    props=named('Window boxes ','Balcony planter','Juliet','Reactor • propagation',
                'Boarding • propagation','Potting supplies','Sunshine •','Corner • nursery urns')
    glow={}
    for o in props:
        o.modifiers.clear()
        if 'watering can' in o.name: watering_handle(o)
        if 'propagation' in o.name: tank_badge(o)
        me=o.data
        uv=[]
        for f in me.polygons:
            mat=me.materials[f.material_index]
            if mat.name.startswith('Glow |'): glow.setdefault(o.name,set()).add(f.index)
            n=f.normal
            light=.78+.32*n.z+.23*n.x-.17*n.y
            if mat.name=='Glow | seedling':
                light=1.48-.81*abs(n.x)+.22*n.x
            elif mat.name.startswith('Glow |'):
                light=1.65
            elif 'watering can' in o.name:
                light=.93+.37*n.z+.31*n.x-.19*n.y
            uv.extend([tone(pigment(mat,light))]*len(f.vertices))
            f.material_index=0
        me.materials.clear()
        me.materials.append(hull.solid)
        layer=me.uv_layers.active or me.uv_layers.new()
        layer.name='Atlas'
        layer.data.foreach_set('uv',np.asarray(uv,'f').ravel())
    garden_light(groups+props,glow)


def bed_blossoms(m):
    # Sample the original bed's rosettes and daisy centres. Share one mesh across beds.
    me=named('Planter • soil, daisies')[0].data
    v=me.vertices
    cursor=88*70
    for side in sides:
        for i in range(32):
            a,l,c,r,b=[v[cursor+j].co for j in (0,98,108,105,196)]
            m.face([a,l,c],'759917')
            m.face([a,c,r],'86AB20')
            m.face([l,b,c],'B2CD2D')
            m.face([c,b,r],'C8E442')
            cursor+=15*14+12*6
        for radius in (.142,.086,.071):
            for j in range(6):
                top=v[cursor+96].co
                rim=[v[cursor+48+k].co for k in range(0,12,2)]
                for k in range(6):
                    light=k in (0,1,2)
                    color=('FFE354' if light else 'FFA220') if j==5 else ('FFFDF1' if light else 'FFDCCC')
                    m.face([rim[k-1],rim[k],top],color)
                    m.face([rim[k],rim[k-1],v[cursor].co],'F59920' if j==5 else 'FFA78C')
                cursor+=108
    assert cursor==len(v)

def vending():
    m=Mesh()
    paint={0:'462E31',-2:'Citrus',1:'Side1',-1:'Side-1',3:'FFC9A3'}
    m.box((-.83,-.231,.055),(.83,.41,2.483),paint,.039)
    for a,b in [(-.84,-.169),(.686,.84)]:
        m.box((a,-.498,.24),(b,-.21,2.25),paint)
    m.box((-.84,-.502,.07),(.84,-.214,.255),paint)
    m.box((-.84,-.506,.59),(.84,-.21,.728),paint)
    m.box((-.84,-.501,2.21),(.84,.392,2.505),paint,.07)
    m.box((-.52,-.539,2.399),(.52,-.216,2.614),{0:'E99757',-2:'Citrus'},.03)
    for x,z,w,h,r,d in [(.259,1.482,1.078,1.728,.103,.516),(.259,.424,.80,.423,.055,.545)]:
        a,b=x-w/2,x+w/2
        c,e=z-h/2,z+h/2
        for l,u,q,t in [(a,b,c,c+r),(a,b,e-r,e),(a,a+r,c+r,e-r),(b-r,b,c+r,e-r)]:
            m.box((l,-d,q),(u,-.22,t),{0:'624038',-2:'Citrus'})
    for i in range(3):
        z=.823+i*.471
        m.box((-.169,-.503,z-.061),(.687,-.224,z),{0:'A4674A',-2:'Citrus'})
    for x in (-.705,.705):
        m.box((x-.156,-.532,.005),(x+.156,.411,.217),paint,.04)
    m.swap(obs['Soda_Cabinet'])
    m=Mesh()
    m.box((-.161,-.052,-.253),(.161,.056,.253),{0:'DE6808',-2:'Button'},.019)
    m.swap(obs['Soda_Button'])
    m=Mesh()
    def rim(r,z):
        return [(r*cos(i*tau/10),r*sin(i*tau/10),z) for i in range(10)]
    for z,b,r,w in [(-.148,-.116,.068,.087),(-.116,.113,.087,.087),(.113,.148,.087,.067)]:
        m.bridge(rim(r,z),rim(w,b),'Can',False)
    for z in (-.148,.148): m.face(rim(.067,z),'D5B6A1')
    can=m.data('Citrus')
    for o in named('Soda_Can','Soda_Display','Soda_Dispensed'):
        o.modifiers.clear()
        o.data=can


def planter():
    m=Mesh()
    def loop(w,d,z):
        def power(t): return math.copysign(abs(t)**.56,t)
        return [(w*power(cos(i*pi/10)),d*power(sin(i*pi/10)),z) for i in range(20)]
    base=loop(.952,.706,.01)
    for w,d,z in [(1,.738,.06),(1,.739,.44),(1.034,.772,.49),(1.034,.772,.614),(.992,.734,.666)]:
        top=loop(w,d,z)
        for j in range(len(base)):
            face=[base[j-1],base[j],top[j],top[j-1]]
            if abs(sum(p[0] for p in face))>3.1:
                m.face(face,'Bed',False,lambda p:(.75+p[1]*.03,0,p[2]))
            else:
                m.face(face,'Bed')
        base=top
    m.face(base,'Earth')
    for a,b in [((-.92,.21,.65),(-.92,.21,1.56)),((-.92,.21,1.56),(-.54,.21,1.96)),
                ((-.54,.21,1.96),(.54,.21,1.96)),((.54,.21,1.96),(.92,.21,1.56)),
                ((.92,.21,1.56),(.92,.21,.65))]:
        axis=(V(b)-V(a)).normalized()
        m.beam(V(a)-axis*.028,V(b)+axis*.028,.222,.168,{0:'E9A68A',-2:'Bed',2:'Bed'})
    for w,z,h,y in [(.421,.269,.247,-.79),(.39,.443,.113,-.868),(.446,1.934,.114,-.045)]:
        k=h*.68
        edge=[(-w+k,-h),(w-k,-h),(w,-h+k),(w,h-k),(w-k,h),(-w+k,h),(-w,h-k),(-w,-h+k)]
        front=[(x,y,z+t) for x,t in edge]
        m.bridge(front,[(x,y+.14,z+t) for x,t in edge],'D98863',False)
        m.face(front,'Bed')
    bed_blossoms(m)
    data=m.data('Pumpkin • bed')
    for n in range(1,5):
        live=obs['Pumpkin • intact'] if n==4 else obs['PumpkinStation_'+str(n)]
        parts=[o for o in source if o.parent==live and o.name.startswith('Planter')]
        keep=next(o for o in parts if 'ceramic body' in o.name)
        keep.data=data
        keep.location=(0,0,0)
        drop([o for o in parts if o!=keep])


def expressions(o):
    # Subsample the original parametric patches identically in all five shape keys.
    old=o.data
    shapes=old.shape_keys
    action=shapes.animation_data.action
    selected=[]
    polys=[]
    uv=[]
    start=0
    def grid(n,m,nx,ny,color,wrap=False):
        nonlocal start
        stride=n if wrap else n+1
        rows=[]
        for j in range(ny+1):
            row=[]
            for i in range(nx if wrap else nx+1):
                row.append(len(selected))
                selected.append(start+stride*round(j*m/ny)+round(i*n/nx))
            rows.append(row)
        for a,b in zip(rows,rows[1:]):
            for i in range(nx):
                k=(i+1)%len(a)
                polys.append((a[i],a[k],b[k],b[i]))
                uv.extend([tone(color)]*4)
        start+=stride*(m+1)
    ink='3F1426'
    for _ in sides:
        grid(28,6,12,2,'FF8480',True)
        grid(32,8,14,2,ink)
        grid(32,8,14,2,'FFF1CD')
        grid(28,6,12,1,ink,True)
        grid(28,6,8,1,'FFF9DC',True)
        grid(28,2,14,1,ink)
    grid(40,4,22,1,ink)
    for _ in sides:
        grid(10,9,4,3,ink)
        grid(10,9,4,3,'FFEEC3')
    assert start==len(old.vertices)
    me=bpy.data.meshes.new(o.name)
    def coords(k):
        return [(k.data[i].co.x,k.data[i].co.y-.008,k.data[i].co.z) for i in selected]
    me.from_pydata(coords(shapes.key_blocks[0]),[],polys)
    me.materials.append(hull.solid)
    me.uv_layers.new(name='Atlas').data.foreach_set('uv',np.asarray(uv,'f').ravel())
    o.data=me
    for key in shapes.key_blocks:
        new=o.shape_key_add(name=key.name,from_mix=False)
        new.value=0.0
        new.data.foreach_set('co',np.asarray(coords(key),'f').ravel())
    ad=me.shape_keys.animation_data_create()
    ad.action=action
    ad.action_slot=action.slots[0]


def pumpkins():
    from greenhouse_pumpkin import fruit_surface
    m=Mesh()
    # Keep a greater density around the animated eyes and the fluted silhouette.
    levels=[-.344,-.324,-.29,-.24,-.17,-.10,-.04,.02,.08,.14,.196,.24,.28,.31,.334,.344]
    for a,b in zip(levels,levels[1:]):
        def row(z):
            return [fruit_surface(i*tau/40,z) for i in range(40)]
        m.bridge(row(a),row(b),'Red' if a<.28 else 'Crown',False)
    # Use the original pointed outlines of the leaf cap.
    high=obs['PumpkinFruit_3'].data.vertices
    for i in range(8):
        offset=160*57+i*(15*14+12*6)
        for j in (0,3,7,11):
            k={0:3,3:7,7:11,11:14}[j]
            for a,b in ((0,10),(10,7)):
                m.face([high[offset+14*t+u].co for t,u in ((j,a),(k,a),(k,b),(j,b))],'Crown')
    body=m.data('Pumpkin • fruit')
    for o in named('PumpkinFruit_'): o.data=body
    for o in named('Pumpkin • expression'): expressions(o)
    stem=Mesh()
    hi=named('Pumpkin • curled stem')[0].data.vertices
    for i in range(0,57,3):
        def loop(j): return [hi[j*16+k].co for k in (0,3,6,10,13)]
        stem.bridge(loop(i),loop(i+3),{0:'99BD1E',3:'DAE634',-3:'699719',-2:'C0D927'},False)
    stalk=stem.data('Tendril')
    for o in named('Pumpkin • curled stem','Pumpkin • young tendril'): o.data=stalk
    for label,key in [('red foliage','Fan'),('sprout','Sprout')]:
        m=Mesh()
        original=named('Pumpkin • '+label)[0].data.vertices
        for leaf in range(6 if key=='Fan' else 2):
            start=leaf*(14*15+12*6)
            for i in range(0,14,2):
                for a,b in [(0,10),(10,7)]:
                    m.face([original[start+t*14+u].co for t,u in
                            ((i,a),(i+2,a),(i+2,b),(i,b))],key)
        if key=='Sprout':
            m.beam((0,0,.001),(0,0,.619),.064,.067,'99C726')
        mesh=m.data(key)
        for o in named('Pumpkin • '+label): o.data=mesh

def palette(o):
    # Reuse the hull palette for animated surfaces, keeping bones and skin weights.
    me=o.data
    colors=[]
    for mat in me.materials:
        colors.append(np.array(mat.diffuse_color[:3]))
    coords=[]
    for p in me.polygons:
        shade=.62+.34*p.normal.z-.15*p.normal.y
        c=np.clip((colors[p.material_index]*shade)**(1/2.2)*255,0,255).astype('uint8')
        coords.extend([tone(bytes(c).hex())]*len(p.vertices))
        p.material_index=0
    me.materials.clear()
    me.materials.append(hull.solid)
    layer=me.uv_layers.active or me.uv_layers.new()
    layer.name='Atlas'
    layer.data.foreach_set('uv',np.asarray(coords,'f').ravel())


def effects():
    for ob in source:
        if ob.parent and ob.parent.type=='ARMATURE':
            palette(ob)
    for o in named('Bed • split base'):
        palette(o)
    for o in named('Bed • broken support','Bed • unlit lamp','Burst • chip','Fright • glint'):
        o.modifiers.clear()
        if 'glint' not in o.name: palette(o)
    m=Mesh()
    def loop(r,h):
        return [(r*.84*cos(t*tau/12),r*.59*sin(t*tau/12),h) for t in range(12)]
    m.bridge(loop(1,.085),loop(.82,.169),'67362D',False)
    m.face(loop(.82,.169),'502432')
    m.swap(named('Bed • spent')[0])
    m=Mesh()
    m.face([(-.14,0,0),(0,-.076,.042),(.14,0,0),(0,0,.085)],'A8D033')
    m.face([(.14,0,0),(0,.076,.042),(-.14,0,0),(0,0,.085)],'D2EA3A')
    leaf=m.data('Loose leaf')
    for o in named('Burst • leaf'): o.data=leaf
    from greenhouse_pumpkin import Surface
    for o in named('Burst • puff','Burst • flare'):
        mat=o.data.materials[0]
        g=Surface()
        # A scalloped shell replaces the six intersecting spheres of each puff.
        def cloud(a,b):
            t=pi*(b-.5)
            r=.704+.068*cos(5*tau*a)*cos(t)
            return r*cos(t)*cos(a*tau),r*sin(t),-r*cos(t)*sin(a*tau)
        g.grid(15,7,cloud,mat,True)
        me=bpy.data.meshes.new(o.name)
        me.from_pydata(g.v,[],g.f)
        me.materials.append(mat)
        for p in me.polygons: p.use_smooth=True
        o.data=me


def exterior():
    drop(named('Distant garden'))
    sky=ROOT/'public/assets/images/environment/space-panorama-voxel-v5-dense.png'
    img=bpy.data.images.load(str(sky),check_existing=True)
    img.pack()
    img.filepath='//../../'+sky.relative_to(ROOT).as_posix()
    world=SC.world
    nodes=world.node_tree.nodes
    nodes.clear()
    tex=nodes.new('ShaderNodeTexEnvironment')
    tex.image=img
    tex.interpolation='Closest'
    tex.location=(-360,0)
    out=nodes.new('ShaderNodeOutputWorld')
    world.node_tree.links.new(tex.outputs[0],out.inputs[0])
    for ob in list(SC.objects):
        if ob.type=='LIGHT' and not ob.name.startswith('Burst'):
            bpy.data.objects.remove(ob,do_unlink=True)
    with bpy.data.libraries.load(str(ART/'Reactor_Room_Mobile.blend')) as (_,dst):
        dst.materials=['Reactor • exterior glazing']
    glass=dst.materials[0]
    # Two interfaces on each closed pane. Keep the space backdrop legible.
    mix=next(n for n in glass.node_tree.nodes if n.type=='MIX_SHADER')
    mix.inputs[0].default_value=.035
    for o in named('Blue glass','Skylight • blue'):
        o.data.materials.clear()
        o.data.materials.append(glass)
    for o in named('Soda_Glass'):
        mat=o.data.materials[0]
        nd=mat.node_tree.nodes
        nd.clear()
        t=nd.new('ShaderNodeBsdfTransparent')
        t.inputs[0].default_value=(.94,.985,1,1)
        out=nd.new('ShaderNodeOutputMaterial')
        out.location=(260,0)
        mat.node_tree.links.new(t.outputs[0],out.inputs[0])


def lighting():
    # Project soft contact beneath the four installed bases, clear of the two empty pads.
    v=views['Deck']
    for station in named_stations():
        x,y,_=station.parent.location
        u,w=v.uv((x,y,0))
        cx,cy=round(2048*u),round(2048*w)
        j,i=np.mgrid[-130:130,-130:130]/v.d
        r=((i/.84)**4+(j/1.065)**4)**.25
        shadow=np.clip((1.36-r)/.41,0,1)**2
        deck.pixels[cy-130:cy+130,cx-130:cx+130,:3]*=1-.43*shadow[:,:,None]
    # One shared alpha tile for the moving visitor and for the brief orange floor glow.
    j,i=np.mgrid[-64:64,-64:64]/64
    for x,col,opacity in [(732,[.095,.055,.14],.65),(880,[1,.51,.06],.8)]:
        tile=plants.pixels[562:690,x:x+128]
        tile[:,:,:3]=col
        tile[:,:,3]=np.clip(1-i*i-j*j,0,1)**2*opacity
    def spot(name,parent,w,d,x,z):
        me=bpy.data.meshes.new(name)
        me.from_pydata([(-w,-d,z),(w,-d,z),(w,d,z),(-w,d,z)],[],[(0,1,2,3)])
        me.materials.append(plants.cutout)
        uv=me.uv_layers.new(name='Atlas')
        for k,(u,v) in enumerate(((0,0),(1,0),(1,1),(0,1))):
            uv.data[k].uv=((x+u*128)/plants.size,(562+v*128)/plants.size)
        o=bpy.data.objects.new(name,me)
        parent.users_collection[0].objects.link(o)
        o.parent=parent
        return o
    from greenhouse_pumpkin import size
    actor=obs['Visitor • approach']
    foot=spot('Visitor • contact',actor,.92,.99,732,0)
    # The visitor lifts off the deck during the burst.
    size(foot,[(1,1),(121,1),(122,0)])
    halo=spot('Burst light • deck',obs['PumpkinStation_4'],3.8,3.8,880,.006)
    size(halo,[(1,0),(119,0),(124,1),(130,.94),(140,0)])
    for name in ('Burst • citrus','Burst • rind','Burst • sorbet'):
        mat=bpy.data.materials[name]
        bsdf=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        # Compensate for switching from the filmic view to the display-ready atlases.
        ad=mat.node_tree.animation_data
        for fc in ad.action.layers[0].strips[0].channelbag(ad.action_slot).fcurves:
            if fc.data_path==bsdf.inputs['Emission Strength'].path_from_id('default_value'):
                for p in fc.keyframe_points: p.co.y*=.54
                fc.update()


def named_stations():
    return [obs[f'PumpkinStation_{n}'] for n in range(1,5)]


def finish():
    SC.name='Greenhouse • Mobile'
    for label,eye,target,lens in [
        ('door',(0,5.55,1.8),(0,12,1.8),26),
        ('exit',(1.5,-5.5,1.8),(0,-12,1.8),26),
        ('can',(-5.3,-5.65,1.83),(-6.82,-8.12,.98),25),
        ('tank',(2.10,-7.76,1.83),(4.36,-11.25,1.78),21),
        ('window',(6.49,-1.02,1.95),(8.64,.88,1.72),26)]:
        cam=bpy.data.objects.new('Detail • '+label,bpy.data.cameras.new(label))
        SC.collection.objects.link(cam)
        cam.location=eye
        cam.rotation_euler=(V(target)-cam.location).to_track_quat('-Z','Y').to_euler()
        cam.data.lens=lens
    SC.frame_set(1)
    SC.camera=obs['Entry • towards reactor']
    SC.view_settings.view_transform='Standard'
    SC.view_settings.exposure=0
    SC.render.resolution_x,SC.render.resolution_y=1600,900
    SC.render.resolution_percentage=100
    SC.render.filepath='//'
    SC.cycles.samples=16
    SC.cycles.preview_samples=3
    SC.cycles.use_denoising=False
    SC.cycles.use_preview_denoising=False
    SC.cycles.max_bounces=1
    SC.cycles.transparent_max_bounces=14
    SC.cycles.device='CPU'
    SC.render.image_settings.color_mode='RGB'
    for screen in bpy.data.screens:
        for a in screen.areas:
            if a.type!='VIEW_3D': continue
            space=a.spaces.active
            space.camera=SC.camera
            space.region_3d.view_perspective='CAMERA'
            space.region_3d.view_camera_zoom=6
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
    print('Total mesh triangles:',sum(len(o.data.loop_triangles) for o in SC.objects if o.type=='MESH'))
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT),compress=True)


def validate():
    assert len(named_stations())==4
    for i in range(1,7):
        assert obs[f'Plant {i:02} • floor stencil'].hide_render==(i not in (2,3))
    for f,disp,press in [(1,0,0),(9,0,.045),(20,1,0),(40,1,0),(59,0,0)]:
        SC.frame_set(f)
        assert abs(obs['Soda_Button'].location.y+.616-press)<.001
        assert abs(obs['Soda_Dispensed'].scale.x-disp)<.001
    for f,key in [(15,'Look left'),(30,'Blink'),(57,'Look right'),(101,'Fright')]:
        SC.frame_set(f)
        face=next(o for o in obs['PumpkinFruit_3'].children if o.data.shape_keys)
        assert face.data.shape_keys.key_blocks[key].value>.99
    for f in (1,63,125,164,186):
        SC.frame_set(f)
        assert abs(obs['PumpkinFruit_1'].parent.scale.x-{63:.66,125:1}.get(f,0))<.001
        assert abs(obs['Pumpkin • needs repair'].scale.x-int(f>=122))<.001
    SC.frame_set(125)
    assert abs(obs['Burst • streak'].scale.x-1.30)<.001
    SC.frame_set(1)


def movie():
    gpu()
    SC.camera=obs['Pumpkin • encounter']
    SC.render.use_persistent_data=True
    SC.render.resolution_x,SC.render.resolution_y=1152,648
    SC.render.resolution_percentage=100
    SC.cycles.samples=8
    SC.render.image_settings.media_type='VIDEO'
    SC.render.image_settings.file_format='FFMPEG'
    SC.render.ffmpeg.format='MPEG4'
    SC.render.ffmpeg.codec='H264'
    SC.render.filepath=str(PREVIEW/'greenhouse-mobile-encounter.mp4')
    bpy.ops.render.render(animation=True)


def preview():
    gpu()
    SC.render.use_persistent_data=True
    for name,prefix,frame in [('door','Detail • door',1),('exit','Detail • exit',1),
                             ('can','Detail • can',1),('tank','Detail • tank',1),
                             ('window','Detail • window',1),('entry','Entry •',1),('ripe','Pumpkin • portrait',1),
                             ('stages','Pumpkin • three beds',1),('soda','Citrus •',40),
                             ('scare','Pumpkin • encounter',62),('burst','Pumpkin • encounter',126),
                             ('broken','Pumpkin • encounter',188),('deck','Deck • planting',1)]:
        SC.frame_set(frame)
        SC.camera=next(o for o in SC.objects if o.type=='CAMERA' and o.name.startswith(prefix))
        SC.render.resolution_y=1600 if name=='deck' else 900
        SC.render.resolution_percentage=60 if '--draft' in sys.argv else 100
        SC.render.filepath=str(PREVIEW/f'greenhouse-mobile-{name}.png')
        bpy.ops.render.render(write_still=True)

if __name__=='__main__':
    architecture()
    gardens()
    vending()
    planter()
    pumpkins()
    effects()
    exterior()
    SC.render.image_settings.quality=94
    lighting()
    for page in (hull,deck,plants): page.save()
    validate()
    finish()
    if '--preview' in sys.argv: preview()
    if '--movie' in sys.argv: movie()
