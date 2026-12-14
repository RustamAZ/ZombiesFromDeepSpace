"""Blender 5.3, background mode: -b --factory-startup -P tools/blender/build_greenhouse.py -- --preview"""
import random
import sys
from pathlib import Path
from math import sin, cos, pi, tau

import bpy
from mathutils import Matrix, Vector as V

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from ammo_storage_mesh import Panels, clipped, xy, transverse
from greenhouse_soda import build_citrus
from greenhouse_passage import install_doors
from greenhouse_pumpkin import build_nursery

if not bpy.app.background:
    raise RuntimeError("Run as a standalone background build")
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.name = 'Greenhouse • Atrium 02'
rng = random.Random(246)
rand = rng.uniform
X, Y = 9, 12
SIDES = (-1, 1)
BAY_COUNT = 8
BAY = 2*Y/BAY_COUNT
TILE = BAY/2
BAYS = [-Y+BAY*i for i in range(BAY_COUNT+1)]
PORT_W, PORT_H = 4.2, 3.0
GRID_M = 2.0
PLANT_DEPTH, PLANT_GAP = 2.8, 1.8
PLANT_PITCH = PLANT_DEPTH + PLANT_GAP
TURRET_X, TURRET_Y = 3.10, PLANT_PITCH + PLANT_DEPTH/2 + 1.71 + 1.12
PLANT_X = TURRET_X + GRID_M
AISLE_GRATE_X, AISLE_LINE_X = 1.48, 1.68
# All overhead fittings follow the skylight datum. Only the vertical glazing changes height.
ROOF_Z = 6.96
ARCH = [(X,ROOF_Z-3.04),(X-.54,ROOF_Z-1.77),(X-1.84,ROOF_Z-.47),(X-2.78,ROOF_Z)]
MULLION_Z = ARCH[0][1]-.95
OUT = ROOT / 'art/models/Greenhouse_High.blend'
PREVIEW = ROOT / 'docs/previews'


def group(name):
    col = bpy.data.collections.new(name)
    sc.collection.children.link(col)
    return col


deck = group('01 • Deck & drainage')
sockets = group('02 • Turret pads')
anchors = group('03 • Attachment markers')
sides = group('04 • Sills & window arches')
glass = group('05 • Glazing')
roof = group('06 • Overhead canopy')
ends = group('07 • Bulkheads')
gallery = group('08 • Flower balcony')
plants = group('09 • Botanical dressing')
props = group('10 • Nursery equipment')
doors = group('11 • Preview doors | detachable')
rig = group('12 • Cameras & illumination')
distant = group('13 • Exterior panorama | preview only')
plant_slots = group('14 • Plant slot markings')


def rgb(h):
    return tuple(((int(h[k:k+2],16)/255+.055)/1.055)**2.4 for k in (0,2,4))


def paint(name, h, light=0, rough=.62):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    m.diffuse_color = (*rgb(h),1)
    b.inputs['Base Color'].default_value = m.diffuse_color
    b.inputs['Roughness'].default_value = rough
    if light:
        b.inputs['Emission Color'].default_value = m.diffuse_color
        b.inputs['Emission Strength'].default_value = light
    return m


