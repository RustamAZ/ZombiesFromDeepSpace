"""Blender 5.3 -b --factory-startup --python-exit-code 1 -P tools/blender/build_cryo_storage.py -- preview"""
import sys
import random
from pathlib import Path
from math import sin, cos, pi, tau, radians, atan, sqrt
import bpy
from mathutils import Vector as V, Matrix

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(Path(__file__).resolve().parent))
from ammo_storage_mesh import Panels, clipped, xy, transverse as xz

if not bpy.app.background:
    raise RuntimeError('Use a clean background Blender process')
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.name='Cryo Storage • High'
sc.render.fps=24
sc.frame_end=240
rng=random.Random(301)
uniform=rng.uniform
sides=(-1,1)
out=ROOT/'art/models/Cryo_Storage_High.blend'
previews=ROOT/'docs/previews'
def group(name):
    col=bpy.data.collections.new(name)
    sc.collection.children.link(col)
    return col
shell=group('01 • Insulated hull')
ceiling=group('02 • Ceiling and evaporators')
ports=group('03 • Passages')
stock=group('04 • Cold chain')
cooler=group('05 • Cryogenerator')
soda=group('06 • Frost Cola')
mist=group('07 • Cold vapour')
sockets=group('08 • Attachment markers')
rig=group('09 • Lighting and cameras')
def linear(h):
    return tuple((v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4) for v in (int(h[i:i+2],16)/255 for i in (0,2,4)))
def paint(name,h,light=0,rough=.61,alpha=1):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    m.diffuse_color=(*linear(h),alpha)
    for k,v in [('Base Color',m.diffuse_color),('Roughness',rough),('Alpha',alpha),
                ('Emission Color',m.diffuse_color),('Emission Strength',light)]:
        b.inputs[k].default_value=v
    return m
cream=paint('Biscuit ceramic','F6D6BB')
panel=paint('Porcelain','E8DADE')
shadow=paint('Dusk','A28892')
blue=paint('Cold casing','337FAA')
teal=paint('Petrol','285C6C')
sky=paint('Polar blue','65BBDF')
metal=paint('Steel','717C98')
slate=paint('Slate','424F70')
navy=paint('Navy','283654')
dark=paint('Seal','111B30')
orange=paint('Tangerine','FA781B')
honey=paint('Honey','FFB332')
gold=paint('Light • apricot','FFAC24',5)
edge=paint('Light • amber','FF5205',2)
ice=paint('Light • glacial','22DEFF',4)
white=paint('Light • heart','AFFCFF',3)
glass=paint('Low iron • sky','64D8FF',.09,.12,.064)
snow=paint('Powder snow','DBF2FF',.16,.83)
frost=paint('Frozen edge','8FC4FF',.09,.38)
floor=[paint('Fired slate '+h,h,0,.32) for h in ('696E91','686D8B','646A88','706F92')]
for m in floor:
    b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Coat Weight'].default_value=.22
    b.inputs['Coat Roughness'].default_value=.31
def empty(col,name,loc,angle=0,parent=None):
    o=bpy.data.objects.new(name,None)
    col.objects.link(o)
    o.parent=parent
    o.empty_display_size=.22
    o.location=loc
    o.rotation_euler.z=angle
    return o
def keys(o,prop,seq):
    for frame,value in seq:
        setattr(o,prop,value)
        o.keyframe_insert(data_path=prop,frame=frame)
def circle(n,r=1,phase=0):
    return [(cos(phase+i*tau/n)*r,sin(phase+i*tau/n)*r) for i in range(n)]
class Form(Panels):
    def done(self,col,parent=None,loc=(0,0,0),angle=0):
        # Separate glass keeps the bottle display readable in Solid mode.
        if glass in self.slots and len(self.slots)>1:
            gi=self.slots.index(glass)
            glazing=Form(self.name+' • pane',0)
            glazing.slots=[glass]
            verts=self.vertices
            faces,colors=self.faces,self.colors
            self.faces,self.colors,self.vertices=[],[],[]
            maps=[{},{}]
            for f,c in zip(faces,colors):
                target=glazing if c==gi else self
                mapping=maps[c==gi]
                for i in f:
                    if i not in mapping:
                        mapping[i]=len(target.vertices)
                        target.vertices.append(verts[i])
                target.faces.append(tuple(mapping[i] for i in f))
                target.colors.append(0 if c==gi else c)
            glazing.done(col,parent,loc,angle)
        obj=self.finish(col)
        if self.slots==[glass]:obj.display_type='WIRE'
        obj.parent=parent
        obj.location=loc
        obj.rotation_euler.z=angle
        return obj
    def box(self,x,y,z,w,d,h,m,c=0):
        self.panel(xy,x-w/2,x+w/2,y-d/2,y+d/2,z-h/2,z+h/2,m,c)
    def face(self,x,y,z,w,h,d,m,c=0):
        self.panel(xz,x-w/2,x+w/2,z-h/2,z+h/2,y-d/2,y+d/2,m,c)
    def ring(self,x,y,z,w,h,d,t,m,c,plane=xz):
        a,b,dp=(x,z,y) if plane==xz else (x,y,z)
        top=clipped(a-w/2,a+w/2,b-h/2,b+h/2,c)
        inner=clipped(a-w/2+t,a+w/2-t,b-h/2+t,b+h/2-t,c*.76)
        for i in range(len(top)):
            self.prism(plane,[top[i-1],top[i],inner[i],inner[i-1]],dp-d/2,dp+d/2,m)
    def rod(self,a,b,r,m,n=12,end=None):
        a,b=V(a),V(b)
        axis=(b-a).normalized()
        u=axis.orthogonal().normalized()
        v=axis.cross(u)
        self.prism(lambda x,y,t:tuple((b if t else a)+(end if t and end!=None else r)*(u*x+v*y)),circle(n),0,1,m)
    def cyl(self,x,y,z,r,h,m,n=20,end=None):
        self.rod((x,y,z-h/2),(x,y,z+h/2),r,m,n,end)
    def tube(self,x,y,z,r,h,t,m,n=24):
        outer=circle(n,r)
        inner=circle(n,r-t)
        for k in range(n):
            self.prism(xy,[(x+i,y+j) for i,j in [outer[k-1],outer[k],inner[k],inner[k-1]]],z-h/2,z+h/2,m)
    def egg(self,x,y,z,w,d,h,m,n=12,levels=7):
        a=len(self.vertices)
        if m not in self.slots:self.slots.append(m)
        for i in range(levels):
            t=(i/(levels-1)-.5)*pi*.94
            self.vertices.extend([(x+w*u*cos(t),y+d*v*cos(t),z+h*sin(t)) for u,v in circle(n)])
            if i:
                for j in range(n):
                    k=a+i*n+j
                    l=a+i*n+(j+1)%n
                    self.faces.append((k-n,l-n,l,k))
        self.faces += [tuple(range(a+n-1,a-1,-1)),tuple(range(a+n*(levels-1),a+n*levels))]
        self.colors.extend([self.slots.index(m)]*((levels-1)*n+2))
    def flake(self,x,y,z,r,m):
        for c,s in circle(6,1,pi/2):
            def tip(t,k=0):
                return x+r*(t*c-k*s),y,z+r*(s*t+c*k)
            self.rod(tip(0),tip(1),r*.072,m,8)
            for k in sides:self.rod(tip(.51),tip(.78,k*.265),r*.057,m,8)
    def lamp(self,x,y,z,w,h,cold=False):
        for i,(shrink,m) in enumerate([(0,navy),(.09,blue if cold else orange),(.16,ice if cold else edge),(.215,white if cold else gold)]):
            self.face(x,y-i*.044,z,w-shrink,h-shrink,.058,m,.115)
    def cap(self,x,y,z,w,d):
        self.box(x,y,z+.04,w,d,.104,snow,.10)
        for i in range(int(w*4)+1):
            u=x-w*.46+i*.92*w/int(w*4)
            self.egg(u,y-d*.47,z+.055,.16,uniform(.10,.19),uniform(.07,.147),snow,9,5)
            if rng.random()<.42:
                h=uniform(.12,.42)
                self.cyl(u,y-d*.5,z-h*.5,.014,h,frost,7,.077)
    def bolts(self,x,y,z,w,h,r=.036):
        for s in sides:
            for t in sides:self.rod((x+w*s/2,y,z+h*t/2),(x+w*s/2,y-.025,z+h*t/2),r,slate,8)
