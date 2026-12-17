"""Bake the warehouse from a fresh background Blender process.

blender -b art/models/Ammo_Storage_High.blend --python-exit-code 1 -P tools/blender/bake_ammo_storage.py
Pass -- --views to render just the source projections, -- --reuse to reuse them.
The intermediate views are disposable. The mobile file packs its own atlases.
"""
import math
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.geometry import normal as face_normal
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
MODELS = ROOT / 'art/models'
OUT = MODELS / 'Ammo_Storage_Mobile.blend'
TEX = MODELS / 'Ammo_Storage_Textures'
CACHE = Path(tempfile.gettempdir()) / 'kubotseh-storage-projections'
SC = bpy.context.scene
if not bpy.app.background or Path(bpy.data.filepath) != MODELS / 'Ammo_Storage_High.blend':
    raise RuntimeError('Load Ammo_Storage_High.blend in background mode.')
SC.frame_set(1)
objects = SC.objects
examples = bpy.data.collections['10 • Barricade placement examples']
kit = bpy.data.collections['Scrap Barricade Mk1']
source = [o for o in objects if o.type=='MESH']
deck, port, starboard, markings = [next(o for o in source if o.name.startswith(n)) for n in
                                  ('Decks','Port • ramp','Starboard • ramp','Gallery')]
roof = next(o for o in source if o.name.startswith('Crown'))
feeder = objects['Feeder_Housing']
cabinet = objects['Soda_Cabinet']
bench = [o for o in source if o.name.startswith('Bench_')]
controller = objects['Feeder_Controller']
X,Y,Z = (Vector(v) for v in Matrix.Identity(3))
views = {}


class View:
    """A planar receiver. Camera, pixel footprint and UVs use the same basis."""
    def __init__(self, name, group, origin, right, up, width, height, ppm, local=None):
        self.group = set(group)
        self.path = CACHE / (name+'.png')
        self.origin = Vector(origin)
        self.u,self.v = Vector(right),Vector(up)
        self.w,self.h = (2*math.ceil(n*ppm/2) for n in (width,height))
        self.ppm = ppm
        self.matrix = local.matrix_world.copy() if local else Matrix.Identity(4)
        views[name] = self

    def uv(self, point):
        p = Vector(point)-self.origin
        return self.tile((.5+self.u.dot(p)*self.ppm/self.w,.5+self.v.dot(p)*self.ppm/self.h))

    def capture(self, cam):
        for ob in source:
            ob.visible_camera = ob in self.group
        basis = Matrix((self.u,self.v,self.u.cross(self.v))).transposed().to_4x4()
        basis.translation = self.origin
        cam.matrix_world = self.matrix @ basis
        cam.data.ortho_scale = max(self.w,self.h)/self.ppm
        SC.render.resolution_x,SC.render.resolution_y = self.w,self.h
        SC.render.filepath = str(self.path)
        bpy.ops.render.render(write_still=True)


# The camera sees just the receiving surface. Other solid objects still cast shadows.
View('deck',[deck,markings],(0,-.85,1),X,Y,18.5,17.9,84)
for s,ob in ((-1,port),(1,starboard)):
    side = ob.name.split(' •')[0]
    View('ramp'+side,[ob],(s*6.05,-.9,2),X,Y,3.34,7.48,101)
    wall = objects[side+' • pressure wall']
    View(side,[wall],(0,-.85,1.75),-s*Y,Z,17.9,7.7,84)
View('fascia',[deck],(0,1,-1),X,Z,9,2.14,80)
View('roof',[roof],(0,-.85,1),X,-Y,18.5,17.9,76)
for name,s,z,h in [('Boarding',-1,1.75,7.7),('Reactor',1,2.75,5.7)]:
    group = [o for o in source if o.name.startswith(name+' •') and 'glass' not in o.name]
    View(name,group,(0,0,z),s*X,Z,18.5,h,82)
View('bench',[o for o in bench if o.name!='Bench_Scrap bin'],
     (0,-3,1.7),X,Z,6.02,3.5,166,objects['BarricadeWorkbench'])
View('bin',[objects['Bench_Scrap bin']],(-1.38,-3,.676),X,Z,.91,1.4,160,objects['Bench_Scrap bin'])
View('counter',bench, (0,-.80,1.425),X,Y,6,1.55,125,objects['BarricadeWorkbench'])
View('soda',[cabinet], (0,-2,1.32),X,Z,1.88,2.72,224,cabinet)
for s in (-1,1):
    View('side'+str(s),[cabinet],(s*2,-.09,1.32),s*Y,Z,1.1,2.72,112,cabinet)
View('loader',[feeder],(0,.5,4),X,Y,8.46,4.45,118,feeder)
View('drawers',[feeder],(0,-3,1.1),X,Z,8.46,2.32,106,feeder)
View('control',[controller],(0,-3,1.04),X,Z,1.8,2.14,184,controller)
View('lid',[controller],(0,-1,3),X,Y,1.8,1.64,128,controller)
View('key',[objects['Soda_Button']],(0,-1,0),X,Z,.354,.54,306,objects['Soda_Button'])


def capture():
    CACHE.mkdir(exist_ok=True)
    cam = SC.camera
    old = (SC.camera, SC.render.filepath, SC.render.resolution_x, SC.render.resolution_y)
    cam = bpy.data.objects.new('Bake',bpy.data.cameras.new('Ortho'))
    SC.collection.objects.link(cam)
    SC.camera = cam
    cam.data.type = 'ORTHO'
    cam.data.clip_start = .002
    SC.render.film_transparent = True
    SC.render.image_settings.color_mode='RGBA'
    SC.render.use_persistent_data=True
    SC.cycles.samples=18
    SC.cycles.max_bounces=4
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for device in ('OPTIX','CUDA','HIP','METAL'):
        try:
            devices=prefs.get_devices_for_type(device)
            if any(d.type==device for d in devices):
                prefs.compute_device_type=device
                for d in devices:
                    d.use=d.type==device
                SC.cycles.device='GPU'
                break
        except (TypeError,RuntimeError):
            continue
    # Movable barriers and contents cannot leave permanent shadows on the deck.
    for ob in source:
        if ob.name.startswith(('Scrap_','Feeder_Track_','Feeder_Indicators','Feeder_PortLights')):
            ob.hide_render=True
    for view in views.values():
        view.capture(cam)
    SC.camera, SC.render.filepath, SC.render.resolution_x, SC.render.resolution_y = old
    bpy.data.objects.remove(cam,do_unlink=True)
    SC.render.use_persistent_data=False
    SC.render.film_transparent=False
    for ob in source:
        ob.visible_camera=True
        if ob.name.startswith(('Scrap_','Feeder_Track_','Feeder_Indicators','Feeder_PortLights')) and len(ob.data.materials):
            ob.hide_render=False