ivory = paint('Petal ceramic','FCDCC1')
stone = paint('Biscuit','C4998C')
steel = paint('Steel','8790A1')
teal = paint('Oxidised teal','2A6970')
aqua = paint('Celadon','51A19B')
forest = paint('Deep petrol','204552')
rail = paint('Graphite','494C65')
ink = paint('Recess','1A293B')
tiles = [paint('Deck | heather '+h,h,0,.33) for h in ('79729A','746C93','817998')]
for tile in tiles:
    b = next(n for n in tile.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Coat Weight'].default_value=.16
    b.inputs['Coat Roughness'].default_value=.32
gold = paint('Marigold','FFB335')
ochre = paint('Butterscotch','DB7520')
orange = paint('Glow | mandarin','FF7203',1.65)
lamp = paint('Glow | apricot','FFAD0D',4.4)
cyan = paint('Glow | sky','24DBFF',3.8)
mint = paint('Glow | mint','BCFFDD',2.2)
sprout = paint('Glow | seedling','9AFB22',1.45)
terra = paint('Clay','C9613F')
peach = paint('Terracotta lip','FFA16E')
earth = paint('Peat','513130')
wood = paint('Wood','B77442')
leafy = [paint('Leaves | '+h,h,.065) for h in ('287B52','51A544','80C634','A9DA31','D3ED50','57BE76')]
petals = [paint('Petal | '+h,h,.18) for h in ('FF4292','FF87BE','FFFBDE','FFFAFA','F42B76')]
pollen = paint('Pollen','FFC226',.32)
pane = paint('Glass | sky blue','89D9FF',0,.12)
tree = pane.node_tree
shader = next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
shader.inputs['Alpha'].default_value=.065
pane.diffuse_color=(*rgb('8CD6FF'),.18)


def marker(name,pt):
    ob=bpy.data.objects.new(name,None)
    anchors.objects.link(ob)
    ob.location=pt
    ob.empty_display_size=.36
    return ob


def box(p,pt,dims,m,cut=0,plane=xy):
    x,y,z=pt
    a,b,c=(v/2 for v in dims)
    p.panel(plane,x-a,x+a,y-b,y+b,z-c,z+c,m,cut)


def rod(p,a,b,r,m,n=10,r2=None,phase=0):
    a,b=V(a),V(b)
    axis=(b-a).normalized()
    u=axis.orthogonal().normalized()
    v=axis.cross(u)
    angles=[phase+i*tau/n for i in range(n)]
    p.prism(lambda x,y,k:tuple((b if k else a)+(r2 if k and r2 is not None else r)*(u*x+v*y)),
            [(cos(t),sin(t)) for t in angles],0,1,m)


def bar(p,a,b,w,h,m):
    a,b=V(a),V(b)
    axis=(b-a).normalized()
    u=V((0,1,0)) if abs(axis.y)<.98 else V((1,0,0))
    u=(u-axis*u.dot(axis)).normalized()
    v=axis.cross(u)
    box(p,(0,0,.5),(w,h,1),m,0,lambda x,y,d:tuple(a+(b-a)*d+u*x+v*y))


def band(p,plane,x,y,d,w,h,thick,m,cut):
    outer=clipped(x-w/2,x+w/2,y-h/2,y+h/2,cut)
    inner=clipped(x-w/2+thick,x+w/2-thick,y-h/2+thick,y+h/2-thick,cut*.76)
    for i in range(8):
        p.prism(plane,[outer[i-1],outer[i],inner[i],inner[i-1]],d,d+.007,m)


def lens(p,plane,x,y,d,w,h,c=lamp):
    for i,(sz,m) in enumerate(((1,rail),(.81,ochre if c==lamp else forest),(.65,orange if c==lamp else teal),(.50,c))):
        box(p,(x,y,d+.046+i*.054),(w*(.47+.53*sz),h*sz,.092 if i==0 else .058),m,h*.21*sz,plane)


def emblem(p,plane,x,y,z,s,m):
    for t in SIDES:
        outline=[(0,-.12),(.043,.112),(.24,.334),(.63,.442),(.591,.167),(.433,-.013),(.11,-.084),(.042,-.16)]
        p.prism(plane,[(x+t*u*s,y+v*s) for u,v in outline],z,z+.007,m)
    box(p,(x,y-.23*s,z+.004),(.072*s,.48*s,.008),m,0,plane)


def floor():
    p=Panels('Deck • satin heather',.014)
    box(p,(0,0,-.19),(2*X+.4,2*Y+.45,.18),rail)
    for i in range(10):
        x=(i-4.5)*2*X/10
        for j in range(2*BAY_COUNT):
            y=(j-BAY_COUNT+.5)*TILE
            box(p,(x,y,-.061),(2*X/10-.014,TILE-.014,.122),rng.choice(tiles),.045)
            for a in SIDES:
                for b in SIDES:
                    box(p,(x+a*(X/10-.103),y+b*(TILE/2-.12),.001),(.066,.055,.006),steel,.019)
    p.finish(deck)
    p=Panels('Deck • grated channels and amber paint',.004)
    for s in SIDES:
        for i in range(2*BAY_COUNT):
            y=(i-BAY_COUNT+.5)*TILE
            box(p,(s*AISLE_GRATE_X,y,.005),(.26,TILE-.04,.013),rail,.055)
            for k in range(14):
                box(p,(s*AISLE_GRATE_X,y+(k-6.5)*.098,.012),(.16,.064,.006),ink,.02)
            for k in (-TILE/4,TILE/4):
                box(p,(s*AISLE_LINE_X,y+k,.005),(.115,TILE/2-.15,.008),gold,.02)
            box(p,(s*(X-.64),y,.005),(.18,TILE-.03,.013),rail,.05)
            box(p,(s*(X-.64),y,.014),(.055,1.26,.012),orange,.02)
    # Keep the centre path clear. Only planting positions carry a sprout.
    for sign in SIDES:
        for i in range(2):
            y=sign*(TURRET_Y+.36+i*.494)
            p.prism(xy,[(x,y-sign*d) for x,d in ((-.52,0),(0,.24),(.52,0),(.52,.19),(0,.43),(-.52,.19))],
                    .002,.009,gold)
    p.finish(deck)
    for i,(x,y) in enumerate(( (TURRET_X*s,TURRET_Y*t) for t in SIDES for s in SIDES ),1):
        marker('TurretSlot_%02d'%i,(x,y,0))['clear_radius_m']=1.10
        p=Panels('Turret %02d • flush mount'%i,.005)
        box(p,(x,y,.005),(2.23,2.23,.009),rail,.38)
        band(p,xy,x,y,.012,2.24,2.24,.1,gold,.34)
        for k in range(8):
            a=k*pi/4
            def local(u,v,d):
                return x+u*cos(a)-v*sin(a),y+u*sin(a)+v*cos(a),d
            box(p,(.818,0,.015),(.097,.535,.01),gold,.023,local)
            box(p,(.959,0,.014),(.04,.25,.01),cyan if k%2==0 else steel,.015,local)
        for w,h in ((.48,.06),(.06,.48)):
            box(p,(x,y,.014),(w,h,.009),ivory,.015)
        p.finish(sockets)
    lime=paint('Paint | leaf green','ACE673',.18)
    for i,(x,y) in enumerate(((PLANT_X*s,j*PLANT_PITCH) for s in SIDES for j in (-1,0,1)),1):
        marker('PlantSlot_%02d'%i,(x,y,0))['reserved_size_m']=[2.5,PLANT_DEPTH]
        p=Panels(f'Plant {i:02} • floor stencil',0)
        band(p,xy,x,y,.003,2.42,PLANT_DEPTH-.05,.047,aqua,.302)
        for a in SIDES:
            for b in SIDES:
                corner=[(.51,1.40),(.92,1.40),(1.235,1.045),(1.235,.63),
                        (1.11,.63),(1.11,.99),(.862,1.276),(.51,1.276)]
                p.prism(xy,[(x+a*u,y+b*v) for u,v in corner],.01,.016,lime)
        box(p,(x,y,.005),(1.23,1.23,.009),forest,.263)
        band(p,xy,x,y,.01,1.19,1.19,.042,lime,.241)
        emblem(p,xy,x,y,.018,.728,lime)
        p.finish(plant_slots)


def canopy():
    # Coordinates of the window ribbon from the sill to the horizontal roof.
    for s in SIDES:
        profile=[(s*X,1.04)]+[(s*x,z) for x,z in ARCH]
        p=Panels('Sill • '+str(s),.027)
        wall=lambda u,v,d:(s*(X-d),u,v)
        box(p,(0,.42,-.04),(2*Y,1.16,.45),forest,0,wall)
        for i in range(BAY_COUNT):
            y=BAYS[i]+TILE
            box(p,(y,.54,.211),(BAY-.04,.94,.18),teal,.09,wall)
            box(p,(y,.2,.29),(BAY-.04,.32,.15),rail,.05,wall)
            box(p,(y,1.035,.345),(BAY-.01,.165,.86),ivory,.04,wall)
            box(p,(y,.87,.308),(BAY-.03,.109,.21),stone,.02,wall)
            lens(p,wall,y,.604,.30,1.46,.292,cyan)
            for a in SIDES:
                box(p,(y+a*(TILE-.31),.61,.32),(.19,.62,.084),aqua,.04,wall)
        p.finish(sides)
        g=Panels('Blue glass • '+str(s),0)
        p=Panels('Glazing • crossbars '+str(s),.013)
        for (x,z),(xx,zz) in zip(profile,profile[1:]):
            bar(g,(x,0,z),(xx,0,zz),2*Y,.024,pane)
            for y in [y+TILE for y in BAYS[:-1]]:
                bar(p,(x,y,z),(xx,y,zz),.083,.095,steel)
        for x,z in profile+[(X*s,MULLION_Z)]:
            box(p,(x,0,z),(.14,2*Y,.125),rail)
            box(p,(x-s*.065,0,z),(.04,2*Y-.01,.07),steel)
        p.finish(sides)
        g.finish(glass)
        for i,y in enumerate(BAYS):
            p=Panels(f'Glasshouse rib {s}.{i}',.025)
            for j,((x,z),(xx,zz)) in enumerate(zip(profile,profile[1:])):
                a=V((x,y,z)); b=V((xx,y,zz))
                n=V((-s*(zz-z),0,s*(xx-x))).normalized()
                tangent=(b-a).normalized()
                bar(p,a-tangent*.09,b+tangent*.09,.24,.31,forest)
                bar(p,a+n*.164,b+n*.164,.18,.066,teal)
                if j==2:
                    def slope(u,v,d):
                        return tuple((a+b)*.5+tangent*u+V((0,v,0))+n*d)
                    lens(p,slope,0,0,.18,1.14,.46)
                if j==0:
                    box(p,(y,MULLION_Z,.12),(.39,1.04,.28),ivory,.074,wall)
                    lens(p,wall,y,MULLION_Z,.258,.28,.81)
                    box(p,(y,1.36,.135),(.37,.48,.28),teal,.055,wall)
                else:
                    box(p,(x,y,z),(.413,.41,.388),aqua,.072)
                    rod(p,(x-s*.19,y,z),(x-s*.232,y,z),.07,rail,8)
            p.finish(sides)
        p=Panels('Ceiling • coffer '+str(s),.028)
        down=lambda u,v,d:(u,v,ROOF_Z-d)
        box(p,(s*4.59,0,-.15),(3.24,2*Y+.05,.32),forest,0,down)
        for j in range(BAY_COUNT):
            y=BAYS[j]+TILE
            box(p,(s*4.63,y,.042),(2.94,BAY-.08,.14),teal,.19,down)
            box(p,(s*4.63,y,.12),(2.39,2.48,.126),forest,.24,down)
            box(p,(s*4.63,y,.189),(2.21,2.3,.10),rail,.19,down)
            lens(p,down,s*4.63,y,.24,1.66,.86)
            for t in SIDES:
                box(p,(s*4.63,y+t*.803,.24),(1.72,.088,.054),steel,.03,down)
            box(p,(s*4.62,y-TILE,.18),(3.2,.258,.42),aqua,.045,down)
        for x in (3.02,6.23):
            box(p,(s*x,0,.18),(.396,2*Y,.54),ivory,.03,down)
            box(p,(s*x,0,.462),(.197,2*Y-.01,.042),stone,0,down)
            for y in BAYS[1:-1]:
                box(p,(s*x,y,.175),(.49,.406,.677),teal,.056,down)
        p.finish(roof)
    g=Panels('Skylight • blue glass',0)
    box(g,(0,0,ROOF_Z),(6.1,2*Y,.032),pane)
    g.finish(glass)
    p=Panels('Skylight • lattice',.022)
    for x in (-1.5,0,1.5):
        box(p,(x,0,ROOF_Z-.04),(.136,2*Y,.2),rail)
    for i in range(-BAY_COUNT,BAY_COUNT+1):
        box(p,(0,i*TILE,ROOF_Z-.094),(6.03,.12 if i%2 else .26,.22),rail if i%2 else teal)
    p.finish(roof)

class Foliage:
    """Folded blades, cup-shaped flowers and trailing vines, batched per planter."""
    def __init__(self,name):
        self.name=name
        self.v=[]
        self.f=[]
        self.m=[]

    def face(self,points,m):
        self.f.append(tuple(range(len(self.v),len(self.v)+len(points))))
        self.v.extend(points)
        self.m.append(m)

    def blade(self,origin,axis,side,up,width,arch,m,petal=False):
        last=None
        widths=(.1,.59,.98,1,.65) if petal else (.09,.75,1,.65,.025)
        for i,k in enumerate(widths):
            t=i/4
            mid=origin+axis*t+up*(arch*sin(t*pi))
            edge=mid+up*((.22 if petal else -.26)*k*width)
            row=(edge-side*k*width,mid,edge+side*k*width)
            if last:
                for j in (0,1):
                    self.face([last[j],row[j],row[j+1],last[j+1]],m)
            last=row
        if not petal and width>.08:
            for j in range(3):
                t=j*.25
                a=origin+axis*t+up*(arch*sin(t*pi)+.002)
                b=origin+axis*(t+.25)+up*(arch*sin((t+.25)*pi)+.002)
                self.face([a-side*width*.026,b,b+side*width*.035,a+side*width*.026],leafy[4])

    def stem(self,a,b,r):
        axis=(b-a).normalized()
        u=axis.orthogonal().normalized()*r
        v=axis.cross(u)
        for t in (u,v):
            self.face([a-t,a+t,b+t,b-t],leafy[1])

    def bush(self,pt,size,bloom=False):
        pt=V(pt)
        up=V((0,0,1))
        for j in range(21):
            a=j*2.4+rand(-.3,.3)
            u=V((cos(a),sin(a),0))
            v=V((-sin(a),cos(a),0))
            t=(j+.2)/21
            length=size*rand(.75,1.14)
            color=rng.choice(leafy[0:4] if j<9 else leafy[1:])
            self.blade(pt+u*size*.056,(u*(.74-.54*t)+up*(1.22*t-.19))*length,v,
                       (up-u*t).normalized(),size*rand(.095,.174),length*.315,color)
        if bloom:
            shade=rng.choice(petals) if pt.z>3 else rng.choice([petals[0],petals[2],petals[3]])
            for i in range(9):
                a=i*2.4
                u=V((cos(a),sin(a),0))
                loc=pt+size*(u*(i/16)+up*(rand(1.0,1.35)-i*.067))
                norm=(u*.97+up*rand(.36,1.6)).normalized()
                self.stem(pt,loc,size*.018)
                self.flower(loc,size*rand(.19,.28),norm,shade if i%4 else rng.choice(petals))

    def flower(self,pt,r,n,color):
        u=n.orthogonal().normalized()
        v=n.cross(u)
        for j in range(5):
            a=j*tau/5
            self.blade(pt,(u*cos(a)+v*sin(a)+n*.16)*r,v*cos(a)-u*sin(a),n,r*.406,-r*.102,color,True)
        edge=[pt+r*(u*cos(j*pi/4)+v*sin(j*pi/4))*.32 for j in range(8)]
        for j in range(8):
            self.face([edge[j-1],edge[j],pt+n*.31*r],pollen)

    def ivy(self,pt,length,width,reach=0):
        pt=V(pt)
        for k in range(4):
            a=rand(0,tau)
            start=pt+V((sin(a),cos(a),0))*width*rand(.06,.68)
            count=int(rand(.54,1.14)*length/(width*.32))+2
            previous=pt
            if reach:
                previous=start+V((0,-reach,0))
                self.stem(pt,previous,width*.062)
                start=previous
            for i in range(count):
                ang=a+i*2.4
                u=V((cos(ang),sin(ang),0))
                v=V((-sin(ang),cos(ang),0))
                z=V((0,0,1))
                scale=width*(1-.53*i/count)
                pos=start-z*i*width*.306+v*.035
                self.stem(previous,pos,width*.048)
                previous=pos
                self.blade(pos,(u*.75-z*.96)*scale,v,(u+z).normalized(),.431*scale,
                           scale*.27,rng.choice(leafy[1:5]))

    def finish(self,col=plants):
        mesh=bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.v,[],self.f)
        palette=list(dict.fromkeys(self.m))
        for m in palette:
            mesh.materials.append(m)
        for f,m in zip(mesh.polygons,self.m):
            f.material_index=palette.index(m)
        mesh.update()
        ob=bpy.data.objects.new(self.name,mesh)
        col.objects.link(ob)
        return ob