def lamp_area(parent,name,loc,to,color,power,size,depth=None):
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
# +Y faces the reactor. Both side walls follow the same linear taper.
def span(y):return 7.75+.225*y
slots=[(s*x,y) for x,y in [(3.96,-4.95),(6.37,5.6)] for s in sides]
def deck():
    base=Form('Subfloor',.006)
    base.prism(xy,[(-5.5,-10),(5.5,-10),(10,10),(-10,10)],-.34,-.065,navy)
    base.done(shell)
    p=Form('Cold rolled floor • seam grid',.009)
    for i in range(12):
        a=-10+i*20/12+.009
        b=a+20/12-.018
        for j in range(-6,6):
            l,r=j*1.72+.009,(j+1)*1.72-.009
            poly=[(l,a),(r,a),(r,b),(l,b)]
            for s in sides:
                old,poly=poly,[]
                for k,pt in enumerate(old):
                    v,u=V(old[k-1]),V(pt)
                    A,B=span(v.y)-s*v.x,span(u.y)-s*u.x
                    if (A<0)!=(B<0):poly.append(tuple(v.lerp(u,A/(A-B))))
                    if B>=0:poly.append(pt)
            if len(poly)>2:
                p.prism(xy,poly,-.07,0,rng.choice(floor))
                for x in [l+.092,r-.092]:
                    for y in [a+.091,b-.091]:
                        if abs(x)<span(y)-.15:p.cyl(x,y,.002,.033,.004,slate,8)
    p.done(shell)
    p=Form('Drainage • hazard arcs',.003)
    for s in sides:
        p.ring(0,4.64*s,.008,2.21,1.92,.008,.057,sky,.32,xy)
        for x,y in circle(6,1,pi/2):
            def mark(a,b):
                return (.62*(x*a-y*b),4.64*s+.62*(y*a+x*b),.007)
            def stroke(start,end,width):
                a,b=V(start).xy,V(end).xy
                n=(b-a).normalized().orthogonal()*width
                p.prism(xy,[a-n,b-n,b+n,a+n],.002,.008,frost)
            stroke(mark(0,0),mark(1,0),.038)
            for t in sides:stroke(mark(.494,0),mark(.78,.28*t),.031)
        for k in sides:
            for j in range(5):
                p.box(k*2.13+(j-2)*.162,3.22*s,.009,.088,.232,.01,honey,.014)
    for s in sides:
        for i in range(6):
            y=(i-2.5)*2.65
            p.box(s*2.67,y,.005,.38,2.38,.009,metal,.065)
            for j in range(17):p.box(s*2.67,y+(j-8)*.131,.012,.294,.070,.009,navy,.03)
        for i in range(2):
            y=s*(7.77+.39*i)
            p.prism(xy,[(-.61,y-s*.13),(0,y+s*.12),(.61,y-s*.13),(.61,y), (0,y+s*.27),(-.61,y)],.002,.007,honey)
    for i in range(32):
        ang=tau*i/32
        p.prism(xy,[(r*cos(ang+t),r*sin(ang+t)) for r,t in [(2.13,0),(2.28,.018),(2.28,.17),(2.13,.152)]],.003,.009,honey if i%4==0 else sky)
    p.done(shell)
    for i,(x,y) in enumerate(slots,1):
        m=empty(sockets,f'TurretSlot_{i:02}',(x,y,0))
        m['slotOnly']=True
        p=Form('Socket • %02d'%i,.008)
        p.box(0,0,.009,2.03,2.03,.018,navy,.34)
        p.ring(0,0,.023,1.99,1.99,.012,.072,honey,.34,xy)
        for u,v in circle(8,.74,pi/8):
            p.prism(xy,[(u+x1*u-y1*v,v+x1*v+y1*u) for x1,y1 in clipped(-.05,.05,-.25,.25,.03)],.023,.033,orange if abs(u)>abs(v) else metal)
        for a,b in [(.48,.07),(.07,.48)]:p.box(0,0,.025,a,b,.012,cream)
        for s in sides:p.box(0,s*.899,.026,.44,.038,.012,ice)
        p.done(shell,m)

