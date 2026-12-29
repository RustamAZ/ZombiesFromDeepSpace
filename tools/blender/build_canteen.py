"""High detail canteen. Blender 5.3 -b -t 10 --factory-startup --python-exit-code 1 -P tools/blender/build_canteen.py -- entry deck cola service"""
import sys
import random
from pathlib import Path
from math import sin, cos, pi, tau, sqrt, atan2
import bpy
from mathutils import Vector as V

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(Path(__file__).resolve().parent))
from ammo_storage_mesh import Panels, clipped, xy, transverse as xz

if not bpy.app.background:
    raise RuntimeError("Use a fresh background process to build the canteen")
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.name='Canteen • High'
sc.render.fps=24
sc.frame_end=120
rng=random.Random(44)
sides=(-1,1)
out=ROOT/'art/models/Canteen_High.blend'
previews=ROOT/'docs/previews'
# X across the room, +Y toward the core. Coordinates in metres.
W,L,H=9.6,11.4,5.5
rows=[(-5.6,-1),(0,1),(5.6,-1)]
pads=[(8.02,-8.59),(-8.04,-2.14),(8.04,3.54),(-8.03,8.59)]
stations=[('Crown',-7.03,5.6),('Lettuce',-2.52,0),('Tomato',2.30,0),('Sauce',7.05,0),
          ('Cheese',2.48,-5.6),('Patty',-2.34,-5.6),('Heel',-7.04,-5.6)]
route=[(0,-10.65),(0,-8.04),(6.37,-8.04),(6.37,-2.83),(-6.37,-2.83),
       (-6.37,2.77),(6.37,2.77),(6.37,8.04),(0,8.04),(0,10.48)]

def group(name):
    col=bpy.data.collections.new(name)
    sc.collection.children.link(col)
    return col
shell=group('01 • Hull and deck')
roof=group('02 • Ceiling • hide for plan')
ports=group('03 • Passages')
islands=group('04 • Service islands')
food=group('05 • Seven pick-up stations')
decor=group('06 • Diner and graphics')
cola=group('07 • Cherry Cola')
sample=group('08 • Burger layers')
sockets=group('09 • Attachment markers')
rig=group('10 • Lighting and cameras')
windows=group('11 • Starlight • full height windows')
with bpy.data.libraries.load(str(ROOT/'art/models/Reactor_Room_Mobile.blend')) as (_,lib):
    lib.materials=['Reactor • exterior glazing']
window_glass=lib.materials[0]

def linear(h):
    return tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in (int(h[i:i+2],16)/255 for i in (0,2,4)))

def paint(name,h,light=0,rough=.58,metal=0,alpha=1):
    m=bpy.data.materials.new(name)
    b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    m.diffuse_color=(*linear(h),alpha)
    for k,v in [('Base Color',m.diffuse_color),('Roughness',rough),('Alpha',alpha),('Metallic',metal),
                ('Emission Color',m.diffuse_color),('Emission Strength',light)]:
        b.inputs[k].default_value=v
    return m

cream=paint('Biscuit ceramic','FFDFC3')
white=paint('Vanilla','FFF1D8')
rose=paint('Shell • almond','D1A8A2')
clay=paint('Mauve','A07879')
teal=paint('Ocean enamel','337182')
deep=paint('Deep teal','204353')
slate=paint('Slate','474760')
navy=paint('Marine','2D3046')
ink=paint('Rubber','141629')
steel=paint('Brushed aluminium','A4A7B9',0,.33,.32)
chrome=paint('Milk chrome','E0D9DA',0,.26,.56)
orange=paint('Orange peel','FF7115')
yellow=paint('Traffic yellow','FFBC24',.32)
honey=paint('Marigold','FF9F14')
cherry=paint('Cherry enamel','CE1223',0,.28)
ruby=paint('Red bean','831027',0,.36)
berry=paint('Ketchup','F42D20')
colaBlack=paint('Cola','2B1723',0,.3)
glass=paint('Glass • cola','9CDBFF',.09,.13,0,.052)
gold=paint('Light • apricot','FFB30C',10.7)
lemon=paint('Light • lemon','FFED46',8.8)
edge=paint('Light • ember','FF6107',4.1)
hot=paint('Light • filaments','FFF3AB',9.4)
mint=paint('Light • ice','3FD6ED',2.7)
polar=paint('Window • blue tracer','3BDFFF',5.7)
lime=paint('Light • lettuce','B7FF2B',4.1)
scarlet=paint('Light • tomato','FF2511',4.4)
green=paint('Salad','6DB716')
leaf=paint('Lettuce • lime','B8DE26')
pickle=paint('Leaf • dark','397523')
sun=paint('Cheddar','FFB815')
hole=paint('Cheddar • eyes','E97710')
bread=paint('Sun baked','E98015')
caramel=paint('Toast','B84C11')
crumb=paint('Brioche','FFB746')
pulp=paint('Tomato flesh','FF7552')
seed=paint('Sesame','FFF0AD')
meat=paint('Patty','81372B')
grill=paint('Grill','4A1A1B')
roast=paint('Crisp','B64A2B')
tiles=[paint('Floor • '+h,h,0,.288) for h in ('676687','656684','6C698C','676888')]
for m in tiles:
    b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Coat Weight'].default_value=.22
    b.inputs['Coat Roughness'].default_value=.28

def empty(col,name,loc,angle=0,parent=None):
    o=bpy.data.objects.new(name,None)
    col.objects.link(o)
    o.parent=parent
    o.empty_display_size=.16
    o.location=loc
    o.rotation_euler.z=angle
    return o

def keys(o,prop,seq):
    for frame,value in seq:
        setattr(o,prop,value)
        o.keyframe_insert(data_path=prop,frame=frame)

def circle(n,r=1,phase=0):
    return [(cos(phase+i*tau/n)*r,sin(phase+i*tau/n)*r) for i in range(n)]

def rounded(x,z,w,h,r,n=5):
    r=min(r,w*.499,h*.499)
    return [(x+u*(w*.5-r)+r*cos((j+i/n)*pi/2),z+v*(h*.5-r)+r*sin((j+i/n)*pi/2))
            for j,(u,v) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]) for i in range(n+1)]

