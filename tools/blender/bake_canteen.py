"""Blender -b --factory-startup --python-exit-code 1 -P tools/blender/bake_canteen.py -- --preview

Use --capture to prepare Cycles projections only, --reuse to rebuild meshes from the same source.
Use --kiosk with Canteen_Kiosk_High.blend to reuse the existing room sheets and add the hatch.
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
TEX = ART / 'Canteen_Textures'
OUT = ART / 'Canteen_Mobile.blend'
SRC = ART / 'Canteen_High.blend'
kiosk='--kiosk' in sys.argv
if kiosk:
    sys.path.insert(0,str(Path(__file__).resolve().parent))
    import canteen_kiosk_mobile as diner
    SRC=ART/'Canteen_Kiosk_High.blend'
    OUT=ART/'Canteen_Kiosk_Mobile.blend'
PRE = ROOT / 'docs/previews'
if not bpy.app.background:
    raise RuntimeError('Use a fresh Blender background process')
bpy.ops.wm.open_mainfile(filepath=str(SRC),load_ui=False)
CACHE = Path(tempfile.gettempdir()) / ('canteen-projections-' + str(SRC.stat().st_mtime_ns))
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
        return ((self.x+x)/2048,(self.y+y)/self.height)


layers = ['Heel','Patty','Cheese','Tomato','Lettuce','Sauce','Crown']
slots = ['Crown','Lettuce','Tomato','Sauce','Cheese','Patty','Heel']
sides_by_name = ['Dock','Core']


def projections():
    Projection('Deck',named('Hull • keel','Lavender','Walk this','Diner • welcome','Diner • mounting'),(0,0,0),X,Y,19.2,22.8,89)
    Projection('Roof',named('Lid •'),(0,0,5),X,-Y,19.2,22.8,78)
    for k in sides_by_name:
        bay=O['Observatory • '+k.lower()]
        wall=bay.parent
        parts=[o for o in wall.children_recursive if o.type=='MESH' and not o.name.startswith(('Canteen_Window','Takeaway'))]
        Projection(k,parts,(0,0,2.75),X,Z,22.8,5.5,81,wall)
        end=O['Port_Reactor' if k=='Core' else 'Port_Boarding']
        parts=[o for o in end.children if o.type=='MESH' and not o.name.startswith(('Passage','Takeaway • cups'))]
        Projection('End'+k,parts,(0,0,2.75),X,Z,19.2,5.5,99,end)
    end=O['Port_Reactor']
    Projection('Door',named('Passage • leaf'),(0,0,1.5),X,Z,4.5,3,200,end)
    for i in range(1,4):
        obj=O[f'Porcelain • counter {i:02}']
        Projection('Surface'+str(i),[obj],(0,0,.52),X,Y,14.6,2,136,obj)
        for t in sides:
            Projection(f'Apron{i}_{t}',[obj],(0,0,.26),-t*X,Z,14.6,.52,136,obj)
    for name in slots:
        obj=O['Inlay • '+name]
        Projection('Sign'+name,[obj,O['Neon • '+name]],(0,0,.225),X,Z,1.49,.398,286,obj)
    tray=O['Inlay • Tomato']
    Projection('Tray',[tray],(0,0,0),X,Y,1.928,1.83,186,tray)
    cab=O['CherryCola • enamel body']
    Projection('Cola',[cab,*named('CherryCola • product','Effervescence')],(0,0,1.52),X,Z,2.2,3.06,312,cab)
    for t in sides:
        Projection('Edge'+str(t),[cab],(0,-.17,1.52),t*Y,Z,1.46,3.06,197,cab)
    for name,w,h,d in [('Can',.29,.46,788),('Button',.46,.68,511)]:
        obj=O['CherryCola_'+name]
        Projection(name,[obj],(0,0,0),X,Z,w,h,d,obj)
    obj=O['Fresh • Sauce']
    Projection('Bottle',[obj],(0,0,.226),X,Z,1.32,.37,390,obj)
    burgers=named('Burger_')
    Projection('Toppings',burgers,(0,2,1.35),X,Y,5.88,.84,336)
    Projection('Crust',burgers,(0,2,1.47),X,Z,5.88,.34,336)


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
    S.cycles.samples=20
    S.cycles.max_bounces=4
    S.cycles.use_denoising=True
    for key,v in views.items():
        if kiosk:
            if not key.startswith('Kiosk'):continue
            S.frame_set(96 if key in ('KioskRoll','KioskLock') else 1)
        if key=='Toppings':
            # Spread the individual fillings for an unobstructed top and elevation bake.
            for i,name in enumerate(layers):
                obj=O['Burger_'+name]
                obj.parent=None
                obj.location=((i-3)*.84,2,1.35)
            bpy.context.view_layer.update()
        if '--reuse' in sys.argv and v.path.is_file() and key not in sys.argv:continue
        if key=='Tray':
            for o in named('Fresh •'):o.hide_render=True
        print('Project',key,v.w,v.h,flush=True)
        v.capture(cam)
        if key=='Tray':
            for o in named('Fresh •'):o.hide_render=False
    bpy.ops.wm.open_mainfile(filepath=str(SRC),load_ui=False)


def triangle_count():
    deps=bpy.context.evaluated_depsgraph_get()
    return sum(len(o.evaluated_get(deps).data.loop_triangles) for o in S.objects if o.type=='MESH' and not o.hide_render)


projections()
if kiosk:diner.project(sys.modules[__name__])
print('Source triangles',triangle_count(),flush=True)
if '--reuse' not in sys.argv or any(not v.path.exists() or k in sys.argv for k,v in views.items()):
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
    def __init__(self,name,tiles,height=2048):
        self.name='Canteen'+name
        self.mat,self.tex=image_material(self.name)
        self.rgb=np.zeros((height,2048,4),'f')
        self.used=[]
        for key,x,y in tiles:
            v=views[key]
            v.x,v.y=x+4,y+4
            v.mat=self.mat
            v.height=height
            end=x+v.w+8
            top=y+v.h+8
            assert end<=2048 and top<=height,key
            for a,b,c,d in self.used:
                assert a>=end or b>=top or x>=c or y>=d,key
            self.used.append((x,y,end,top))
            if kiosk and name!='Kiosk':continue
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
        # A kiosk rebuild leaves the six original room atlases untouched.
        if kiosk and self.name!='CanteenKiosk':
            im=bpy.data.images.load(str(path),check_existing=False)
            im.pack()
            im.filepath='//'+TEX.name+'/'+path.name
            self.tex.image=im
            self.rgb=None
            return
        temp=bpy.data.images.new(self.name,2048,len(self.rgb),alpha=False)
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
roof=Atlas('Roof',[('Roof',0,0)])
hull=Atlas('Walls',[('Dock',0,0),('Core',0,460),('EndCore',0,920),('EndDock',0,1480)])
counter=Atlas('Counters',
              [('Surface'+str(i+1),0,280*i) for i in range(3)]
              +[(f'Apron{i+1}_{t}',0,840+i*160+(80 if t>0 else 0)) for i in range(3) for t in sides]
              +[('Door',0,1320)]
              +[('Sign'+k,920+444*(i%2),1320+130*(i//2)) for i,k in enumerate(slots)])
burger=Atlas('Burger',[('Toppings',0,0),('Crust',0,298)],512)
prop=Atlas('Buffet',[('Cola',0,0),('Edge1',700,0),('Edge-1',1000,0),
                      ('Can',1310,380),('Button',1550,380),
                      ('Bottle',700,623),('Tray',1310,0)],1024)
if kiosk:service=Atlas('Kiosk',diner.tiles,1024)
assert all(hasattr(v,'mat') for v in views.values())
swatches={}
palette=prop
palette_start=0


def swatch(rgb):
    if rgb not in swatches:
        i=palette_start+len(swatches)
        x,y=8*(i%254),976+8*(i//254)
        assert y+8<=1024
        palette.rgb[y:y+8,x:x+8,:3]=np.array(tuple(bytes.fromhex(rgb)))/255
        swatches[rgb]=((x+4)/2048,(y+4)/1024)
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
            mat=palette.mat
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



def octagon(x,y,w,h,t):
    a,b=x-w/2,x+w/2
    c,d=y-h/2,y+h/2
    return [(a+t,c),(b-t,c),(b,c+t),(b,d-t),(b-t,d),(a+t,d),(a,d-t),(a,c+t)]


def loop(x,y,z,r,n):
    return [(x+cos(i*tau/n)*r,y+sin(i*tau/n)*r,z) for i in range(n)]


def slab(m,x,y,z,w,d,h,cut,top,edge):
    pts=octagon(x,y,w,d,cut)
    hi=[(a,b,z+h) for a,b in pts]
    m.face(hi,top)
    m.band([(a,b,z) for a,b in pts],hi,edge)


def surround(m,x,y,z,w,h,cut,t,depth,key,trim):
    def ring(inset,d):
        return [(u,y+d,v) for u,v in octagon(x,z,w-inset*2,h-inset*2,cut-inset*.55)]
    a,b=ring(0,0),ring(t,0)
    m.band(a,b,key)
    m.band(ring(0,depth),a,trim)
    m.band(b,ring(t,depth),trim)


def attach(m,source):
    m.swap(source)
    keep.add(source)


def horizontal():
    m=Low()
    m.face([(-9.6,-11.4,0),(9.6,-11.4,0),(9.6,11.4,0),(-9.6,11.4,0)],'Deck')
    attach(m,O['Lavender • non-slip tiles'])
    m=Low()
    m.face([(-9.6,11.4,5.4),(9.6,11.4,5.4),(9.6,-11.4,5.4),(-9.6,-11.4,5.4)],'Roof')
    for i in range(-3,4):
        y=i*3.8
        m.box((-9.6,y-.17,4.965),(9.6,y+.17,5.4),{-3:'Roof',0:'445063'})
        for t in sides:
            m.box((t*3-.355,y-.328,4.81),(t*3+.355,y+.328,5.36),{-3:'Roof',0:'ae776a'})
    for i in range(-3,3):
        y=(i+.5)*3.8
        for x in (-7.48,-2.99,2.99,7.48):
            m.box((x-.232,y-1.73,4.974),(x+.232,y+1.73,5.4),{-3:'Roof',0:'34425a'})
        for x in (-6.24,0,6.24):
            m.box((x-.63,y-1.31,4.98),(x+.63,y+1.31,5.4),{-3:'Roof',0:'a76552'})
    attach(m,O['Lid • coffers'])


def walls():
    for k in sides_by_name:
        bay=O['Observatory • '+k.lower()]
        wall=bay.parent
        m=Low()
        window=kiosk and k=='Dock'
        for a,b in [(-11.4,-10.71),*([(-7.89,0),(3.8,11.4)] if window else [(-7.89,11.4)])]:
            m.front((a+b)/2,-.14,2.75,b-a,5.5,0,k,None)
        for i in range(-2,3):
            x=i*3.8
            m.front(x,-.398,2.2,.53,4.4,.258,k,'374255')
            m.front(x,-.57,2.04,.591,1.568,.172,k,'c78571',.119)
        for i in range(1,5):
            if window and i==3:continue
            poster=i==2
            m.front((i-2.5)*3.8,-.34,2.52 if poster else 2.916,2.63 if poster else 2.37,
                    2.99 if poster else 1.26,.20,k,'cb8166' if poster else '264354',.195)
        for z in [1.73,2.86]:
            m.box((7.563,-.832,z-.061),(9.993,-.14,z+.061),{-2:k,3:'f9b083',0:'a95e4a'})
        attach(m,next(o for o in wall.children if o.name.startswith('Warm service panels')))
        m=Low()
        m.box((-7.6,-.99,4.36),(11.4,-.14,5.42),{-2:k,0:'2b3544'})
        for i in range(1,6):
            m.front((i-2.5)*3.8,-1.23,4.62,3.17,.433,.24,k,'83413b',.085)
        attach(m,next(o for o in wall.children if o.name.startswith('Cove •')))
        m=Low()
        for x in (-.94,0,.94):
            # Inset clipped corners, with an open centre and a separate pane.
            b=[(u,-.191,z) for u,z in octagon(x,2.75,.94,5.50,.01)]
            c=[(u,-.191,z) for u,z in octagon(x,2.75,.69,5.19,.095)]
            m.band(b,c,k,lambda p:p-9.3*X)
            m.band(c,[(u,.49,z) for u,_,z in c],'19344b')
        attach(m,next(o for o in bay.children if o.name.startswith('Starlight • reveals')))
        end=O['Port_Reactor' if k=='Core' else 'Port_Boarding']
        m=Low()
        key='End'+k
        for t in sides:
            m.front(t*5.85,-.686,2.75,7.5,5.50,1.18,key,'313348')
            m.front(t*2.505,-.98,1.5,.81,3,.294,key,'555062')
            m.front(t*5.94,-1.022,3.78,4.28,1.625,.336,key,'654245',.228)
            short=k=='Core' and t<0
            x=t*(7.014 if short else 6.09)-(.42 if t>0 else 0)
            w=(2.92 if short else 5.41)-(.84 if t>0 else 0)
            m.box((x-w/2,-1.55,0),(x+w/2,-.686,.895),{-2:key,0:'493645'})
            m.box((x-w/2-.04,-1.712,.895),(x+w/2+.04,-.686,1.054),{-2:key,3:'ffbb91',0:'d38972'})
        m.front(0,-.686,4.25,4.2,2.5,1.18,key,'393244')
        m.front(0,-1.013,3.327,5.75,.654,.327,key,'35445b',.15)
        m.front(0,-.97,4.386,5.12,1.405,.284,key,'563440',.343)
        attach(m,next(o for o in end.children if o.name.startswith('Bulkhead')))
    for o in named('Passage • leaf'):
        m=Low()
        m.box((-1.1235,-.455,0),(1.1235,.455,3),{-2:'Door',2:'Door',0:'bf5229'},lambda p:p+o.location)
        attach(m,o)

def islands():
    for i in range(1,4):
        m=Low()
        pts=octagon(0,0,14.6,2,.32)
        top=[(x,y,.52) for x,y in pts]
        # Restrict the UV inset to the end caps to keep the tray shadows registered.
        surface='Surface'+str(i)
        m.face([top[j] for j in (0,1,4,5)],surface)
        for indices in [(1,2,3,4),(5,6,7,0)]:
            m.face([top[j] for j in indices],surface,
                   lambda p:V((max(-7.12,min(7.12,p.x)),p.y,p.z)))
        for j,(x,y) in enumerate(pts):
            a,b=pts[j-1]
            t=1 if y+b>0 else -1
            if abs(a-x)<.33:
                # The narrow return uses a quiet stretch of the long fascia.
                project=lambda p:V((p.y*.45+3.58,p.x,p.z))
            else:project=None
            m.face([(a,b,0),(x,y,0),top[j],top[j-1]],f'Apron{i}_{t}',project)
        attach(m,O[f'Porcelain • counter {i:02}'])
    for k in slots:
        m=Low()
        slab(m,0,0,0,1.928,1.83,.048,.137,'Tray','6f4a45')
        m.front(0,-.139,.225,1.49,.398,.278,'Sign'+k,'e79968',.089)
        pts=[(x,.139,z) for x,z in octagon(0,.225,1.49,.398,.089)]
        m.face(pts[::-1],'Sign'+k,lambda p:V((-p.x,0,p.z)))
        attach(m,O['Inlay • '+k])


# Both the display portions and the first person mesh share one pair of bakes.
# Use the side view on vertical crusts and a top projection on cut faces.
def filling(m,kind,x,y,z,r,hero):
    offset=(layers.index(kind)-3)*.84
    def project(p):
        return (offset+(p.x-x)*.331/r,2+(p.y-y)*.331/r,1.35+(p.z-z)*.331/r)
    def elevation(p):
        a,b,c=project(p)
        if kind=='Lettuce':
            return (offset+(a-offset)*.72,2,1.35+.331*(.17+.54*(p.z-z)/r))
        return (offset+(a-offset)*.93,2,c)
    def underside(p):
        return (offset,2,1.35+thickness[kind]*.331*.25)
    if kind=='Cheese':
        pts=[(x+r*(a*.96-b*.29),y+r*(b*.96+a*.29),z) for a,b in octagon(0,0,1.88,1.88,.085)]
        top=[(u,v,z+r*.135) for u,v,_ in pts]
        m.band(pts,top,'Crust',elevation)
    else:
        profiles={
          'Heel':[(.86,0),(1,.10),(1,.30),(.94,.38)],
          'Crown':[(.87,0),(1,.12),(.95,.33),(.81,.51),(.61,.624),(.4,.69),(.18,.721)],
          'Tomato':[(1,0),(1,.21)],
          'Patty':[(.93,0),(1,.052),(.99,.23),(.926,.3)],
          'Lettuce':[(.37,.02),(1,.19),(1,.31),(.59,.43),(.215,.51)],
          'Sauce':[(.84,0),(.99,.068),(.78,.126)]}
        n=(36 if hero else 24) if kind=='Lettuce' else (28 if hero else 14)
        for j,(size,h) in enumerate(profiles[kind]):
            top=[]
            for i in range(n):
                a=tau*i/n
                dr=dz=0
                if kind=='Lettuce':
                    dr=.105*sin(8*a)*sin(3*a)
                    if j in (1,2):dz=.125*cos(9*a)
                if kind=='Patty':dr=.019*sin(13*a)
                if kind=='Sauce':dr=.07*sin(6*a)
                top.append((x+r*(size+dr)*cos(a),y+r*(size+dr)*sin(a),z+r*(h+dz)))
            if j==0:pts=top
            else:
                cap=(kind=='Crown' and j>=3) or (kind=='Lettuce' and j>=3)
                m.band(last,top,'Toppings' if cap else 'Crust',project if cap else elevation)
            last=top
    m.face(top,'Toppings',project)
    if hero:m.face(pts[::-1],'Crust',underside)


thickness=dict(Heel=.38,Patty=.30,Cheese=.135,Tomato=.21,Lettuce=.37,Sauce=.104,Crown=.73)


def food():
    holder=O['Burger • preview']
    plate=O['Porcelain • sample platter']
    plate.parent=None
    plate.location=holder.location
    m=Low()
    low=loop(0,0,0,.392,24)
    lip=loop(0,0,.079,.501,24)
    inner=loop(0,0,.049,.401,24)
    m.band(low,lip,'e6a184')
    m.band(lip,inner,'fff1d2')
    m.face(inner,'ffd7b7')
    attach(m,plate)
    holder.name='Burger_Grip'
    holder.location.z+=.049
    holder['stack_axis']='+Z'
    height=0
    for i,kind in enumerate(layers):
        part=O['Burger_'+kind]
        part.location=(0,0,height)
        part['stack_height_m']=thickness[kind]*.331
        part['ingredient']=kind
        part['stack_order']=i
        part['pickup_order']=slots.index(kind)+1
        height+=part['stack_height_m']
        m=Low()
        filling(m,kind,0,0,0,.331,True)
        attach(m,part)
        tray=O['Fresh • '+kind]
        tray['hand_mesh']=part.name
        m=Low()
        for t in sides:
            for j in (-1,0,1):
                if kind=='Sauce':
                    for idx,(r,h) in enumerate([(.129,.048),(.129,.246),(.082,.295),(.082,.325),(.044,.326),(.014,.398)]):
                        top=loop(j*.487,t*.43,h,r,10)
                        if idx:m.band(last,top,'Bottle')
                        last=top
                    m.face(top,'dc3a21')
                    continue
                count={'Cheese':3,'Tomato':2,'Patty':2}.get(kind,1)
                for layer in range(count):
                    dz={'Cheese':.029,'Tomato':.051,'Patty':.071}.get(kind,0)
                    filling(m,kind,j*.55+layer*.014,t*.45,.048+layer*dz,.208 if kind=='Cheese' else .238,False)
        attach(m,tray)

def dispenser():
    m=Low()
    m.front(0,-.806,1.497,2.127,2.82,1.2,'Cola',{1:'Edge1',-1:'Edge-1',0:'891026'},.214)
    m.front(0,-.878,2.879,1.302,.314,.854,'Cola','a71c27',.113)
    m.front(-.616,-.935,1.589,.617,1.929,.129,'Cola','3a1a22',.12)
    m.front(0,-.853,.365,1.30,.422,.047,'Cola','551421',.13)
    for t in sides:
        m.front(t*.825,-.655,.096,.316,.192,.905,'Cola','3c2834',.03)
    surround(m,.31,-1.215,1.6,1.319,1.963,.204,.114,.409,'Cola','55222a')
    for z in (.772,1.318,1.864):
        m.box((-.239,-1.152,z-.034),(.859,-.806,z+.034),{-2:'Cola',0:'8a5552'})
    m.front(-.297,-1.331,1.585,.082,.596,.116,'Cola','904843',.025)
    attach(m,O['CherryCola • enamel body'])
    m=Low()
    m.front(0,-.164,0,.451,.667,.246,'Button','ce4b14',.079)
    m.face([(x,.082,z) for x,z in octagon(0,0,.451,.667,.079)][::-1],'ce4b14')
    attach(m,O['CherryCola_Button'])
    m=Low()
    glass=O['CherryCola_Glass']
    pane=glass.data.materials[0]
    nodes=pane.node_tree.nodes
    clear=nodes.new('ShaderNodeBsdfTransparent')
    clear.inputs[0].default_value=(.94,.97,1,1)
    out=next(n for n in nodes if n.type=='OUTPUT_MATERIAL')
    pane.node_tree.links.new(clear.outputs[0],out.inputs[0])
    m.front(.31,-1.179,1.6,1.116,1.759,0,pane,None,.101)
    attach(m,glass)
    m=Low()
    for i,(r,z) in enumerate([(.114,-.208),(.138,-.171),(.138,.155),(.114,.205),(.114,.215)]):
        top=loop(0,0,z,r,14)
        if i:m.band(last,top,'Can')
        else:m.face(top[::-1],'886460')
        last=top
    m.face(top,'e4b7a6')
    can=m.data('CherryCola_Can')
    for o in named('CherryCola_Can'):
        o.modifiers.clear()
        o.data=can
        keep.add(o)


def stock():
    # Keep the cartons and paper cups in relief, consolidating them per shelf.
    for obj in named('Takeaway • cups'):
        m=Low()
        # Each connected component in the source is a box, lid or a section of a cup.
        import bmesh
        bm=bmesh.new()
        bm.from_mesh(obj.data)
        for v in bm.verts:
            if v.tag:continue
            todo=[v]
            verts=set()
            while todo:
                u=todo.pop()
                if u in verts:continue
                verts.add(u)
                u.tag=True
                todo.extend(e.other_vert(u) for e in u.link_edges)
            lo=V(tuple(min(p.co[i] for p in verts) for i in range(3)))
            hi=V(tuple(max(p.co[i] for p in verts) for i in range(3)))
            x,y,z=(lo+hi)/2
            w,d,h=hi-lo
            mat=obj.data.materials[next(iter(v.link_faces)).material_index]
            rgb=mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value
            def tint(level):
                return ''.join(f'{max(0,min(255,round((c*.72)**.455*level))):02x}' for c in rgb[:3])
            if len(verts)<=16:
                m.box(lo,hi,{3:tint(275),-2:tint(234),0:tint(179)})
            else:
                r=min(w,d)/2
                top=loop(x,y,hi.z,r,10)
                m.band(loop(x,y,lo.z,r*(.79 if h>.5 else 1),10),top,tint(240))
                m.face(top,tint(285))
        bm.free()
        attach(m,obj)


def verify():
    objs=[o for o in O if o.type=='MESH']
    assert len(named('Canteen_Window_'))==6
    assert len(named('Fresh •'))==7
    assert len([o for o in O if o.name.startswith('TurretSlot_')])==4
    stack=sorted(O['Burger_Grip'].children,key=lambda o:o.location.z)
    assert len(set(o.data for o in stack))==7
    assert [o.name for o in stack]==['Burger_'+k for k in layers]
    assert all(o.data.uv_layers and abs(o.location.x)+abs(o.location.y)<1e-5 for o in stack)
    assert all(list(o.data.materials)==[burger.mat] for o in stack)
    assert len(named('CherryCola_Can'))==9 and len(named('Passage • leaf'))==4
    assert all(o in keep and not o.modifiers for o in objs)
    for sheet in sheets:assert sheet.tex.image.packed_file
    for frame,travel,x in [(1,0,1.125),(11,.072,1.125),(88,0,3.325),(119,0,1.125)]:
        S.frame_set(frame)
        assert abs(O['CherryCola_Button'].location.y+1.01-travel)<.001
        assert all(abs(abs(o.location.x)-x)<.001 for o in named('Passage • leaf'))
    S.frame_set(1)
    print('Mobile meshes',len(objs),'triangles',triangle_count(),'burger',sum(len(o.data.loop_triangles) for o in stack))


def finish():
    S.name='Canteen • Mobile'
    S.camera=O['01 • From boarding']
    S.frame_set(1)
    S.compositing_node_group=None
    S.view_settings.view_transform='Standard'
    S.view_settings.exposure=0
    S.render.resolution_x,S.render.resolution_y=1600,900
    S.render.resolution_percentage=100
    S.render.filepath='//'
    S.render.film_transparent=False
    S.cycles.samples=32
    S.cycles.preview_samples=2
    S.cycles.use_denoising=False
    S.cycles.use_preview_denoising=False
    S.cycles.max_bounces=1
    S.cycles.transparent_max_bounces=12
    S.cycles.device='CPU'
    S.render.image_settings.color_mode='RGB'
    for node in S.world.node_tree.nodes:
        if node.type=='BACKGROUND' and node.inputs['Color'].is_linked:
            node.inputs['Strength'].default_value=1.2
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
    for index,key in enumerate(['entry','deck','cola','service','reverse','burger','windows','core-windows'],1):
        if key not in sys.argv and '--preview' not in sys.argv:continue
        S.camera=next(o for o in O if o.type=='CAMERA' and o.name.startswith(f'{index:02} •'))
        S.render.resolution_x,S.render.resolution_y={'cola':(900,1080),'deck':(1152,1320)}.get(key,(1600,900))
        bpy.data.collections['02 • Ceiling • hide for plan'].hide_render=key=='deck'
        S.render.filepath=str(PRE/f'canteen-mobile-{key}.png')
        bpy.ops.render.render(write_still=True)
    if '--preview' in sys.argv or 'layers' in sys.argv:
        # Isolate the same seven game meshes for inspection after saving the main file.
        grip=O['Burger_Grip']
        for obj in O:
            if obj.type=='MESH':obj.hide_render=obj.parent!=grip
        for part in grip.children:part.location.z+=part['stack_order']*.136
        S.world=bpy.data.worlds.new('Studio • layers')
        S.world.use_nodes=True
        S.world.node_tree.nodes.get('Background').inputs[0].default_value=(.013,.028,.052,1)
        S.camera=O['06 • Sample']
        cam=S.camera
        target=grip.location+V((0,0,.77))
        cam.location=target+V((-1.15,-3,.74))
        cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
        cam.data.type='ORTHO'
        cam.data.ortho_scale=1.89
        S.render.resolution_x,S.render.resolution_y=900,1320
        S.render.filepath=str(PRE/'canteen-mobile-layers.png')
        bpy.ops.render.render(write_still=True)


sheets=(deck,roof,hull,counter,prop,burger)
keep=set(named('Canteen_Window_'))
horizontal()
walls()
islands()
food()
dispenser()
stock()
if kiosk:
    sheets+=service,
    palette=service
    swatches.clear()
    palette_start=220
    diner.build(sys.modules[__name__])
remove([o for o in meshes if o not in keep])
remove([o for o in O if o.type=='LIGHT'])
for sheet in sheets:sheet.save()
finish()
previews()