def pot(p,fol,pt,r,bloom=True,tall=1):
    x,y,z=pt
    def at(f):
        return x,y,z+f*r
    rod(p,at(.02),at(1.11),r*.69,terra,10,r*.94)
    rod(p,at(.12),at(.24),r*.756,peach)
    rod(p,at(.93),at(1.17),r,peach)
    rod(p,at(1.17),at(1.19),r*.87,earth)
    fol.bush(at(1.19),r*tall*(1.82 if bloom else 2.48),bloom)


def border():
    for s in SIDES:
        for i,y in enumerate(BAYS[:-1]):
            p=Panels(f'Window boxes {s}.{i}',.009)
            f=Foliage(f'Window garden {s}.{i}')
            for j,r in enumerate((.26,.196,.306)):
                pot(p,f,(s*(X-.39),y+TILE+(j-1)*.86,1.113),r,(i+j)%3==1,rand(.87,1.41))
            if i%2==0:
                x=s*(X-.84)
                mid=y+TILE
                z=3.0
                pot(p,f,(x,mid,z),.408)
                for k in range(3):
                    a=tau*k/3
                    rod(p,(x+cos(a)*.37,mid+sin(a)*.37,z+.43),(x,mid,ROOF_Z-1.49),.019,ochre,6)
                rod(p,(x,mid,ROOF_Z-1.59),(x,mid,ROOF_Z-1.34),.094,rail,8)
                for t in SIDES:
                    f.ivy((x-s*.31,mid+t*.19,z+.45),.74,.147)
            if i>0:
                f.ivy((s*(X-2.78),y,ROOF_Z-.27),rand(.71,1.58),.296)
            if i==0 or (i==BAY_COUNT-1 and s==1):
                pot(p,f,(s*(X-1.14),y+1.45,.004),.56,False,1.31)
                pot(p,f,(s*(X-2.55),y+2.03,.004),.387)
            p.finish(props)
            f.finish()


