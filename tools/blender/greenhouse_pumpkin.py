"""High-detail pumpkin nursery. Local -Y faces the aisle, +Z is up.
Only the fruit hierarchy leaves the planter during picking. Frames are a demo,
not the gameplay wave counters.
"""
import math
from math import sin, cos, pi, tau, sqrt
from random import Random

import bpy
from mathutils import Vector as V

from ammo_storage_mesh import Panels, transverse as front, xy

SIDES = (-1, 1)
UP = V((0,0,1))
END = 192


def attach(obj,parent,pt=(0,0,0)):
    obj.parent=parent
    obj.location=pt
    return obj


def empty(col,name,parent,pt=(0,0,0)):
    obj=bpy.data.objects.new(name,None)
    col.objects.link(obj)
    obj.empty_display_size=.10
    return attach(obj,parent,pt)


def keys(obj,attr,values):
    for frame,value in values:
        setattr(obj,attr,value)
        obj.keyframe_insert(data_path=attr,frame=frame)


def size(obj,values):
    keys(obj,'scale',[(t,(v,)*3) for t,v in values])


class Surface:
    """Parametric mesh batch with shared vertices between adjacent strips."""
    def __init__(self):
        self.v=[]
        self.f=[]
        self.mi=[]
        self.mats=[]

    def grid(self,n,m,fn,mat,wrap=False):
        if mat not in self.mats:
            self.mats.append(mat)
        index=self.mats.index(mat)
        stride=n if wrap else n+1
        start=len(self.v)
        for j in range(m+1):
            self.v.extend(fn(i/n,j/m) for i in range(stride))
        for j in range(m):
            for i in range(n):
                a=start+j*stride+i
                b=start+j*stride+(i+1)%stride
                self.f.append((a,b,b+stride,a+stride))
                self.mi.append(index)

    def oval(self,pt,r,mat,n=12,m=8):
        def at(u,v):
            a=u*tau
            b=(v-.5)*pi
            return (pt[0]+r[0]*cos(a)*cos(b),pt[1]+r[1]*sin(a)*cos(b),pt[2]+r[2]*sin(b))
        self.grid(n,m,at,mat,True)

    def tube(self,points,radii,mat,n=10):
        pts=[V(p) for p in points]
        frames=[]
        u=V((0,-1,0))
        for j,p in enumerate(pts):
            t=(pts[min(j+1,len(pts)-1)]-pts[max(0,j-1)]).normalized()
            u=(u-t.dot(u)*t).normalized() if abs(t.dot(u))<.998 else t.orthogonal().normalized()
            frames.append((u,t.cross(u)))
        def at(a,b):
            j=round(b*(len(pts)-1))
            x,y=frames[j]
            return pts[j]+(x*cos(tau*a)+y*sin(tau*a))*radii[j]
        self.grid(n,len(pts)-1,at,mat,True)

    def petal(self,start,tip,lift,width,mat,vein=None):
        # A plump, folded teardrop. The leaf vein follows its curved upper surface.
        a=V(start)
        axis=V(tip)-a
        side=UP.cross(axis).normalized()
        def spine(t):
            return a+t*axis+UP*(lift*sin(pi*t))
        def at(u,t):
            w=max(.00001,sin(pi*t))**.69
            angle=-u*tau
            return spine(t)+w*width*(side*cos(angle)+UP*(.24*sin(angle)-.26*cos(angle)**2))
        self.grid(14,14,at,mat,True)
        if vein:
            ts=[.035+.084*i for i in range(12)]
            pts=[spine(t)+UP*width*.237*sin(t*pi)**.69 for t in ts]
            self.tube(pts,[width*.053*(1-t)+.0005 for t in ts],vein,6)

    def mesh(self,col,name,parent,pt=(0,0,0),smooth=True):
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(self.v,[],self.f)
        for m in self.mats:
            mesh.materials.append(m)
        for poly,i in zip(mesh.polygons,self.mi):
            poly.material_index=i
            poly.use_smooth=smooth
        mesh.update()
        ob=bpy.data.objects.new(name,mesh)
        col.objects.link(ob)
        return attach(ob,parent,pt)


def winding_stem(mat):
    surface=Surface()
    points=[]
    radii=[]
    for i in range(13):
        t=i/13
        points.append((.135*(1-cos(t*pi/2)),.017*t,.226*sin(t*pi/2)))
        radii.append(.047-.019*t)
    for i in range(45):
        t=i/44
        a=pi*.5-1.83*pi*t
        r=.098-.077*t
        points.append((.135+cos(a)*r,.017,.128+sin(a)*r))
        radii.append(.028-.011*t)
    surface.tube(points,radii,mat,16)
    surface.oval(points[-1],(.017,)*3,mat,12,8)
    return surface


