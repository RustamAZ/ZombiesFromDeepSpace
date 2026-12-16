"""Arcade high-detail scene. Run Blender -b --factory-startup -P tools/blender/build_arcade.py -- entry cockpit claw gallery"""
import sys
import random
from pathlib import Path
from math import sin, cos, pi, tau, sqrt, atan2
import bpy
from mathutils import Vector as V

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(Path(__file__).resolve().parent))
from ammo_storage_mesh import Panels, clipped, xy, section as yz, transverse as xz
from arcade_preview import energy_visibility

if not bpy.app.background:
    raise RuntimeError("Use a fresh background process to build the arcade")
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.name='Arcade • High'
sc.render.fps=24
sc.frame_end=380
rng=random.Random(44)
PLAN_SCALE=1.10
PILOT_SCALE=.75
W,L,H=9.6*PLAN_SCALE,11.4*PLAN_SCALE,6.1
BAY=L/3

def on_plan(x,y,z):
    return (x*PLAN_SCALE,y*PLAN_SCALE,z)

def group(name):
    col=bpy.data.collections.new(name)
    sc.collection.children.link(col)
    return col
shell=group('01 • Hull and deck')
roof=group('02 • Ceiling • hide for plan')
ports=group('03 • Passages')
decor=group('04 • Arcade cabinets and lounge')
claw=group('05 • Star catcher')
toys=group('06 • Plush collection')
gallery=group('07 • Trophy cabinet')
pilot=group('08 • Player console')
sockets=group('09 • Attachment markers')
rig=group('10 • Lighting and cameras')
garden=group('11 • Plants')
hud=group('12 • Cockpit UI preview only')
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
glass=paint('Glass • showcase','9CDBFF',.09,.13,0,.052)
gold=paint('Light • apricot','FFB30C',10.7)
lemon=paint('Light • lemon','FFED46',8.8)
edge=paint('Light • ember','FF6107',4.1)
hot=paint('Light • filaments','FFF3AB',9.4)
mint=paint('Light • ice','3FD6ED',2.7)
polar=paint('Window • blue tracer','3BDFFF',5.7)
lime=paint('Light • lettuce','B7FF2B',4.1)
scarlet=paint('CRT • signal','FF2920',8)
echo=paint('CRT • echo','FF183D',3.8)
shadow=paint('Flux • recess','050410',0,.95)
green=paint('Salad','6DB716')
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
def deck():
    p=Form('Hull • keel')
    p.box(0,0,-.21,2*W,2*L,.26,navy)
    p.done(shell)
    p=Form('Lavender • non-slip tiles',.008)
    for i in range(-6,6):
        for j in range(-7,7):
            dx,dy=W/6,L/7
            x,y=(i+.5)*dx,(j+.5)*dy
            p.box(x,y,-.041,dx-.014,dy-.014,.082,rng.choice(tiles),.034)
            for a in sides:
                for b in sides:p.cyl(x+a*(dx/2-.078),y+b*(dy/2-.083),.001,.025,.002,slate,8)
    p.done(shell)
sides=(-1,1)
out=ROOT/'art/models/Arcade_High.blend'
previews=ROOT/'docs/previews'
caramel=paint('Rust','973913')
def endwalls():
    for s in sides:
        root=empty(sockets,'Port_'+('Reactor' if s<0 else 'Boarding'),(0,s*L,0),0 if s==1 else pi)
        root['opening_m']=[4.2,3.0]
        p=Form('Bulkhead • door pocket',.016)
        p.face(0,0,4.55,2*W,3.10,1.21,navy)
        p.face(0,-.725,5.51,2*W, .74,.5,slate,.14)
        for i in [-2,-1,1,2]:p.face(i*3.47*PLAN_SCALE,-1,5.47,2.91*PLAN_SCALE,.083,.05,pink,.035)
        wing=W-2.1
        for t in sides:
            for d in (-.545,.545):
                p.face(t*(W-wing/2),d,1.51,wing,3.02,.12,teal)
            for i in range(3):
                x=t*(2.1+wing*(i+.5)/3)
                for z,h,m in [(.37,.73,deep),(1.54,1.57,slate),(3.1,1.48,slate),(4.5,1.276,navy)]:
                    p.face(x,-.633,z,wing/3-.016,h,.106,m,.061)
            p.face(t*2.519,-.71,1.69,.821,3.38,.276,teal,.16)
            p.face(t*2.47,-.82,1.61,.71,3.22,.263,cream,.127)
            p.face(t*2.51,-.89,.349,.80,.698,.39,slate,.084)
            p.light(t*2.482,-.99,1.62,.438,1.42)
            lamp(root,'Door • tungsten',(t*2.48,-1.18,1.62),(t*1.5,-1.65,.53),'FF8714',51,.36,1.05)
        p.face(0,-.685,3.31,5.75,.728,.56,teal,.203)
        p.face(0,-.958,3.29,3.27,.593,.18,cream,.176)
        p.light(0,-1.069,3.27,2.16,.414)
        p.face(0,-.683,4.386,5.12,1.405,.402,navy,.343)
        p.face(0,-.911,4.386,4.97,1.315,.096,ink,.302)
        p.done(shell,root)
        signs(root)
        lamp(root,'Sign • pink',(0,-1.25,4.36),(0,-.48,4.4),'FF18AB',120,3.8,1)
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
            keys(o,'location',[(i,(t*(1.125+u),0,0)) for i,u in [(1,0),(138,0),(151,2.2),(173,2.2),(191,0)]])

pink=paint('Neon • bubblegum','FF28CC',8)
uv=paint('Neon • ultraviolet','9C42FF',7)
ice=paint('Neon • glacier','46F6FF',7)
plum=paint('Aubergine','3F254B')
purple=paint('Grape','743A98')
violet=paint('Iris','AF7DFA')
orchid=paint('Orchid','ED509B')
sponge=paint('Peach','FFBD96')
fabric=paint('Berry velvet','BC297C',0,.85)
screen=paint('CRT • blue','0D497C',.74)
jade=paint('Leaf • jade','399064')
limeleaf=paint('Leaf • citrus','ABC633')
aqua=paint('Lagoon','31C9DA')
sides=(-1,1)

def ring(x,z,r,n=28):
    return [(x+u*r,z+v*r) for u,v in circle(n)]

def star(x,z,r):
    return [(x+u*r*(.51 if i%2 else 1),z+v*r*(.51 if i%2 else 1)) for i,(u,v) in enumerate(circle(10,1,pi/2))]

def neon(p,x,y,z,pts,m=pink,r=.035,closed=False,scale=1):
    stroke(p,[(x+scale*u,y,z+scale*v) for u,v in pts],r,m,closed)

def pad_icon(p,x,y,z,size,floor=False):
    def draw(pts,m,loop=False):
        coords=[(x+u*size,y+v*size,z) if floor else (x+u*size,y,z+v*size) for u,v in pts]
        stroke(p,coords,.022*size,m,loop)
    edgepts=[(0,.26),(.39,.26),(.46,.33),(.62,.33),(.72,.26),(.81,.02),(.9,-.31),(.87,-.39),(.79,-.425),(.73,-.407),(.46,-.14),(0,-.14)]
    draw(edgepts+[(-x,y) for x,y in edgepts[-2:0:-1]],pink,True)
    draw([(-.61,.05),(-.32,.05)],pink)
    draw([(-.465,-.09),(-.465,.19)],pink)
    for i,(u,v) in enumerate(circle(4,.138)):
        draw(ring(.47+u,.05+v,.035,10),ice if i==0 else pink,True)
    for u in [-.15,.06]:draw([(u,.01),(u+.09,.01)],pink)

def pixels(p,x,y,z,s,m):
    for j,row in enumerate(('00100000100','00010001000','00111111100','01111111110','11101110111','11111111111','10111111101','10100000101','00011011000')):
        for i,c in enumerate(row):
            if c=='1':p.face(x+s*(i-5),y,z+s*(4-j),s*.975,s*.975,.025,m)
