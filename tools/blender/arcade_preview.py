"""Blender-only demonstration effects. No gameplay or input handling."""
import bpy
import math
import random
from mathutils import Vector as V, Matrix, Euler, Quaternion
from math import cos,sin,pi,tau

BURSTS = ((21, 20), (123, 34))
TRACER_SPREAD = .8
PULSES_PER_SEGMENT = 3

def energy_visibility(index):
    """Visibility keys for the 20 charge segments in the pilot shot."""
    first, count = BURSTS[0]
    drained = math.ceil(count / PULSES_PER_SEGMENT)
    remaining = 20 - drained
    states = [(1, True), (14, False)]
    if index >= remaining:
        off = first + 2 * (19 - index) * PULSES_PER_SEGMENT
        last = first + 2 * (count - 1)
        states.extend([(off, True), (last + 8 + 2 * (index - remaining), False)])
    return states + [(125, True)]

def glow(name,color,energy):
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    mat.diffuse_color=(*color,1)
    nodes=mat.node_tree.nodes
    nodes.clear()
    light=nodes.new('ShaderNodeEmission')
    light.inputs[0].default_value=mat.diffuse_color
    light.inputs[1].default_value=energy
    mat.node_tree.links.new(light.outputs[0],nodes.new('ShaderNodeOutputMaterial').inputs[0])
    return mat

def pool_object(col,name,mesh):
    o=bpy.data.objects.new(name,mesh)
    col.objects.link(o)
    o['previewOnly']=True
    o.visible_shadow=False
    return o

class Model:
    def __init__(self):
        self.v=[]
        self.faces=[]
        self.colors=[]
    def face(self,points,color):
        self.faces.append(tuple(range(len(self.v),len(self.v)+len(points))))
        self.v.extend(points)
        self.colors.append(color)
    def box(self,x,y,z,w,d,h,color):
        corners=[(x+i*w/2,y+j*d/2,z+k*h/2) for k in (-1,1) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        for face in [(0,3,2,1),(4,5,6,7)]+[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)]:
            self.face([corners[i] for i in face],color)
    def streak(self,a,b,r1,r2,color):
        a,b=V(a),V(b)
        tint=(b-a).normalized()
        u=tint.orthogonal().normalized()
        v=tint.cross(u)
        ring=[u*cos(n*tau/6)+v*sin(n*tau/6) for n in range(6)]
        for n in range(6):
            l,k=ring[n-1],ring[n]
            self.face([a+l*r1,a+k*r1,b+k*r2,b+l*r2],color)
    def mesh(self,name,palette=None,rows=None):
        data=bpy.data.meshes.new(name)
        data.from_pydata(self.v,[],self.faces)
        if palette:
            data.materials.append(palette)
            layer=data.uv_layers.new()
            for f,m in zip(data.polygons,self.colors):
                for i in f.loop_indices:layer.data[i].uv=(.61+.26*f.normal.z,rows[m])
        else:
            mats=list(dict.fromkeys(self.colors))
            for m in mats:data.materials.append(m)
            for f,m in zip(data.polygons,self.colors):f.material_index=mats.index(m)
        data.update()
        return data