class Form(Panels):
    def done(self,col,parent=None,loc=(0,0,0),angle=0):
        obj=self.finish(col)
        obj.parent=parent
        obj.location=loc
        obj.rotation_euler.z=angle
        if self.slots==[glass]:obj.display_type='WIRE'
        return obj
    def box(self,x,y,z,w,d,h,m,c=0):
        self.panel(xy,x-w/2,x+w/2,y-d/2,y+d/2,z-h/2,z+h/2,m,c)
    def face(self,x,y,z,w,h,d,m,c=0):
        self.panel(xz,x-w/2,x+w/2,z-h/2,z+h/2,y-d/2,y+d/2,m,c)
    def soft(self,x,y,z,w,h,d,m,r=.08):
        self.prism(xz,rounded(x,z,w,h,r),y-d/2,y+d/2,m)
    def rim(self,x,y,z,w,h,d,t,m,c,plane=xz,soft=False):
        a,b,dp=(x,z,y) if plane==xz else (x,y,z)
        def loop(k):
            if soft:return rounded(a,b,w-2*k,h-2*k,max(.002,c-k))
            return clipped(a-w/2+k,a+w/2-k,b-h/2+k,b+h/2-k,c*(.76 if k else 1))
        outer,inner=loop(0),loop(t)
        start=len(self.vertices)
        n=len(outer)
        if m not in self.slots:self.slots.append(m)
        for t1 in (dp-d/2,dp+d/2):
            for ring in (outer,inner):self.vertices.extend(plane(u,v,t1) for u,v in ring)
        for j in range(n):
            for i,k in ((0,1),(1,3),(3,2),(2,0)):
                self.faces.append(tuple(start+index*n+(j+a)%n for index,a in [(i,0),(i,1),(k,1),(k,0)]))
                self.colors.append(self.slots.index(m))
    def rod(self,a,b,r,m,n=10,end=None):
        a,b=V(a),V(b)
        axis=(b-a).normalized()
        u=axis.orthogonal().normalized()
        v=axis.cross(u)
        self.prism(lambda x,y,t:tuple((b if t else a)+(end if t and end!=None else r)*(u*x+v*y)),circle(n),0,1,m)
    def cyl(self,x,y,z,r,h,m,n=24,end=None):
        self.rod((x,y,z-h/2),(x,y,z+h/2),r,m,n,end)
    def lathe(self,x,y,profile,m,n=32,warp=None):
        offset=len(self.vertices)
        if m not in self.slots:self.slots.append(m)
        for k,(r,z) in enumerate(profile):
            for j,(u,v) in enumerate(circle(n)):
                dr,dz=warp(j*tau/n,k) if warp else (0,0)
                self.vertices.append((x+(r+dr)*u,y+(r+dr)*v,z+dz))
                a,b=offset+k*n+j,offset+k*n+(j+1)%n
                if k:self.faces.append((a-n,b-n,b,a))
        last=offset+(len(profile)-1)*n
        self.faces += [tuple(range(offset+n-1,offset-1,-1)),tuple(range(last,last+n))]
        self.colors.extend([self.slots.index(m)]*((len(profile)-1)*n+2))
    def egg(self,x,y,z,w,d,h,m,n=12):
        start=len(self.vertices)
        self.lathe(x,y,[(w*cos(a),z+h*sin(a)) for a in [-1.52,-1.03,-.52,0,.52,1.03,1.52]],m,n)
        for i in range(start,len(self.vertices)):
            u,v,t=self.vertices[i]
            self.vertices[i]=(u,y+(v-y)*d/w,t)
    def light(self,x,y,z,w,h):
        for i,(shrink,m) in enumerate([(0,navy),(.072,orange),(.126,edge),(.18,gold)]):
            self.face(x,y-i*.032,z,w-shrink,h-shrink,.044,m,.085)

def lamp(parent,name,loc,to,color,power,size,depth=None):
    data=bpy.data.lights.new(name,'AREA')
    o=bpy.data.objects.new(name,data)
    rig.objects.link(o)
    o.parent=parent
    o.location=loc
    o.rotation_euler=(V(to)-V(loc)).to_track_quat('-Z','Y').to_euler()
    data.color=linear(color)
    data.energy=power
    data.size=size
    if depth:
        data.shape='RECTANGLE'
        data.size_y=depth
    return o

def stroke(p,pts,r,m,loop=False):
    for a,b in zip(pts,pts[1:]+([pts[0]] if loop else [])):
        p.rod(a,b,r,m,8)
    for a in pts:p.egg(*a,r,r,r,m,6)

# Local sign coordinates are centred on the front plane. Use the same artwork at both scales.
def icon(p,kind,x,y,z,s):
    def line(pts,m=gold,r=.031,loop=False):
        stroke(p,[(x+u*s,y,z+v*s) for u,v in pts],s*r,m,loop)
    def oval(cx,cz,w,h,m):
        line([(cx+w*u,cz+h*v) for u,v in circle(20)],m,.031,True)
    if kind in ('Burger','Crown','Heel'):
        if kind!='Heel':
            base=.1 if kind=='Burger' else -.16
            line([(.57*cos(i*pi/16),base+.36*sin(i*pi/16)) for i in range(17)],gold,.034,True)
            for u,v in [(-.28,.13),(.23,.18),(0,.23),(.02,.09)]:
                line([(u,v+base),(u+.018,v+base+.01)],hot,.017)
        if kind!='Crown':
            base=-.24 if kind=='Burger' else .08
            line([(-.54,base),(.54,base),(.49,base-.145),(.4,base-.17),(-.4,base-.17),(-.49,base-.145)],gold,.034,True)
        if kind=='Burger':
            line([(-.57,-.098),(-.33,-.03),(.13,-.13),(.32,-.033),(.57,-.072)],lemon,.036)
    elif kind=='Lettuce':
        line([(-.39,-.33),(-.39,.015),(-.29,.12),(-.26,.27),(-.14,.3),(-.03,.44),(.13,.41),(.2,.3),(.39,.28),(.42,.12),(.32,.02),(.36,-.09),(.22,-.18),(.05,-.16),(-.08,-.32)],lime,.037,True)
        line([(-.48,-.44),(.19,.21)],lemon)
        line([(-.15,.135),(-.15,-.12),(.1,-.068)],lime)
    elif kind=='Tomato':
        oval(0,-.045,.446,.338,scarlet)
        line([(-.24,.17),(-.06,.27),(-.1,.42),(.021,.307),(.17,.398),(.125,.28),(.26,.177),(.03,.213),(-.03,.106),(-.08,.22)],lime,.022,True)
        line([(-.29,-.06),(-.26,.029),(-.2,.069)],hot)
    elif kind=='Patty':
        line([(-.51,-.08),(-.51,.1),(-.34,.25),(-.09,.24),(.22,.37),(.46,.29),(.5,.12),(.34,-.08),(.01,-.31),(-.22,-.32),(-.42,-.22)],scarlet,.039,True)
        oval(.292,.178,.085,.076,hot)
        for u in (-.34,-.18,-.02):line([(u,.09),(u+.09,-.08)],gold)
    elif kind=='Cheese':
        line([(-.51,.11),(.17,.35),(.51,.13),(.51,-.18),(-.51,-.33)],lemon,.036,True)
        line([(-.51,.11),(.51,.13)],gold)
        for u,v in [(-.26,-.1),(.01,-.018),(.31,-.091)]:oval(u,v,.042,.042,gold)
    elif kind=='Sauce':
        line([(-.237,-.39),(-.237,.11),(-.146,.21),(-.088,.22),(-.033,.438),(.036,.438),(.09,.22),(.157,.21),(.237,.11),(.237,-.39)],scarlet,.034,True)
        oval(0,-.09,.088,.1,hot)
        line([(-.14,.216),(.14,.216)],gold)
    elif kind=='Touch':
        line([(-.18,-.43),(-.405,-.117),(-.32,-.082),(-.15,-.196),(-.15,.136),(-.065,.194),(.008,.123),(.008,-.055),(.275,-.086),(.305,-.255),(.19,-.43)],hot,.039,True)
        for i in range(5):
            a=pi*i/4
            line([(-.07+r*cos(a),.136+r*sin(a)) for r in (.216,.335)],hot)