def planter(col,root,pal,seed):
    # A rounded rectangular pot with an open, recessed soil bed.
    def ring(name,profile):
        geo=Surface()
        for (z,w,h,c),(zz,ww,hh,_) in zip(profile,profile[1:]):
            def rim(u,v):
                x,y=cos(tau*u),sin(tau*u)
                return (math.copysign(abs(x)**.56,x)*(w+(ww-w)*v),
                        math.copysign(abs(y)**.56,y)*(h+(hh-h)*v),z+(zz-z)*v)
            geo.grid(64,1,rim,pal[c],True)
        return geo.mesh(col,name,root,smooth=False)
    ring('Planter • ceramic body',[
        (.008,.001,.001,'dark'),(.008,.94,.691,'dark'),(.056,1,.738,'pine'),
        (.128,1,.738,'pine'),(.148,.974,.732,'olive'),(.391,.974,.732,'olive'),
        (.425,1,.744,'pine'),(.445,1,.744,'cream'),(.49,1.034,.772,'cream'),
        (.616,1.034,.772,'cream'),(.666,.992,.734,'light'),(.666,.895,.626,'rose'),
        (.607,.855,.592,'soil'),(.555,.001,.001,'soil')])
    body=Panels('Planter • sprout panel',.012)
    body.panel(front,-.448,.448,.025,.533,-.771,-.66,pal['dark'],.07)
    body.panel(front,-.414,.414,.048,.522,-.793,-.76,pal['cream'],.066)
    for t in SIDES:
        body.prism(front,[(t*x,.2+z) for x,z in [(0,0),(.021,.069),(.128,.104),(.103,.04),(.026,.002)]],
                   -.803,-.789,pal['pine'])
        body.panel(front,t*.69-.025,t*.69+.025,.105,.438,-.701,-.59,pal['pine'],.012)
    body.panel(front,-.012,.012,.142,.239,-.803,-.791,pal['pine'])
    attach(body.finish(col),root)
    for k in SIDES:
        p=Panels('Planter • arch foot '+str(k),.019)
        p.panel(xy,-.119,.119,-.208,.208,-.139,.139,pal['pine'],.048)
        p.panel(xy,-.124,.124,-.183,.183,.026,.162,pal['rose'],.031)
        attach(p.finish(col),root,(k*.912,.226,.575))
    # Swept arch with a parallel inset teal structural band.
    arch=Surface()
    path=[(-.912,.648),(-.912,1.531),(-.889,1.611),(-.588,1.937),(-.506,1.97),
          (.506,1.97),(.588,1.937),(.889,1.611),(.912,1.531),(.912,.648)]
    profile=[(-.092,-.088),(-.063,-.123),(.063,-.123),(.092,-.088),
             (.092,.028),(.095,.045),(.095,.119),(.068,.153),(-.068,.153),(-.092,.116)]
    normals=[]
    for i,(x,z) in enumerate(path):
        prev=V(path[max(0,i-1)])
        nxt=V(path[min(len(path)-1,i+1)])
        a=(V((x,z))-prev).normalized()
        b=(nxt-V((x,z))).normalized()
        u=(a+b).normalized()
        normals.append(V((-u.y,u.x))/u.dot(a if i else b))
    for j,(d,y) in enumerate(profile):
        e,yy=profile[(j+1)%len(profile)]
        def edge(u,v):
            i=round(u*(len(path)-1))
            x,z=V(path[i])+normals[i]*(d+(e-d)*v)
            return x,.226+y+(yy-y)*v,z
        arch.grid(len(path)-1,1,edge,pal['pine' if 4<=j<=8 else 'cream'])
    arch.mesh(col,'Planter • canopy',root,smooth=False)
    for name,z,y,w in [('Crown',1.936,.071,.456),('Base',.448,-.813,.385)]:
        p=Panels('Planter • '+name,.012)
        for i,(dw,h,c) in enumerate(((0,.118,'dark'),(.028,.101,'orange'),(.075,.067,'amber'),(.105,.043,'hot'))):
            p.panel(front,-w+dw,w-dw,-h,h,-i*.026-.032,-i*.026+.025,pal[c],h*.82)
        attach(p.finish(col),root,(0,y,z))
    rng=Random(seed+4)
    bed=Surface()
    for i in range(88):
        a=i*2.4
        r=sqrt(i/88)
        pt=(.817*r*cos(a),.542*r*sin(a),rng.uniform(.551,.605))
        bed.oval(pt,(rng.uniform(.08,.159),rng.uniform(.084,.135),rng.uniform(.064,.102)),
                 pal[rng.choice(('earth','soil','clay'))],10,6)
    for side in SIDES:
        for x,y,s in [(.626,-.371,1.0),(.763,-.02,.92),(.49,.356,.93),(.341,-.481,.52)]:
            center=V((side*x,y,.677))
            for i in range(8):
                a=i*2.4
                d=V((cos(a),sin(a),-.25))
                bed.petal(center,center+d*s*rng.uniform(.194,.339),s*.098,s*.091,
                          pal[rng.choice(('fern','grass','lime'))],pal['vein'])
        for x,y,z,r in [(.643,-.463,.814,.142),(.79,-.261,.779,.086),(.436,-.501,.756,.071)]:
            pos=V((side*x,y,z))
            for i in range(5):
                a=i*tau/5
                d=V((cos(a),sin(a)*.75,sin(a)*.66))
                bed.oval(pos+r*.59*d,(r*.42,r*.353,r*.355),pal['white'])
            bed.oval(pos+V((0,-.021,.031)),(.35*r,)*3,pal['yellow'])
    bed.mesh(col,'Planter • soil, daisies and basal rosette',root)