def balcony():
    p=Panels('Juliet balcony • support & rail',.024)
    face=lambda u,v,d:(u,Y-d,v)
    box(p,(0,3.98,.97),(12.48,.41,1.57),teal,.117,face)
    box(p,(0,4.047,1.79),(12.56,.36,.226),ivory,.086,face)
    box(p,(0,4.24,1.78),(12.42,.057,.23),stone,.02,face)
    for i in range(-4,5):
        x=i*1.5
        rod(p,face(x,4.23,1.75),face(x,5.04,1.75),.041,gold,8)
        box(p,(x,4.3,1.75),(.154,.19,.15),teal,.024,face)
        if i%2==0:
            box(p,(x,4.02,1.902),(.18,.334,.082),stone,.021,face)
            rod(p,face(x,4.02,1.933),face(x,4.02,1.986),.049,steel,8)
        if abs(i)>1:
            bar(p,face(x,3.18,.285),face(x,3.866,1.47),.215,.26,forest)
    for z in (4.62,5.03):
        rod(p,face(-6,z,1.75),face(6,z,1.75),.046,gold)
        for s in SIDES:
            rod(p,face(s*6,z,1.75),face(s*6,z,.20),.046,gold)
    p.finish(gallery)
    for i in range(-2,3):
        p=Panels(f'Balcony planter {i}',.02)
        f=Foliage(f'Balcony blossoms {i}')
        x=i*2.462
        d=2.19 if not i else 1.24
        z=4.49 if not i else 4.223
        box(p,(x,z+.19,d),(1.96,.406,.755),terra,.085,face)
        box(p,(x,z+.365,d),(2.064,.133,.807),peach,.04,face)
        box(p,(x,z+.44,d),(1.90,.022,.715),earth,.02,face)
        if i==0:
            for s in SIDES:
                box(p,(s*.75,4.385,d),(.135,.309,.75),teal,.026,face)
                box(p,(s*.75,4.359,1.912),(.135,.15,.608),teal,.015,face)
        for k in range(5):
            f.bush(face(x+(k-2)*.386,z+.46,d),rand(.51,.68),True)
        for s in SIDES:
            f.ivy(face(x+s*.794,z+.492,d+.415),rand(.55,1.14),.20,.40 if i else 0)
        p.finish(gallery)
        f.finish(gallery)