def structure():
    bay=20*sqrt(1+.225**2)/6
    for s in sides:
        wall=empty(shell,'Insulated side',(s*7.75,0,0),-s*(pi/2+atan(.225)))
        for j in range(6):
            u=(j-2.5)*bay
            p=Form('Bay %d • composite liner'%j,.021)
            p.box(0,.19,3,bay+.02,.38,6,navy)
            p.face(0,-.061,2.52,bay-.11,3.55,.14,metal,.18)
            for k in sides:
                p.face(k*.751,-.17,2.55,1.468,3.22,.095,panel,.15)
                p.face(k*.75,-.229,2.62,1.46,.096,.027,orange,.018)
                p.face(k*.75,-.218,1.3,1.11,.04,.019,shadow,.017)
            p.face(0,-.20,.541,bay-.08,1.02,.36,teal,.12)
            p.face(0,-.359,.16,bay-.05,.32,.187,slate,.055)
            cold_upper = j not in (1,4)
            p.lamp(0,-.4,.554,1.44,.37,True)
            p.face(0,-.195,4.36,bay-.04,.51,.42,slate,.08)
            p.lamp(0,-.45,4.34,1.68,.434,cold_upper)
            p.face(0,-.22,4.66,bay-.035,.13,.55,teal,.032)
            p.cap(0,-.35,4.69,bay-.2,.49)
            for k in sides:p.bolts(k*.751,-.223,2.565,1.23,2.93)
            if j in (1,4):
                p.face(0,-.246,3.326,1.719,.657,.092,slate,.11)
                p.face(0,-.302,3.326,1.565,.525,.046,dark,.084)
                for k in range(-4,5):p.face(k*.152,-.339,3.326,.092,.424,.07,metal,.026)
            p.done(shell,wall,(u,0,0))
            lamp_area(wall,'Upper wash',(u,-.68,4.23),(u,-.09,2.1),
                      '69BDFF' if cold_upper else 'FFAB67',75 if cold_upper else 43,1.52,.23)
            lamp_area(wall,'Sill',(u,-.63,.47),(u,-1.7,.04),'57CAFF',18,1.18,.24)
            p=Form('Frost • lower corners',0)
            for x0 in [-1.34,.83]:
                for j in range(5):
                    h=.153+.08*j+.107*sin(4*j+u)
                    p.cyl(x0+.116*j,-.625,4.694-h*.5,.009,h,frost,7,.073)
                    p.egg(x0+.116*j,-.63,4.706,.097,.097,.112,snow,9,5)
            for i in range(14):
                p.egg(uniform(-1.59,1.59),uniform(-.65,-.35),.018,uniform(.17,.49),uniform(.14,.43),uniform(.06,.185),snow,9,5)
            p.done(shell,wall,(u,0,0))
        for j in range(7):
            p=Form('Side column',.026)
            p.face(0,-.228,2.37,.32,4.74,.349,teal,.06)
            p.face(0,-.4,2.3,.22,3.4,.12,slate,.05)
            for z in [.53,3.88]:p.face(0,-.363,z,.378,.42,.285,cream,.048)
            p.done(shell,wall,((j-3)*bay,0,0))
    for j in range(6):
        a,b=-10+j*10/3,-10+(j+1)*10/3
        y=(a+b)*.5
        p=Form('Overhead cassette %02d'%j,.017)
        p.prism(xy,[(-span(a),a),(span(a),a),(span(b),b),(-span(b),b)],6,6.31,slate)
        for k in range(-1,2):
            p.box(k*2.7,y,5.93,2.62,3.29,.17,metal,.14)
            if k==0:
                for z,w,d,c in [(5.79,2.21,1.5,navy),(5.682,1.96,1.28,teal),(5.592,1.78,1.09,ice),(5.55,1.67,.96,white)]:
                    p.box(0,y,z,w,d,.112,c,.13)
            else:
                for t in sides:
                    p.box(k*2.7,y+.66*t,5.79,1.94,.97,.15,slate,.135)
                    p.box(k*2.7,y+.66*t,5.7,1.73,.8,.052,dark,.076)
                    for i in range(-4,5):p.box(k*2.7+i*.175,y+.66*t,5.65,.092,.715,.096,ice if abs(i)<2 else teal)
        for s in sides:
            for z,c,w in [(4.34,teal,.0),(4.57,slate,.21)]:
                p.prism(lambda u,v,k:(s*(span(k)-u),k,v),[(.06,z),(.11,z+.48),(1.6,6.04),(2.07,6.04)],a,b,c)
            p.box(s*1.35,y,5.76,.302,3.33,.44,cream,.035)
            p.box(s*4.08,y,5.78,.34,3.33,.42,teal,.04)
        p.done(ceiling)
        lamp_area(None,'Skylight',(0,y,5.32),(0,y,0),'98DAFF',234,2.7,1.76)
        for s in sides:
            lamp_area(None,'Vault fill',(s*3.47,y,5.12),(s*4.56,y,1),'B2D7FF',181,2.34,2.15)
    for j in range(7):
        y=(j-3)*10/3
        w=span(y)
        p=Form('Roof • transverse truss',.03)
        p.face(0,y,5.8,2*w-3.3,.42,.31,teal,.104)
        for s in sides:
            p.prism(xz,[(s*(w-u),z) for u,z in [(.1,4.01),(.12,4.91),(1.33,6.05),(2.1,6.05),(2.1,5.61),(.53,4.01)]],y-.167,y+.167,teal)
            p.face(s*(w-1.97),y,5.8,.46,.54,.42,cream,.06)
        p.done(ceiling)