def fruit_surface(angle,z):
    # The same parametric skin is used for the fruit and the animated facial decals.
    t=z/.344
    r=sqrt(max(0,1-t*t))**.82*(1-.088*t)
    folds=.088-.054*max(0,cos(angle))**8+.035*abs(t)**2
    # Rounded lobes with narrow furrows and a smoother area for the face.
    r*=1-folds*(1-cos(10*angle))**1.18
    return V((.513*r*sin(angle),-.422*r*cos(angle),z-.06*max(t,0)**10+.022*max(-t,0)**10))


def pumpkin(pal):
    geo=Surface()
    geo.grid(160,56,lambda u,v: fruit_surface(tau*u,.344*sin(pi*(v-.5))),pal['scarlet'],True)
    for j in range(8):
        a=j*tau/8-pi/2
        d=V((cos(a),sin(a),0))
        length=.39 if j%2 else .367
        geo.petal((0,0,.323),d*length+UP*(.225 if j%2 else .241),
                  .088,.104 if j%2 else .124,pal['grass' if j%2 else 'lime'],pal['vein'])
    geo.oval((0,0,.306),(.098,.098,.038),pal['grass'])
    return geo


def expression(pal,blink=0,look=0,fear=0):
    """Identical topology in every pose, conforming to the grooves of the fruit."""
    f=Surface()
    def trace(angle,z,depth):
        return fruit_surface(angle,z)+V((sin(angle),-cos(angle),0))*depth

    def spot(x,y,w,h,depth,c,tilt=0):
        def patch(u,v):
            dx=cos(tau*u)*v*w
            return trace(x+dx,y+sin(tau*u)*v*h+tilt*dx,depth)
        f.grid(28,6,patch,pal[c],True)

    for s in SIDES:
        center=s*.436
        spot(s*.638,-.047,.098,.035,.005,'blush')
        def lid(t):
            return .071-.015*t*(1-fear)-.043*blink
        def eye(u,v):
            t=2*u-1
            arc=sqrt(max(0,1-t*t))
            top=lid(t)+arc*(.078*fear+.006)*(1-blink)
            bottom=lid(t)-arc*(.061+.036*fear)*(1-blink)
            return center+s*.219*t,bottom+(top-bottom)*v
        for inside in (False,True):
            def eye_patch(u,v):
                x,z=eye(u,v)
                if not inside:
                    x=center+(x-center)*1.07
                    z+=(v-.5)*.021
                return trace(x,z,.009 if inside else .005)
            f.grid(32,8,eye_patch,pal['white' if inside else 'ink'])
        a=center+look*.089-s*.023
        t=s*(a-center)/.219
        h=lid(t)-.018+.007*fear
        spot(a,h,.037*(1-blink)*(.99-.27*fear),.018*(1-blink),.013,'ink',-.13*s)
        spot(a-.009,h+.007,.011*(1-blink),.006*(1-blink),.015,'white')
        def brow(u,v):
            t=2*u-1
            return trace(center+s*.235*t,lid(t)+.01+(v-.5)*.014+
                         .088*fear*sqrt(max(0,1-t*t)),.016)
        f.grid(28,2,brow,pal['ink'])
    def lip(x):
        return -.097+.024*x+.022*(1-x*x)+fear*(.016*cos(3*pi*x)-.01)
    def mouth(u,v):
        t=2*u-1
        return trace(t*.343,lip(t)+(v-.5)*(.022+fear*.06*sqrt(max(0,1-t*t))),.01)
    f.grid(40,4,mouth,pal['ink'])
    for s in SIDES:
        for i in range(2):
            def canine(u,v):
                t=.627*s+.166*(2*u-1)*((1-v)**.52)*(1-.18*i)
                h=lip(t)+s*((.047-.009*i)*v+.006*i+.009*fear)
                return trace(t*.343,h,.014+.003*i)
            f.grid(10,9,canine,pal['ivory' if i else 'ink'])
    return f