def signs(root):
    p=Form('Neon • orbit, controller and invader',0)
    pad_icon(p,0,-1.06,4.43,1.42)
    for t in sides:
        for i in range(3):p.face(t*(1.68+.21*i),-1.024,4.38,.094,.36+i*.1,.074,uv,.026)
        lamp(root,'Badge wash',(5.8*t,-1.58,4.14),(5.8*t,0,4.14),'D416FF',58,2.4,1.2)
    pixels(p,5.67,-.79,4.0,.172,uv)
    neon(p,-6.76,-.85,4.54,star(0,0,.39),gold,.03,True)
    def rocket(points,m=pink,loop=False):
        neon(p,-5.27,-.82,4.07,[(.75*u+.66*v,-.66*u+.75*v) for u,v in points],m,.034,loop)
    rocket([(-.32,-.52),(-.39,.18),(-.32,.56),(-.16,.85),(0,1.01),(.16,.85),(.32,.56),(.39,.18),(.32,-.52)],pink,True)
    rocket(ring(0,.28,.16,14),ice,True)
    for a in sides:rocket([(.39*a,.07),(.66*a,-.27),(.66*a,-.66),(.33*a,-.46)])
    rocket([(-.19,-.56),(0,-1.08),(.19,-.56)],gold)
    p.done(decor,root)

def hang(root,x,y,z,length):
    p=Form('Cascading ivy',0)
    for j in range(4):
        n=int(length*rng.uniform(4.5,8))
        for i in range(n):
            u=x+.17*(j-1.5)+.07*sin(i*.88+j)
            h=z-.125*i
            v=y+.07*cos(i+j)
            s=.22*(1-.5*i/n)
            t=(-1)**(j+i)
            a=V((u,v,h))
            b=a+V((s*t,-.07,-s*1.28))
            w=V((s*.58,0,s*.49*t))
            m=rng.choice([limeleaf,jade,green])
            p.prism(lambda u,v,d:tuple(a+(b-a)*u+w*v+V((0,d,0))),[(0,0),(.23,1),(1,0),(.34,-1)],-.016,.016,m)
            p.rod(a,a+V((0,0,-.17)),.018,jade,6)
    p.done(garden,root)

def hall():
    deck()
    endwalls()
    p=Form('Deck • wayfinding',.002)
    for k in sides:
        for j in range(32):
            y=(j-15.5)*.696
            p.box(k*3.38,y,.005,.14,.483,.01,pink,.043)
            p.box(k*3.23,y,.005,.041,.5,.01,plum)
        for y in [-8,-4,0,4,8]:
            p.box(6.6*k,y,.002,.45,1.65,.006,navy,.08)
            for i in range(-5,6):p.box(6.6*k,y+i*.129,.009,.32,.060,.009,ink,.02)
        x,y,_=on_plan(k*4.72,3.98,0)
        p.box(x,y,.012,2.34,2.34,.02,ink,.4)
        p.rim(x,y,.03,2.29,2.29,.025,.095,honey,.36,xy)
        p.box(x,y,.031,1.94,1.94,.04,slate,.33)
        for u,v in circle(8):
            p.rod((x+.93*u-.21*v,y+.93*v+.21*u,.067),(x+.93*u+.21*v,y+.93*v-.21*u,.067),.034,yellow)
        for a in [0,pi/2]:p.rod((x-.3*cos(a),y-.3*sin(a),.067),(x+.3*cos(a),y+.3*sin(a),.067),.025,cream)
        empty(sockets,'TurretSlot_0'+('1' if k<0 else '2'),(x,y,.054))
    p.done(shell)
    p=Form('Deck • luminous gamepad',0)
    pad_icon(p,0,-5.64,.019,1.33,True)
    p.done(shell)
    for t in sides:
        root=empty(shell,'Bay', (t*W,0,0),-t*pi/2)
        p=Form('Wall • panels')
        p.box(0,.17,H/2,2*L,.36,H,navy)
        for j in range(6):
            x=(j-2.5)*BAY
            for z,h,m in [(.42,.82,deep),(2.39,3.09,slate),(4.39,.86,clay)]:
                p.face(x,-.063,z,BAY-.03,h,.14,m,.108)
            p.face(x,-.15,.54,2.59,.138,.096,teal,.052)
            for k in sides:
                for z in [1.01,3.76]:p.rod((x+(BAY/2-.24)*k,-.133,z),(x+(BAY/2-.24)*k,-.172,z),.053,steel,8)
        for j in range(7):
            x=(j-3)*BAY
            p.face(x,-.25,2.4,.51,4.8,.46,deep,.08)
            p.face(x,-.43,2.55,.39,3.42,.25,navy,.124)
            p.face(x,-.553,2.53,.145,2.92,.104,pink,.05)
            p.face(x,-.37,.46,.74,.92,.62,slate,.092)
            p.light(x,-.692,.47,.35,.68)
            lamp(root,'Lilac',(x,-.85,2.71),(x,.15,2.51),'FF239B',113,.45,2.87)
        p.done(shell,root)
        p=Form('Cove • angled soffit')
        p.prism(lambda u,v,d:(d,u,v),[(.11,4.07),(-1.9,5.82),(-1.9,6.18),(.11,6.18)],-L,L,deep)
        for j in range(6):
            x=(j-2.5)*BAY
            p.face(x,-1.78,5.46,BAY-.05,.70,.59,slate,.14)
            p.face(x,-2.085,5.47,BAY-.55,.126,.112,pink,.047)
            p.face(x,-.49,4.38,BAY-.24,.40,.48,navy,.085)
            p.face(x,-.763,4.37,1.72,.108,.102,ice if j%2 else uv,.047)
            lamp(root,'Arc light',(x,-1.89,5.08),(x,-3.22,.28),'FA18D5',263,3.12,.38)
            if j%2==0:hang(root,x-.93,-.79,4.55,1.35)
        p.done(roof,root)
    p=Form('Roof • girders')
    p.box(0,0,H+.12,W*2,L*2,.24,navy)
    for j in range(6):
        y=(j-2.5)*BAY
        panel=(W-1.9)/4
        for i in range(8):
            x=(i-3.5)*panel
            p.box(x,y,H-.09,panel-.02,BAY-.04,.18,slate,.09)
        for t in sides:
            for x in [2.83,6.23*PLAN_SCALE]:
                p.box(t*x,y,5.78,.99,2.3,.32,plum,.195)
                p.box(t*x,y,5.59,.813,2.09,.125,rose,.14)
                p.box(t*x,y,5.512,.633,1.89,.044,edge,.105)
                p.box(t*x,y,5.485,.512,1.75,.028,gold,.086)
                lamp(None,'Orange',(t*x,y,5.36),(t*x,y,0),'FFAB71',155,1,2)
            p.box(t*4.55*PLAN_SCALE,y,5.72,.46,BAY+.05,.56,deep,.05)
            p.box(t*4.55*PLAN_SCALE,y,5.421,.14,BAY-.31,.051,uv,.04)
        p.box(0,y,5.78,2.61,1.43,.34,deep,.17)
        for a in range(-4,5):p.box(a*.24,y,5.594,.141,1.06,.07,ink,.051)
    for i in range(-2,3):p.box(0,i*BAY,5.72,2*W-3.64,.37,.53,navy,.055)
    for z,r,h,m in [(5.43,3.15,.46,slate),(5.17,2.96,.14,plum),(5.062,2.79,.084,pink),(4.938,2.67,.17,navy),(4.82,1.6,.083,edge),(4.765,1.49,.036,gold)]:
        p.cyl(0,0,z,r,h,m,48)
    for i in range(12):
        def arc(j):return (2.31*cos(j*tau/12),2.31*sin(j*tau/12),4.84)
        stroke(p,[arc(i+k/10) for k in range(1,10)],.061,pink)
    p.done(roof)
    for y in [-8,-3.5,3.5,8]:
        lamp(None,'Sky',(0,y,4.542),(0,y,0),'BCD0FF',560,6.7,3.5)
    for s in sides:
        for x in [-7.4,-3.23,3.23,7.4]:hang(None,x*PLAN_SCALE,s*(L-1.23),5.3,1.57)