def bulkhead(s):
    face=lambda u,v,d:(s*u,s*(Y-d),v)
    key='Reactor' if s>0 else 'Boarding'
    port=marker('Port_'+key,face(0,0,0))
    port.rotation_euler.z=0 if s>0 else pi
    port['opening_m']=[PORT_W,PORT_H]
    p=Panels(key+' • portal and wall plating',.023)
    contour=[(-X,3),(X,3)]+ARCH+[(-x,z) for x,z in reversed(ARCH)]
    p.prism(face,contour,-.34,0,forest)
    p.prism(face,clipped(-6.84,6.84,3.388,ROOF_Z-.11,.60),-.018,.142,teal)
    for t in SIDES:
        box(p,((X+PORT_W/2)*.5*t,PORT_H/2-.05,-.17),(X-PORT_W/2,PORT_H+.10,.34),forest,0,face)
        pitch=(X-2.68)/4
        for i in range(4):
            x=t*(2.68+(i+.5)*pitch)
            box(p,(x,2.1,.053),(pitch-.06,3.798,.178),teal,.135,face)
            box(p,(x,1.19,.166),(pitch-.09,1.76,.139),aqua,.105,face)
            box(p,(x,.39,.244),(pitch-.10,.57,.181),rail,.062,face)
            lens(p,face,x,.419,.34,1.12,.22,cyan)
            for j in range(2):
                box(p,(x,1.36+j*.146,.244),(1.12,.074,.04),forest,.024,face)
        for x in (2.76,6.19):
            box(p,(t*x,2.07,.15),(.284,4.16,.4),forest,.038,face)
            box(p,(t*x,1.98,.35),(.166,3.91,.068),teal,.038,face)
            box(p,(t*x,.44,.255),(.472,.88,.40),stone,.063,face)
        outline=[(2.1,0),(2.1,3.0),(2.59,3.0),(2.59,.66),(2.71,.535),(2.71,0)]
        p.prism(face,[(x*t,z) for x,z in outline],0,.535,ivory)
        box(p,(t*2.364,1.83,.56),(.34,1.58,.16),stone,.106,face)
        lens(p,face,t*2.364,1.84,.64,.32,1.16)
        box(p,(t*2.14,1.49,.55),(.072,2.98,.07),rail,.02,face)
        for z in (.32,.75,2.87):
            rod(p,face(t*2.39,z,.535),face(t*2.39,z,.569),.058,rail,8)
    p.prism(face,[(-2.59,3),(-2.59,3.25),(-2.16,3.72),(2.16,3.72),(2.59,3.25),(2.59,3)],0,.535,ivory)
    box(p,(0,3.262,.541),(3.96,.476,.16),forest,.173,face)
    for i in range(4):
        x=(i-1.5)*.57
        p.prism(face,[(x-.283,3.106),(x+.063,3.106),(x+.283,3.42),(x-.063,3.42)],.618,.66,lamp)
    if s<0:
        sign_z=4.94
        box(p,(0,sign_z,.239),(6.28,1.95,.39),forest,.48,face)
        band(p,face,0,sign_z,.44,6.12,1.825,.049,cyan,.38)
        emblem(p,face,0,sign_z,.45,1.65,mint)
        for t in SIDES:
            for j in range(3):
                box(p,(t*(1.71+j*.343),sign_z,.467),(.145,.65,.073),gold,.048,face)
    for j in range(-2,3):
        lens(p,face,j*2.333,ROOF_Z-.87,.179,1.231,.31)
        if s>0 or abs(j)==2:
            box(p,(j*2.333,ROOF_Z-1.36,.167),(1.748,.119,.052),forest,.039,face)
    p.finish(ends)

    p=Panels(key+' • propagation shelves',.014)
    f=Foliage(key+' • nursery')
    for t in SIDES:
        for j,x in enumerate((4.04,6.94)):
            z=2.73 if j else 2.64
            box(p,(x*t,z,.516),(1.92,.133,.74),ivory,.05,face)
            for i in SIDES:
                bar(p,face(x*t+i*.629,z-.37,.2),face(x*t+i*.629,z-.04,.755),.073,.08,rail)
            for i in range(3):
                pot(p,f,face(t*x+(i-1)*.546,z+.064,.52),.209,i==1)
        if t==1:
            box(p,(4.32,1.771,.38),(1.913,1.309,.309),ivory,.156,face)
            box(p,(4.32,1.771,.549),(1.749,1.154,.128),rail,.105,face)
            box(p,(4.32,1.771,.634),(1.62,1.028,.051),ink,.078,face)
            emblem(p,face,3.985,1.78,.669,.52,cyan)
            for i in range(4):
                box(p,(4.661,1.554+i*.144,.682),(.458 if i!=1 else .27,.052,.025),mint if i==3 else cyan,.017,face)
        else:
            box(p,(-4.256,.239,.802),(1.15,.473,1.163),rail,.102,face)
            box(p,(-4.256,.19,.802),(1.19,.16,1.204),teal,.052,face)
            for z in (.565,2.23):
                rod(p,face(-4.256,z-.145,.802),face(-4.256,z+.145,.802),.545,steel,12)
                rod(p,face(-4.256,z-.048,.802),face(-4.256,z+.048,.802),.555,rail,12)
            rod(p,face(-4.256,.66,.802),face(-4.256,2.11,.802),.443,sprout,12)
            emblem(p,face,-4.256,1.483,1.26,.581,mint)
            for z in (.57,2.23):
                box(p,(-4.256,z,.352),(.46,.196,.48),rail,.024,face)
            for a in SIDES:
                rod(p,face(-4.256+a*.424,.66,.944),face(-4.256+a*.424,2.11,.944),.044,forest,8)
        for i in range(3):
            x=t*(1.121+i*2.213)
            box(p,(x,ROOF_Z-.449,.486),(.76,.27,.823),forest,.068,face)
            f.ivy(face(x,ROOF_Z-.462,.883),rand(.58,1.13),.365)
        if s>0:
            f.ivy(face(6.18*t,4.186,1.75),1.547,.252)
    p.finish(props)
    f.finish()