def face_rig(col,fruit,pal,stage):
    ob=expression(pal).mesh(col,'Pumpkin • expression',fruit)
    ob.shape_key_add(name='Sleepy')
    # Gazes start and end at neutral before the next blink or recoil.
    animations={
        'Blink':(dict(blink=1),[(t+a,v) for t in (30,85,155) for a,v in
                                  ((-3,0),(0,1),(2,1),(5,0))]),
        'Look left':(dict(look=-1),[(1,0),(8,0),(15,1),(22,1),(26,0),(192,0)]),
        'Look right':(dict(look=1),[(1,0),(49,0),(57,1),(68,1),(77,0),(192,0)]),
        'Fright':(dict(fear=1),[(1,0),(98,0),(101,1),(121,1),(132,0),(192,0)])}
    for name,(pose,values) in animations.items():
        key=ob.shape_key_add(name=name,from_mix=False)
        coords=expression(pal,**pose)
        key.data.foreach_set('co',[v for point in coords.v for v in point])
        if name=='Fright' and stage!=3:
            key.value=0
            continue
        if stage!=3:
            values=[(t+9*stage,v) for t,v in values if t!=192]
        keys(key,'value',values)
    return ob


def specimen(col,parent,pal,stage):
    growth=empty(col,'Growth • '+str(stage),parent,(0,-.067,.63))
    # These blades never follow the fruit off its socket.
    blades=Surface()
    for s in SIDES:
        for i,(y,l,z,h,w) in enumerate(((.215,.549,.661,.273,.214),(.17,.787,.35,.365,.21),
                                       (.135,.694,.161,.267,.165))):
            a=V((0,y,.014))
            end=V((s*l,y-.074,z))
            blades.petal(a,end,h,w,pal['crimson' if i!=1 else 'ruby'],pal['redline'])
    fan=blades.mesh(col,'Pumpkin • red foliage',growth)
    keys(fan,'rotation_euler',[(i,(.047*sin(i*tau/64),.034*sin(i*tau/48),0))
                               for i in range(0,END+1,8)])
    if stage==1:
        sprout=Surface()
        for s in SIDES:
            sprout.petal((0,0,0),(s*.623,.01,.42),.273,.15,pal['ruby'],pal['redline'])
        sprout.tube([(0,0,0),(-.035,0,.35),(0,0,.617)],[.045,.038,.045],pal['grass'])
        bud=sprout.mesh(col,'Pumpkin • sprout',growth)
        winding_stem(pal['grass']).mesh(col,'Pumpkin • young tendril',bud,(0,0,.603))
        size(bud,[(1,1),(34,1),(46,0),(164,0),(178,1.08),(186,1),(END,1)])
        keys(bud,'rotation_euler',[(i,(.034*sin(i*tau/64),.054*sin(i*tau/48),0))
                                   for i in range(0,END+1,8)])
    foliage=[(1,0),(34,0),(54,.81),(64,.76),(99,.76),(116,1.05),(125,1),
             (154,1),(165,0),(END,0)] if stage==1 else [(1,.76 if stage==2 else 1)]
    size(fan,foliage)

    # The body is a standalone mesh with its origin at the grip. Detach this subtree.
    carrier=empty(col,'Fruit socket',growth)
    fruit=pumpkin(pal).mesh(col,'PumpkinFruit_'+str(stage),carrier,(0,0,.315))
    fruit['harvestable_root']=True
    fruit['include_children']='Expression and curled stem'
    stem=winding_stem(pal['grass']).mesh(col,'Pumpkin • curled stem',fruit,(0,0,.309))
    face_rig(col,fruit,pal,stage)
    development=[(1,0),(35,0),(54,.717),(63,.66),(99,.66),(116,1.066),(125,1),
                 (147,1),(156,.97),(164,0),(END,0)]
    size(carrier,development if stage==1 else [(1,.66 if stage==2 else 1)])
    if stage==1:
        keys(carrier,'location',[(1,(0,0,0)),(145,(0,0,0)),(148,(0,0,-.026)),
                                 (156,(0,-.36,.34)),(164,(0,-1.06,.53)),(END,(0,0,0))])
    breathing=[]
    sway=[]
    bob=[]
    for i in sorted(set(range(6,END+1,6))|{1,98,101,104,108,113,119,124,132}):
        f=i
        t=(f-1)*tau/(END-1)
        wave=sin(4*t+stage)
        hit={101:1,104:.47,108:-.33,113:.18,119:-.095}.get(i,0) if stage==3 else 0
        stretch=.031*wave-.19*hit
        breathing.append((f,(1-.46*stretch,1-.42*stretch,1+stretch)))
        bob.append((f,(0,.043*hit,.315*(1+stretch))))
        sway.append((f,(.045*cos(3*t),.105*sin(4*t-.73)+hit*.38,.075*sin(3*t))))
    keys(fruit,'scale',breathing)
    keys(fruit,'location',bob)
    keys(fruit,'rotation_euler',[(1,(0,0,0)),(98,(0,0,0)),(102,(-.13,.14,.08)),
                                (109,(.05,-.055,0)),(120,(0,0,0)),(END,(0,0,0))]
         if stage==3 else [(1,(0,0,0))])
    keys(stem,'rotation_euler',sway)
    return fruit