def deck():
    p=Form('Hull • keel')
    p.box(0,0,-.21,2*W,2*L,.26,navy)
    p.done(shell)
    p=Form('Lavender • non-slip tiles',.008)
    for i in range(-6,6):
        for j in range(-7,7):
            x,y=(i+.5)*1.6,(j+.5)*L/7
            p.box(x,y,-.041,1.586,L/7-.014,.082,rng.choice(tiles),.034)
            for a in sides:
                for b in sides:p.cyl(x+a*.722,y+b*.731,.001,.025,.002,slate,8)
    p.done(shell)
    p=Form('Walk this way • enamel inlays',.002)
    for i,(a,b) in enumerate(zip(route,route[1:])):
        d=(V(b)-V(a)).normalized()
        n=d.orthogonal()
        length=(V(b)-V(a)).length
        def mark(pts):
            p.prism(xy,[V(a)+u*d+v*n for u,v in pts],.004,.012,yellow)
        count=round(length/.83)
        for j in range(count):
            u=(j+.5)*length/count
            if j==count-2:
                mark([(u-.28,-.38),(u+.32,0),(u-.28,.38),(u-.28,.11),(u-.42,.11),(u-.42,-.11),(u-.28,-.11)])
            else:mark([(u-.252,-.092),(u+.252,-.092),(u+.252,.092),(u-.252,.092)])
        if i:
            prev=(V(a)-V(route[i-1])).normalized()
            arc=V(a)-prev*.24+d*.24
            for j in range(10):
                def turn(t,r):return arc+r*(prev*sin(t*pi/20)-d*cos(t*pi/20))
                p.prism(xy,[turn(j,.148),turn(j,.332),turn(j+1,.332),turn(j+1,.148)],.0045,.0125,yellow)
    p.done(shell)
    p=Form('Diner • welcome emblem',.002)
    p.box(0,-7.285,.009,1.88,1.066,.007,slate,.177)
    p.rim(0,-7.285,.016,1.866,1.052,.008,.057,honey,.173,xy)
    p.prism(xy,[(.526*cos(j*pi/16),-7.231+.293*sin(j*pi/16)) for j in range(17)],.014,.021,yellow)
    for k in (-1,0,1):p.cyl(k*.184,-7.108,.023,.023,.004,slate,8)
    p.prism(xy,[(-.527,-7.344),(-.301,-7.269),(.155,-7.363),(.332,-7.27),(.527,-7.332),(.527,-7.413),(-.527,-7.413)],.014,.021,yellow)
    p.box(0,-7.53,.018,1.015,.141,.008,yellow,.054)
    p.done(shell)
    for i,(x,y) in enumerate(pads,1):
        m=empty(sockets,f'TurretSlot_{i:02}',(x,y,0))
        m['slotOnly']=True
        p=Form('Diner • mounting pad %02d'%i,.006)
        p.box(0,0,.01,1.97,1.97,.018,navy,.34)
        p.rim(0,0,.025,1.94,1.94,.014,.073,yellow,.34,xy)
        for u,v in circle(8,.715,pi/8):
            p.prism(xy,[(u+x1*u-y1*v,v+x1*v+y1*u) for x1,y1 in clipped(-.06,.06,-.27,.27,.03)],.022,.034,honey if abs(u)>abs(v) else steel)
        for a,b in [(.48,.07),(.07,.48)]:p.box(0,0,.025,a,b,.012,cream)
        for t in sides:p.box(0,t*.894,.034,.45,.05,.01,mint)
        p.done(shell,m)

def counter():
    for idx,(y,wall) in enumerate(rows,1):
        root=empty(sockets,f'Island_{idx:02}',(2.3*wall,y,0))
        root['footprint_m']=[14.6,2.0,.52]
        p=Form('Porcelain • counter %02d'%idx,.016)
        for h,z,d,w,m,c in [(.092,.046,1.92,14.54,navy,.3),(.31,.237,1.965,14.56,teal,.29),(.048,.365,1.982,14.57,deep,.3),(.13,.455,2,14.60,cream,.32)]:
            p.prism(xy,rounded(0,0,w,d,c),z-h/2,z+h/2,m)
        for k in range(-3,4):
            p.box(k*1.94,0,.521,.014,1.978,.003,clay)
            for t in sides:
                p.cyl(k*1.94+.078,.889*t,.524,.029,.006,steel,8)
                p.face(k*1.94,t*1.002,.455,.014,.118,.007,clay)
                for a in sides:p.rod((k*1.94+a*.067,t,.451),(k*1.94+a*.067,t*1.01,.451),.018,steel,8)
        for t in sides:
            for x in (-4.78,0,4.78):
                if t<0:p.light(x,t*.994,.212,1.21,.294)
                if t>0:
                    for j,m in enumerate([navy,orange,edge,gold]):
                        p.face(x,t*(.994+j*.032),.212,1.21-.06*j,.294-.06*j,.044,m,.072)
                lamp(root,'Kick pool',(x,t*1.14,.2),(x,t*1.63,.01),'FF790E',28,.89,.12)
            for x in (-2.44,2.44):
                p.face(x,t*.992,.215,.49,.194,.028,deep,.023)
                for j in range(3):p.face(x,t*1.015,.164+j*.05,.37,.025,.025,navy,.012)
        p.done(islands,root)

def topping(p,kind,x,y,z,r):
    if kind=='Crown':
        p.lathe(x,y,[(r*u,z+r*h) for u,h in [(.87,0),(.98,.06),(1,.19),(.95,.33),(.81,.51),(.61,.624),(.4,.69),(.18,.721),(.05,.73)]],bread)
        for i in range(30):
            a=i*2.399
            u=.74*sqrt((i+.3)/30)
            cx,cy=x+r*u*cos(a),y+r*u*sin(a)
            cz=z+r*(.726-.237*u*u-.262*u**4)
            p.egg(cx,cy,cz,r*.067,r*.026,r*.026,seed,8)
    if kind=='Heel':
        p.lathe(x,y,[(r*u,z+r*h) for u,h in [(.86,0),(.975,.1),(1,.29),(.94,.38)]],bread)
        p.cyl(x,y,z+.38*r,.922*r,.02*r,crumb)
        for j in range(11):
            a=j*2.399
            p.cyl(x+.052*j*r*cos(a),y+.052*j*r*sin(a),z+.394*r,.036*r,.008*r,bread,7)
    if kind=='Patty':
        p.lathe(x,y,[(r*u,z+r*h) for u,h in [(.91,0),(.99,.035),(1,.23),(.925,.3)]],meat,48,lambda a,k:(r*.022*sin(a*13),r*.013*cos(a*7)))
        for j in range(-2,3):
            p.box(x,y+j*r*.295,z+.304*r,r*1.78*sqrt(1-(j*.314)**2),r*.059,.014*r,grill,.007)
        for i in range(18):
            a=i*2.399
            p.cyl(x+.046*i*r*cos(a),y+.046*i*r*sin(a),z+.311*r,.042*r,.015*r,roast,6)
    if kind=='Cheese':
        p.prism(xy,[(x+r*(u*.96-v*.29),y+r*(v*.96+u*.29)) for u,v in clipped(-.94,.94,-.94,.94,.085)],z,z+r*.135,sun)
        for u,v,k in [(-.46,0,.21),(.45,.44,.17),(-.26,.56,.11),(.326,-.33,.19),(-.27,-.55,.091)]:
            p.cyl(x+u*r,y+v*r,z+.136*r,r*k,.005*r,hole,14)
    if kind=='Lettuce':
        p.lathe(x,y,[(r*u,z+r*h) for u,h in [(.3,.04),(.78,.08),(1,.22),(1,.31),(.67,.22),(.17,.46)]],leaf,64,
          lambda a,k:(r*.105*sin(8*a)*sin(3*a),r*.133*cos(9*a)*min(1,k/2)))
        for u,v in circle(8):
            p.egg(x+.51*r*u,y+.51*r*v,z+.35*r,r*.37,r*.38,r*.126,green,9)
        p.egg(x,y,z+.44*r,r*.48,r*.44,r*.149,leaf,10)
    if kind=='Tomato':
        p.cyl(x,y,z+r*.106,r,r*.212,berry,32)
        p.cyl(x,y,z+r*.215,r*.865,r*.01,pulp,32)
        for a in range(5):
            def cell(u,v):
                t=a*tau/5
                return (x+r*(u*cos(t)-v*sin(t)),y+r*(v*cos(t)+u*sin(t)))
            p.prism(xy,[cell(u,v) for u,v in [(.14,0),(.66,-.32),(.775,-.11),(.775,.11),(.66,.32)]],z+r*.22,z+r*.224,berry)
            for t in (-.124,.124):p.cyl(*cell(.57,t),z+.23*r,.057*r,.012*r,seed,8)
    if kind=='Sauce':
        p.lathe(x,y,[(r*u,z+r*h) for u,h in [(.42,0),(.85,.03),(.99,.068),(.78,.126),(.49,.144)]],berry,40,lambda a,k:(.072*r*sin(6*a),0))