def bulkheads():
    for s in sides:
        w=span(10*s)
        m=empty(sockets,'Port_'+('Reactor' if s>0 else 'Boarding'),(0,s*10,0),0 if s==1 else pi)
        m['opening_m']=[4.2,3.0]
        p=Form('End wall • expansion joints',.018)
        p.face(0,.31,4.5,2*w,3,.62,teal)
        p.face(0,-.17,4.91,2*w-.1,2.17,.35,slate,.14)
        for k in sides:
            # Leave clear pockets behind the wall for a full 2.2 m stroke.
            p.face(k*(w+2.10)/2,-.503,1.5,w-2.10,3,.052,teal)
            p.face(k*(w+2.1)/2,.72,1.5,w-2.1,3,.21,slate)
            for j in range(4 if s==1 else 2):
                size=(w-2.18)/(4 if s==1 else 2)
                x=k*(2.18+size*(j+.5))
                p.face(x,-.57,2.08,size-.051,3.74,.116,metal,.094)
                p.face(x,-.645,2.65,size-.083,2.39,.088,slate,.072)
                p.face(x,-.694,.641,size-.097,.89,.16,teal,.064)
                p.face(x,-.476,4.93,size-.071,1.75,.28,navy,.087)
            p.face(k*2.48,-.61,1.61,.74,3.22,.246,navy,.117)
            lamp_x, lamp_z = k*2.46, 1.64
            p.face(lamp_x,-.68,1.68,.676,3.34,.413,cream,.112)
            p.face(lamp_x,-.91,lamp_z,.49,1.51,.151,orange,.077)
            p.lamp(lamp_x,-1.01,lamp_z,.367,1.21)
            p.face(k*2.47,-.79,.366,.77,.73,.47,slate,.093)
            p.face(k*2.47,-.81,3.25,.78,.712,.37,cream,.12)
            p.lamp(k*(w+2.74)*.5,-.74,4.61,min(2.42,w-2.93),.46,True)
            lamp_area(m,'Gate light',(lamp_x,-1.18,lamp_z),(k*1.5,-1.55,1.28),'FF912A',38,.32,1.08)
        p.face(0,-.456,3.437,5.57,.861,.885,cream,.26)
        p.face(0,-.94,3.43,3.63,.86,.216,teal,.19)
        p.lamp(0,-1.082,3.42,2.23,.49)
        p.face(0,-.426,4.925,5.07,1.505,.476,teal,.17)
        p.face(0,-.7,4.901,3.04,1.35,.17,navy,.18)
        p.flake(0,-.82,4.898,.5,ice)
        for k in sides:
            for i in range(3):p.face(k*(.764+i*.216),-.804,4.9,.112,.698-i*.153,.056,ice,.03)
        p.cap(0,-.826,3.842,5.42,.605)
        p.done(shell,m)
        lamp_area(m,'Lintel',(0,-1.36,3.29),(0,-.21,1.3),'FF9136',139,1.92,.38)
        lamp_area(m,'Wall fill',(0,-4,4.1),(0,0,2.5),'B5D9FF',410,6.4,2.54)
        for k in sides:
            leaf=Form('Observation' if s==1 else 'Standard',.014)
            for sign in sides:
                def face(u,z,w,h,m,cut=.05,d=.06,t=.388):
                    leaf.face(k*(u-1.125),sign*t,z,w,h,d,m,cut)
                if s==1:
                    if sign<0:
                        for z in [.625,2.375]:leaf.face(0,0,z,2.246,1.25,.75,orange,.03)
                        for u,w0 in [(.125,.25),(2,.5)]:leaf.face(k*(u-1.125),0,1.50,w0,.5,.75,orange)
                    leaf.ring(k*(-.125),sign*.401,1.5,1.84,.846,.09,.171,slate,.145)
                    leaf.ring(k*(-.125),sign*.458,1.5,1.623,.629,.03,.065,sky,.087)
                elif sign<0:leaf.face(0,0,1.5,2.246,3,.75,orange,.055)
                for z in [.686,2.39]:
                    face(1.05,z,1.918,.607,shadow,.131)
                    face(1.05,z,1.831,.514,orange,.109,t=.422)
                    for i in range(3):face(1.57,z+(i-1)*.12,.409,.063,navy,.03,.02,.46)
                if s<0:
                    face(.985,1.5,1.746,.86,honey,.15)
                    face(.985,1.5,1.63,.77,orange,.118,t=.413)
                    for i in range(3):face(1.52,1.5+(i-1)*.16,.52,.085,dark,.04,.026,.454)
                face(1.11,.146,2.22,.284,navy,.01)
                for j in range(4):
                    x=-1.108+j*.525
                    leaf.prism(xz,[(x,.031),(x+.254,.031),(x+.432,.267),(x+.178,.267)],sign*.423,sign*.439,honey)
            o=leaf.done(ports,m,(1.125*k,0,0))
            o['previewOnly']=True
            o['voxel_grid']=[9,3,12]
            if s==1:
                o['glass_columns_from_seam']=[1,6]
                o['glass_rows_from_floor']=[5,6]
                pane=Form('Inspection • blue glass',.005)
                pane.face(k*(-.125),0,1.5,1.51,.507,.035,glass)
                pane.done(ports,o)['previewOnly']=True
            keys(o,'location',[(f,(k*(1.125+u),0,0)) for f,u in [(1,0),(199,0),(210,2.2),(227,2.2),(238,0)]])

def generator():
    root=empty(cooler,'CryoGenerator',(0,0,0))
    root['freeze_s']=2.
    root['thaw_s']=1.
    root['light_chill_s']=1.
    root['active_during_attack_only']=True
    root['saboteur_resistance']=False
    p=Form('Compressor • base',.024)
    for z,r,h,m in [(.094,1.81,.18,navy),(.208,1.85,.126,metal),(.44,1.68,.388,teal),(.651,1.55,.144,cream),(.774,1.15,.146,slate),(.877,1.053,.091,blue)]:
        p.cyl(0,0,z,r,h,m,32)
    for x,y in circle(12,1.735,pi/12):
        p.cyl(x,y,.275,.047,.048,navy,8)
    p.tube(0,0,1.465,.919,1.158,.032,glass,48)
    p.cyl(0,0,2.073,1.074,.167,teal,32)
    p.cyl(0,0,2.306,1.22,.335,cream,32)
    p.cyl(0,0,2.495,1.083,.12,metal,32)
    p.cyl(0,0,2.629,.764,.247,slate,24,.66)
    p.cyl(0,0,2.785,.58,.122,orange,24)
    p.cyl(0,0,2.866,.493,.05,navy,24)
    for x,y in circle(10,.357):p.cyl(x,y,2.899,.058,.021,dark,8)
    for x,y in circle(4,1.08,pi/4):
        p.cyl(x,y,1.40,.156,1.64,navy,10)
        p.cyl(x,y,1.42,.176,.873,sky,10)
        for z in [.94,1.932]:p.cyl(x,y,z,.222,.218,metal,10)
    p.done(cooler,root)
    for s in sides:
        p=Form('Cold return',.012)
        pts=[(s*1.031,0,1.91)]+[(s*(1.46+.33*sin(t)),0,1.58+.33*cos(t)) for t in [i*pi/12 for i in range(7)]]+[(s*1.79,0,.33)]
        for a,b in zip(pts,pts[1:]):p.rod(a,b,.172,sky,16)
        for pt in pts[1:-1]:p.egg(*pt,.173,.173,.173,sky,16,10)
        for z,r,h,m in [(.23,.318,.43,slate),(.465,.258,.1,metal),(1.39,.202,.16,teal)]:p.cyl(s*1.79,0,z,r,h,m,16)
        p.rod((1.06*s,0,1.91),(1.34*s,0,1.91),.246,slate,16)
        p.done(cooler,root)
    for i in range(4):
        p=Form('Snow cap',0)
        for j in range(9):
            a=i*pi/2+j*.105+.12
            p.egg(1.05*cos(a),1.05*sin(a),2.511,.176,.163,uniform(.06,.148),snow,10,6)
            p.egg(1.318*cos(a),1.318*sin(a),.73,.178,.192,uniform(.061,.144),snow,10,6)
            p.egg(1.735*cos(a),1.735*sin(a),.048,.30,.306,uniform(.096,.174),snow,10,6)
        p.done(cooler,root)
    glowing=paint('Cryo • active plasma','16D8FF',3.3)
    core=paint('Cryo • coolant','0098DC',1.2,.26,.76)
    signal=Form('LED • coils and status',.006)
    signal.cyl(0,0,1.471,.709,1.15,core,40)
    for z in [.963,1.986]:signal.tube(0,0,z,.873,.09,.062,glowing,40)
    for i in range(32):
        u,v=rng.choice(circle(32,.787))
        signal.egg(u,v,uniform(1.02,1.93),.024,.024,.026,glowing,7,5)
    for s in sides:
        signal.flake(0,s*.939,1.475,.411,glowing)
        signal.face(0,s*1.195,2.324,.908,.236,.153,teal,.072)
        signal.face(0,s*1.281,2.324,.757,.114,.039,glowing,.042)
        signal.cyl(s*1.79,0,1.08,.181,.433,glowing)
    signal.done(cooler,root)
    for m,active in [(glowing,3.8),(core,1.25)]:
        sh=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        keys(sh.inputs['Emission Strength'],'default_value',[(f,active*t) for f,t in [(1,.09),(48,.09),(54,1),(82,.81),(109,1),(130,.85),(145,0),(180,0),(192,.09)]])
    for s in sides:
        obj=lamp_area(root,'Cold spill',(0,s*1.26,1.54),(0,s*2.7,.08),'38ECFF',122,1.72,.88)
        keys(obj.data,'energy',[(1,12),(48,12),(54,150),(138,150),(145,0),(180,0),(192,12)])
        housing=Form('Controller shell',.023)
        housing.face(0,0,.48,1.337,.829,.426,cream,.151)
        housing.face(0,-.214,.475,1.156,.626,.144,slate,.084)
        housing.face(0,-.298,.475,1.019,.511,.048,dark,.061)
        housing.bolts(0,-.225,.49,1.126,.645)
        housing.done(cooler,root,(0,s*1.64,0),0 if s<0 else pi)
        p=Form('Cryo • diagnostics',.006)
        p.flake(-.281,-.333,.48,.156,glowing)
        for j in range(5):p.face(-.049+.108*j,-.33,.48,.07,.309,.031,glowing,.017)
        o=p.done(cooler,root,(0,s*1.64,0),0 if s<0 else pi)
        keys(o,'scale',[(f,(val,)*3) for f,val in [(1,1),(142,1),(144,0),(183,0),(189,1)]])
    for i,(u,v) in enumerate(circle(4,1.16,pi/4)):
        p=Form('Release • thermal lock',.016)
        p.face(0,0,0,.47,.58,.288,orange,.087)
        p.face(0,-.151,0,.32,.359,.048,navy,.049)
        for j in [-1,0,1]:p.face(0,-.185,.083*j,.19,.037,.025,glowing,.01)
        a=pi*.75+pi*i/2
        o=p.done(cooler,root,(u,v,2.28),a)
        o['breakaway']=True
        keys(o,'location',[(1,(u,v,2.28)),(143+i,(u,v,2.28)),(150+i,(u*1.86,v*1.86,1.986)),(162+i,(u*2,v*2,.294)),(179,(u*2,v*2,.294)),(192,(u,v,2.28))])
        keys(o,'rotation_euler',[(143+i,(0,0,a)),(162+i,(pi,0,a+.62)),(179,(pi,0,a+.62)),(192,(0,0,a))])
    from cryo_motion import install
    install(sc)