def build_effects(scene,key):
    col=bpy.data.collections.new('14 • Tracer FX • preview only')
    scene.collection.children.link(col)
    sun=glow('FX • vanilla',(1,.66,.172),22)
    flare=glow('FX • apricot',(1,.143,.005),9.2)
    line=Model()
    line.streak((0,0,0),(0,0,.58),.001,.032,flare)
    line.streak((0,0,.58),(0,0,.97),.032,.04,sun)
    line.streak((0,0,.97),(0,0,1),.04,0,sun)
    flare_shape=Model()
    for i in range(7):
        a=i*tau/7
        flare_shape.streak((0,0,0),(.235*cos(a),.235*sin(a),.16 if i%2 else .32),.072,0,flare)
    flare_shape.streak((0,0,-.05),(0,0,.12),.068,.109,sun)
    flare_shape.streak((0,0,.12),(0,0,.46),.109,0,sun)
    spark=Model()
    for i in range(8):
        a=i*tau/8
        d=V((cos(a),sin(a),.15+.15*(i%3)))
        spark.streak(.04*d,d*(.15+.07*(i%4)),.023,0,flare if i%2 else sun)
    rng=random.Random(222)
    def pool(shape,label,n):
        data=shape.mesh(label)
        result=[pool_object(col,label+'_%02d'%j,data) for j in range(n)]
        for o in result:key(o,'scale',1,(0,0,0))
        return result
    bolts=pool(line,'Trace',9)
    hits=pool(spark,'Glint',9)
    flashes=pool(flare_shape,'Flash',2)
    def point(o,pos,direction,frame):
        key(o,'location',frame,pos)
        key(o,'rotation_euler',frame,direction.to_track_quat('Z','Y').to_euler())
    def flash(o,pos,direction,f,size):
        point(o,pos,direction,f-1)
        for dt,s in [(-1,0),(0,size),(1,size*.39),(2,0)]:
            key(o,'scale',f+dt,(s,s,s))
    # Bake short world-space streaks at the time of each pulse so they don't
    # track the moving cockpit once released. Only impact sparks touch the room.
    for obj in col.objects:obj.hide_set(True)
    for start,count in BURSTS:
        for i in range(count):
            frame=start+2*i
            scene.frame_set(frame)
            prop=scene.objects['Flux_R' if i%2 else 'Flux_L'].matrix_world
            pos=prop@V((0,2.54,0))
            aim=prop.to_3x3()
            flash(flashes[i%2],pos,(aim@V((0,1,0))).normalized(),frame,1.14)
            for j in range(3):
                # Narrow the fan around the same visual centre.
                dx=rng.uniform(-.34,.34)*TRACER_SPREAD
                dz=.0825+rng.uniform(-.1775,.1775)*TRACER_SPREAD
                ray=(aim@V((dx,1,dz))).normalized()
                start_pos=pos+ray*.074
                ok,pt,n,*_=scene.ray_cast(bpy.context.evaluated_depsgraph_get(),start_pos,ray,distance=30)
                if not ok:continue
                dist=(pt-start_pos).length
                idx=3*(i%3)+j
                b=bolts[idx]
                for dt,head,tail in [(-1,0,0),(0,.28+j*.129,0),(1,.69+j*.12,.06+j*.076),
                                     (2,.99,.38+j*.11),(3,1,.81+j*.061),(4,1,1)]:
                    point(b,start_pos+ray*dist*tail,ray,frame+dt)
                    w=(1 if j==0 else .72) if head>tail else 0
                    key(b,'scale',frame+dt,(w,w,dist*(head-tail)))
                flash(hits[idx],pt-ray*.02,n.normalized(),frame+3,rng.uniform(.43,.88))
    for obj in col.objects:obj.hide_set(False)