def serve():
    for i,(name,x,y) in enumerate(stations,1):
        root=empty(sockets,'Pick_%02d_'%i+name,(x,y,.52))
        root['role']='start' if i==1 else ('finish' if i==7 else 'filling')
        root['ingredient']=name
        p=Form('Inlay • '+name,.009)
        p.box(0,0,.013,1.928,1.83,.026,slate,.137)
        p.rim(0,0,.038,1.91,1.82,.044,.061,steel,.134,xy)
        for s in sides:
            p.box(0,s*.457,.03,1.745,.741,.034,ink,.096)
            p.rim(0,s*.457,.05,1.749,.74,.03,.032,clay,.092,xy)
        p.face(0,0,.221,1.49,.389,.158,cream,.102)
        for s in sides:
            p.face(0,s*.085,.227,1.397,.354,.036,navy,.074)
            p.face(0,s*.112,.239,1.302,.316,.025,colaBlack,.061)
            for t in sides:p.face(t*.552,s*.13,.23,.175,.038,.023,honey,.015)
        p.done(food,root)
        p=Form('Neon • '+name,0)
        for s in sides:icon(p,name,0,s*.146,.23,.369)
        p.done(food,root)
        lamp(root,'Tray • service spot',(0,0,2.77),(0,0,.48),'FFF5D6',58,1.35,1.04)
        p=Form('Fresh • '+name,.002)
        for s in sides:
            if name=='Sauce':
                for j in (-1,0,1):
                    a,b=j*.487,.43*s
                    p.lathe(a,b,[(.12,.048),(.129,.07),(.129,.246),(.095,.285),(.064,.297)],berry if j!=0 else honey)
                    p.cyl(a,b,.306,.082,.039,white)
                    p.cyl(a,b,.362,.044,.075,berry,12,.014)
                    p.rod((a,b+s*.123,.166),(a,b+s*.135,.166),.055,white,16)
            else:
                for j in (-1,0,1):
                    for layer in range(3 if name=='Cheese' else (2 if name in ('Tomato','Patty') else 1)):
                        topping(p,name,j*.55+layer*.014,s*.45,.048+layer*dict(Cheese=.029,Tomato=.051,Patty=.071).get(name,0),.208 if name=='Cheese' else .238)
        p.done(food,root)
    holder=empty(sample,'Burger • preview',(4.42,10.22,1.054))
    p=Form('Porcelain • sample platter',.006)
    p.lathe(0,0,[(.392,0),(.444,.02),(.501,.073),(.46,.079),(.404,.049)],cream)
    p.done(sample,holder)
    z=.049
    for kind,h in [('Heel',.38),('Patty',.3),('Cheese',.135),('Tomato',.21),('Lettuce',.37),('Sauce',.104),('Crown',.73)]:
        p=Form('Burger_'+kind,.001)
        topping(p,kind,0,0,0,.331)
        p.done(sample,holder,(0,0,z))
        z+=h*.331