def radar_contacts(parent):
    # Stagger the blips and their expanding rings. Keep the centre visible at rest.
    for i,(x,z) in enumerate([(.075,.12),(-.088,.017),(.036,-.02)]):
        p=Form('Radar_Dot_%d'%(i+1),0)
        p.egg(0,0,0,.014,.006,.014,scarlet,16)
        dot=p.done(pilot,parent,(x,-.285,z))
        p=Form('Radar_Echo_%d'%(i+1),0)
        neon(p,0,0,0,ring(0,0,.026),echo,.0017,True)
        halo=p.done(pilot,parent,(x,-.282,z))
        def pulse(obj,steps):
            keys(obj,'scale',[(start+f,(s,1,s))
                for start in range(-23+i*8,sc.frame_end+1,24) for f,s in steps])
        pulse(dot,[(0,.73),(3,1.52),(8,1.08),(15,.73)])
        pulse(halo,[(0,.02),(3,.93),(10,1.45),(12,.02)])
        for prop in ('hide_render','hide_viewport'):
            keys(halo,prop,[(start+f,hidden) for start in range(-23+i*8,sc.frame_end+1,24)
                            for f,hidden in [(0,False),(11,True)]])

def flux_slider(parent,side):
    p=Form('Flux_'+('L' if side<0 else 'R'),.006)
    # Closed annular profile with a shaded interior, open at both ends.
    profile=[(.73,.213,slate)]
    for y,r,m in [(1.32,.213,slate),(1.6,.213,slate),(1.88,.223,plum)]:
        profile.extend([(y,r,steel),(y,.245,steel),(y+.091,.245,steel),(y+.091,r,m)])
    profile.extend([
             (2.26,.223,plum),(2.26,.213,polar),(2.34,.213,navy),
             (2.34,.205,navy),(2.54,.205,navy),(2.54,.161,slate),
             (2.523,.146,ink),(2.45,.146,shadow),(.73,.146,ink)])
    n=16
    for y,r,m in profile:
        p.vertices.extend((x,y,z) for x,z in circle(n,r))
    for j,(_,_,m) in enumerate(profile):
        if m not in p.slots:p.slots.append(m)
        a,b=j*n,(j+1)%len(profile)*n
        for i in range(n):
            k=(i+1)%n
            p.faces.append((a+i,a+k,b+k,b+i))
            p.colors.append(p.slots.index(m))
    obj=p.done(pilot,parent,(side*.287,0,0))
    poses=[]
    for first in (21,267):
        for frame in range(first+(2 if side>0 else 0),first+40,4):
            poses.extend([(frame-1,0),(frame,-.255),(frame+1,-.143)])
        poses.append((frame+3,0))
    keys(obj,'location',[(f,(side*.287,y,0)) for f,y in poses])

def chair(seat):
    # All parts share the yaw pivot. The two pods sit on the same deck datum.
    p=Form('Captain • seat and suspension',.014)
    for z,r,h,m in [(.747,1.455,.1,plum),(.821,1.405,.048,ink),(.862,1.385,.034,slate)]:
        p.cyl(0,0,z,r,h,m,48)
    p.box(0,-.275,.962,2.52,2.29,.166,navy,.42)
    p.box(0,-.39,1.132,.848,1.22,.174,fabric,.122)
    p.box(0,-.39,1.226,.644,1.025,.028,cherry,.075)
    p.done(pilot,seat)

    p=Form('Captain • backrest',.011)
    p.soft(0,-1.15,1.68,1.052,1.27,.30,ink,.175)
    p.soft(0,-.952,1.565,.835,.66,.096,fabric,.105)
    p.soft(0,-.945,2.079,.795,.333,.11,cherry,.112)
    for t in sides:
        p.soft(.455*t,-.963,1.591,.076,.635,.074,plum,.037)
        p.soft(.455*t,-.968,1.57,.05,.427,.083,fabric,.024)
    # The orange border follows the silhouette of the shell on the rear face.
    p.soft(0,-1.329,1.68,1.022,1.244,.058,honey,.165)
    p.soft(0,-1.38,1.68,.892,1.109,.044,plum,.136)
    p.soft(0,-1.417,1.802,.75,.713,.03,fabric,.104)
    p.soft(0,-1.444,2.027,.49,.088,.024,ink,.043)
    p.soft(0,-1.462,2.027,.407,.042,.012,gold,.021)
    p.face(0,-1.451,1.747,.376,.321,.038,plum,.082)
    p.prism(xz,star(0,1.747,.132),-1.487,-1.47,gold)
    for k in range(3):p.soft(0,-1.416,1.243+k*.073,.51,.035,.028,ink,.017)
    for t in sides:
        # Side inserts have a visible border on all four sides.
        p.prism(yz,rounded(-1.15,1.68,.248,.832,.079),t*.526,t*.54,slate)
        p.prism(yz,rounded(-1.15,1.68,.184,.753,.065),t*.54,t*.561,honey)
        p.prism(yz,rounded(-1.15,1.68,.09,.506,.044),t*.561,t*.569,ink)
        p.prism(yz,rounded(-1.15,1.68,.04,.39,.019),t*.569,t*.575,uv)
    p.done(pilot,seat)

    for t in sides:
        x=t*.832
        p=Form('Armrest_'+('L' if t<0 else 'R'),.009)
        p.box(x,-.095,1.203,.764,1.69,.316,plum,.112)
        p.box(x,-.095,1.394,.786,1.69,.066,steel,.117)
        p.box(x,-.493,1.461,.699,.82,.068,navy,.084)
        p.box(x,-.691,1.504,.588,.33,.018,slate,.066)
        p.soft(x,-.958,1.206,.499,.129,.036,ink,.057)
        p.soft(x,-.983,1.206,.401,.052,.014,uv,.026)
        # Backing, inset and lighting all follow one chamfered side profile.
        def plate(a,b,y,z,w,h,cut,mat):
            p.panel(yz,y-w/2,y+w/2,z-h/2,z+h/2,t*a,t*b,mat,cut)
        plate(1.214,1.247,-.095,1.203,1.456,.316,.077,ink)
        plate(1.247,1.304,-.095,1.203,1.383,.265,.06,honey)
        plate(1.304,1.318,-.24,1.203,.882,.154,.055,navy)
        plate(1.318,1.326,-.24,1.203,.731,.057,.024,pink)
        for i in range(3):
            plate(1.304,1.318,.281+i*.086,1.203,.043,.125,.015,plum)
        for y in [-.734,.539]:
            p.rod((1.304*t,y,1.203),(1.318*t,y,1.203),.025,steel,8)
        p.done(pilot,seat)

    p=Form('Captain • dashboard',.009)
    edge_profile=[(.424,1.045),(.424,1.436),(.579,1.481),(.579,1.637),(.523,1.693)]
    p.prism(xz,edge_profile+[(-x,z) for x,z in reversed(edge_profile)],.3965,.711,navy)
    p.face(0,.759,1.49,.812,.251,.096,ink,.061)
    p.face(0,.538,1.716,1.141,.046,.282,honey,.022)
    p.face(0,.377,1.531,.52,.231,.039,steel,.054)
    p.face(0,.347,1.531,.48,.201,.021,screen,.047)
    p.done(pilot,seat)
    p=Form('Unlimited',0)
    neon(p,0,.329,1.53,[(.107*cos(a*pi/24),.060*sin(a*pi/12)) for a in range(48)],ice,.012,True)
    for t in sides:
        for i in range(4):p.face(t*(.34+.055*i),.38,1.54,.032,.07,.07,gold,.009)
    p.done(pilot,seat)