def garden_tools():
    # Keep the supplies beside the entrance and outside the planting bays.
    x,y=-6.82,-8.12
    p=Panels('Potting supplies • seed chest',.014)
    box(p,(x,y,.452),(1.58,1.08,.87),earth,.059)
    for k in range(4):
        box(p,(x,y,.156+k*.19),(1.63,1.128,.175),wood,.047)
    box(p,(x,y,.878),(1.71,1.21,.163),wood,.044)
    for a in SIDES:
        box(p,(x+a*.598,y,.506),(.111,1.224,.966),ochre,.021)
        for b in SIDES:
            box(p,(x+a*.725,y+b*.478,.139),(.251,.276,.239),rail,.032)
            for z in (.229,.783):
                rod(p,(x+a*.6,y+b*.609,z),(x+a*.6,y+b*.633,z),.039,rail,8)
    for t in SIDES:
        plane=lambda u,v,d:(x+u,y+t*d,v)
        box(p,(0,.485,.568),(.777,.42,.048),forest,.072,plane)
        emblem(p,plane,0,.485,.598,.444,ivory)
    p.finish(props)
    p=Panels('Sunshine • watering can',.009)
    x+=.12
    z=.97
    rod(p,(x,y,z),(x,y,z+.554),.326,gold,16,.278)
    for h,r in ((.044,.334),(.559,.292)):
        rod(p,(x,y,z+h-.03),(x,y,z+h+.03),r,ochre,16)
    rod(p,(x,y,z+.581),(x,y,z+.592),.227,earth,16)
    rod(p,(x-.28,y,z+.15),(x-.725,y,z+.614),.108,gold,10,.065)
    rod(p,(x-.71,y,z+.59),(x-.813,y,z+.702),.076,ochre,10,.132)
    rod(p,(x-.812,y,z+.701),(x-.835,y,z+.72),.116,steel,10)
    path=[(.24,.45),(.45,.507),(.529,.415),(.484,.18),(.28,.142)]
    for (u,h),(v,k) in zip(path,path[1:]):
        rod(p,(x+u,y,z+h),(x+v,y,z+k),.052,gold,8)
    for a in SIDES:
        rod(p,(x,y+a*.25,z+.51),(x,y+a*.213,z+.806),.039,ochre,8)
    rod(p,(x,y-.241,z+.806),(x,y+.241,z+.806),.061,aqua,10)
    p.finish(props)
    p=Panels('Corner • nursery urns',.015)
    f=Foliage('Corner • daisies')
    for s in SIDES:
        pot(p,f,(s*7.76,6.76,.003),.471,True,1.13)
    pot(p,f,(5.66,9.89,.003),.471,True,1.13)
    pot(p,f,(7.78,-8.08,.003),.472,False,1.48)
    p.finish(props)
    f.finish()


def environment():
    world=bpy.data.worlds.new('Greenhouse • daylight')
    sc.world=world
    world.use_nodes=True
    nd=world.node_tree.nodes
    link=world.node_tree.links.new
    bg=next(n for n in nd if n.type=='BACKGROUND')
    coord=nd.new('ShaderNodeTexCoord')
    xyz=nd.new('ShaderNodeSeparateXYZ')
    ramp=nd.new('ShaderNodeValToRGB')
    link(coord.outputs['Normal'],xyz.inputs[0])
    elevation=nd.new('ShaderNodeMath')
    elevation.operation='MULTIPLY'
    elevation.inputs[1].default_value=-1
    link(xyz.outputs['Z'],elevation.inputs[0])
    link(elevation.outputs[0],ramp.inputs[0])
    colors=ramp.color_ramp.elements
    colors[0].color=(*rgb('B0E8FF'),1)
    colors[1].color=(*rgb('4975EB'),1)
    colors.new(.315).color=(*rgb('529DFF'),1)
    link(ramp.outputs[0],bg.inputs[0])
    bg.inputs[1].default_value=.79
    # The cyclorama can be excluded as a single collection for the ship environment.
    f=Foliage('Distant garden • cloudbanks and treetops')
    sky=[paint('Cloud silver','FEFEFF',.85),paint('Cloud shadow','BEDDFF',.74)]
    haze=[paint('Horizon '+h,h,.48) for h in ('72BCCD','69A59F','408F82','60A959','9FCB57')]
    def puff(pt,r,h,m):
        x,y,z=pt
        rings=[]
        for i in range(7):
            a=pi*(i/6-.5)
            rings.append([(x+r*cos(a)*cos(j*tau/10),y+r*cos(a)*sin(j*tau/10),z+h*sin(a)) for j in range(10)])
        for i in range(6):
            for j in range(10):
                f.face([rings[i][j-1],rings[i][j],rings[i+1][j],rings[i+1][j-1]],m)
    for i in range(33):
        a=tau*i/33
        z=rand(5,37)
        for j in range(8):
            b=a+rand(-.133,.133)
            puff((62*cos(b),62*sin(b),z+rand(-1,1)),rand(2,5.75),rand(1,3.98),sky[j%2])
    for i,r in enumerate((54,43,33,26,22)):
        for j in range(68):
            a=tau*(j+rand(0,.64))/68
            z=rand(-2.2,1.4)+1.17*cos(7*a)+.96*i/5
            w=rand(.056,.136)*r
            puff((r*cos(a),r*sin(a),z-w*.45),w,w*rand(.73,1.31),haze[i])
    trees=Panels('Distant garden • branches',0)
    for i in range(28):
        a=tau*i/28
        r=rand(23,31)
        length=rand(2,6)
        root=V((r*cos(a),r*sin(a),-2))
        trunk=root+V((.28,.376,length))
        rod(trees,root,trunk,.34,earth,7,.21)
        for j in range(5):
            angle=j*2.4
            top=trunk+V((cos(angle)*1.21,sin(angle)*1.21,rand(.46,2.1)))
            rod(trees,trunk-V((0,0,.36)),top,.186,wood,7,.086)
            puff(top,1.38,.842,haze[2])
            for k in range(3):
                puff(top+V((rand(-.86,.86),rand(-.61,.61),.523)),rand(.72,1.18),rand(.52,.96),haze[3+k%2])
    trees.finish(distant).visible_shadow=False
    backdrop=f.finish(distant)
    backdrop.visible_shadow=False
    backdrop.visible_diffuse=False
    backdrop.visible_glossy=False