if '--reuse' not in sys.argv:
    capture()


if '--views' in sys.argv:
    sys.exit(0)


def extend(rgb, mask, steps=8):
    # Colour outside the silhouette keeps bilinear samples off transparent black.
    for _ in range(steps):
        if mask.all():
            break
        for axis in (0,1):
            for side in (1,-1):
                a = slice(1,None) if side>0 else slice(None,-1)
                b = slice(None,-1) if side>0 else slice(1,None)
                dst = (a,slice(None)) if axis==0 else (slice(None),a)
                src = (b,slice(None)) if axis==0 else (slice(None),b)
                fill = ~mask[dst] & mask[src]
                rgb[dst][fill] = rgb[src][fill]
                mask[dst] |= fill
    return rgb


def srgb(linear):
    return np.where(linear<.0031308,linear*12.92,1.055*linear**(1/2.4)-.055)


class Sheet:
    def __init__(self, name, size=2048):
        self.size=size
        self.name=name
        self.rgb=np.zeros((self.size,self.size,3),'f')
        self.mat=bpy.data.materials.new('Baked • '+name)
        self.mat.use_nodes=True
        self.swatches={}
        self.regions=[]

    def put(self,x,y,pixels,turn=False,pad=5):
        h,w,_=pixels.shape
        if turn:
            pixels=pixels.transpose(1,0,2)
        a,b=x+pixels.shape[1]+2*pad,y+pixels.shape[0]+2*pad
        assert a<=self.size and b<=self.size, (self.name,a,b)
        for l,t,r,d in self.regions:
            assert a<=l or b<=t or x>=r or y>=d, (self.name,x,y,a,b,l,t,r,d)
        self.regions.append((x,y,a,b))
        self.rgb[y:b,x:a]=np.pad(pixels,((pad,pad),(pad,pad),(0,0)),mode='edge')
        def tile(uv):
            u,v=uv
            u=max(.5,min(w-.5,w*u))
            v=max(.5,min(h-.5,h*v))
            return ((x+pad+(v if turn else u))/self.size,
                    (y+pad+(u if turn else v))/self.size)
        return tile

    def view(self,name,x,y,turn=False):
        view=views[name]
        im=bpy.data.images.load(str(view.path),check_existing=False)
        assert tuple(im.size)==(view.w,view.h)
        pix=np.empty((view.h,view.w,4),'f')
        im.pixels.foreach_get(pix.ravel())
        bpy.data.images.remove(im)
        # PNG bytes in Blender's non-float image buffer are already sRGB.
        rgb=extend(pix[:,:,:3],pix[:,:,3]>.58)
        view.tile=self.put(x,y,rgb,turn)

    def tone(self,color):
        if color not in self.swatches:
            i=len(self.swatches)
            rgb=np.array(list(bytes.fromhex(color)),'f')/255
            patch=np.broadcast_to(rgb,(12,12,3))
            cols=min(100,self.size//20)
            uv=self.put(20*(i%cols),self.size-20*(1+i//cols),patch,pad=4)((.5,.5))
            self.swatches[color]=lambda _:uv
        return self.swatches[color]

    def save(self):
        TEX.mkdir(exist_ok=True)
        img=bpy.data.images.new(self.name,width=self.size,height=self.size,alpha=False)
        rgba=np.ones((self.size,self.size,4),'f')
        rgba[:,:,:3]=self.rgb
        img.pixels.foreach_set(rgba.ravel())
        img.filepath_raw=str(TEX/(self.name+'.png'))
        img.file_format='PNG'
        img.save()
        img.pack()
        img.filepath='//'+TEX.name+'/'+self.name+'.png'
        nodes=self.mat.node_tree.nodes
        tex=nodes.new('ShaderNodeTexImage')
        tex.image=img
        nodes.active=tex
        out=next(n for n in nodes if n.type=='OUTPUT_MATERIAL')
        self.mat.node_tree.links.new(tex.outputs['Color'],out.inputs['Surface'])
        self.mat.use_backface_culling=False


floor=Sheet('StorageDeck')
shell=Sheet('StorageHull')
props=Sheet('StorageEquipment')
floor.view('deck',0,0)
floor.view('rampPort',1570,0)
floor.view('rampStarboard',1570,770)
floor.view('Reactor',0,1520)
sides=Sheet('StorageSides',1536)
sides.view('Port',0,0)
sides.view('Starboard',0,672)
shell.view('roof',0,0)
shell.view('Boarding',0,1376)
shell.view('fascia',1670,0,True)
props.view('bench',0,0)
props.view('loader',1014,0)
props.view('drawers',1014,540)
props.view('counter',0,594)
props.view('soda',0,808)
props.view('control',436,808)
props.view('lid',436,1216)
props.view('side-1',780,808)
props.view('side1',918,808)
props.view('key',686,1216)
props.view('bin',824,1130)


class Low:
    """A single material mesh, preserving the local axes of its source."""
    def __init__(self,sheet):
        self.sheet=sheet
        self.points=[]
        self.faces=[]
        self.uv=[]
        self.table={}

    def face(self,verts,paint):
        if isinstance(paint,str):
            paint=views[paint].uv if paint in views else self.sheet.tone(paint)
        face=[]
        for p in verts:
            p=tuple(p)
            if p not in self.table:
                self.table[p]=len(self.points)
                self.points.append(p)
            face.append(self.table[p])
            self.uv.append(paint(p))
        self.faces.append(face)

    def box(self,lo,hi,paint,cut=0):
        x,y,z=lo
        a,b,c=hi
        assert x<a and y<b and z<c,(lo,hi)
        outline=[(x,y),(a,y),(a,b),(x,b)]
        if cut:
            outline=[(x+cut,y),(a-cut,y),(a,y+cut),(a,b-cut),
                     (a-cut,b),(x+cut,b),(x,b-cut),(x,y+cut)]
        self.column(outline,z,c,paint)

    def column(self,outline,z,c,paint):
        low=[(x,y,z) for x,y in outline]
        high=[(x,y,c) for x,y in outline]
        self.solid(low,high,paint)

    def solid(self,low,high,paint):
        for face in [low[::-1],high]+[[low[j-1],low[j],high[j],high[j-1]] for j in range(len(low))]:
            if isinstance(paint,dict):
                normal=face_normal([Vector(p) for p in face])
                axis=max(range(3),key=lambda k:abs(normal[k]))
                direction=(axis+1)*(1 if normal[axis]>0 else -1)
                ink=paint.get(direction,paint.get(0))
            else:
                ink=paint
            if ink is not None:
                self.face(face,ink)

    def mesh(self,name):
        # Adjacent solids can share exactly the same internal cap.
        caps={}
        offset=0
        for f in self.faces:
            token=tuple(sorted(f))
            if token in caps:
                del caps[token]
            else:
                caps[token]=(f,self.uv[offset:offset+len(f)])
            offset+=len(f)
        m=bpy.data.meshes.new(name+' • mobile')
        m.from_pydata(self.points,[],[f for f,_ in caps.values()])
        m.update()
        m.materials.append(self.sheet.mat)
        layer=m.uv_layers.new(name='Atlas')
        layer.data.foreach_set('uv',np.asarray([uv for _,coords in caps.values() for uv in coords],'f').ravel())
        assert not m.validate(),name
        return m

    def swap(self,ob):
        ob.modifiers.clear()
        ob.data=self.mesh(ob.name)
        return ob


def quad(low,a,b,c,d,ink):
    low.face((a,b,c,d),ink)


def architecture():
    p=Low(floor)
    for x0,x1,y0,y1,z in [(-9.18,9.18,-9.7,-4.6,-2),(-4.42,4.42,-4.6,2.8,-2),
                          (-9.18,9.18,2.8,8,0)]:
        quad(p,(x0,y0,z),(x1,y0,z),(x1,y1,z),(x0,y1,z),'deck')
    # Match the ramp end heights and the non-pickable gallery lip in StorageGeometry.
    lip=2.74
    rise=-.16*2/7.4
    for x in (-2.34,-.78,.78,2.34):
        p.box((x-.10,lip-.09,-.11),(x+.10,lip+.16,.11),{0:'245461',3:'498081'})
        p.box((x-.047,lip-.047,.08),(x+.047,lip+.047,rise+.68),{0:'494C62',-2:'797484'})
    for level,r,shade in [(.68,.062,'C59980'),(.37,.028,'767582')]:
        z=rise+level
        paint={0:shade,3:'EFBD9F' if level>.5 else '90909D',-3:'3D3745'}
        p.box((-4.42-r,lip-r,z-r),(4.42+r,lip+r,z+r),paint)
        for x in (-4.42,4.42):
            p.box((x-r,2.64,z-r),(x+r,lip-r,z+r),paint)
    p.swap(deck)
    bpy.data.objects.remove(markings,do_unlink=True)
    for s,ob in ((-1,port),(1,starboard)):
        side=ob.name.split(' •')[0]
        p=Low(floor)
        x0,x1=sorted((s*4.42,s*7.68))
        quad(p,(x0,-4.6,-2),(x1,-4.6,-2),(x1,2.8,0),(x0,2.8,0),'ramp'+side)
        def rail(x,w,start,end,bottom,top,col):
            def loop(offset):
                return [(xx,y,-2+(y+4.6)*2/7.4+offset if offset is not None else -2.04)
                        for xx,y in [(x-w,start),(x+w,start),(x+w,end),(x-w,end)]]
            p.solid(loop(bottom),loop(top),col)
        rail(s*4.42,.064,-4.6,2.8,None,.075,{0:'344052',3:'706F83'})
        for j in range(5):
            x=s*4.42
            y=-4.44+7.08*j/4
            z=-2+(y+4.6)*2/7.4
            p.box((x-.047,y-.047,z+.08),(x+.047,y+.047,z+.68),{0:'494C62',-2:'797484'})
            p.box((x-.10,y-.105,z+.015),(x+.10,y+.105,z+.15),{0:'245461',3:'498081'})
        for z,r,shade in [(.68,.062,'C59980'),(.37,.028,'767582')]:
            rail(s*4.42,r,-4.44,2.64,z-r,z+r,{0:shade,3:'EFBD9F' if z>.5 else '90909D',-3:'3D3745'})
        p.swap(ob)
        p=Low(floor)
        for j in range(4):
            a,b=sorted((s*7.68,s*9.18))
            y=-4.6+j*1.85
            z=-1.4+.5*j
            p.box((a,y,-2.1),(b,y+1.85,z-.085),{0:'26434B',-2:'35434E'})
            p.box((a,y,z-.085),(b,y+1.85,z),{0:'53495C',3:'756777'})
        p.swap(objects[side+' • wall storage ledges'])
        p=Low(sides)
        x=s*9.04
        quad(p,(x,-.85+s*8.85,-2),(x,-.85-s*8.85,-2),(x,-.85-s*8.85,5.5),(x,-.85+s*8.85,5.5),side)
        for j in range(5):
            y=[-9.54,-5.275,-.85,3.575,7.84][j]
            a,b=sorted((s*9.06,s*8.91))
            p.box((a,y-.14,-2),(b,y+.14,3.74),{0:'454250',-s:side})
        p.swap(objects[side+' • pressure wall'])

    p=Low(shell)
    quad(p,(-4.42,2.72,-2),(4.42,2.72,-2),(4.42,2.72,0),(-4.42,2.72,0),'fascia')
    quad(p,(-4.42,2.72,0),(4.42,2.72,0),(4.42,2.8,0),(-4.42,2.8,0),'605A68')
    # The chamfers and ribs stay three-dimensional even at grazing angles.
    for (x,z),(a,b) in zip([(-9.18,3.84),(-7.31,5.23),(7.31,5.23)],
                           [(-7.31,5.23),(7.31,5.23),(9.18,3.84)]):
        quad(p,(x,-9.7,z),(x,8,z),(a,8,b),(a,-9.7,b),'roof')
    for y in [-9.54,-5.275,-.85,3.575,7.84]:
        p.box((-7.36,y-.155,5.11),(7.36,y+.155,5.26),{0:'383847',-3:'roof'})
        for s in (-1,1):
            lo,hi=sorted((s*7.3,s*9.04))
            def beam(x,h):
                return [(x,y-.18,h-.21),(x,y+.18,h-.21),(x,y+.18,h+.04),(x,y-.18,h+.04)]
            p.solid(beam(lo,5.24-(abs(lo)-7.30)*.75),beam(hi,5.24-(abs(hi)-7.30)*.75),
                    {0:'93756E',-3:'roof'})
    p.swap(roof)
    for s,name,z,y in [(-1,'Boarding',-2,-9.7),(1,'Reactor',0,8.)]:
        p=Low(floor if name=='Reactor' else shell)
        def slab(x0,x1,h0,h1,d=.14):
            a,b=sorted((y+s*.34,y-s*d))
            p.box((x0,a,h0),(x1,b,h1),{0:'584C5C',-2*s:name})
        # Leave the docking aperture and the real glass cutout clear.
        for k in (-1,1):
            a,b=sorted((k*2.1,k*9.18))
            slab(a,b,z,2.30 if s<0 else 5.5)
            if s<0:
                slab(*sorted((k*3.32,k*9.18)),2.30,4.16)
            slab(*sorted((k*2.1,k*2.54)),z,z+3.45,.32)
        if s<0:
            slab(-9.18,9.18,4.16,5.5)
        slab(-2.1,2.1,z+3,2.30 if s<0 else 5.5)
        slab(-2.1,2.1,z+3,z+3.46,.32)
        p.swap(objects[name+' • docking bulkhead and open jambs'])
    frame=objects['Boarding • observation port frame']
    p=Low(shell)
    for face in frame.data.polygons:
        p.face([frame.data.vertices[i].co for i in face.vertices],
               'Boarding' if abs(face.normal.y)>.15 else '254959')
    p.swap(frame)


def workbench():
    # Use the actual stepped counter outline and the two mitred returns.
    def block(p,x,z,w,h,near,far,tone='62515A',cut=0,top=None):
        p.box((x-w/2,-near,z-h/2),(x+w/2,-far,z+h/2),
              {0:tone,-2:'bench',3:top or tone},cut)
    p=Low(props)
    outline=[(-1.86,.03),(1.86,.03),(1.86,2.80),(1.45,3.21),(-1.45,3.21),(-1.86,2.80)]
    p.solid([(x,-.004,z) for x,z in outline],[(x,-.18,z) for x,z in outline],
            {0:'62515A',-2:'bench'})
    for sign in (-1,1):
        block(p,sign*1.80,1.36,.332,2.69,.52,.04,'29525A')
        block(p,sign*1.80,.31,.38,.61,.572,.04,'B78672')
        block(p,sign*1.80,2.225,.455,.709,.62,.04,'BC8D78',.036)
        outline=[(sign*a,b) for a,b in [(1.625,2.51),(1.972,2.51),(1.972,2.767),
                 (1.498,3.241),(1.19,3.241),(1.19,2.913),(1.39,2.913),(1.625,2.678)]]
        if sign<0:
            outline.reverse()
        p.solid([(x,-.033,z) for x,z in outline],
                [(x,-.537,z) for x,z in outline],{0:'32585F',-2:'bench'})
        block(p,sign*1.066,3.065,.61,.358,.56,.12,'AF8472')
    outline=[(-.913,3.02),(-.73,2.926),(.73,2.926),(.913,3.02),
             (.913,3.235),(.74,3.406),(-.74,3.406),(-.913,3.235)]
    p.solid([(x,-.13,z) for x,z in outline],[(x,-.67,z) for x,z in outline],
            {0:'B58672',-2:'bench'})
    block(p,0,2.456,2.448,.128,.739,.167,'584755')
    block(p,0,2.344,1.49,.132,.535,.18,'483A43')
    p.swap(objects['Bench_Frame'])
    p=Low(props)
    block(p,0,1.733,1.74,.969,.376,.165,'323242')
    # The screen foot covers the table's rear edge and its occluded texels.
    block(p,0,1.224,1.72,.075,.38,.174,'353343')
    block(p,1.256,1.787,.584,.79,.221,.16,'2D4740')
    p.swap(objects['Bench_Blueprint'])
    p=Low(props)
    block(p,-1.267,1.864,.582,1.006,.277,.156)
    block(p,-.493,2.685,.939,.33,.675,.25,'635B35',.04)
    block(p,.653,2.696,.414,.35,.648,.25,'70616B',.094)
    p.swap(objects['Bench_Tools and stock'])
    p=Low(props)
    block(p,-.39,.51,1.24,1.002,1.056,.20,'564450')
    for x in (.287,1.506):
        block(p,x,.51,.193,1.015,1.066,.18,'B88D73')
    block(p,.898,.122,1.03,.201,1.05,.18,'554554')
    block(p,.895,.465,.82,.485,.985,.57,'786333',.03)
    block(p,.891,.485,1.067,.858,.356,.16,'4E483F')
    block(p,.894,.907,.899,.111,.967,.20)
    rim=[(-1.61,-.19),(1.61,-.19),(1.61,-.98),(.697,-.98),
         (.551,-1.13),(-.772,-1.13),(-.928,-.98),(-1.61,-.98)]
    p.column(rim[::-1],.988,1.188,{0:'AB7764',-2:'bench',3:'counter'})
    p.swap(objects['Bench_Top and drawers'])
    p=Low(props)
    for s in (-1,1):
        def wing(u,d):
            return (s*(u-d)/math.sqrt(2),2.06-(u+d)/math.sqrt(2))
        top=[(s*1.61,-.98),(s*1.61,-.61),(s*2.02,-.61),(s*2.02,-.057),
             wing(4.17,0),wing(4.255,.085),wing(4.255,.736),wing(4.15,.8415),wing(3.457,.8415)]
        p.column(top[::-1] if s>0 else top,.988,1.188,{0:'AB7764',-2:'bench',-s:'bench',3:'counter'})
        for h,t,d in [(.01,1.,.81),(1.18,1.415,.13)]:
            poly=[wing(u,r) for u,r in [(3.25,.04),(3.25,d),(4.19,d),(4.19,.04)]]
            p.column(poly if s>0 else poly[::-1],h,t,{0:'28464A',-2:'bench',-s:'bench'})
    block(p,-1.316,.51,.60,.96,.93,.26,'34555A')
    p.column([(-1.85,-.008),(1.85,-.008),(1.85,.14),(.36,1.63),(-.36,1.63),(-1.85,.14)],
             .017,3,'24454B')
    p.swap(objects['Bench_Corner returns'])
    ob=objects['Bench_Scrap bin']
    p=Low(props)
    local=views['bin'].uv
    p.box((-1.765,-1.08,.008),(-.995,-.38,.849),{0:'B57526',-2:local,3:'774A25'},.038)
    for x,z,dx,d in [(-1.472,1.318,-.228,.726),(-1.542,1.128,-.173,.87),(-1.438,1.283,.128,.979)]:
        poly=[(x-.09,.674),(x+.09,.674),(x+dx+.09,z),(x+dx-.09,z)]
        p.solid([(u,.073-d,v) for u,v in poly],[(u,-d,v) for u,v in poly],{0:'905635',-2:local})
    p.swap(ob)


def vending():
    p=Low(props)
    paint={0:'52515A',-2:'soda',1:'side1',-1:'side-1',3:'C19786'}
    p.box((-.837,-.233,.055),(.837,.413,2.478),paint,.04)
    p.box((-.831,-.496,2.206),(.831,.392,2.509),paint,.05)
    p.box((-.533,-.553,2.398),(.533,-.216,2.627),{0:'A76738',-2:'soda'},.034)
    p.box((-.842,-.50,.056),(.842,-.21,.257),paint)
    p.box((-.842,-.50,.588),(.842,-.21,.716),paint)
    for a,b in [(-.842,-.59),(.072,.842)]:
        p.box((a,-.50,.22),(b,-.21,.59),paint)
    for a,b in [(-.840,-.685),(.167,.842)]:
        p.box((a,-.514,.71),(b,-.205,2.29),paint)
    # Keep both the can rack and the pickup chute genuinely hollow.
    for x,z,w,h,r,depth in [(-.259,1.482,1.078,1.728,.103,.516),(-.259,.424,.80,.423,.055,.545)]:
        a,b=x-w/2,x+w/2
        c,d=z-h/2,z+h/2
        p.box((a,-.261,c),(b,-.227,d),{0:'233529',-2:'soda'})
        for l,u,q,t in [(a,b,c,c+r),(a,b,d-r,d),(a,a+r,c+r,d-r),(b-r,b,c+r,d-r)]:
            p.box((l,-depth,q),(u,-.254,t),{0:'204342',-2:'soda'})
    for i in range(3):
        z=.823+i*.471
        p.box((-.687,-.509,z-.061),(.169,-.258,z),{0:'64834A',-2:'soda'})
    p.box((.316,-.61,1.064),(.726,-.49,1.656),{0:'292D3E',-2:'soda'})
    for x in (-.705,.705):
        p.box((x-.16,-.542,0),(x+.16,.425,.230),paint,.041)
    p.swap(cabinet)
    p=Low(props)
    p.box((-.167,-.058,-.26),(.167,.032,.26),{0:'528521',-2:'key'},.018)
    p.swap(objects['Soda_Button'])


def conveyor():
    sys.path.insert(0,str(ROOT/'tools/blender'))
    import ammo_storage_feeder as f
    sys.path.pop(0)
    p=Low(props)
    # Reuse the original chest layout instead of keeping each fastener as a mesh.
    def chest(_,m,x,front,w,d,h,lid,marked=False):
        tone='656033' if lid else '4B542A'
        p.box((x-w/2,front,.012),(x+w/2,front+d,h-.107),
              {0:tone,3:tone,-2:'drawers' if front<-1 else tone},.05)
        p.box((x-w/2,front,h-.107),(x+w/2,front+d,h+.015),
              {0:'C18542' if lid else '676933',3:'loader',-2:'drawers' if front<-1 else tone},.05)
    original=f.chest
    try:
        f.chest=chest
        f.storage(f.Panels('Undertray'),dict(ink=None,olive=False,ochre=True))
    finally:
        f.chest=original
    p.box((-2.53,-.32,.005),(2.53,2.64,.21),'232537')
    p.box((-.927,-1.604,.009),(.927,-.253,.187),{0:'383245',-2:'drawers'})
    samples=[0]+[f.STRAIGHT+f.RADIUS*math.pi*i/24 for i in range(13)]+[f.LENGTH]
    for s in (-1,1):
        def block(a,b,y,end,lo,hi,col):
            a,b=sorted((s*a,s*b))
            p.box((a,y,lo),(b,end,hi),col)
        def strip(begin,end,low,high,ink):
            loops=[]
            for distance in samples:
                x,y,z,yaw,_=f.path(distance)
                loops.append([(s*(x-u*math.sin(yaw)),y+u*math.cos(yaw),z+h)
                              for u,h in [(begin,low),(end,low),(end,high),(begin,high)]])
            for a,b in zip(loops,loops[1:]):
                for i in (0,1,2):
                    verts=[a[i],a[i+1],b[i+1],b[i]]
                    p.face(verts if s>0 else verts[::-1],ink if i==2 else '464253')
        strip(-.46,.46,-.19,0,'loader')
        for d in (-.415,.415):
            strip(d-.046,d+.046,-.04,.072,'loader')
        block(1.153,2.171,-1.34,-.359,.037,.729,{0:'343849',-2:'drawers'})
        for y in (-1.305,-.355):
            block(.675,1.157,y-.083,y+.083,.665,1.455,{0:'4A4654',s:'BB713C',-2:'drawers'})
        block(.662,1.14,-1.378,-.282,1.353,1.498,{0:'A97D6B',3:'loader',s:'544653'})
        for x in (2.558,3.482):
            block(x-.083,x+.083,2.17,2.64,1.344,2.17,{0:'474353',-2:'drawers'})
        block(2.484,3.556,2.145,2.637,2.049,2.199,{0:'574851',3:'loader',-2:'drawers'})
        block(2.625,3.415,2.601,2.634,1.386,2.072,'202435')
        block(2.595,3.445,.03,2.575,.035,.724,'225364')
        block(.84,1.205,-1.443,-1.226,.421,.648,{0:'9C5322',-2:'drawers'})
    p.swap(feeder)
    p=Low(props)
    for w,bottom,top,d,back,tone in [
        (.863,.015,.765,1.447,.266,'2D5157'),(.674,.74,1.698,1.447,.266,'303142'),
        (.805,1.448,1.864,1.472,.263,'55572D'),(.829,1.76,1.922,1.510,.252,'AF713C'),
        (.603,.733,1.487,1.646,1.424,'725956'),(.55,.527,.789,1.734,1.428,'B77531'),
        (.525,.133,.547,1.604,1.433,'252738'),(.337,1.988,2.061,1.045,.862,'C2783E')]:
        p.box((-w,-d,bottom),(w,-back,top),{0:tone,-2:'control',3:'lid' if top>1.89 else tone},.028)
    for s in (-1,1):
        x=s*.683
        p.box((x-.138,-1.556,.209),(x+.138,-1.31,1.86),{0:'403D50',-2:'control'})
        x=s*.272
        p.box((x-.066,-1.086,1.917),(x+.066,-.817,2.018),{0:'38384B',-2:'control'})
    for x in (-.315,0,.315):
        p.box((x-.116,-1.758,.573),(x+.116,-1.723,.740),{0:'383342',-2:'control'})
    p.swap(controller)
    for name in ('Feeder_Indicators','Feeder_PortLights'):
        ob=objects[name]
        p=Low(props)
        for face in ob.data.polygons:
            if face.normal.y<-.99 or (ob.name=='Feeder_PortLights' and abs(face.normal.x)>.99):
                shade='66FDFF' if 'display' in ob.data.materials[face.material_index].name else 'FFE052'
                p.face([ob.data.vertices[i].co for i in face.vertices],shade)
        p.swap(ob)


class Patches:
    """Pack small prop projections into the unused part of the equipment atlas."""
    def __init__(self):
        self.open=[(1060,808,986,630),(0,1440,2046,566)]
        self.requests=[]

    def request(self,width,height,render):
        task=[width,height,render,None]
        self.requests.append(task)
        return lambda uv:task[3](uv)

    def bake(self):
        for task in sorted(self.requests,key=lambda t:max(t[:2]),reverse=True):
            w,h,render,_=task
            choices=[]
            for i,(x,y,a,b) in enumerate(self.open):
                for rotate in (False,True):
                    u,v=(h+8,w+8) if rotate else (w+8,h+8)
                    if u<=a and v<=b:
                        choices.append((min(a-u,b-v),max(a-u,b-v),i,u,v,rotate))
            assert choices, (w,h,'equipment atlas full')
            _,_,i,u,v,rotate=min(choices)
            x,y,a,b=self.open.pop(i)
            if a-u>b-v:
                self.open.extend(((x+u,y,a-u,b),(x,y+v,u,b-v)))
            else:
                self.open.extend(((x+u,y,a-u,v),(x,y+v,a,b-v)))
            task[3]=props.put(x,y,render(),rotate,4)


patches=Patches()


class Transfer:
    """Object-space albedo, bevel shading and short contact rays for repeated props."""
    def __init__(self,ob):
        eval_ob=ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
        mesh=eval_ob.data
        self.tree=BVHTree.FromPolygons([v.co for v in mesh.vertices],[p.vertices[:] for p in mesh.polygons])
        self.tints=[]
        for m in mesh.materials:
            bs=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
            base=Vector(bs.inputs['Base Color'].default_value[:3])
            glow=Vector(bs.inputs['Emission Color'].default_value[:3])*bs.inputs['Emission Strength'].default_value
            self.tints.append((base,glow))
        self.indices=[p.material_index for p in mesh.polygons]
        self.key=Vector((-.48,-.65,.95)).normalized()
        self.rim=Vector((.58,.4,.74)).normalized()

    def trace(self,w,h,ray):
        rgb=np.zeros((h,w,3),'f')
        mask=np.zeros((h,w),bool)
        for j in range(h):
            for i in range(w):
                origin,direction=ray((i+.5)/w,(j+.5)/h)
                pt,n,idx,_=self.tree.ray_cast(origin,direction,8)
                if idx is None:
                    continue
                color,emission=self.tints[self.indices[idx]]
                direct=max(0,n.dot(self.key))
                start=pt+n*.0003
                if direct and self.tree.ray_cast(start,self.key,.35)[2] is not None:
                    direct*=.14
                light=.39+.65*direct+.22*max(0,n.dot(self.rim))
                if self.tree.ray_cast(start,(n+self.rim*.76).normalized(),.12)[2] is not None:
                    light*=.76
                rgb[j,i]=(color.x*light*1.10+emission.x*.77,
                          color.y*light*.96+emission.y*.77,color.z*light*.91+emission.z*.74)
                mask[j,i]=True
        return srgb(extend(rgb,mask,12)).clip(0,1)

    def side(self,lo,hi,axis,ppm):
        n=(X,Y,Z)[abs(axis)-1]*(1 if axis>0 else -1)
        up=Z if abs(axis)<3 else Y
        right=up.cross(n)
        span=Vector(hi)-Vector(lo)
        a,b=abs(span.dot(right)),abs(span.dot(up))
        w,h=max(8,round(a*ppm)),max(8,round(b*ppm))
        center=(Vector(lo)+Vector(hi))*.5
        def ray(u,v):
            return center+right*((u-.5)*a)+up*((v-.5)*b)+n*4,-n
        tile=patches.request(w,h,lambda:self.trace(w,h,ray))
        def paint(pt):
            p=Vector(pt)-center
            return tile((.5+p.dot(right)/a,.5+p.dot(up)/b))
        return paint

    def cylinder(self,x,lo,hi,radius,w,h):
        def ray(u,v):
            angle=u*math.tau+math.pi*.5
            n=Vector((math.cos(angle),math.sin(angle),0))
            return Vector((x,0,lo+(hi-lo)*v))+n*radius,-n
        return patches.request(w,h,lambda:self.trace(w,h,ray))


def lathe(p,x,profile,sides,tile,top,base=None):
    rings=[[(x+r*math.cos(j*math.tau/sides+math.pi*.5),r*math.sin(j*math.tau/sides+math.pi*.5),z)
            for j in range(sides)] for z,r in profile]
    z0,z1=profile[0][0],profile[-1][0]
    for low,high in zip(rings,rings[1:]):
        for j in range(sides):
            k=(j+1)%sides
            face=(low[j],low[k],high[k],high[j])
            def map_uv(pt):
                u=(j+int(pt in (low[k],high[k])))/sides
                return tile((u,(pt[2]-z0)/(z1-z0)))
            p.face(face,map_uv)
    p.face(rings[-1],top)
    if base:
        p.face(rings[0][::-1],base)


def transfers():
    # Register projections first, then allocate all rectangles in descending order.
    stock=list(bpy.data.collections['05 • Warehouse dressing'].all_objects)
    loose=[o for o in objects if o.name.startswith(('Feeder_Track_','Soda_Display','Soda_Can','Soda_Dispensed',
                                                   'Feeder_LeftCover','Feeder_RightCover','Feeder_Apron','Scrap_'))
           and o.name!='Scrap_EnemyBlocker' and o.type=='MESH']
    groups={}
    for o in stock+loose+[o for o in kit.objects if o.type=='MESH' and len(o.data.materials)]:
        groups.setdefault(o.data,[]).append(o)
    jobs=[]
    for group in groups.values():
        ob=next((o for o in group if o.name in objects),None)
        assert ob is not None
        label=ob.name.split(' • ')[-1].split('.')[0]
        lo,hi=ob.bound_box[0][:],ob.bound_box[6][:]
        t=Transfer(ob)
        ink={0:'463D47'}
        kind='case'
        if label.startswith('Feeder_Track') or 'Open Mk1' in label:
            kind='tray' if 'Open Mk1' in label else 'belt'
            if hi[2]>.1:
                z0=.29 if kind=='tray' else .055
                ink['load']=t.cylinder(0,z0,hi[2],.121,90,96)
            if kind=='tray':
                for i in (-2,1,-1):
                    ink[i]=t.side(lo,hi,i,136)
                ink[3]='315766'
        elif label.startswith('Soda_') or 'Supply drum' in label:
            kind='drink' if label.startswith('Soda_') else 'drum'
            ink['wrap']=t.cylinder(0,lo[2],hi[2],.42,224,124)
            ink[3]=t.side(lo,hi,3,400 if kind=='drink' else 115)
        elif 'rack' in label:
            kind='rack'
            ink[-2]=t.side(lo,hi,-2,74)
        else:
            damaged=label.startswith('Scrap_')
            ppm=146 if damaged else 115
            for axis in [-2,2,1,-1,3,-3]:
                if axis==-3 and not damaged:
                    continue
                density=ppm if axis==-2 or (axis==2 and damaged) else int(ppm*.7)
                ink[axis]=t.side(lo,hi,axis,density)
        jobs.append((group,label,kind,ink,lo,hi))
    patches.bake()
    for group,label,kind,ink,lo,hi in jobs:
        p=Low(props)
        if kind in ('drink','drum'):
            if kind=='drink':
                profile=[(-.148,.076),(-.116,.091),(.105,.091),(.134,.074),(.149,.077)]
                lathe(p,0,profile,12,ink['wrap'],ink[3],'ABB0B8')
            else:
                profile=[(.0,.35),(.2,.36),(.86,.34),(1.,.36),(1.142,.16)]
                lathe(p,0,profile,10,ink['wrap'],ink[3])
        elif kind in ('tray','belt'):
            tray=kind=='tray'
            if tray:
                p.box((-.45,-.284,0),(.45,.284,.296),ink,.04)
            else:
                p.box((-.358,-.022,.001),(.358,.022,.036),{0:'494859',3:'8F8490'})
                if 'load' in ink:
                    p.box((-.31,-.064,.027),(.31,.064,.055),'383746')
            if 'load' in ink:
                for s in (-1,0,1):
                    scale=1 if tray else .76
                    z0=.29 if tray else .055
                    profile=[(z0+z*scale,r*scale) for z,r in
                             [(0,.108),(.28,.108),(.404,.078),(.51,.012)]]
                    lathe(p,s*.261*scale,profile,8,ink['load'],'FFD361')
        elif kind=='rack':
            top=hi[2]-.025
            half=1.43 if top>3 else .775
            for side in (-1,1):
                x=side*(half-.07)
                for y in (-.48,.48):
                    p.box((x-.051,y-.051,0),(x+.051,y+.051,top),
                          {0:'484658',-2:ink[-2] if y<0 else '454354'})
                x0=side*(half-.11)
                poly=[(x0-.047,.18),(x0+.047,.18),(-x0+.047,top-.1),(-x0-.047,top-.1)]
                p.solid([(a,.48+.026*side,b) for a,b in poly],
                        [(a,.456+.026*side,b) for a,b in poly],'333547')
            for z in ([.20,1.17,2.14] if top>3 else [.20,1.17])+[top]:
                p.box((-half+.08,-.526,z-.145),(half-.08,.495,z),
                      {0:'413D4A',3:'706675',-2:ink[-2]})
        elif label=='Scrap_SmileCase':
            p.box((-.364,-.34,-.40),(.364,.34,.398),ink,.04)
            for a in (-.197,.197):
                p.box((a-.055,-.062,.39),(a+.055,.062,.581),ink)
            p.box((-.246,-.063,.541),(.246,.063,.651),ink,.018)
        else:
            cut=min(.04,(hi[1]-lo[1])*.12,(hi[0]-lo[0])*.09)
            p.box(lo,hi,ink,cut if not label.startswith('Scrap_') else .008)
        mesh=p.mesh(label)
        for o in group:
            o.modifiers.clear()
            o.data=mesh


def combine(parts,anchor,name):
    # Batch only rigid pieces sharing both parent and atlas. Keep all action slots.
    master=parts[0]
    assert all(o.parent==master.parent and not o.animation_data and
               o.data.materials[0]==master.data.materials[0] for o in parts)
    m=Low(props if master.data.materials[0]==props.mat else floor)
    for ob in parts:
        transform=anchor.inverted()@ob.matrix_world
        data=ob.data
        points=[tuple(transform@v.co) for v in data.vertices]
        offset=len(m.points)
        m.points.extend(points)
        for face in data.polygons:
            m.faces.append([offset+i for i in face.vertices])
        m.uv.extend(uv.uv[:] for uv in data.uv_layers.active.data)
    # Rigid parts have disjoint indices, so adjoining vertices don't need welding.
    m.swap(master)
    master.matrix_world=anchor
    master.name=name
    for o in parts[1:]:
        bpy.data.objects.remove(o,do_unlink=True)


def batch():
    for side in ['Port','Starboard']:
        stock=list(bpy.data.collections['Warehouse • '+side].objects)
        combine(stock,Matrix.Identity(4),side+' • Stock LP')
    combine(bench,objects['BarricadeWorkbench'].matrix_world.copy(),'Bench_Frame')
    display=[o for o in objects if o.name.startswith('Soda_Display')]
    combine([cabinet]+display,objects['SodaStation'].matrix_world.copy(),'Soda_Cabinet')
    for light in [o for o in objects if o.type=='LIGHT']:
        bpy.data.objects.remove(light,do_unlink=True)


def stats():
    deps=bpy.context.evaluated_depsgraph_get()
    # Evaluated instance references are valid only during this iteration.
    meshes=triangles=slots=0
    for it in deps.object_instances:
        ob=it.object
        if ob.type=='MESH' and len(ob.data.materials):
            meshes+=1
            triangles+=len(ob.data.loop_triangles)
            slots+=len(ob.data.materials)
    return meshes,triangles,slots


def poses():
    animated=sorted([o for o in objects if o.animation_data and o.name!='Scrap_EnemyBlocker'],
                    key=lambda o:o.name)
    frames=(1,9,20,36,48,49,62,81,107,135,136,144,145,156,182,193)
    result={}
    for frame in frames:
        SC.frame_set(frame)
        for ob in animated:
            result[ob.name,frame]=np.array(ob.matrix_world)
    SC.frame_set(1)
    return result


def finish():
    SC.name='Ammo Storage • mobile'
    SC.camera=objects['01 • Enemy entry']
    objects['07 • Soda station'].data.lens=19
    objects['11 • Scrap barricade'].data.lens=35
    SC.frame_set(1)
    examples.hide_render=False
    SC.view_settings.exposure=0
    SC.cycles.samples=24
    SC.cycles.use_denoising=False
    SC.cycles.max_bounces=1
    SC.cycles.preview_samples=2
    SC.render.resolution_x,SC.render.resolution_y=1280,720
    SC.render.filepath='//'
    SC.cycles.device='CPU'
    SC.render.image_settings.color_mode='RGB'
    # Atlas lamps already include the warm spill. Only the small halo remains.
    glow=next(n for n in SC.compositing_node_group.nodes if n.type=='GLARE')
    glow.inputs['Threshold'].default_value=.80
    glow.inputs['Strength'].default_value=.22
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.camera=SC.camera
                space.region_3d.view_perspective='CAMERA'
                space.region_3d.view_camera_zoom=7
                space.region_3d.view_camera_offset=(0,0)
                space.overlay.show_overlays=False
                space.shading.type='SOLID'
                space.shading.color_type='TEXTURE'
                space.shading.light='FLAT'
                space.shading.show_cavity=False
                space.shading.show_shadows=False
                space.shading.show_specular_highlight=False
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active=objects['Feeder_Controller']
    bpy.data.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT),compress=True)


def build():
    before=stats()
    motion=poses()
    architecture()
    workbench()
    vending()
    conveyor()
    transfers()
    for sheet in (floor,shell,sides,props):
        sheet.save()
    batch()
    updated=poses()
    assert motion.keys()==updated.keys()
    for k,matrix in motion.items():
        assert np.allclose(matrix,updated[k],atol=.00001),k
    assert len([o for o in kit.objects if 'release_hp_percent' in o])==10
    assert kit.objects['Mk1_EnemyBlocker']['collision_role']=='enemy_movement'
    assert len([o for o in objects if o.name.startswith('Feeder_Track_')])==48
    assert not any(o.type=='LIGHT' for o in objects)
    after=stats()
    assert after[1]<before[1]*.15
    print('Before / after (visible meshes, evaluated triangles, material slots):',before,after)
    print(len(updated),'animated poses checked')
    finish()


if __name__=='__main__':
    build()