steak=paint('Cherry','CC3B46')
tomato=paint('Tomato','EF3C22')
fish=paint('Mackerel','5797C9')
leaf=paint('Pea','69AC37')
lime=paint('Lettuce','A2D844')
boxwood=paint('Beech','BC7654')
wheat=paint('Bread','F4BD75')
def food(p,x,y,z,kind):
    if kind=='steak':
        p.egg(x,y,z,.306,.242,.202,cream)
        p.egg(x,y-.05,z,.278,.219,.176,steak)
        p.egg(x+.057,y-.258,z,.062,.025,.052,panel)
        for t in sides:p.rod((x,y-.224,z+.039*t),(x-.092,y-.193,z+.153*t),.021,wheat)
    elif kind=='fish':
        p.egg(x,y,z,.288,.169,.153,fish)
        p.egg(x,y-.102,z-.048,.249,.074,.092,panel)
        p.prism(xz,[(x+.195,z),(x+.369,z+.144),(x+.362,z-.142)],y-.054,y+.056,fish)
        p.egg(x-.174,y-.148,z+.03,.037,.021,.037,dark)
        for j in range(3):p.rod((x+j*.067,y-.12,z+.08),(x+j*.067-.04,y-.14,z+.017),.012,blue)
    else:
        p.egg(x,y,z,.177,.169,.172,leaf)
        for u,v in circle(5,.123):
            p.egg(x+u,y+v,z+.048,.094,.093,.173,lime,9,6)
def freezer(parent,x,y,kind):
    p=Form('Showcase • '+kind,.015)
    p.face(0,.271,1.58,1.92,3.16,.45,slate,.18)
    p.face(0,.026,1.66,1.716,2.573,.099,blue,.11)
    p.ring(0,-.331,1.62,1.88,2.997,.762,.168,cream,.184)
    p.ring(0,-.73,1.58,1.698,2.62,.128,.116,teal,.136)
    p.face(0,-.779,1.58,1.46,2.36,.018,glass,.066)
    for k in sides:
        p.face(.657*k,-.6,1.58,.04,2.344,.061,ice,.02)
        p.face(.769*k,-.861,1.59,.094,.569,.14,metal,.03)
    for k in sides:
        for i in range(5):p.box(k*.953,-.325,.521+i*.116,.05,.472,.062,slate,.015)
        p.box(k*.954,-.341,2.38,.046,.452,.48,blue,.041)
        p.box(k*.985,-.343,2.38,.019,.286,.047,ice)
        p.box(k*.985,-.343,2.38,.019,.047,.286,ice)
    for j in range(4):
        z=.416+j*.567
        p.box(0,-.36,z,1.49,.67,.074,sky,.03)
        p.face(0,-.701,z,.982,.026,.034,white,.013)
        for k in sides:food(p,k*.343,-.37,z+.238,kind)
    p.face(0,-.391,3.038,1.826,.442,.694,blue,.087)
    p.face(0,-.79,3.038,.814,.426,.108,navy,.065)
    p.flake(0,-.875,3.038,.161,white)
    p.face(0,-.51,.188,1.857,.337,.56,slate,.052)
    for j in [-1,0,1]:p.face(0,-.81,.184+j*.066,1.04,.032,.032,dark,.01)
    p.cap(0,-.26,3.276,1.81,1.04)
    o=p.done(stock,parent,(x,y,0))
    lamp_area(o,'Chiller light',(0,-.716,2.74),(0,-.288,.53),'89EEFF',34,1.17,.102)