def area(name,pt,target,color,watts,size,height=None):
    data=bpy.data.lights.new(name,'AREA')
    data.energy=watts
    data.color=rgb(color)
    data.shape='RECTANGLE'
    data.size=size
    data.size_y=height or size
    ob=bpy.data.objects.new(name,data)
    rig.objects.link(ob)
    ob.location=pt
    ob.rotation_euler=(V(target)-V(pt)).to_track_quat('-Z','Y').to_euler()
    return ob


def camera(name,pt,target,lens):
    data=bpy.data.cameras.new(name)
    data.lens=lens
    data.clip_end=160
    ob=bpy.data.objects.new(name,data)
    rig.objects.link(ob)
    ob.location=pt
    ob.rotation_euler=(V(target)-V(pt)).to_track_quat('-Z','Y').to_euler()
    return ob


def lighting():
    sun=bpy.data.lights.new('Sunlight','SUN')
    sun.energy=8.7
    sun.angle=.028
    sun.color=rgb('FFE2AE')
    ob=bpy.data.objects.new('Sunlight',sun)
    rig.objects.link(ob)
    ob.rotation_euler=V((1,.253,-.54)).to_track_quat('-Z','Y').to_euler()
    for s in SIDES:
        for i in range(BAY_COUNT):
            y=BAYS[i]+TILE
            area('Canopy light',(s*4.63,y,ROOF_Z-.46),(s*5,y,1),'FFB56F',113,1.31,.59)
            area('Sill bounce',(s*(X-.48),y,.595),(s*(X-1.25),y,.145),'45DAFF',14,1.15,.187)
        area('Entry lamp',(0,s*(Y-.963),3.23),(0,s*(Y-2.1),0),'FF8D26',106,1.63,.37)
        area('Gallery bounce',(0,s*(Y-4.35),4.59),(0,s*(Y-.1),2.77),'FFEACC',343,5.27,3.22)
        for t in SIDES:
            area('Portal light',(t*2.351,s*(Y-.977),1.77),(t*2,s*(Y-1.92),1.32),'FF8625',51,.25,1.03)
    tree=bpy.data.node_groups.new('Garden • lamp halation','CompositorNodeTree')
    tree.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
    source=tree.nodes.new('CompositorNodeRLayers')
    glow=tree.nodes.new('CompositorNodeGlare')
    glow.inputs['Type'].default_value='Fog Glow'
    glow.inputs['Threshold'].default_value=1.28
    glow.inputs['Strength'].default_value=.44
    glow.inputs['Size'].default_value=.36
    result=tree.nodes.new('NodeGroupOutput')
    source.location=(-280,0)
    result.location=(240,0)
    tree.links.new(source.outputs['Image'],glow.inputs['Image'])
    tree.links.new(glow.outputs['Image'],result.inputs['Image'])
    sc.compositing_node_group=tree


def validate():
    pads=[o.location for o in anchors.objects if o.name.startswith('TurretSlot_')]
    beds=[o.location for o in anchors.objects if o.name.startswith('PlantSlot_')]
    assert len(pads)==4 and len(beds)==6
    # Account for the full future planter footprint, not just its stencil.
    for sign in SIDES:
        pair=sorted((p for p in pads if sign*p.x>0),key=lambda p:p.y)
        row=sorted((p for p in beds if sign*p.x>0),key=lambda p:p.y)
        assert len(pair)==2 and len(row)==3
        assert all(abs(q.x-p.x)>=GRID_M-.001 for p in pair for q in row)
        assert all(abs(b.y-a.y-PLANT_DEPTH-PLANT_GAP)<.001 for a,b in zip(row,row[1:]))
        assert min(row[0].y-pair[0].y,pair[-1].y-row[-1].y)-1.12-PLANT_DEPTH/2>1.70
    zones=[(p,1.12,1.12,2.4) for p in pads]+[(p,1.25,PLANT_DEPTH/2,2.4) for p in beds]
    for i,(p,w,d,h) in enumerate(zones):
        assert abs(p.x)+w<X and abs(p.y)+d<Y
        for q,a,b,_ in zones[:i]:
            assert abs(q.x-p.x)>=w+a or abs(q.y-p.y)>=d+b
    for s in SIDES:
        zones.append((V((0,s*Y,0)),PORT_W/2,.83,PORT_H))
    for col in (props,plants,ends,gallery,sides,soda):
        for ob in col.objects:
            for v in ob.data.vertices:
                x,y,z=ob.matrix_world @ v.co
                if .01<z<PORT_H:
                    for p,w,d,h in zones:
                        assert z>=h or abs(x-p.x)>=w-.001 or abs(y-p.y)>=d-.001, (ob.name,v.co,p)
    button=soda.objects['Soda_Button']
    can=soda.objects['Soda_Dispensed']
    assert can.data==soda.objects['Soda_Can'].data
    for frame,scale,travel in ((1,0,0),(9,0,.045),(20,1,0),(40,1,0),(59,0,0)):
        sc.frame_set(frame)
        assert abs(button.matrix_world.translation.z-1.36)<.001
        assert abs(button.location.y+.616-travel)<.001 and abs(can.scale.x-scale)<.001
        if scale:
            assert abs(can.location.x-.259)<.03 and abs(can.location.z-.396)<.002
    sc.frame_set(1)
    print('Clearance and animation OK • 4 pads, 6 plant slots, 2 ports, 1 vending machine')


floor()
canopy()
for side in SIDES:
    bulkhead(side)
border()
balcony()
garden_tools()
environment()
lighting()
station=marker('SodaStation',(-6.905,10.418,0))
station.rotation_euler.z=pi/4
soda=build_citrus(sc,paint)
area('Citrus • showcase',(-5.96,9.95,2.38),(-6.463,10.24,1.24),'FFBA66',5,.72,.24)
area('Citrus • tray',(-6.29,10.178,.54),(-6.349,10.256,.32),'FF9E31',.64,.204,.062)
bpy.context.view_layer.update()
validate()
bpy.context.view_layer.update()
for ob in glass.objects:
    ob.display_type='WIRE'