def endwalls():
    for s in sides:
        root=empty(sockets,'Port_'+('Reactor' if s>0 else 'Boarding'),(0,s*L,0),0 if s==1 else pi)
        root['opening_m']=[4.2,3.0]
        p=Form('Bulkhead • door pocket',.016)
        p.face(0,0,4.25,2*W,2.5,.9,deep)
        for t in sides:
            for d in (-.545,.545):
                p.face(t*5.85,d,1.51,7.5,3.02,.12,teal)
            for i in range(3):
                x=t*(3.375+2.49*i)
                for z,h,m in [(.37,.73,deep),(1.54,1.57,rose),(3.1,1.48,clay),(4.5,1.276,rose)]:
                    p.face(x,-.633,z,2.474,h,.106,m,.061)
            p.face(t*2.519,-.71,1.69,.821,3.38,.276,teal,.16)
            p.face(t*2.47,-.82,1.61,.71,3.22,.263,cream,.127)
            p.face(t*2.51,-.89,.349,.80,.698,.39,slate,.084)
            p.light(t*2.482,-.99,1.62,.438,1.42)
            lamp(root,'Door • tungsten',(t*2.48,-1.18,1.62),(t*1.5,-1.65,.53),'FF8714',51,.36,1.05)
        p.face(0,-.685,3.31,5.75,.728,.56,teal,.203)
        p.face(0,-.958,3.29,3.27,.593,.18,cream,.176)
        p.light(0,-1.069,3.27,2.16,.414)
        p.face(0,-.683,4.386,5.12,1.405,.402,navy,.343)
        p.face(0,-.911,4.386,4.97,1.315,.096,colaBlack,.302)
        p.done(shell,root)
        p=Form('Kitchen • fork and knife',0)
        icon(p,'Burger',0,-1.015,4.372,1.23)
        def tube(points):stroke(p,[(x,-1.016,z+4.38) for x,z in points],.031,gold)
        tube([(-1.59,.49),(-1.59,.12),(-1.45,.02),(-1.298,.12),(-1.298,.49)])
        tube([(-1.45,.49),(-1.45,-.49)])
        tube([(1.45,-.49),(1.45,.49),(1.33,.396),(1.23,.14),(1.23,-.047),(1.44,-.047)])
        p.done(decor,root)
        lamp(root,'Sign • orange',(0,-1.25,4.36),(0,-.48,4.4),'FF7709',120,3.8,1)
        lamp(root,'Door • softbox',(0,-4,4.2),(0,-.2,2.15),'FFD8C2',420,5,3)
        for t in sides:
            p=Form('Passage • leaf',.012)
            p.face(0,0,1.5,2.247,3,.75,orange,.036)
            for k in sides:
                def f(x,z,w,h,m,d=.4,c=.062):
                    p.face(x,k*d,z,w,h,.046,m,c)
                f(0,1.64,2.19,2.63,honey)
                f(0,1.64,2.112,2.554,orange,.44)
                p.prism(xz,[(t*u,v) for u,v in [(.92,2.69),(-.029,2.69),(-.833,2.04),(-.833,1.03),(-.10,.456),(.91,.456),(.91,.527),(-.05,.527),(-.741,1.079),(-.741,1.999),(.021,2.615),(.92,2.615)]],k*.465,k*.48,caramel)
                for i in range(3):f(t*.22,1.28+.17*i,.725,.076,navy,.466,.033)
                f(0,.15,2.24,.30,navy,.40,.01)
                for j in range(4):
                    x=-1.108+j*.525
                    p.prism(xz,[(x,.031),(x+.254,.031),(x+.432,.267),(x+.178,.267)],k*.425,k*.439,yellow)
            o=p.done(ports,root,(1.125*t,0,0))
            o['previewOnly']=True
            o['voxel_grid']=[9,3,12]
            keys(o,'location',[(i,(t*(1.125+u),0,0)) for i,u in [(1,0),(76,0),(88,2.2),(105,2.2),(119,0)]])
        for t in sides:
            x=t*5.94
            p=Form('Menu • brass edge',.018)
            p.face(x,-.795,3.78,4.28,1.625,.234,deep,.228)
            p.face(x,-.93,3.78,4.156,1.497,.106,orange,.21)
            p.face(x,-.99,3.78,4.021,1.376,.051,navy,.184)
            for i in range(3):
                a=4.12-i*.34
                p.face(x+.32,-1.042,a,1.185-.21*(i%2),.069,.037,gold,.032)
                p.face(x+1.39,-1.042,a,.414,.069,.037,lemon,.032)
            p.done(decor,root)
            p=Form('Menu • pictogram',0)
            icon(p,'Burger' if t<0 else 'Cheese',x-1.11,-1.07,3.763,1.09)
            p.done(decor,root)
            # Leave space for the red vending machine on the core side.
            short=s==1 and t<0
            x=t*(7.014 if short else 6.09)
            w=2.92 if short else 5.41
            if t==1:
                # Preserve the door-side edge and leave a standing recess at the glazing.
                x-=.42
                w-=.84
            p=Form('Takeaway • pass',.019)
            p.box(x,-1.078,.476,w,.85,.951,teal,.106)
            p.box(x,-1.173,.974,w+.081,1.077,.16,cream,.091)
            for i in range(3):
                a=x+(i-1)*w/3
                p.face(a,-1.513,.512,w/3-.055,.712,.081,slate,.069)
                p.face(a,-1.57,.711,.556,.071,.061,steel,.025)
            p.done(decor,root)
            provisions(root,x,-1.118,1.055,w,s==1 and t==1)
            lamp(root,'Kitchen • bar',(x,-2.16,4.54),(x,-1.19,1.3),'FFB567',174,3.71,.56)

def provisions(root,x,y,z,w,skip=False):
    p=Form('Takeaway • cups and cartons',.007)
    count=int(w/.665)
    for i in range(count):
        u=x+(i-(count-1)/2)*.665
        if skip and abs(u-4.42)<.77:continue
        color=rng.choice([cherry,orange,teal,ruby])
        if i%3==1:
            p.cyl(u,y,z+.278,.178,.556,color,16,.224)
            p.cyl(u,y,z+.569,.238,.062,white)
            p.rod((u,y,z+.587),(u+.086,y,z+.824),.024,berry)
            p.cyl(u,y,z+.277,.209,.118,cream,16)
        else:
            for j in range(rng.choice([1,2,3])):
                base=z+.275*j
                p.box(u,y,base+.113,.568,.571,.226,color,.041)
                p.box(u,y,base+.236,.617,.603,.078,cream,.042)
                p.face(u,y-.306,base+.144,.127,.181,.031,yellow,.018)
    p.done(decor,root)

def mascot(root):
    p=Form('Sunny • enamel diner mascot',.011)
    p.face(0,-.213,2.52,2.63,2.99,.148,cream,.202)
    p.face(0,-.302,2.52,2.465,2.816,.066,honey,.15)
    for i in range(12):
        def pt(a):
            u,v=cos(a),sin(a)
            k=min(1.197/abs(u+1e-8),1.37/abs(v+1e-8))
            return (k*u,2.52+k*v)
        p.prism(xz,[(0,2.52),pt((i+.06)*tau/12),pt((i+.52)*tau/12)],-.351,-.345,orange)
    for x,z in [(-.226,3.407),(0,3.5),(.226,3.407)]:
        p.egg(x,-.391,z,.23,.041,.217,white)
    p.face(0,-.38,3.28,.6,.312,.061,white,.08)
    for t in sides:
        p.face(t*.391,-.39,1.569,.168,.503,.048,colaBlack,.07)
        p.soft(t*.48,-.425,1.352,.386,.185,.054,cream)
        p.face(t*.795,-.395,2.24,.39,.093,.076,colaBlack)
        p.egg(t*.994,-.402,2.249,.134,.061,.17,white)
    p.soft(.96,-.41,2.456,.117,.264,.063,white)
    p.soft(0,-.398,2.49,1.564,1.533,.09,colaBlack,.574)
    p.soft(0,-.46,2.704,1.479,1.025,.071,crumb,.478)
    p.soft(0,-.463,1.984,1.429,.409,.083,bread,.195)
    p.soft(0,-.52,2.181,1.525,.268,.086,meat)
    p.prism(xz,[(-.529,2.294),(-.176,2.28),(.286,2.014),(.582,2.352),(-.524,2.379)],-.586,-.573,sun)
    for j in range(9):p.egg((j-4)*.16,-.589,2.365,.143,.046,.09,leaf)
    for t in sides:
        p.egg(t*.268,-.536,2.806,.058,.043,.1,colaBlack)
        p.egg(t*.395,-.537,2.668,.075,.03,.046,pulp)
    stroke(p,[(-.132,-.539,2.683),(0,-.539,2.587),(.132,-.539,2.683)],.023,colaBlack)
    p.done(decor,root)

def space_view():
    world=sc.world
    world.use_nodes=True
    nodes,links=world.node_tree.nodes,world.node_tree.links
    output=next(n for n in nodes if n.type=='OUTPUT_WORLD' and n.is_active_output)
    ambient=next(n for n in nodes if n.type=='BACKGROUND')
    ambient.inputs['Color'].default_value=(.064,.052,.098,1)
    sky=nodes.new('ShaderNodeBackground')
    sky.inputs['Strength'].default_value=6.5
    env=nodes.new('ShaderNodeTexEnvironment')
    env.image=bpy.data.images.load(str(ROOT/'public/assets/images/environment/space-panorama-voxel-v5-dense.png'))
    env.image.pack()
    env.interpolation='Closest'
    mix=nodes.new('ShaderNodeMixShader')
    path=nodes.new('ShaderNodeLightPath')
    links.new(env.outputs['Color'],sky.inputs['Color'])
    links.new(path.outputs['Is Camera Ray'],mix.inputs[0])
    links.new(ambient.outputs[0],mix.inputs[1])
    links.new(sky.outputs[0],mix.inputs[2])
    links.new(mix.outputs[0],output.inputs['Surface'])
    for node,x,y in [(env,-840,-220),(sky,-450,-180),(ambient,-450,90),(path,-450,415),(mix,-155,70),(output,120,70)]:
        node.location=(x,y)