def build_nursery(scene,paint,area,camera):
    palette={
        'cream':'FFCCB8','light':'FFE5CF','rose':'E7957D','pine':'355947','olive':'789546',
        'dark':'573947','orange':'FC6620','amber':'FF9807','hot':'FFD53C',
        'soil':'64342D','earth':'8F513A','clay':'BD7750','grass':'91C421','fern':'4D951F',
        'lime':'B6DD24','vein':'D9EF4A','white':'FFFADE','yellow':'FFAD15',
        'scarlet':'F42540','crimson':'AE1036','ruby':'F42A56','redline':'FF6981',
        'ink':'450F27','ivory':'FFF1CF','blush':'FF8181'}
    pal={key:paint('Pumpkin | '+key,h,{'hot':4,'amber':2,'white':.19,'scarlet':.105,
                  'ivory':.22,'blush':.21}.get(key,0),.44 if key=='scarlet' else .58)
         for key,h in palette.items()}
    library=bpy.data.collections.new('16 • Red pumpkin nursery')
    scene.collection.children.link(library)
    for n,(label,slot) in enumerate((('Sprout',6),('Young',5),('Ripe',1),('Encounter',4)),1):
        col=bpy.data.collections.new(f'{n} • {label}')
        library.children.link(col)
        socket=scene.objects[f'PlantSlot_{slot:02}']
        x,y,_=socket.location
        direction=1 if x>0 else -1
        root=empty(col,'PumpkinStation_'+str(n),socket)
        root.rotation_euler.z=-direction*pi/2
        root['preview_stage']=min(n,3)
        stencil=scene.objects[f'Plant {slot:02} • floor stencil']
        stencil.hide_render=True
        stencil.hide_set(True)
        live=empty(col,'Pumpkin • intact',root) if n==4 else root
        planter(col,live,pal,n)
        fruit=specimen(col,live,pal,n)
        lamp=area('Nursery • grow light',(x+.01*direction,y,1.77),(x-.06*direction,y,.53),'FFCE80',9,.611,.20)
        area('Nursery • softbox',(x-1.6*direction,y+.37,2.38),(x,y,.9),'FFE6D5',61,1.9,1.47)
        if n==4:
            from greenhouse_encounter import build_encounter
            shot=build_encounter(scene,col,root,live,fruit,lamp,pal,paint,camera)
    scene.frame_start=1
    scene.frame_end=END
    for t,name in [(1,'Pumpkin • idle'),(15,'Look left'),(30,'Blink'),(35,'Grow • fruit set'),
                   (57,'Look right'),(99,'Grow • ripe'),(101,'Hit • frightened'),
                   (132,'Idle resumes'),(146,'Pick'),(165,'New sprout')]:
        scene.timeline_markers.new(name,frame=t)
    scene.frame_set(1)
    bpy.context.view_layer.update()
    assert .97<fruit.dimensions.x<1.06
    return {
        'encounter':shot,
        'ripe':camera('Pumpkin • portrait',(-1.23,-3.95,1.807),(-5.1,-4.6,1.015),28),
        'stages':camera('Pumpkin • three beds',(-3.48,0,2.85),(5.1,0,.98),25),
        'face':camera('Pumpkin • close up',(-2.94,-4.49,1.357),(-5.0,-4.6,1.098),40)}