def console():
    base=empty(pilot,'Pilot_Base',(0,0,0))
    base.scale=(PILOT_SCALE,)*3
    p=Form('Arcade • turntable')
    p.box(0,0,.074,5.6,5.6,.147,navy,1.27)
    p.rim(0,0,.145,5.54,5.54,.02,.094,honey,1.26,xy)
    for z,r,h,m in [(.21,2.61,.14,slate),(.34,2.51,.19,plum),(.45,2.48,.06,pink),(.524,2.42,.09,slate),(.58,2.11,.029,ink),(.604,1.84,.025,uv),(.652,1.78,.09,navy)]:
        p.cyl(0,0,z,r,h,m,48)
    for i in range(12):
        mount=empty(pilot,'Deck segment',(0,0,0),i*pi/6,base)
        q=Form('Bumper')
        q.face(0,-2.433,.385,1.12,.426,.29,slate,.112)
        q.face(0,-2.579,.385,.88,.25,.056,ink,.079)
        q.face(0,-2.614,.385,.78,.139,.032,pink,.057)
        for t in sides:q.rod((.484*t,-2.58,.385),(.484*t,-2.611,.385),.039,chrome,8)
        q.done(pilot,mount)
        if i%2==0:lamp(mount,'Rim bounce',(0,-2.69,.33),(0,-3.15,0),'FF15BA',37,.89,.16)
    p.done(pilot,base)
    seat=empty(pilot,'Pilot_Yaw',(0,0,0),parent=base)
    chair(seat)
    # A stylised luminous arcade prop, with a tilt pivot independent of the chair.
    pitch=empty(pilot,'Pilot_Pitch',(0,.8,1.49),0,seat)
    p=Form('Flux • arcade prop',.014)
    for t in sides:
        for a,b,r,m in [(0,.75,.263,navy),(.73,1.03,.282,honey)]:
            p.rod((t*.287,a,0),(t*.287,b,0),r,m,16)
        p.rod((t*.287,1.03,0),(t*.287,1.037,0),.164,shadow,16)
        flux_slider(pitch,t)
    p.box(0,.4,.2,.44,.8,.217,honey,.11)
    p.box(0,.39,.309,.253,.57,.047,ink,.052)
    for i in range(4):p.box(0,.21+i*.119,.343,.193,.062,.025,ice,.011)
    p.done(pilot,pitch)
    sticks=[]
    for t in sides:
        q=empty(pilot,'Console pod',(1.058*t,.428,1.764),-t*.43,seat)
        q.scale=(.837,)*3
        p=Form('Arcade • display and controls',.011)
        for w,h,d,y,m in [(.92,.805,.335,.04,honey),(.838,.694,.124,-.141,slate),(.73,.585,.057,-.21,ink),(.665,.509,.024,-.248,screen)]:
            p.face(0,y,0,w,h,d,m,.082)
        for a in sides:
            for b in sides:p.rod((.37*a,-.214,.274*b),(.37*a,-.237,.274*b),.021,chrome,8)
        p.face(0,-.141,.352,.32,.053,.138,gold,.023)
        p.box(0,-.301,-.357,.849,.32,.089,slate,.067)
        for i,m in enumerate([honey,cherry,orange]):
            u=(.038+.143*i)*t
            p.box(u,-.33,-.286,.131,.162,.053,ink,.019)
            p.box(u,-.33,-.235,.107,.136,.049,m,.017)
        p.done(pilot,q)
        p=Form('CRT • graphics',0)
        for i in range(10):p.face(-.266+i*.057,-.273,-.183,.045,.033,.014,ice if i<7 else teal)
        if t==1:
            for r in [.057,.121,.173]:neon(p,0,-.272,.047,ring(0,0,r),mint,.004,True)
            for x,z in circle(8,.209):neon(p,0,-.274,.047,[(x*.32,z*.32),(x,z)],mint,.0035)
            radar_contacts(q)
        else:
            pixels(p,-.04,-.272,.044,.032,ice)
            for i,m in enumerate([lime,pink,gold]):neon(p,.226,-.275,-.086+i*.121,star(0,0,.041),m,.004,True)
        p.done(pilot,q)
        x,y=.832*t,-.211
        p=Form('Gimbal')
        for z,r,h,m in [(1.508,.118,.026,steel),(1.532,.096,.022,ink),(1.561,.07,.036,plum)]:
            p.cyl(x,y,z,r,h,m,16)
        p.done(pilot,seat)
        p=Form('Joystick_'+('L' if t<0 else 'R'),.004)
        p.cyl(0,0,.101,.031,.217,chrome)
        p.cyl(0,0,.161,.048,.125,ink)
        p.cyl(0,0,.22,.062,.022,honey)
        p.egg(0,0,.27,.092,.092,.092,cherry,20)
        sticks.append(p.done(pilot,seat,(x,y,1.565)))
    moves=[(1,0,0),(14,0,0),(25,.13,-.04),(43,.43,-.1),(56,.43,-.1),(76,-.07,.03),(95,-.48,.096),(106,-.48,.096),(124,0,0),(144,0,0)]
    keys(seat,'rotation_euler',[(i,(0,0,a)) for i,a,b in moves])
    keys(pitch,'rotation_euler',[(i,(b,0,0)) for i,a,b in moves])
    for obj in sticks:
        keys(obj,'rotation_euler',[(i,(b*2.7,a*-1.1,0)) for i,a,b in [(1,0,0),(14,0,0),(21,.34,-.08),(34,.29,-.06),(43,0,0),(56,0,0),(68,-.34,.093),(85,-.31,.08),(95,0,0),(106,0,0),(114,.34,-.073),(124,0,0),(144,0,0)]])
    return seat,moves

def camera(name,pt,target,lens):
    data=bpy.data.cameras.new(name)
    cam=bpy.data.objects.new(name,data)
    rig.objects.link(cam)
    cam.location=pt
    cam.rotation_euler=(V(target)-V(pt)).to_track_quat('-Z','Y').to_euler()
    data.lens=lens
    return cam

def finish():
    sc.world=bpy.data.worlds.new('Arcade')
    sc.world.color=(.064,.052,.098)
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
    tree=bpy.data.node_groups.new('Arcade • neon','CompositorNodeTree')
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
        'entry':camera('01 • Arcade',(0,-L+.89,3.48),(0,3.8,1.62),15.22),
        'cockpit':camera('02 • Pilot',(0,-1.036,2.49),(0,7.44,.48),13.40),
        'claw':camera('03 • Star catcher',(6.31-W,L/3-5.96,2.18),(1.56-W,L/3-1.76,1.89),35),
        'seat':camera('07 • Seat',V((3.7,-5.62,2.81))*PILOT_SCALE,(0,0,1.24*PILOT_SCALE),29),
        'gallery':camera('04 • Trophy lounge',(8.21-W,.27,2.18),(1.6-W,.42,1.87),24.7),
        'deck':camera('05 • Deck',(0,-.001,32),(0,0,0),45),
        'reverse':camera('06 • Reverse',(1.2,L-2.08,2.76),(0,-1.9,1.96),16),
        'flux':camera('08 • Flux',(2.67,4.76,2.45),(0,2.06,1.55),35),
        'radar':camera('09 • Radar',(.23,-1.03,2.81),(.963,.158,1.76),43)}
    for k in ('flux','radar'):
        cams[k].parent=seat
    cams['entry'].data.clip_start=1.46
    cams['deck'].data.type='ORTHO'
    cams['deck'].data.ortho_scale=2*L+2.2
    cam=cams['cockpit']
    cam.parent=seat
    cam.data.clip_start=.045*PILOT_SCALE
    tilt=cam.rotation_euler.x
    keys(cam,'rotation_euler',[(i,(tilt+b,0,0)) for i,a,b in moves])
    overlay(cam)
    for f,k in [(1,'entry'),(14,'cockpit'),(125,'claw'),(211,'gallery'),
                (260,'flux'),(315,'radar'),(363,'entry')]:
        marker=sc.timeline_markers.new(k,frame=f)
        marker.camera=cams[k]
    # Preserve the same local +Y core port as the other rooms.
    root=empty(sockets,'Arcade_Room',(0,0,0),pi)
    for o in list(sc.objects):
        if not o.parent and o!=root:o.parent=root
    sc.frame_set(1)
    sc.camera=cams['entry']
    for screen_ui in bpy.data.screens:
        for a in screen_ui.areas:
            if a.type=='VIEW_3D':
                sp=a.spaces.active
                sp.region_3d.view_perspective='CAMERA'
                sp.region_3d.view_camera_zoom=12
                sp.overlay.show_overlays=False
                sp.shading.color_type='MATERIAL'
                sp.shading.show_cavity=True
                sp.shading.cavity_type='BOTH'
    bpy.ops.object.select_all(action='DESELECT')
    opts=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if 'quick' not in opts:
        bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
    for key,pt,aim,lens in [
            ('chair',(-4.4,-1.62,2.24),(0,-.19,1.14),47),
            ('chair-other',(4.4,-1.62,2.24),(0,-.19,1.14),47),
            ('chair-top',(0,-2.62,4.78),(0,-.14,1.08),39)]:
        if key in opts:
            cams[key]=camera(key,pt,aim,lens)
            cams[key].parent=root
    sc.timeline_markers.clear()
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
        sc.frame_set({'cockpit':14,'flux':267,'radar':320}.get(k,1))
        sc.camera=cams[k]
        sc.render.resolution_x,sc.render.resolution_y={'claw':(1280,1440),'deck':(1280,1480)}.get(k,(1680,945))
        roof.hide_render=k=='deck'
        sc.render.filepath=str(previews/('arcade-'+k+'.png'))
        bpy.ops.render.render(write_still=True)
    if 'motion' in opts:
        # A compact review cut showing one burst from both views.
        for f,k in [(14,'cockpit'),(38,'flux'),(65,'radar')]:
            sc.timeline_markers.new(k,frame=f).camera=cams[k]
        ui=sc.objects['Cockpit HUD • mockup']
        keys(ui,'scale',[(37,tuple(ui.scale)),(38,(0,0,0))])
        roof.hide_render=False
        sc.frame_start,sc.frame_end=14,106
        sc.frame_set(14)
        sc.camera=cams['cockpit']
        sc.cycles.samples=6
        sc.render.resolution_x,sc.render.resolution_y=960,540
        sc.render.image_settings.media_type='VIDEO'
        sc.render.image_settings.file_format='FFMPEG'
        sc.render.ffmpeg.format='MPEG4'
        sc.render.ffmpeg.codec='H264'
        sc.render.ffmpeg.constant_rate_factor='HIGH'
        sc.render.filepath=str(previews/'arcade-motion.mp4')
        bpy.ops.render.render(animation=True)