def observation_bay(root,s):
    # Both side walls use local -Y as the interior face. The banks face opposite free corners.
    pitch=.94
    bay=empty(windows,'Observatory • '+('core' if s>0 else 'dock'),(-9.30,0,0),parent=root)
    frame=Form('Starlight • reveals',.006)
    trim=Form('Starlight • jambs',.009)
    for i in (-1,0,1):
        x=i*pitch
        frame.rim(x,.27,H/2,pitch,H,.54,.065,deep,0)
        frame.rim(x,.112,H/2,.872,H-.114,.504,.077,navy,.151)
        frame.rim(x,-.145,H/2,.798,H-.191,.083,.045,teal,.124)
        frame.rim(x,-.183,H/2,.734,H-.26,.028,.018,polar,.111)
        frame.rim(x,-.151,H/2,.705,H-.289,.052,.012,ink,.092)
        # A single glass surface in each opening. The background stays separate for the game.
        name='Canteen_Window_'+('Core' if s>0 else 'Dock')+'_%02d'%(i+2)
        mesh=bpy.data.meshes.new(name)
        contour=clipped(-.392,.392,.09,H-.09,.102)
        mesh.from_pydata([(u,-.118,z) for u,z in contour],[],[tuple(range(8))])
        mesh.materials.append(window_glass)
        obj=bpy.data.objects.new(name,mesh)
        windows.objects.link(obj)
        obj.parent=bay
        obj.location.x=x
        obj.display_type='WIRE'
        for t in sides:
            z=H/2+t*(H/2-.078)
            trim.face(x,-.133,z,.914,.155,.188,teal,.04)
            trim.face(x,-.236,z,.389,.072,.036,deep,.021)
            trim.face(x,-.258,z,.257,.027,.014,mint,.009)
    for i in (-1.5,-.5,.5,1.5):
        x=i*pitch
        trim.face(x,-.098,H/2,.155,H,.19,deep)
        trim.face(x,-.182,H/2,.098,H-.08,.102,steel,.037)
        for t in sides:
            z=H/2+t*(H/2-.297)
            trim.face(x,-.202,z,.183,.596,.119,cream,.041)
            trim.face(x,-.265,z,.092,.271,.019,teal,.029)
            for h in (-.193,.193):
                trim.rod((x,-.26,z+h),(x,-.278,z+h),.021,slate,8)
    frame.done(windows,bay)
    trim.done(windows,bay)
    lamp(bay,'Starlight • wash',(0,-.301,2.38),(0,-3.15,.06),'44BDFF',364,2.68,4.52)

def architecture(service_window=None):
    for s in sides:
        # Side modules face inward.
        root=empty(shell,'Diner • side',(W*s,0,0),-s*pi/2)
        p=Form('Warm service panels',.016)
        for a,b in [(-L,-10.71),(-7.89,L)]:
            if service_window and s==-1 and b==L:
                # Replace the entire bay, including the hull behind the old sign.
                for lo,hi in [(a,0),(3.8,b)]:
                    p.face((lo+hi)/2,.27,H/2,hi-lo,H,.54,deep)
            else:
                p.face((a+b)/2,.27,H/2,b-a,H,.54,deep)
        p.face((-L-10.71)/2,-.057,H/2,L-10.71,H,.114,teal)
        observation_bay(root,s)
        for i in range(1,6):
            x=(i-2.5)*3.8
            if service_window and s==-1 and i==3:
                service_window(root,x)
                continue
            for z,h,m in [(.37,.73,teal),(1.344,1.162,rose),(2.776,1.612,cream),(4.008,.778,clay),(4.92,1.03,slate)]:
                p.face(x,-.06,z,3.755,h,.16,m,.073)
            p.face(x,-.176,1.945,3.78,.089,.092,orange,.018)
            p.face(x,-.158,.346,1.491,.363,.066,navy,.055)
            for k in range(8):p.face(x+(k-3.5)*.16,-.202,.347,.086,.221,.038,deep,.021)
            if i==5:
                for z in [1.73,2.86]:
                    u=x*.924
                    p.box(u,-.46,z,2.43,.743,.122,cream,.079)
                    provisions(root,u,-.471,z+.061,2.38)
            elif i==2:mascot(empty(decor,'Poster', (x,0,0),parent=root))
            else:
                p.face(x,-.182,2.916,2.37,1.26,.152,teal,.194)
                p.face(x,-.29,2.916,2.21,1.103,.098,deep,.17)
                art=Form('Wall • specials',0)
                icon(art,['Burger','Tomato','Patty','Burger','Lettuce','Cheese'][i],x,-.379,2.916,.944)
                art.done(decor,root)
        for i in range(-2,3):
            x=i*3.8
            p.face(x,-.149,2.4,.527,4.8,.324,deep,.112)
            p.face(x,-.293,2.4,.412,4.8,.26,teal,.092)
            p.face(x,-.421,2.04,.591,1.568,.21,cream,.119)
            p.light(x,-.55,2.04,.393,1.33)
            p.face(x,-.4,.366,.591,.732,.288,slate,.084)
            lamp(root,'Sconce',(x,-.772,2.25),(x,-1.7,1.36),'FF9537',62,.35,1.27)
        p.done(shell,root)
        p=Form('Cove • service duct',.022)
        p.box(1.9,-.384,4.947,2*L-3.8,1.14,1.102,teal)
        p.box(1.9,-.667,4.477,2*L-3.8,.701,.24,deep)
        for i in range(1,6):
            x=(i-2.5)*3.8
            p.box(x,-.771,4.62,3.17,.836,.433,clay,.104)
            p.light(x,-1.21,4.60,1.788,.399)
            lamp(root,'Duct light',(x,-1.41,4.54),(x,-1.3,1.21),'FFAF65',89,1.74,.34)
        p.done(roof,root)
    p=Form('Lid • coffers',.019)
    p.box(0,0,5.691,2*W,2*L,.38,navy)
    for i in range(6):
        y=(i-2.5)*3.8
        for j in range(-4,5):
            x=j*2.08
            p.box(x,y,5.44,2.054,3.777,.122,rose if abs(j)<3 else clay,.076)
            if j in (-3,0,3):
                for k,mat in enumerate((teal,cream,orange,edge,gold)):
                    p.box(x,y,5.32-k*.074,1.264-.108*k,2.62-.115*k,.089,mat,.158)
                lamp(None,'Diner • key',(x,y,4.946),(x,y,0),'FFD38F' if j else 'FFF6EE',241 if j else 258,1.05,2.51)
            elif j in (-1,1):
                p.box(x,y,5.33,.81,1.852,.112,slate,.1)
                for k in range(9):p.box(x,y+(k-4)*.184,5.256,.66,.099,.056,navy,.031)
        for t in sides:
            for x in (2.99,7.48):p.box(t*x,y,5.213,.464,3.825,.478,deep,.09)
    for i in range(-3,4):
        y=i*3.8
        p.box(0,y,5.232,2*W,.341,.534,teal)
        for t in sides:
            p.box(t*8.868,y,4.947,1.49,.55,1.184,deep,.081)
            p.box(t*8.91,y,4.985,1.498,.435,1.061,teal)
            p.box(t*3,y,5.122,.711,.656,.625,cream,.085)
    p.done(roof)
    for s in sides:
        for i in (-1,0,1):
            lamp(None,'Bounce • lilac',(s*5.14,i*7,4.48),(-s*2.63,i*6,1.52),'779AFF',725,5.02,4.62)