def hanging(parent,x,y,kind):
    p=Form('Hook rail • '+kind,.011)
    p.rod((-1.00,0,2.91),(1.00,0,2.91),.067,metal,12)
    for k in sides:
        p.rod((k*.91,0,2.91),(k*.91,.38,2.91),.083,slate)
        p.face(k*.91,.389,2.91,.261,.364,.103,navy,.051)
    for j in [-1,0,1]:
        a=j*.631
        p.cyl(a,0,2.751,.029,.387,slate)
        p.egg(a,0,2.92,.1,.085,.098,slate)
        if kind=='steak':
            p.egg(a,0,2.18,.266,.216,.423,steak)
            p.cyl(a,0,2.445,.164,.25,steak,12,.091)
            p.cyl(a,0,2.565,.099,.048,wheat)
            p.egg(a,-.087,2.046,.243,.168,.251,cream)
            p.egg(a,-.125,2.046,.206,.154,.218,steak)
            p.egg(a,-.27,2.046,.049,.015,.039,panel)
        else:
            p.egg(a,0,2.17,.206,.161,.46,fish)
            p.egg(a+.063,-.074,2.133,.128,.111,.392,panel)
            p.prism(xz,[(a,1.94),(a-.175,1.491),(a,1.556),(a+.175,1.491)],-.052,.043,fish)
            p.egg(a-.045,-.13,2.409,.049,.032,.05,navy)
            for i in range(3):p.rod((a-.16,-.079,2.03+i*.094),(a-.023,-.157,1.969+i*.094),.019,teal)
    p.done(stock,parent,(x,y,0))
def provisions(parent,x,y,z,kind):
    p=Form('Supply • '+kind,.017)
    if kind=='pizza':
        for j in range(4):
            u=.096*sin(j*4)
            h=.104+j*.202
            p.face(u,0,h,1.008,.189,.863,wheat,.036)
            p.box(u,0,h+.062,1.055,.905,.075,cream,.063)
            p.face(u,-.447,h-.027,.228,.057,.032,orange,.018)
            for k in sides:p.face(u+k*.352,-.437,h-.025,.056,.031,.019,boxwood,.011)
        p.prism(xy,[(-.33,.25),(.31,.25),(0,-.29)],.812,.818,orange)
        p.rod((-.34,.25,.823),(.32,.25,.823),.038,boxwood,8)
        for u,v in [(-.134,.14),(.084,.13),(-.012,-.048)]:p.cyl(u,v,.827,.061,.016,tomato)
    elif kind=='sealed':
        p.box(0,0,.443,1.12,.934,.886,boxwood,.04)
        for i in range(4):p.face(0,-.475,.147+.19*i,1.02,.173,.066,wheat,.012)
        for k in sides:
            for t in sides:p.box(k*.47,t*.428,.448,.172,.158,.9,slate,.04)
            p.box(0,0,.446+k*.361,1.154,1,.115,metal,.03)
        p.face(0,-.523,.425,.541,.499,.064,teal,.06)
        p.flake(0,-.571,.431,.184,frost)
    else:
        p.box(0,0,.403,1.77,.981,.78,teal,.072)
        p.box(0,0,.784,1.859,1.037,.156,metal,.077)
        for k in sides:
            p.face(k*.727,-.49,.395,.14,.776,.125,sky,.027)
            p.face(k*.727,-.568,.682,.179,.172,.08,honey,.028)
        p.face(0,-.529,.412,.556,.265,.093,navy,.041)
        p.face(0,-.594,.412,.36,.078,.051,metal,.021)
        p.cap(0,0,.836,1.72,.964)
        for i in range(2):
            for j in range(3):
                food(p,(j-1)*.551+.088*i,.206-.43*i,1.074+.128*(1-i),kind)
    return p.done(stock,parent,(x,y,z))
def dress():
    core=sc.objects['Port_Reactor']
    dock=sc.objects['Port_Boarding']
    for s,kind in [(-1,'steak'),(1,'fish')]:
        freezer(core,s*4.29,-1.276,kind)
        hanging(core,s*6.71,-1.26,kind)
        provisions(core,s*6.71,-1.528,0,kind)
        for i in range(2):provisions(core,s*8.26,-1.49,i*.894,'sealed')
        wall=[o for o in shell.objects if o.name.startswith('Insulated side')][int(s>0)]
        freezer(wall,-s*1.704,-.981,'fish' if s<0 else 'steak')
        provisions(wall,s*1.71,-1.136,0,'lettuce')
        provisions(wall,s*4.174,-1.10,0,'sealed')
        provisions(wall,s*4.174,-1.10,.897,'pizza')
        lamp_area(core,'Food fill',(s*5.54,-3.36,3.92),(s*5.67,-1.21,1.38),'FFF2CB',158,3,.84)
    provisions(dock,-4.01,-1.5,0,'sealed')
    provisions(dock,-4.01,-1.5,.9,'pizza')
    provisions(dock,-4.54,-2.682,0,'fish')
    lamp_area(dock,'Crate fill',(-3.85,-3.3,3.77),(-4,-1.7,.631),'FFCFA4',148,2.31,1.34)