def plush(kind,root,pt,scale=1,angle=0,col=toys):
    # Origin under the plush, mouth and eyes face local -Y.
    p=Form('Prize_'+kind,0)
    m={'Moonbun':cream,'Bear':honey,'Bot':aqua,'Star':yellow,'Mochi':orchid,'Alien':limeleaf,'Cub':violet,'Panda':white}[kind]
    if kind=='Star':
        p.prism(xz,star(0,.274,.32),-.127,.127,m)
        p.egg(0,0,.26,.196,.16,.19,m,20)
        eye=.15
    else:
        p.egg(0,0,.178,.177,.142,.169,m,18)
        p.egg(0,-.116,.162,.109,.04,.099,white)
        for t in sides:
            p.egg(.164*t,-.04,.181,.074,.071,.091,m)
            p.egg(.112*t,-.074,.066,.087,.095,.066,ink if kind=='Panda' else m)
        p.egg(0,0,.37,.229,.189,.191,m,24)
        if kind=='Bot':
            p.soft(0,-.142,.374,.39,.247,.118,white,.112)
            p.soft(0,-.188,.374,.351,.208,.061,ink,.096)
            p.cyl(0,0,.593,.018,.173,chrome)
            p.egg(0,0,.679,.048,.048,.048,orchid)
        for t in sides:
            if kind=='Moonbun':
                p.egg(t*.108,0,.601,.066,.062,.17,m,18)
                p.egg(t*.108,-.052,.61,.039,.023,.121,orchid)
            elif kind in ['Mochi','Cub']:
                p.prism(xz,[(t*.045,.48),(t*.195,.598),(t*.206,.392)],-.053,.079,m)
                p.prism(xz,[(t*.102,.48),(t*.176,.545),(t*.183,.432)],-.064,-.054,sponge)
            elif kind=='Alien':
                p.rod((.123*t,0,.457),(.186*t,0,.62),.017,m)
                p.egg(.186*t,0,.62,.053,.052,.054,mint)
            else:
                p.egg(.173*t,0,.48 if kind!='Bot' else .364,.083,.073,.085,ink if kind=='Panda' else m)
            if kind=='Panda':p.egg(.086*t,-.153,.372,.059,.044,.064,ink)
        eye=.22 if kind=='Bot' else .204 if kind=='Panda' else .178
    z=.289 if kind=='Star' else .379
    for t in sides:
        p.egg(t*.084,-eye,z,.022,.021,.033,ice if kind=='Bot' else ink)
        p.egg(t*.083-.005,-eye-.018,z+.011,.008,.007,.008,white)
        if kind not in ['Bot','Panda']:p.egg(t*.125,-eye+.024,z-.049,.029,.013,.014,orchid if kind!='Mochi' else sponge)
    neon(p,0,-eye-.016,z-.027,[(-.031,0),(-.016,-.016),(0,-.021),(.016,-.016),(.031,0)],ice if kind=='Bot' else ink,.007)
    o=p.done(col,root,pt,angle)
    o.scale=(scale,)*3
    o['collectible_id']=kind
    return o

def catcher_panel(root):
    lacquer=paint('Catcher lacquer','F31839',0,.24)
    # All local axes follow the same raked deck, including the plunging button.
    deck=empty(claw,'Catcher_Deck',(0,-1.337,1.235),0,root)
    deck.rotation_euler.x=.305
    p=Form('Catcher_Panel',.006)
    lights=Form('Catcher_Rings',0)
    for w,d,z,h,m,c in [(3.68,1.02,-.19,.224,ink,.19),(3.79,1.104,-.128,.134,purple,.177),
                        (3.81,1.112,-.071,.052,orchid,.173),(3.76,1.085,-.037,.053,violet,.171),
                        (3.65,1.02,-.013,.028,plum,.156)]:
        p.box(0,0,z,w,d,h,m,c)
    p.rim(0,0,.005,3.575,.964,.014,.028,edge,.153,xy)
    lights.rim(0,0,.014,3.554,.941,.008,.016,gold,.143,xy)
    p.box(0,0,.021,2.52,1.051,.045,ink,.126)
    p.box(0,0,.042,2.49,1.019,.037,purple,.12)
    p.rim(0,0,.062,2.463,.986,.006,.009,plum,.107,xy)
    p.box(0,-.469,.067,.878,.064,.016,plum,.025)
    p.box(0,-.469,.078,.592,.023,.009,pink,.011)
    for t in sides:
        p.box(t*1.418,0,.019,.576,.877,.028,plum,.106)
        for a in sides:
            for x,y in [(1.536,.339),(.546,.414),(1.132,.349)]:
                p.cyl(t*x,a*y,.067 if x<1 else .037,.031,.013,steel,10)
                p.cyl(t*x,a*y,.075 if x<1 else .045,.018,.006,ink,6)
        p.cyl(t*.866,-.095,.079,.335,.035,ink,10)
        p.lathe(t*.866,-.095,[(.329,.09),(.303,.143),(.297,.147)],purple,10)
        p.cyl(t*.866,-.095,.147,.297,.006,violet,10)
        p.cyl(t*.866,-.095,.151,.277,.012,plum,10)
        p.cyl(t*.866,-.095,.163,.239,.015,ink,24)
        p.cyl(t*.866,-.095,.173,.221,.01,edge,24)
        lights.cyl(t*.866,-.095,.18,.208,.008,gold,24)
        p.cyl(t*.866,-.095,.186,.175,.011,ink,24)
        for i in range(3):
            p.box(t*(.764+i*.102),.349,.067,.079,.023,.012,orchid,.009)
    for j,row in enumerate(('010000010','001000100','011111110','110111011','111111111','101000101')):
        for i,k in enumerate(row):
            if k=='1':p.box(-1.55+.027*i,.028*(2.5-j),.04,.027,.028,.012,pink)
    for i in range(3):
        p.box(1.405+.063*i,0,.043,.032,.24-.06*i,.015,ink,.012)
    p.cyl(-.866,-.095,.206,.122,.036,navy,20)
    p.cyl(-.866,-.095,.231,.083,.025,ink,16)
    p.done(claw,deck)
    lights.done(claw,deck)
    stick=Form('Catcher_Stick',0)
    stick.cyl(0,0,.11,.057,.261,ink,16)
    stick.cyl(0,0,.106,.058,.151,navy,16)
    stick.cyl(0,0,.053,.063,.021,steel,16)
    stick.cyl(0,0,.183,.081,.036,lacquer,16)
    stick.lathe(0,0,[(.06,.16),(.108,.182),(.15,.239),(.166,.292),(.166,.344),
                     (.15,.397),(.111,.439),(.063,.469)],lacquer,16)
    stick.egg(-.053,-.08,.444,.037,.026,.016,white,8)
    stick.done(claw,deck,(-.866,-.095,.239))
    button=Form('Catcher_Button',.003)
    button.cyl(0,0,-.008,.15,.122,lacquer,20)
    button.cyl(0,0,.039,.195,.025,ink,16)
    button.lathe(0,0,[(.203,.048),(.217,.067),(.217,.127),(.199,.144),(.167,.148)],lacquer,16)
    button.done(claw,deck,(.866,-.095,.192))
    lcd=Form('Catcher_Display',.003)
    for w,h,z,m in [(1.048,.807,.076,ink),(1.014,.775,.111,violet),(.972,.732,.142,orchid),
                    (.918,.678,.157,navy),(.859,.61,.169,screen)]:
        lcd.box(0,0,z,w,h,.036,m,.077)
    for t in sides:
        for a in sides:lcd.cyl(t*.434,a*.319,.166,.019,.019,ink,8)
    lcd.done(claw,deck,(0,.02,0))
    glyph=Form('Catcher_Pixels',0)
    glyph.rim(0,.02,.19,.841,.588,.006,.008,ice,.054,xy)
    for i in range(4):
        a=i*pi/2
        x,y=.30*cos(a),.02+.213*sin(a)
        glyph.prism(xy,[(x+u*cos(a)-v*sin(a),y+u*sin(a)+v*cos(a))
                       for u,v in ((.046,0),(-.035,.056),(-.035,-.056))],.19,.195,ice)
    for j,row in enumerate(('000010000','000111000','000101000','001111100','010000010','100000001','100000001','010000010')):
        for i,k in enumerate(row):
            if k=='1':glyph.box(.032*(i-4),.02+.032*(3.5-j),.193,.032,.032,.006,ice)
    glyph.done(claw,deck)