def drink():
    root=empty(sockets,'ColaStation',(-4.392,10.655,0))
    p=Form('CherryCola • enamel body',.018)
    p.soft(0,-.074,1.486,2.127,2.814,1.121,cherry,.291)
    p.soft(0,-.645,1.484,2.064,2.671,.092,ruby,.268)
    p.soft(0,-.682,1.522,2.013,2.584,.136,cherry,.245)
    for t in sides:
        for j in sides:
            p.cyl(t*.825,j*.431-.091,.092,.146,.184,ink,24)
            p.cyl(t*.825,j*.431-.091,.104,.158,.061,chrome,24)
        p.soft(.898*t,-.099,.321,.354,.402,1.222,ink,.121)
        p.face(t*.928,-.753,.36,.065,.065,.04,chrome,.03)
        p.soft(t*1.065,-.076,1.505,.057,1.937,.652,ink,.027)
        for k in range(4):
            p.box(t*1.106,-.112,2.225-.122*k,.049,.366,.074,gold,.021)
            p.box(t*1.107,-.112,1.257-.09*k,.052,.372,.042,slate,.015)
    p.soft(0,-.309,2.879,1.301,.312,.737,ruby,.142)
    p.soft(0,-.706,2.888,1.199,.295,.12,chrome,.145)
    p.soft(0,-.79,2.888,1.103,.23,.106,ink,.103)
    p.soft(0,-.849,2.888,.951,.149,.061,gold,.068)
    p.soft(0,-.865,2.888,.859,.094,.051,lemon,.044)
    p.soft(-.616,-.776,1.589,.617,1.929,.116,ink,.147)
    p.soft(-.616,-.852,2.136,.518,.71,.084,chrome,.112)
    p.soft(-.616,-.896,2.136,.466,.658,.063,colaBlack,.083)
    p.soft(-.616,-.858,1.36,.548,.78,.137,caramel,.112)
    p.soft(-.616,-.928,1.36,.507,.713,.053,ink,.093)
    p.soft(-.616,-.866,.824,.49,.313,.089,orange,.047)
    p.soft(-.616,-.925,.894,.386,.073,.035,gold,.026)
    p.soft(-.616,-.927,.772,.345,.069,.038,ink,.017)
    # Recessed display with a chrome surround, handle and hinges.
    p.soft(.31,-.766,1.597,1.295,1.958,.094,colaBlack,.203)
    p.rim(.31,-.963,1.6,1.319,1.963,.417,.093,ink,.204,soft=True)
    p.rim(.31,-1.182,1.6,1.297,1.941,.091,.065,chrome,.197,soft=True)
    p.rim(.31,-1.19,1.6,1.159,1.797,.064,.03,orange,.139,soft=True)
    for z in (.772,1.318,1.864):
        p.soft(.31,-.955,z,1.103,.069,.339,steel,.022)
        p.soft(.31,-1.137,z,.68,.033,.048,gold,.015)
    p.soft(.31,-1.009,2.431,.754,.051,.23,gold,.025)
    for z in (1.107,2.138):
        p.cyl(.964,-1.191,z,.066,.247,chrome,16)
    for z in (1.31,1.86):p.rod((-.297,-1.196,z),(-.297,-1.334,z),.046,chrome)
    p.cyl(-.297,-1.331,1.585,.049,.596,chrome,18)
    p.soft(0,-.789,.365,1.301,.422,.119,ink,.17)
    for j in range(3):p.soft(0,-.862,.268+j*.099,1.01,.047,.061,chrome,.021)
    p.soft(0,-.77,.135,.497,.071,.104,gold,.025)
    p.done(cola,root)
    p=Form('CherryCola_Glass',.005)
    p.soft(.31,-1.178,1.6,1.112,1.748,.009,glass,.109)
    p.done(cola,root)
    p=Form('CherryCola_Button',.007)
    p.soft(0,-.011,0,.451,.667,.185,orange,.103)
    p.soft(0,-.112,0,.405,.604,.044,gold,.092)
    p.soft(0,-.141,0,.348,.536,.027,orange,.072)
    icon(p,'Touch',0,-.171,0,.355)
    o=p.done(cola,root,(-.616,-1.01,1.36))
    o['travel_local_y_m']=.072
    keys(o,'location',[(f,(-.616,-1.01+t,1.36)) for f,t in [(1,0),(6,0),(11,.072),(14,.072),(20,0)]])
    def pop(p,r,center):
        a,b,c=center
        p.lathe(a,b,[(r*u,c+r*h) for u,h in [(.79,-1.51),(.98,-1.32),(1,-1.24),(1,1.13),(.96,1.25),(.78,1.48)]],colaBlack)
        for t in sides:p.cyl(a,b,c+t*1.499*r,r*.828,.114*r,chrome,28)
        p.cyl(a,b,c+r*1.555,r*.728,r*.027,steel)
        p.box(a,b,c+r*1.591,.54*r,.936*r,.051*r,chrome,.021)
        for j in range(36):
            def point(u,v,w):
                angle=(j+u)*tau/36
                top=(.022+.376*sin(angle*2-.45)+.158*sin(angle*3))*r
                return a+sin(angle)*(r+w),b-cos(angle)*(r+w),c+top if v==1 else (c-1.23*r if v==0 else c+top+.124*r)
            for low,high,mat in [(0,1,cherry),(1,2,white)]:
                p.prism(point,[(0,low),(1,low),(1,high),(0,high)],.0004,.0016,mat)
        for u,v in [(-.335,.453),(-.017,.827)]:
            p.egg(a+r*u,b-r*sqrt(1-u*u),c+r*v,.128*r,.054*r,.128*r,white)
            p.egg(a+r*u,b-r*sqrt(1-u*u)-.007,c+r*v,.079*r,.031*r,.079*r,colaBlack)
    p=Form('CherryCola_Can',0)
    pop(p,.138,(0,0,0))
    can=p.done(cola,root,(.31,-.964,1.565))
    for j in range(3):
        for k in (-1,0,1):
            if j==1 and k==0:continue
            o=can.copy()
            cola.objects.link(o)
            o.location=(.31+k*.341,-.964,.772+.546*j+.247)
    p=Form('CherryCola • product icon',0)
    pop(p,.121,(0,0,0))
    o=p.done(cola,root,(-.616,-.96,2.131))
    o.rotation_euler.y=.37
    for x,z in [(-.76,2.329),(-.452,1.974)]:
        p=Form('Effervescence',0)
        stroke(p,[(x+.031*u,-.955,z+.031*v) for u,v in circle(12)],.006,hot,True)
        p.done(cola,root)
    for z in (1.28,1.83,2.39):
        lamp(root,'Cola • lit shelf',(.31,-1.122,z),(.31,-.866,z-.312),'FFA340',4,.853,.054)
    lamp(root,'Cola • key',(-.34,-3.22,3.519),(0,-.866,1.385),'FFF1E3',88,1.738,2.25)