def frost_cola():
    root=empty(soda,'FrostCola',(-3.991,-8.33,0),pi-.282)
    empty(sockets,'SodaStation',root.location,root.rotation_euler.z)
    syrup=paint('Glacier syrup','0060C9',.18,.175)
    label=paint('Pool blue','049CD4',.18,.27)
    lilac=paint('Cobalt enamel','0A4F99',.14,.42)
    body=Form('Cola • enamel',.016)
    body.face(0,.177,1.462,2.067,2.72,.988,blue,.176)
    body.box(0,.058,.188,2.121,1.316,.371,navy,.093)
    body.face(0,-.624,.202,1.393,.336,.135,slate,.056)
    body.lamp(-.295,-.686,.201,.907,.291,True)
    for k in sides:
        body.face(k*.804,-.607,.173,.483,.341,.349,metal,.051)
        body.bolts(k*.804,-.788,.169,.301,.188,.024)
        body.face(k*.948,-.472,1.622,.18,2.431,.563,cream,.077)
        body.face(k*.951,-.717,2.187,.158,1.293,.166,panel,.034)
        body.panel(lambda u,v,t:(k*t,u,v),-.319,.564,.41,2.658,1.017,1.081,lilac,.178)
        for t in [.68,1.05]:
            body.prism(lambda u,v,d:(k*d,u,v),[(-.318,t),(.538,t+.533),(.538,t+.73),(-.318,t+.195)],1.081,1.094,honey)
        for j in range(3):body.box(k*1.092,.107,.554+j*.064,.032,.464,.03,dark)
        body.cap(k*.937,.099,2.775,.376,1.107)
        body.cap(k*.942,-.534,.336,.466,.411)
    body.face(.654,-.55,1.427,.577,2.235,.399,cream,.144)
    body.face(.642,-.749,1.814,.473,1.47,.081,slate,.076)
    body.face(.642,-.816,1.814,.413,1.377,.08,navy,.052)
    body.face(.642,-.855,2.151,.383,.63,.094,dark,.061)
    body.face(.642,-.907,2.151,.309,.557,.024,lilac,.042)
    body.face(.642,-.932,2.102,.128,.296,.026,label,.03)
    body.face(.642,-.932,2.278,.071,.112,.025,ice,.013)
    body.flake(.642,-.954,2.12,.06,white)
    body.face(.642,-.864,1.36,.453,.49,.108,metal,.068)
    body.bolts(.642,-.924,1.36,.36,.397,.017)
    for y,r,m in [(-.953,.189,navy),(-.982,.164,sky)]:
        body.rod((.642,y,1.36),(.642,y+.07,1.36),r,m,24)
    body.face(.674,-.701,.73,.339,.542,.34,slate,.042)
    for j in range(4):body.face(.674,-.878,.58+j*.102,.235,.047,.03,dark,.018)
    # Display recess with two illuminated shelves, six linked bottle meshes.
    x=-.279
    body.face(x,-.351,1.712,1.24,1.528,.093,lilac,.093)
    body.ring(x,-.562,1.726,1.424,1.694,.446,.173,blue,.131)
    body.ring(x,-.755,1.726,1.46,1.752,.139,.091,cream,.131)
    body.ring(x,-.81,1.726,1.279,1.562,.134,.072,teal,.105)
    body.ring(x,-.825,1.726,1.157,1.43,.04,.031,ice,.069)
    for z in [1.046,1.731,2.411]:
        body.box(x,-.602,z,1.124,.404,.064,sky,.017)
        body.face(x,-.827,z,.687,.023,.021,white,.008)
    for z in [1.226,2.263]:
        body.face(-.946,-.851,z,.12,.233,.136,metal,.027)
    body.face(x,-.85,1.727,1.088,1.352,.011,glass,.097)
    body.bolts(x,-.886,1.73,1.192,1.492,.02)
    for k in sides:
        for t in sides:body.face(x+.462*k,-.692,1.115+.687*(t>0),.043,.125,.11,sky,.009)
    body.face(x,-.519,.625,1.334,.649,.417,cream,.063)
    body.ring(x,-.749,.643,1.127,.615,.216,.076,navy,.094)
    body.face(x,-.738,.637,.982,.461,.018,dark,.059)
    body.box(x,-.849,.442,.97,.339,.068,metal,.042)
    body.face(x,-.881,.829,.432,.045,.086,ice,.021)
    body.face(0,-.434,2.714,1.951,.328,.723,cream,.096)
    body.face(0,-.346,2.934,1.988,.813,.774,cream,.174)
    body.face(0,-.745,2.933,1.866,.713,.143,teal,.156)
    body.face(0,-.812,2.937,1.79,.641,.079,lilac,.121)
    body.ring(0,-.867,2.937,1.775,.629,.025,.019,ice,.134)
    for k in sides:body.flake(k*.665,-.877,2.919,.162,white)
    body.cap(0,-.352,3.319,1.758,.831)
    for k in sides:body.cap(k*.734,-.672,2.582,.465,.356)
    body.done(soda,root)
    for i in range(3):
        p=Form('Snow • cola',0)
        p.egg(-.862+i*.164,-.779,.036,.171,.152,.126,snow)
        p.done(soda,root)
    # Convert the lettering to curves' mesh outlines, so the file does not depend on installed fonts.
    fontpath=Path('C:/Windows/Fonts/segoescb.ttf')
    font=bpy.data.fonts.load(str(fontpath)) if fontpath.exists() else None
    for word,u,z,width in [('Frost',-.105,3.042,.819),('Cola',.121,2.811,.673)]:
        curve=bpy.data.curves.new('Sign • '+word,'FONT')
        curve.body=word
        curve.align_x='CENTER'
        curve.align_y='CENTER'
        curve.shear=.168
        curve.extrude=.013
        curve.bevel_depth=.006
        curve.bevel_resolution=2
        if font:curve.font=font
        obj=bpy.data.objects.new(word,curve)
        soda.objects.link(obj)
        obj.parent=root
        curve.materials.append(white)
        bpy.context.view_layer.update()
        obj.scale=(width/obj.dimensions.x,)*3
        obj.location=(u,-.871,z)
        obj.rotation_euler=(pi/2,-.11,0)
        bpy.context.view_layer.update()
        obj.data.materials[0]=white
        deps=bpy.context.evaluated_depsgraph_get()
        data=bpy.data.meshes.new_from_object(obj.evaluated_get(deps))
        name=obj.name
        trans=obj.matrix_basis.copy()
        bpy.data.objects.remove(obj,do_unlink=True)
        obj=bpy.data.objects.new(name,data)
        soda.objects.link(obj)
        obj.parent=root
        obj.matrix_basis=trans
    p=Form('FrostCola_Button',.005)
    p.rod((0,0,0),(0,-.103,0),.146,syrup,32)
    p.egg(0,-.089,0,.142,.069,.142,ice,28,14)
    button=p.done(soda,root,(.642,-.959,1.36))
    button['travel_local_y_m']=.076
    keys(button,'location',[(f,(.642,-.959+t,1.36)) for f,t in [(1,0),(5,0),(10,.076),(13,.076),(19,0)]])
    bottle=Form('FrostCola_Bottle',.002)
    for z0,z1,r,r2,m in [(-.269,-.211,.092,.121,syrup),(-.211,.054,.121,.121,syrup),(.054,.139,.121,.102,syrup),
                        (.139,.194,.102,.062,syrup),(.194,.244,.062,.062,sky),(.231,.286,.072,.072,lilac)]:
        bottle.cyl(0,0,(z0+z1)/2,r,z1-z0,m,24,r2)
    for u,v in circle(5,.065):bottle.egg(u,v,-.24,.052,.052,.053,syrup,10,7)
    for u,v in circle(18,.071):bottle.cyl(u,v,.258,.005,.046,sky,6)
    bottle.cyl(0,0,.211,.073,.021,ice,24)
    bottle.cyl(0,0,-.036,.123,.23,label,24)
    for t in sides:bottle.cyl(0,0,-.036+t*.114,.124,.011,sky,24)
    bottle.flake(0,-.127,-.034,.082,white)
    main=bottle.done(soda,root,(x,-.625,1.375))
    for j in range(2):
        for i in [-1,0,1]:
            if j==0 and i==0:continue
            o=main.copy()
            soda.objects.link(o)
            o.location=(x+i*.344,-.625,1.375+j*.684)
    o=main.copy()
    soda.objects.link(o)
    o.name='FrostCola_Dispensed'
    keys(o,'location',[(f,(x,y,z)) for f,y,z in [(1,-.815,.815),(17,-.815,.815),(24,-.872,.596),(27,-.874,.634),(31,-.877,.6),(52,-.88,.6),(57,-1.066,.63)]])
    keys(o,'scale',[(f,(v,)*3) for f,v in [(1,0),(16,0),(19,1),(53,1),(58,0)]])
    keys(o,'rotation_euler',[(17,(.52,pi/2,0)),(26,(0,pi/2,0)),(38,(-.13,pi/2,0))])
    lamp_area(root,'Cola glow',(-.24,-1.025,2.519),(-.29,-.57,1.526),'4ED9FF',5,.961,.229)
    lamp_area(root,'Pickup',(x,-.9,.794),(x,-.91,.488),'23CFFF',2.2,.399,.064)
    lamp_area(root,'Frost • beauty',(0,-3.45,3.4),(0,-.64,1.45),'FFF2FF',134,2.61,2.43)