install_doors(sc,doors,mobile=False)
for col in (sockets,plant_slots,props,plants,gallery):
    for ob in col.objects:
        center=sum((V(p) for p in ob.bound_box),V())/8
        ob.data.transform(Matrix.Translation(-center))
        ob.location=center
main=camera('Entry • towards reactor',(0,-11.58,2.52),(0,5,-.34),15.5)
detail=camera('Garden • port',(1.13,3.62,2.32),(-6.663,-8.54,2.593),20)
bal=camera('Blossoms • balcony',(-4.83,3.75,3.25),(-.98,10.75,4.326),24)
vend=camera('Citrus • purchase',(-5.41,7.258,1.658),(-6.789,10.27,1.29),20.33)
plan=camera('Deck • planting layout',(0,0,3.37),(0,0,0),20)
plan.data.type='ORTHO'
plan.data.ortho_scale=25.4
nursery=build_nursery(sc,paint,area,camera)
sc.camera=nursery['encounter']
sc.render.engine='CYCLES'
sc.cycles.samples=32
sc.cycles.use_denoising=True
sc.cycles.preview_samples=12
sc.cycles.use_preview_denoising=True
sc.cycles.max_bounces=5
sc.cycles.transparent_max_bounces=8
sc.render.resolution_percentage=100
sc.render.resolution_x,sc.render.resolution_y=1920,1080
sc.render.image_settings.file_format='PNG'
sc.view_settings.view_transform='Khronos PBR Neutral'
sc.view_settings.exposure=-.32
for screen in bpy.data.screens:
    for area_ui in screen.areas:
        if area_ui.type=='VIEW_3D':
            space=area_ui.spaces.active
            space.region_3d.view_perspective='CAMERA'
            space.region_3d.view_camera_zoom=20
            space.overlay.show_overlays=False
            space.shading.color_type='MATERIAL'
            space.shading.light='STUDIO'
            space.shading.show_cavity=True
            space.shading.type='SOLID'
            space.shading.use_scene_lights=True
            space.shading.use_scene_world=True
bpy.context.view_layer.update()
print('Built',len(sc.objects),'objects',sum(len(o.data.polygons) for o in sc.objects if o.type=='MESH'),'faces')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT),compress=True)
if any(flag in sys.argv for flag in ('--preview','--movie','--pumpkin','--motion','--encounter','--burst')):
    prefs=bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type='OPTIX'
        prefs.get_devices()
        if any(d.type=='OPTIX' for d in prefs.devices):
            for d in prefs.devices:
                d.use=d.type=='OPTIX'
            sc.cycles.device='GPU'
    except TypeError:
        pass
    sc.render.use_persistent_data=True
    if '--draft' in sys.argv:
        sc.render.resolution_percentage=60
        sc.cycles.samples=6
    if '--preview' in sys.argv:
        for name,cam in [('entry',main),('soda',vend),('windows',detail),('balcony',bal),('deck',plan)]:
            if '--draft' in sys.argv and cam in (detail,bal):
                continue
            if cam==plan:
                sc.render.resolution_y=1920
            sc.frame_set(40 if cam==vend else 1)
            sc.camera=cam
            sc.render.filepath=str(PREVIEW/f'greenhouse-{name}.png')
            bpy.ops.render.render(write_still=True)
    if '--pumpkin' in sys.argv:
        sc.render.resolution_y=1080
        for name,shot,frame in [('ripe','ripe',1),('stages','stages',1),('hit','face',105),('eyes','face',15)]:
            sc.camera=nursery[shot]
            sc.frame_set(frame)
            sc.render.filepath=str(PREVIEW/f'greenhouse-pumpkin-{name}.png')
            bpy.ops.render.render(write_still=True)
    nursery_end=sc.frame_end

    def render_clip(name,width,height):
        sc.render.resolution_percentage=100
        sc.render.resolution_x,sc.render.resolution_y=width,height
        sc.cycles.samples=6
        sc.render.image_settings.media_type='VIDEO'
        sc.render.image_settings.file_format='FFMPEG'
        sc.render.ffmpeg.format='MPEG4'
        sc.render.ffmpeg.codec='H264'
        sc.render.filepath=str(PREVIEW/f'greenhouse-{name}.mp4')
        bpy.ops.render.render(animation=True)

    if '--encounter' in sys.argv or '--burst' in sys.argv:
        sc.camera=nursery['encounter']
        sc.render.resolution_y=1080
        if '--encounter' in sys.argv:
            for label,frame in [('scare',73),('burst',126),('smoke',141),('broken',188)]:
                sc.frame_set(frame)
                sc.render.filepath=str(PREVIEW/f'greenhouse-pumpkin-{label}.png')
                bpy.ops.render.render(write_still=True)
        if '--burst' in sys.argv:
            if sc.cycles.device=='GPU':
                sc.cycles.denoiser='OPTIX'
            render_clip('pumpkin-encounter',1152,648)
    if '--movie' in sys.argv:
        sc.frame_end=72
        sc.camera=vend
        render_clip('dispense',1024,720)
    if '--motion' in sys.argv:
        # Comparison shot only. The saved greenhouse keeps its original spacing.
        bpy.data.collections['2 • Young'].hide_render=True
        for light in sc.objects:
            if light.name.startswith('Nursery • grow light') and light.location.y<0:
                light.data.animation_data_clear()
                light.data.energy=9
            if light.name.startswith('Nursery •') and light.location.x>0:
                if abs(light.location.y)<1:
                    light.hide_render=True
                else:
                    light.location.y+=-3.36 if light.location.y>0 else 3.36
        sc.objects['PlantSlot_06'].location.y=1.24
        bpy.data.collections['4 • Encounter'].hide_render=True
        sc.objects['PlantSlot_01'].location=(5.1,-1.24,0)
        sc.objects['PumpkinStation_3'].rotation_euler.z=-pi/2
        sc.camera=camera('Pumpkin • comparison',(-.5,0,2.1),(5.1,0,1.016),38)
        sc.frame_end=nursery_end
        if sc.cycles.device=='GPU':
            sc.cycles.denoiser='OPTIX'
        render_clip('pumpkin-motion',960,540)