def validate():
    sc.frame_set(1)
    bpy.context.view_layer.update()
    assert len(ports.objects)==4 and len(pads)==4 and len(stations)==7
    panes=[o for o in windows.objects if o.name.startswith('Canteen_Window_')]
    assert len(panes)==6
    deps=bpy.context.evaluated_depsgraph_get()
    for pane in panes:
        for x in (-.28,0,.28):
            for z in (.32,1.6,2.75,4.6,H-.32):
                origin=pane.matrix_world@V((x,-.8,z))
                direction=pane.matrix_world.to_3x3()@V((0,1,0))
                hit,pt,_,_,obj,_=sc.ray_cast(deps,origin,direction,distance=2)
                assert hit and obj==pane,(pane.name,x,z,obj)
                assert not sc.ray_cast(deps,pt+direction*.002,direction,distance=2)[0]
    maximum=max((o.matrix_world@V(v)).z for o in food.objects for v in o.bound_box)
    assert maximum<.95,maximum
    # Sweep a 1.2 m wide lane past all bends and the four occupied pads.
    for a,b in zip(route,route[1:]):
        for j in range(121):
            x,y=V(a).lerp(V(b),j/120)
            for cy,t in rows:
                assert abs(y-cy)>1.64 or abs(x-2.3*t)>7.91
            for u,v in pads:assert max(abs(u-x),abs(v-y))>1.61
    sc['route_from_dock_m']=[v for pt in route for v in pt]
    sc['room_size_m']=[W*2,L*2,H]
    sc['max_counter_prop_m']=maximum
    print('Canteen validation • props',maximum,'objects',len(sc.objects),flush=True)

def camera(name,pt,target,lens):
    data=bpy.data.cameras.new(name)
    cam=bpy.data.objects.new(name,data)
    rig.objects.link(cam)
    cam.location=pt
    cam.rotation_euler=(V(target)-V(pt)).to_track_quat('-Z','Y').to_euler()
    data.lens=lens
    return cam

def finish(extra_cameras=None):
    sc.world=bpy.data.worlds.new('Kitchen')
    sc.world.color=(.064,.052,.098)
    space_view()
    sc.render.engine='CYCLES'
    sc.cycles.samples=32
    sc.cycles.use_denoising=True
    sc.cycles.max_bounces=5
    sc.cycles.diffuse_bounces=2
    sc.cycles.volume_bounces=0
    sc.render.resolution_percentage=100
    sc.render.resolution_x,sc.render.resolution_y=1600,900
    sc.render.image_settings.file_format='PNG'
    sc.view_settings.view_transform='Khronos PBR Neutral'
    sc.view_settings.exposure=-2.41
    tree=bpy.data.node_groups.new('Canteen • neon','CompositorNodeTree')
    tree.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
    r=tree.nodes.new('CompositorNodeRLayers')
    g=tree.nodes.new('CompositorNodeGlare')
    g.inputs['Type'].default_value='Fog Glow'
    g.inputs['Threshold'].default_value=2.36
    g.inputs['Strength'].default_value=.52
    g.inputs['Size'].default_value=.43
    res=tree.nodes.new('NodeGroupOutput')
    r.location=(-276,0)
    res.location=(246,0)
    tree.links.new(r.outputs['Image'],g.inputs['Image'])
    tree.links.new(g.outputs['Image'],res.inputs['Image'])
    sc.compositing_node_group=tree
    cams={
        'entry':camera('01 • From boarding',(-.32,-13.07,3.91),(-.32,1.3,1.26),15.36),
        'deck':camera('02 • Deck',(0,-.001,32),(0,0,0),45),
        'cola':camera('03 • Cherry Cola',(-5.71,6.32,1.916),(-4.39,9.82,1.464),33),
        'service':camera('04 • Service',(-5.92,-3.69,1.61),(-1.06,2.38,.67),22),
        'reverse':camera('05 • Core',(0,9.97,2.62),(0,0,.81),14.7),
        'burger':camera('06 • Sample',(3.65,8.398,2.13),(4.42,10.22,1.45),34),
        'windows':camera('07 • Dock windows',(-4.52,-7.62,2.44),(-9.52,-8.73,2.63),15.9),
        'core-windows':camera('08 • Core windows',(1.72,5.63,1.94),(9.52,7.44,2.24),20.1)}
    for key in ('windows','core-windows'):
        cams[key].data.clip_start=.14
    cams['entry'].data.shift_y=-.064
    cams['entry'].data.clip_start=3.88
    cams['deck'].data.type='ORTHO'
    cams['deck'].data.ortho_scale=25
    for f,n in [(1,'Standby'),(6,'Cola'),(76,'Open'),(105,'Close')]:sc.timeline_markers.new(n,frame=f)
    sc.camera=cams['windows']
    if extra_cameras:
        cams.update(extra_cameras)
        sc.camera=cams['kiosk']
        sc.render.resolution_x,sc.render.resolution_y=1260,1440
    for screen in bpy.data.screens:
        for a in screen.areas:
            if a.type=='VIEW_3D':
                sp=a.spaces.active
                sp.region_3d.view_perspective='CAMERA'
                sp.region_3d.view_camera_zoom=-12 if extra_cameras else 13
                sp.overlay.show_overlays=False
                sp.shading.color_type='MATERIAL'
                sp.shading.show_cavity=True
                sp.shading.cavity_type='BOTH'
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.preferences.filepaths.save_version=1
    if 'quick' not in sys.argv:
        bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
    if '--' not in sys.argv:return
    opts=sys.argv[sys.argv.index('--')+1:]
    prefs=bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type='OPTIX'
        prefs.get_devices()
        if any(d.type=='OPTIX' for d in prefs.devices):
            for d in prefs.devices:d.use=d.type=='OPTIX'
            sc.cycles.device='GPU'
    except TypeError:pass
    sc.render.use_persistent_data=True
    if 'quick' in opts:
        sc.render.resolution_percentage=60
        sc.cycles.samples=6
    for k in opts:
        if k not in cams:continue
        sc.camera=cams[k]
        if extra_cameras:
            sc.frame_set(96 if k=='kiosk-closed' else 1)
        sc.render.resolution_x,sc.render.resolution_y={'cola':(1100,1320),'deck':(1280,1480),
            'kiosk':(1260,1440),'kiosk-closed':(1260,1440)}.get(k,(1680,945))
        roof.hide_render=k=='deck'
        sc.render.filepath=str(previews/('canteen-'+k+'.png'))
        bpy.ops.render.render(write_still=True)

def build(service_window=None,extra_cameras=None):
    deck()
    counter()
    serve()
    architecture(service_window)
    endwalls()
    drink()
    validate()
    finish(extra_cameras)

if __name__=='__main__':
    build()