def build_catcher(scene,key,simulation,palette,rows):
    O=scene.objects
    col=bpy.data.collections['05 • Star catcher']
    root=O['Star_Catcher']
    M=bpy.data.materials
    # Raised glass around the return chute. The outlet is on the front apron.
    chute=Model()
    chute.box(-1.305,-.385,1.3,.725,.736,.012,M['Rubber'])
    for h in [1.32,1.918]:
        chute.box(-.935,-.4,h,.045,.765,.032,M['Neon • glacier'])
        chute.box(-1.307,-.008,h,.737,.04,.032,M['Neon • glacier'])
    chute.box(-.935,-.01,1.61,.042,.042,.603,M['Iris'])
    chute.box(0,-1.035,.681,1.22,.098,.563,M['Aubergine'])
    chute.box(0,-1.092,.676,1.104,.038,.501,M['Rubber'])
    chute.box(0,-1.238,.419,1.23,.508,.074,M['Iris'])
    chute.box(0,-1.5,.42,1.09,.02,.031,M['Neon • bubblegum'])
    for x in [-.58,.58]:chute.box(x,-1.236,.497,.07,.45,.112,M['Grape'])
    chute.box(0,-1.132,.933,.62,.045,.027,M['Neon • glacier'])
    obj=bpy.data.objects.new('Prize_Chute',chute.mesh('Prize_Chute',palette,rows))
    col.objects.link(obj)
    obj.parent=root
    fences=Model()
    fences.face([(-.935,-.78,1.3),(-.935,-.01,1.3),(-.935,-.01,1.93),(-.935,-.78,1.93)],O['Cabinet • glass'].data.materials[0])
    fences.face([(-1.66,-.01,1.3),(-.935,-.01,1.3),(-.935,-.01,1.93),(-1.66,-.01,1.93)],O['Cabinet • glass'].data.materials[0])
    obj=bpy.data.objects.new('Chute_Glass',fences.mesh('Chute_Glass'))
    col.objects.link(obj)
    obj.parent=root
    obj.display_type='WIRE'
    # Keep one shared mesh per collectible, separate movable instances.
    plush=bpy.data.collections['06 • Plush collection']
    toys=list(plush.objects)
    models={o['collectible_id']:o.data for o in toys}
    for obj in toys:bpy.data.objects.remove(obj,do_unlink=True)
    offset=189
    win=simulation['index']
    x,y,z=simulation['center']
    print('Picked',simulation['toys'][win]['kind'],x,y,z,flush=True)
    for i,record in enumerate(simulation['toys']):
        kind=record['kind']
        o=bpy.data.objects.new('Prize_%02d_%s'%(i+1,kind),models[kind])
        plush.objects.link(o)
        o.parent=root
        o.rotation_mode='QUATERNION'
        o['collectible_id']=kind
        o['motion']='Bullet convex hull • sampled at 24 fps'
        o.scale=(.842,)*3
        last=None
        for f,values in enumerate(record['motion'],1):
            if f<15 or (i==win and f>124):continue
            if last and max(abs(a-b) for a,b in zip(values,last))<.00075:continue
            key(o,'location',f+offset,values[:3])
            key(o,'rotation_quaternion',f+offset,values[3:])
            last=values
        if i==win:
            # Transit through the hidden return, then settle on the prize tray.
            o['previewWinner']=True
            for f,pos,roll in [(125,(-1.31,-.397,.88),0),(128,(-.13,-.68,.492),-.15),
                               (132,(.014,-1.246,.58),.137),(135,(0,-1.29,.447),-.09),
                               (138,(0,-1.29,.494),.036),(141,(0,-1.29,.447),0)]:
                key(o,'location',offset+f,pos)
                key(o,'rotation_quaternion',offset+f,Euler((0,roll,0)).to_quaternion())
    cart,rail,hook,cable=[O[n] for n in ('Claw_X','Claw_Y','Claw_Lift','Claw_Cable')]
    fingers=[O['Finger_'+str(j)] for j in (1,2,3)]
    for o in [cart,rail,hook,cable,*fingers]:o.animation_data_clear()
    for f,u,v in [(15,.66,.23),(39,x,y),(81,x,y),(88,x-.12,y),(104,-1.311,-.397),(122,-1.311,-.397),(150,.55,.13)]:
        key(cart,'location',offset+f,(u,0,3.239))
        key(rail,'location',offset+f,(0,v,-.079))
    for f,h in [(15,.38),(39,.38),(56,3.16-z-.37),(64,3.16-z-.37),(81,.424),(121,.424),(140,.38)]:
        key(hook,'location',offset+f,(0,0,-h))
        key(cable,'scale',offset+f,(1,1,h))
    for o in fingers:
        for f,a in [(15,-.34),(56,-.34),(63,.12),(106,.12),(113,-.34),(145,-.34)]:
            key(o,'rotation_euler',offset+f,(0,a,0))
    hook['grip']='Directed capture with physics before pickup and after release'
    stick,button=O['Catcher_Stick'],O['Catcher_Button']
    for f,a in [(15,0),(21,1),(34,1),(39,0)]:
        key(stick,'rotation_euler',f+offset,((.23-y)*.51*a,(x-.66)*.35*a,0))
    for f,d in [(39,0),(41,.075),(43,.075),(46,0)]:
        key(button,'location',f+offset,(.866,-.095,.192-d))
    cam=O['11 • Prize booth']
    for f,point,at,lens in [(15,(.56,-4.76,1.92),(0,0,2.19),21),
                            (28,(0,-3.65,2.54),(0,0,2.25),15.6),
                            (119,(0,-3.65,2.54),(0,0,2.25),15.6),
                            (136,(-.34,-4.3,1.87),(-.23,-.33,1.53),33)]:
        key(cam,'location',offset+f,point)
        key(cam,'rotation_euler',offset+f,(V(at)-V(point)).to_track_quat('-Z','Y').to_euler())
        key(cam.data,'lens',offset+f,lens)