def catcher():
    root=empty(claw,'Star_Catcher',(2.3-W,BAY-1.18,0),1.12)
    p=Form('Cabinet • base',.029)
    for z,w,d,h,m in [(.109,2.44,1.77,.218,ink),(.24,2.54,1.82,.129,purple),(.328,2.56,1.85,.057,pink),(.728,2.47,1.79,.746,purple),(1.142,2.57,1.84,.137,violet),(1.25,2.41,1.73,.085,orchid),(3.38,2.52,1.8,.162,navy),(3.636,2.59,1.92,.351,purple),(3.855,2.44,1.83,.146,plum)]:
        p.box(0,0,z,w+1.1,d,h,m,.15)
    p.box(0,.826,2.26,3.43,.128,2.12,plum)
    p.face(0,.738,2.307,3.27,1.85,.069,plum,.116)
    p.rim(0,.694,2.307,3.136,1.721,.024,.021,purple,.132)
    for x,z,r in [(-1.11,2.59,.102),(-.56,2.28,.064),(.53,2.86,.049),(1.29,2.82,.076)]:
        p.prism(xz,star(x,z,r),.646,.667,orchid)
    for t in sides:
        for a in sides:
            x,y=t*1.676,a*.782
            p.box(x,y,2.274,.166,.162,2.12,slate,.037)
            p.box(x,y-.07,2.274,.06,.053,2.041,polar,.013)
            p.box(x,y,3.33,.243,.253,.34,violet,.043)
        p.face(t*1.216,-.947,3.623,.715,.096,.095,pink,.042)
        p.face(t*.95,-.91,.73,.339,.627,.114,orange,.047)
        p.face(t*.95,-.972,.72,.188,.449,.062,navy,.046)
        for i in [-1,0,1]:p.face(t*.95,-1.02,.715+i*.112,.104,.041,.044,pink,.017)
    p.face(0,-.989,3.685,1.96,.506,.177,orange,.147)
    p.face(0,-1.089,3.685,1.839,.382,.089,honey,.119)
    p.face(0,-1.14,3.685,1.739,.316,.029,ink,.081)
    neon_frame=Form('Catcher_Neon',0)
    pixels(p,0,-1.161,3.685,.03,pink)
    for t in sides:
        for x in (.49,.653):
            for i in range(-2,3):
                neon_frame.face(t*(x-abs(i)*.026),-1.164,3.685+i*.036,.055,.037,.023,pink)
        for z in [3.513,3.849]:
            p.rod((t*.828,-1.134,z),(t*.828,-1.152,z),.023,plum,8)
    p.face(0,-.906,.676,1.26,.62,.116,honey,.104)
    p.face(0,-.977,.676,1.144,.505,.042,ink,.074)
    p.box(0,-1.031,.422,1.142,.29,.06,violet,.022)
    catcher_panel(root)
    neon_frame.rim(0,-.901,2.343,3.257,1.948,.024,.036,pink,.151)
    p.rim(0,-.882,2.343,3.329,2.02,.022,.068,orchid,.17)
    # Leave clearance above the raised rear edge of the sloped control deck.
    lower_star=1.68
    strip_bottom,strip_top=lower_star+.252,2.974
    for t in sides:
        p.face(t*1.681,-.886,2.33,.139,1.78,.114,purple,.046)
        p.face(t*1.681,-.959,(strip_bottom+strip_top)/2,.045,strip_top-strip_bottom,.044,gold,.019)
        for z in [lower_star,3.56]:
            p.face(t*1.695,-.922,z,.307,.423,.157,violet,.073)
            p.face(t*1.695,-1.011,z,.256,.362,.03,purple,.063)
            p.prism(xz,star(t*1.695,z,.113),-1.043,-1.026,gold)
        neon_frame.face(t*.749,-.54,3.218,.531,.053,.164,pink,.017)
        for x in [.357,.896,1.435]:
            p.face(t*x,.691,2.667,.044,.044,.031,orchid,.012)
    p.face(0,-.972,3.378,.878,.067,.083,gold,.028)
    neon_frame.done(claw,root)
    for a in [-.47,.47]:
        p.rod((-1.7,a,3.238),(1.7,a,3.238),.041,steel)
        p.box(0,a,3.286,3.07,.086,.055,pink,.034)
    p.done(claw,root)
    p=Form('Cabinet • glass',0)
    p.box(0,-.79,2.28,3.21,.013,2.00,glass)
    for s in sides:p.box(s*1.678,0,2.28,.012,1.45,2.00,glass)
    p.done(claw,root)
    p=Form('Lucky star',0)
    neon(p,.91,.662,2.289,star(0,0,.438),pink,.024,True)
    neon(p,0,-1.009,.677,star(0,0,.219),gold,.024,True)
    p.done(claw,root)
    cart=empty(claw,'Claw_X',(0,0,3.239),0,root)
    p=Form('Carriage X')
    p.box(0,0,0,.256,1.32,.132,honey,.053)
    p.done(claw,cart)
    rail=empty(claw,'Claw_Y',(0,0,-.079),0,cart)
    p=Form('Carriage Y')
    p.cyl(0,0,0,.179,.153,slate)
    p.cyl(0,0,-.079,.152,.064,pink)
    p.done(claw,rail)
    p=Form('Claw_Cable',0)
    p.cyl(0,0,-.5,.029,1,steel)
    cable=p.done(claw,rail)
    hook=empty(claw,'Claw_Lift',(0,0,-.36),0,rail)
    p=Form('Claw hub')
    p.cyl(0,0,0,.157,.21,honey,12,.104)
    for j in range(4):
        p.cyl(0,0,.127+j*.042,.055,.035,navy,16)
        p.cyl(0,0,.144+j*.042,.06,.012,steel,16)
    p.cyl(0,0,-.081,.16,.046,orange,12)
    p.done(claw,hook)
    for i in range(3):
        q=empty(claw,'Claw knuckle',(0,0,-.063),i*tau/3+pi/2,hook)
        p=Form('Finger_'+str(i+1),.007)
        p.prism(xz,[(0,0),(.173,-.123),(.188,-.264),(.071,-.41),(.148,-.245),(.124,-.153),(-.039,-.04)],-.034,.034,honey)
        p.rod((0,-.049,0),(0,.049,0),.058,chrome)
        finger=p.done(claw,q,(.089,0,0))
        keys(finger,'rotation_euler',[(i+78,(0,a,0)) for i,a in [(1,-.38),(68,-.38),(80,.28),(113,.28),(121,-.38)]])
    keys(cart,'location',[(i+78,(x,0,3.239)) for i,x in [(1,0),(44,-1.0575),(115,-1.0575),(146,0)]])
    keys(rail,'location',[(i+78,(0,y,-.079)) for i,y in [(1,0),(43,-.439),(115,-.439),(146,0)]])
    for i,h in [(1,.349),(44,.349),(68,1.1),(80,1.1),(101,.349),(146,.349)]:
        keys(cable,'scale',[(i+78,(1,1,h))])
        keys(hook,'location',[(i+78,(0,0,-h))])
    for j,row in enumerate([['Star','Moonbun','Bot','Bear'],['Alien','Cub','Panda','Mochi'],['Bear','Bot','Moonbun','Star']]):
        for i,kind in enumerate(row):
            prize=plush(kind,root,((i-1.5)*.705,-.46+j*.451,1.294),.935,rng.uniform(-.55,.55))
            if not (i or j):
                keys(prize,'location',[(f,(-1.0575,-.46,1.294+height)) for f,height in
                    [(158,0),(179,.751),(191,.751),(194,.69),(201,0),(203,.053),(205,0)]])
    lamp(root,'Prizes',(0,-.519,3.04),(0,0,1.43),'FF91CA',93,1.56,.35)
    lamp(root,'Stars',(0,-2.131,3.22),(0,-.132,1.6),'FFDDBC',146,1.57,1.88)
    lamp(root,'Apron',(0,-1.31,1.087),(0,-1.71,0),'FF1BA6',49,1.65,.21)