def camera(name,pt,target,lens):
    data=bpy.data.cameras.new(name)
    cam=bpy.data.objects.new(name,data)
    rig.objects.link(cam)
    cam.location=pt
    cam.rotation_euler=(V(target)-V(pt)).to_track_quat('-Z','Y').to_euler()
    data.lens=lens
    return cam
def validate():
    sc.frame_set(1)
    button=sc.objects['FrostCola_Button']
    drink=sc.objects['FrostCola_Dispensed']
    assert abs(button.matrix_world.translation.z-1.36)<.001
    assert len([o for o in soda.objects if o.data==drink.data])==7
    assert drink.scale.x==0
    assert len([o for o in sockets.objects if o.name.startswith('TurretSlot')])==4
    assert min(x for x,y in slots if x>0)-1.015 > 2.26
    for x,y in slots:
        for obj in [*stock.objects,*soda.objects]:
            if obj.type!='MESH':continue
            pts=[obj.matrix_world @ V(v) for v in obj.bound_box]
            if min(v.z for v in pts)>2.05:continue
            dx=max(0,min(v.x for v in pts)-x-1.015,x-max(v.x for v in pts)-1.015)
            dy=max(0,min(v.y for v in pts)-y-1.015,y-max(v.y for v in pts)-1.015)
            assert dx+dy>.025,(obj.name,x,y,dx,dy)
    rest=button.location.y
    sc.frame_set(10)
    assert abs(button.location.y-rest-.076)<.001
    sc.frame_set(38)
    assert drink.scale.x==1 and abs(drink.location.z-.60)<.001
    sc.frame_set(82)
    assert drink.scale.x==0
    panes=[o for o in ports.objects if o.name.startswith('Inspection')]
    assert len(panes)==2
    for pane in panes:
        assert pane.parent.parent.name=='Port_Reactor'
        for v in pane.bound_box:
            pt=pane.matrix_world @ V(v)
            assert 1.24<pt.z<1.76 and abs(pt.y-10)<.02
    sc.frame_set(217)
    for leaf in [o for o in ports.objects if o.get('voxel_grid')]:
        assert abs(leaf.location.x)-1.125>=2.1
    sc.frame_set(82)
    print('Verified four pads, observation glazing, passage and vending tracks')

def finish():
    sc.world=bpy.data.worlds.new('Frost')
    sc.world.color=(.051,.105,.211)
    sc.render.engine='CYCLES'
    sc.cycles.samples=28
    sc.cycles.use_denoising=True
    sc.cycles.max_bounces=5
    sc.cycles.volume_bounces=0
    sc.render.resolution_percentage=100
    sc.render.resolution_x,sc.render.resolution_y=1600,900
    sc.render.image_settings.file_format='PNG'
    sc.view_settings.view_transform='Khronos PBR Neutral'
    sc.view_settings.exposure=-1.24
    tree=bpy.data.node_groups.new('Frost • halation','CompositorNodeTree')
    tree.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
    r=tree.nodes.new('CompositorNodeRLayers')
    g=tree.nodes.new('CompositorNodeGlare')
    g.inputs['Type'].default_value='Fog Glow'
    g.inputs['Threshold'].default_value=1.15
    g.inputs['Strength'].default_value=.38
    g.inputs['Size'].default_value=.4
    res=tree.nodes.new('NodeGroupOutput')
    r.location=(-276,0)
    res.location=(246,0)
    tree.links.new(r.outputs['Image'],g.inputs['Image'])
    tree.links.new(g.outputs['Image'],res.inputs['Image'])
    sc.compositing_node_group=tree
    cams={
        'entry':camera('01 • From core',(0,8.86,4.27),(0,0,1.17),12.8),
        'reverse':camera('02 • From dock',(0,-8.83,4.15),(0,0,1.17),12.5),
        'cola':camera('03 • Soda',(-1.27,-4.15,1.94),(-3.86,-7.95,1.7),39),
        'window':camera('04 • Inspection',(.95,10.9,1.48),(.47,0,1.48),23),
        'unit':camera('05 • Generator',(3,6.44,2.87),(0,0,1.28),30),
        'aisle':camera('06 • Cold chain',(2.93,2.77,1.56),(-4.9,8.63,1.62),28),
        'deck':camera('07 • Deck',(0,-.01,32),(0,0,0),45)}
    cams['deck'].data.type='ORTHO'
    cams['deck'].data.ortho_scale=23
    for f,n in [(1,'Idle'),(5,'Frost Cola'),(49,'Attack'),(143,'Breakdown'),(180,'Repair'),(199,'Open'),(227,'Close')]:
        sc.timeline_markers.new(n,frame=f)
    sc.camera=cams['entry']
    sc.frame_set(82)
    for screen in bpy.data.screens:
        for a in screen.areas:
            if a.type=='VIEW_3D':
                sp=a.spaces.active
                sp.region_3d.view_perspective='CAMERA'
                sp.region_3d.view_camera_zoom=13
                sp.overlay.show_overlays=False
                sp.shading.color_type='MATERIAL'
                sp.shading.show_cavity=True
                sp.shading.cavity_type='BOTH'
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.preferences.filepaths.save_version=0
    print('Totals',len(sc.objects),sum(len(o.data.polygons) for o in sc.objects if o.type=='MESH'))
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
        sc.render.resolution_percentage=55
        sc.cycles.samples=6
    for k in opts:
        if k not in cams:continue
        sc.camera=cams[k]
        sc.frame_set(38 if k=='cola' else 82)
        sc.render.resolution_x,sc.render.resolution_y=(1152,1408) if k=='cola' else ((1450,1450) if k=='deck' else (1600,900))
        if k=='deck':
            ceiling.hide_render=True
            mist.hide_render=True
        sc.render.filepath=str(previews/('cryo-'+k+'.png'))
        bpy.ops.render.render(write_still=True)
        ceiling.hide_render=False
        mist.hide_render=False

deck()
structure()
bulkheads()
generator()
dress()
frost_cola()
validate()
finish()