def trophies():
    root=empty(gallery,'Trophies',(1.37-W,-1.38,0),pi/2)
    p=Form('Trophy case',.021)
    p.face(0,.19,1.427,3.675,2.848,.291,plum,.19)
    for t in sides:
        p.box(t*1.834,0,1.44,.184,1.035,2.88,slate,.06)
        p.face(t*1.838,-.533,1.423,.072,2.34,.033,pink,.034)
    for j in range(4):
        z=.265+j*.854
        p.box(0,-.032,z,3.758,1.071,.127,purple,.08)
        p.face(0,-.582,z,3.44,.064,.043,uv,.026)
        if j==3:break
        for i in range(4):
            x=(i-1.5)*.864
            p.cyl(x,-.217,z+.11,.286,.094,steel,12)
            p.cyl(x,-.217,z+.164,.253,.021,ice,12)
            empty(sockets,'TrophySlot_%02d'%(j*4+i+1),(x,-.217,z+.176),0,root)
        lamp(root,'Shelf',(0,-.496,z+.712),(0,-.179,z+.125),'FDAAFF',32,3.1,.145)
    p.done(gallery,root)
    for i,kind in enumerate(['Panda','Bot','Moonbun','Star','Alien','Bear','Cub','Mochi']):
        o=plush(kind,root,((i%4-1.5)*.864,-.217,.441+(i//4)*.854),.854,0,gallery)
        o['previewOnly']=True


def round_blocker(name,x,y,radius,height,parent=None):
    # Keep the footprint after the visual props have been batched for export.
    marker=empty(sockets,name,(x,y,height/2),parent=parent)
    marker.scale=(radius,radius,height)

def cabinet(x,y,angle,m,sign):
    root=empty(decor,'Coin-op',(x,y,0),angle)
    p=Form('Arcade cabinet',.021)
    p.box(0,.1,1.396,1.51,1.02,2.794,plum,.107)
    for t in sides:
        p.prism(lambda u,v,d:(d,u,v),[(-.493,0),(.62,0),(.62,2.932),(-.49,2.932),(-.609,2.67),(-.368,2.389),(-.477,1.631),(-.824,1.374),(-.824,1.143),(-.508,.893)],t*.687,t*.83,m)
        p.face(t*.749,-.596,.475,.071,.73,.285,uv,.026)
    p.face(0,-.483,2.043,1.397,1.17,.264,navy,.129)
    p.face(0,-.625,2.043,1.21,.965,.069,screen,.134)
    p.face(0,-.509,2.719,1.49,.451,.498,m,.117)
    p.face(0,-.764,2.719,1.29,.298,.047,ink,.063)
    for i in range(-3,4):p.face(i*.15,-.811,2.719,.076,.184-.023*abs(i),.031,sign,.02)
    p.box(0,-.491,1.3,1.58,.85,.23,m,.102)
    p.cyl(-.345,-.735,1.508,.029,.225,chrome)
    p.egg(-.345,-.735,1.634,.079,.079,.079,cherry)
    for j,c in enumerate([pink,gold,ice]):p.cyl(.116+j*.161,-.72,1.426,.064,.043,c)
    p.face(0,-.449,.743,.53,.496,.13,slate,.056)
    for t in sides:p.face(t*.113,-.532,.814,.06,.142,.065,edge,.021)
    p.face(0,-.526,.606,.35,.077,.06,ink)
    for z,r,h,c in [(.063,.43,.115,slate),(.399,.094,.621,steel),(.715,.405,.11,navy),(.799,.444,.157,fabric)]:
        p.cyl(0,-1.592,z,r,h,c,24)
    round_blocker('StoolBlocker',0,-1.592,.444,.8775,root)
    p.done(decor,root)
    p=Form('Pixel party',0)
    pixels(p,0,-.676,2.083,.076,sign)
    for i in range(5):p.face((i-2)*.184,-.677,1.665,.113,.034,.033,gold)
    p.done(decor,root)

def planter(spot):
    # Vacant spots still consume their pattern so the rest of the decor stays unchanged.
    leaves=[(rng.uniform(.31,.85),rng.uniform(.552,1.32),rng.choice([limeleaf,jade,green])) for _ in range(19)]
    if spot is None:return
    x,y,size=spot
    p=Form('Kentia',.009)
    p.lathe(0,0,[(.297,.015),(.421,.637),(.462,.648),(.462,.75),(.414,.772)],cream,12)
    p.cyl(0,0,.775,.388,.013,plum)
    for i,(reach,h,m) in enumerate(leaves):
        a=i*2.4
        def leaf(u,v,d):
            r=reach*u**1.5
            return r*cos(a)-v*sin(a),r*sin(a)+v*cos(a),.73+h*(1.71*u-.842*u*u)+d
        for j in range(6):
            def wid(v):return .014+.164*sin(v*pi)
            u=j/6
            b=(j+1)/6
            p.prism(leaf,[(u,-wid(u)),(u,wid(u)),(b,wid(b)),(b,-wid(b))],0,.022,m)
    p.done(garden,None,(x,y,0)).scale=(size,)*3
    # Protect the whole canopy at walking level while leaving the air above the pot open.
    radius=max(sqrt(u*u+v*v) for u,v,_ in p.vertices)
    round_blocker('PlanterBlocker',x,y,radius*size,.782*size)

def lounge(t,y):
    root=empty(decor,'Lounge',((W-1.464)*t,y,0),-t*pi/2)
    p=Form('Chesterfield • plum',.036)
    p.box(0,0,.267,4.417,1.52,.514,plum,.208)
    p.soft(0,.494,1.149,4.49,1.456,.58,purple,.318)
    for j in range(3):
        x=(j-1)*1.227
        p.box(x,-.171,.674,1.209,1.214,.379,fabric,.14)
        p.soft(x,.192,1.332,1.228,1.182,.275,fabric,.137)
        for k in range(3):
            for i in range(3):
                p.egg(x+(k-1)*.349+.085*(i%2),.049,1.017+.307*i,.038,.03,.038,purple)
    for k in sides:
        p.soft(2.044*k,-.106,.788,.469,1.031,1.346,purple,.197)
        p.face(2.044*k,-.799,.843,.268,.454,.054,plum,.064)
        p.face(2.044*k,-.836,.973,.137,.064,.041,pink,.015)
        p.egg(1.448*k,-.174,1.211,.361,.162,.371,yellow)
    p.done(decor,root)
    p=Form('Saturn • lightbox',.014)
    p.face(0,1.274,3.126,3.324,2.069,.278,navy,.241)
    p.face(0,1.111,3.126,3.108,1.892,.094,ink,.178)
    p.rim(0,1.038,3.126,3.17,1.967,.062,.047,pink,.187)
    p.egg(0,1.049,3.123,.609,.088,.609,purple,32)
    neon(p,0,.928,3.12,[(x+.0,.363*x+.197*z) for x,z in circle(48,1.109)],gold,.034,True)
    for x,z in [(-1.217,.454),(.951,-.576),(.696,.594),(-.998,-.131)]:neon(p,x,.949,3.12+z,star(0,0,.121),ice,.015,True)
    p.done(decor,root)
    p=Form('Movie night',.01)
    y=-1.866
    for z,r,h,m in [(.073,.733,.129,navy),(.313,.642,.468,purple),(.562,.701,.065,pink),(.63,.752,.078,slate)]:p.cyl(0,y,z,r,h,m,32)
    for x in [-.342,.355]:
        p.cyl(x,y,.856,.11,.364,cherry,16,.144)
        p.cyl(x,y,1.055,.15,.043,cream)
        p.rod((x,y,1.056),(x+.07,y,1.26),.015,orchid)
        for u,v in circle(8):p.rod((x+.109*u,y+.109*v,.682),(x+.14*u,y+.14*v,1.03),.013,white)
    p.cyl(0,y-.22,.851,.151,.353,cream,12,.213)
    for u,v in circle(8):p.rod((.151*u,y-.22+.151*v,.679),(.207*u,y-.22+.207*v,1.027),.033,cherry)
    for j in range(48):
        a=rng.random()*tau
        r=rng.random()**.5*.194
        p.egg(r*cos(a),y-.22+r*sin(a),1.116-.4*r+rng.random()*.054,.048,.045,.045,rng.choice([sponge,white,yellow]))
    p.done(decor,root)
    lamp(root,'Lounge • pink',(0,-.202,3.73),(0,.793,1.44),'FF329B',142,2.74,1)
    lamp(root,'Sweets',(0,-2.14,3.57),(0,-1.626,.552),'FFBE91',174,1.51)

def dressing():
    catcher()
    trophies()
    lounge(1,1.5*BAY)
    lounge(-1,-1.5*BAY)
    lounge(1,-1.5*BAY)
    for x in [-6.655,-4.75]:cabinet(x,L-2.12,.135,purple if x<-6 else violet,ice if x<-6 else pink)
    for x in [-6.568,-4.627]:cabinet(x,2.115-L,pi,teal,ice)
    for spot in [on_plan(-8.42,8.88,1.36),on_plan(-3.08,8.24,.931),
                 None,on_plan(8.344,8.714,1.268),
                 (5.18,L-1.93,1.281),on_plan(8.334,2.814,1.051),
                 (7.43,L-2.11,1.183),on_plan(8.08,-2.762,1.25),on_plan(6.613,-9.047,1.326)]:
        planter(spot)
    for k in sides:
        lamp(None,'Party light',(3.65*k,6.192,4.25),(5.38*k,9.71,1.21),'BDC7FF',482,3.25,2)
        lamp(None,'Rim',(4.16*k,-2.98,3.65),(1.6*k,.14,1.21),'FFD2CD',486,3)
    p=Form('Tokens • dispenser',.011)
    for z,r,h,m in [(.072,.473,.144,ink),(.576,.395,.966,purple),(1.105,.471,.131,chrome),(1.214,.454,.15,pink),(2.28,.334,.105,honey),(2.348,.164,.038,steel)]:p.cyl(0,0,z,r,h,m,24)
    p.face(0,-.404,.811,.285,.331,.104,steel,.038)
    p.face(0,-.469,.811,.214,.062,.054,ink,.02)
    for i in range(100):
        a=rng.uniform(0,tau)
        r=rng.uniform(0,.499)
        p.egg(r*cos(a),r*sin(a),1.81+rng.uniform(-.305,.118),.081,.081,.081,rng.choice([cherry,ice,yellow,orchid,green,violet]))
    dispenser=(1.586-W,1.5*BAY-.03,0)
    p.done(decor,None,dispenser,.985)
    p=Form('Gumball dome',0)
    p.egg(0,0,1.76,.618,.618,.613,glass,32)
    p.done(decor,None,dispenser)

def guests():
    preview=group('13 • Turrets • preview only')
    # Load the assembled model without animation tracks for a static size reference.
    with bpy.data.libraries.load(str(ROOT/'art/models/Automatic_Turret_Mk1.blend')) as (src,lib):
        lib.objects=[n for n in src.objects if not n.startswith('Preview') and 'Camera' not in n]
    original=next(o for o in lib.objects if o.name.startswith('Turret_Root'))
    parts=[original]+list(original.children_recursive)
    for o in parts:
        o.animation_data_clear()
        preview.objects.link(o)
    for i in [1,2]:
        slot=bpy.data.objects['TurretSlot_0'+str(i)]
        if i==1:
            copy={o:o.copy() for o in parts}
            for o,v in copy.items():
                v.parent=copy.get(o.parent)
                preview.objects.link(v)
            top=copy[original]
        else:top=original
        top.parent=slot
        top.location=(0,0,0)
        top.rotation_euler.z=pi+.42*(i*2-3)
        top['previewOnly']=True

def overlay(cam):
    preview=empty(hud,'Cockpit HUD • mockup',(0,0,-.071),0,cam)
    size=.071*36/cam.data.lens/1000
    preview.scale=(size*.742,size*.8,size)
    preview.location.y=-size*53
    preview['previewOnly']=True
    red=paint('UI • HP','FF232C',5)
    energy=paint('UI • charge','FFCD05',4.8)
    bg=paint('UI • frame','201832',.5)
    p=Form('HUD • twin meters',0)
    p.box(0,-229,0,383,79,.3,bg,12)
    for j,m in enumerate([energy,red]):
        y=-211-36*j
        p.box(0,y,.31,372,31,.2,ink,7)
        for i in range(20):
            x=-145+i*16.72
            p.box(x,y,.58,15.2,21,.25,plum if not j else m,2)
            if j:continue
            segment=Form('Energy_%02d'%(i+1),0)
            segment.box(x,y,.89,15.2,21,.22,m,2)
            bar=segment.done(hud,preview)
            bar.visible_shadow=False
            bar.visible_glossy=False
            for prop in ['hide_viewport','hide_render']:
                keys(bar,prop,energy_visibility(i))
    p.prism(xy,[(-176,-201),(-165,-201),(-172,-210),(-164,-210),(-179,-224),(-175,-214),(-182,-214)],.46,.63,energy)
    p.prism(xy,[(-184,-245),(-184,-240),(-180,-236),(-176,-236),(-172,-240),(-168,-236),(-164,-236),(-160,-240),(-160,-245),(-172,-258)],.46,.63,red)
    obj=p.done(hud,preview)
    obj.visible_shadow=False
    obj.visible_glossy=False
    for prop in ['hide_viewport','hide_render']:
        keys(obj,prop,[(1,True),(14,False),(125,True)])

hall()
seat,moves=console()
dressing()
guests()
finish()
