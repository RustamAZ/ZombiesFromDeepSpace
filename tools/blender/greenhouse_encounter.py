"""One-shot Blender preview on PlantSlot_04. All effects use local planter space."""
from math import cos, sin, tau, pi, copysign
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector as V

from greenhouse_pumpkin import Surface, empty, keys, size, attach, SIDES, END
from ammo_storage_mesh import Panels, xy, transverse

BURST = 122
BURST_RADIUS_FACTOR = 1.30


def zombie(scene,col,root):
    # The game GLB uses a 256-entry palette. Make it visible in solid mode too.
    asset=Path(__file__).resolve().parents[2]/'public/assets/models/enemies/voxel-zombie.glb'
    previous=set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(asset))
    objects=set(scene.objects)-previous
    rig=next(o for o in objects if o.type=='ARMATURE')
    palette={}
    for ob in sorted(objects,key=lambda item:item.name):
        if ob!=rig and ob.parent!=rig:
            bpy.data.objects.remove(ob,do_unlink=True)
            continue
        for group in list(ob.users_collection):
            group.objects.unlink(ob)
        col.objects.link(ob)
        if ob.type!='MESH':
            continue
        me=ob.data
        image=next(n.image for n in me.materials[0].node_tree.nodes if n.type=='TEX_IMAGE')
        pixels=image.pixels[:]
        uvs=me.uv_layers.active.data
        me.materials.clear()
        indices={}
        for poly in me.polygons:
            i=int(uvs[poly.loop_start].uv.x*image.size[0])
            if i not in palette:
                mat=bpy.data.materials.new(f'Visitor • {i:02}')
                rgb=tuple(((v+.055)/1.055)**2.4 for v in pixels[i*4:i*4+3])
                mat.diffuse_color=(*rgb,1)
                mat.roughness=.76
                bsdf=mat.node_tree.nodes.get('Principled BSDF')
                bsdf.inputs['Base Color'].default_value=mat.diffuse_color
                bsdf.inputs['Roughness'].default_value=.76
                palette[i]=mat
            if i not in indices:
                indices[i]=len(me.materials)
                me.materials.append(palette[i])
            poly.material_index=indices[i]
    rig.show_in_front=False
    rig.hide_set(True)
    actor=empty(col,'Visitor • approach',root)
    pivot=empty(col,'Visitor • facing',actor)
    pivot.scale=(2/19,)*3
    attach(rig,pivot,(-7.5,-2.5,0))
    data=rig.animation_data
    actions={strip.action.name:strip.action for track in data.nla_tracks for strip in track.strips}
    # Adapt the visitor's arm reach to the planter height, on this imported copy only.
    attack=actions['Attack']
    bag=attack.layers[0].strips[0].channelbag(attack.slots[0])
    for curve in bag.fcurves:
        if 'Arm_L' not in curve.data_path or not curve.data_path.endswith('rotation_quaternion'):
            continue
        curve.keyframe_points.clear()
        for frame,angle in [(0,0),(3,-1.92),(5,-1.82),(8,-1.27),(12,-.39),(18,0),(24,0)]:
            v=(cos(angle/2),sin(angle/2),0,0)[curve.array_index]
            curve.keyframe_points.insert(frame*.7,v)
        curve.update()
    keys(pivot,'rotation_euler',[(19,(0,0,pi/2)),(45,(0,0,pi/2+.63)),(58,(0,0,pi/2-.08)),
        (65,(0,0,pi/2-.46)),(73,(0,0,pi/2-.09)),(82,(0,0,pi/2-.46)),
        (89,(0,0,pi/2-.46)),(97,(0,0,pi/2-.09)),(106,(0,0,pi/2-.46))])
    data.action=None
    for track in list(data.nla_tracks):
        data.nla_tracks.remove(track)
    track=data.nla_tracks.new()
    track.name='Visitor • two swipes'
    for name,start,stop,repeat in [('Run',19,65,2),('Attack',65,113,2),('Idle',113,129,1)]:
        action=actions[name]
        strip=track.strips.new(name,start,action)
        strip.action_slot=action.slots[0]
        strip.repeat=repeat
        strip.scale=(stop-start)/((action.frame_range[1]-action.frame_range[0])*repeat)
        strip.extrapolation='NOTHING'
    # Sample the run at constant speed. The two lunges coincide with the recoil keys.
    approach=[]
    for i in range(19,66,2):
        u=(i-19)/46
        # Round the neighbouring bed on the aisle side before turning to slot 04.
        t=max(0,min(1,(u-.32)/.62))
        approach.append((i,(-5.4+3.94*u,-1.92+1.37*t*t*(3-2*t),.03)))
    keys(actor,'location',approach+[(72,(-1.18,-.56,.02)),(80,(-1.44,-.54,.02)),
         (89,(-1.45,-.54,.02)),(97,(-1.18,-.56,.02)),(106,(-1.4,-.54,.02)),
         (121,(-1.43,-.54,.02)),(129,(-2.57,-.61,.91))])
    keys(actor,'rotation_euler',[(121,(0,0,0)),(129,(.15,-1.11,0))])
    size(actor,[(18,0),(19,1),(124,1),(129,0)])
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active=None


def reaction(fruit):
    face=next(c for c in fruit.children if c.data.shape_keys)
    shapes=face.data.shape_keys
    shapes.animation_data_clear()
    for k in list(shapes.key_blocks)[1:]:
        k.value=0
    keys(shapes.key_blocks['Blink'],'value',[(1,0),(13,0),(16,1),(18,1),(21,0)])
    keys(shapes.key_blocks['Look left'],'value',[(1,0),(28,0),(34,1),(48,1),(54,0)])
    keys(shapes.key_blocks['Fright'],'value',[(1,0),(48,0),(54,1),(BURST,1)])
    # Keep the feet of the fruit on the soil even through squash and stretch.
    fruit.animation_data_clear()
    for f in range(1,BURST+1):
        panic=max(0,min(1,(f-49)/10))
        tremor=panic*sin(2.4*f)*(.017+.026*max(0,f-95)/27)
        squash=sum(max(0,1-abs(f-hit)/3) for hit in (73,97,116))
        stretch=sum(max(0,1-abs(f-hit)/4) for hit in (54,77,101,121))
        pulse=1+.09*panic+.075*stretch+.11*max(0,(f-99)/23)
        h=1+.028*sin(f*.14)-.22*squash+.095*stretch+tremor
        fruit.scale=(pulse/h**.44,pulse/h**.38,pulse*h)
        fruit.location=(.06*panic+.085*squash+tremor,0,.315*pulse*h)
        fruit.rotation_euler=(-.08*panic,.15*squash+tremor,-.28*panic)
        for k in ('scale','location','rotation_euler'):
            fruit.keyframe_insert(data_path=k,frame=f)


def plume_material(name,a,b,smoke=False):
    """Warm rim and a moving noise threshold that eats away the smoke silhouettes."""
    m=bpy.data.materials.new(name)
    m.diffuse_color=b.diffuse_color
    m.use_nodes=True
    nodes=m.node_tree.nodes
    link=m.node_tree.links.new
    nodes.clear()
    def node(kind,x,y):
        ob=nodes.new('ShaderNode'+kind)
        ob.location=x,y
        return ob
    facing=node('LayerWeight',-620,340)
    ramp=node('ValToRGB',-405,340)
    ramp.color_ramp.elements[0].color=a.diffuse_color
    ramp.color_ramp.elements[1].color=b.diffuse_color
    link(facing.outputs['Facing'],ramp.inputs[0])
    shader=node('BsdfPrincipled',-90,370)
    shader.inputs['Roughness'].default_value=.94
    link(ramp.outputs[0],shader.inputs['Base Color'])
    link(ramp.outputs[0],shader.inputs['Emission Color'])
    glow=shader.inputs['Emission Strength']
    for frame,intensity in ([(124,1.3),(134,.12),(151,.045)] if smoke else
                            [(122,8),(126,3.8),(133,1.2),(138,.18)]):
        glow.default_value=intensity
        glow.keyframe_insert(data_path='default_value',frame=frame)
    out=node('OutputMaterial',480,340)
    if smoke:
        noise=node('TexNoise',-635,-80)
        noise.noise_dimensions='4D'
        noise.inputs['Scale'].default_value=3.1
        noise.inputs['Detail'].default_value=2.3
        mask=node('MapRange',-377,-80)
        for frame,value in [(125,-.02),(144,.18),(157,.43),(177,.86)]:
            for socket,v in [(noise.inputs['W'],value),(mask.inputs[1],value),(mask.inputs[2],value+.16)]:
                socket.default_value=v
                socket.keyframe_insert(data_path='default_value',frame=frame)
        link(noise.outputs[0],mask.inputs[0])
        mix=node('MixShader',230,320)
        link(mask.outputs[0],mix.inputs[0])
        link(node('BsdfTransparent',-80,-167).outputs[0],mix.inputs[1])
        link(shader.outputs[0],mix.inputs[2])
        link(mix.outputs[0],out.inputs[0])
    else:
        link(shader.outputs[0],out.inputs[0])
    return m

def wreckage(col,root,pal):
    ruin=empty(col,'Pumpkin • needs repair',root)
    size(ruin,[(BURST-1,0),(BURST,1)])
    rim=Surface()
    def wall(t,w,d,z):
        x,y=cos(t*tau/64),sin(t*tau/64)
        return (copysign(abs(x)**.56,x)*w,copysign(abs(y)**.56,y)*d,z)
    rng=Random(105)
    spikes=[rng.uniform(.15,.43) for i in range(64)]
    for i in range(64):
        z=spikes[i]
        h=spikes[(i+1)%64]
        profile=[(.94,.69,.01,.01,'dark'),(1,.738,.056,.056,'pine'),
                 (1,.738,.128,.128,'pine'),(.974,.732,.144,.144,'olive'),
                 (.974,.732,z,h,'rose'),(.861,.62,z,h,'dark'),(.84,.6,.095,.095,'soil'),
                 (.001,.001,.083,.083,'soil')]
        for p,q in zip(profile,profile[1:]):
            def slab(u,v):
                w,d,l,r,_=q if v else p
                return wall(i+u,w,d,r if u else l)
            rim.grid(1,1,slab,pal[p[4]])
    rim.mesh(col,'Bed • split base',ruin,smooth=False)
    soil=Surface()
    for i in range(60):
        t=i*2.4
        r=(i/60)**.5
        soil.oval((.76*r*cos(t),.51*r*sin(t),.135),(.141,.122,.075),
                  pal[rng.choice(['dark','soil','soil','earth'])],9,5)
    soil.mesh(col,'Bed • spent soil',ruin)
    for s in SIDES:
        stub=Panels('Bed • broken support',.017)
        stub.panel(xy,-.09,.09,-.12,.12,0,.49+s*.08,pal['cream'],.022)
        stub.panel(xy,-.083,.083,-.098,.097,.48+s*.08,.53+s*.08,pal['dark'],.01)
        attach(stub.finish(col),ruin,(s*.87,.2,.05)).rotation_euler.y=s*.27
    cover=Panels('Bed • unlit lamp',.014)
    for j,(w,h,c) in enumerate(((.397,.127,'cream'),(.327,.089,'dark'),(.278,.052,'pine'))):
        cover.panel(transverse,-w,w,-h,h,-.024*j-.04,.042,pal[c],h*.8)
    panel=attach(cover.finish(col),ruin,(.04,-.777,.171))
    panel.rotation_euler.y=.105


def burst(col,root,pal,paint):
    rng=Random(26)
    radius=BURST_RADIUS_FACTOR
    root['burst_radius_factor']=radius
    bright=paint('Burst • glint','FFF99E',5)
    edge=paint('Burst • mango','FF3605',1)
    magenta=paint('Smoke • mulberry','67476B')
    rose=paint('Smoke • peach','FCA281')
    cloud=plume_material('Burst • sorbet',magenta,rose,True)
    flash=plume_material('Burst • citrus',bright,edge)
    flame=plume_material('Burst • rind',paint('Burst • tangerine','FF9306'),edge)
    # A short flash followed by separate rising, rolling puffs.
    for i in range(20):
        hot=i<9
        a=i*2.4
        x=cos(a)
        z=sin(a)
        r=rng.uniform(.85,1.08) if hot else rng.uniform(.87,1.31)
        if i==0:
            x=z=0
        geo=Surface()
        mat=(flash if i==0 else flame) if hot else cloud
        geo.oval((0,0,0),(.66,)*3,mat,24,16)
        for j in range(5):
            t=tau*j/5
            geo.oval((cos(t)*.416,-.142,.416*sin(t)),(rng.uniform(.295,.44),)*3,mat,16,10)
        puff=geo.mesh(col,'Burst • flare' if hot else 'Burst • puff',root)
        start=122 if hot else 125+i%5
        end=137+i%3 if hot else 165+i%13
        offset=V((-.14,-.27 if i else -.72,.99))
        drift=radius*V((x*r,rng.uniform(-.45,.16),z*r*.78))
        peak=start+(5 if hot else 12)
        top=offset+drift+V((0,0,0 if hot else .45))
        keys(puff,'location',[(start,offset+.38*drift),(peak,top),
                              (end,top+V((x*.56*radius,.18*radius,.43 if hot else 1.13)))])
        keys(puff,'rotation_euler',[(start,(0,a,0)),(end,(.62,a+x*1.41,.4))])
        size(puff,[(start-1,0),(start,.26*radius),(peak,(.78 if i else 1.36)*radius),
                   (peak+(2 if hot else 9),.61*radius),(end,0)])
    for i in (-1,0,1):
        signal=Panels('Fright • glint',.008)
        signal.panel(transverse,-.027,.027,0,.172-abs(i)*.047,-.016,.016,bright,.018)
        mark=attach(signal.finish(col),root,(-.41+i*.106,-.22,1.498-abs(i)*.04))
        mark.rotation_euler.y=i*.55-.28
        size(mark,[(48,0),(53,1.23),(57,1),(63,1),(68,0)])
    for i in range(13):
        beam=Surface()
        length=rng.uniform(1.34,2.1)
        beam.tube([(0,0,0),(.52,0,0),(length,0,0)],[0,.128,.001],bright,6)
        ray=beam.mesh(col,'Burst • streak',root,(-.17,-.91,1.01),False)
        ray.rotation_euler=(0,-i*tau/13,rng.uniform(-.49,.47))
        size(ray,[(121,0),(125,radius),(131,0)])
    for i in range(24):
        t=i*2.4
        v=V((cos(t),sin(t),0))
        radial=v*radius
        g=Surface()
        if i%3==0:
            g.petal(-v*.14,v*.14,.065,.09,pal['lime'],pal['vein'])
            obj=g.mesh(col,'Burst • leaf',root)
        else:
            p=Panels('Burst • chip',.012)
            c=rng.choice(['rose','cream','pine','olive','crimson','scarlet'])
            p.panel(xy,-.11,.11,-.079,.079,-.067,.067,pal[c],.024)
            obj=attach(p.finish(col),root)
        travel=rng.uniform(1.41,2.29)
        start=V((-.15,-.26,.95))
        duration=rng.randint(19,31)
        rise=rng.uniform(1.75,4.2)
        pts=[]
        for j in range(duration+1):
            u=j/duration
            pts.append((122+j,start+radial*travel*u+V((0,0,rise*u*(1-u)-.865*u*u))))
        land=pts[-1][1]
        keys(obj,'location',pts+[(125+duration,land+radial*.085+V((0,0,.113))),
                                 (129+duration,land+radial*.14)])
        keys(obj,'rotation_euler',[(122,(0,0,t)),(129+duration,(tau,pi*2*(1+i%3),2*t))])
        size(obj,[(121,0),(124,1),(155,1),(170+i%9,0)])
    light=bpy.data.lights.new('Burst • bounce','POINT')
    light.color=(1,.29,.06)
    light.shadow_soft_size=1.1
    lamp=bpy.data.objects.new(light.name,light)
    col.objects.link(lamp)
    attach(lamp,root,(0,-.96,1.28))
    keys(light,'energy',[(1,0),(97,0),(104,45),(110,8),(120,92),(123,1130),(128,435),(138,0)])


def build_encounter(scene,col,root,live,fruit,lamp,pal,paint,camera):
    reaction(fruit)
    size(live,[(BURST-1,1),(BURST,0)])
    keys(lamp.data,'energy',[(BURST-1,9),(BURST,0)])
    zombie(scene,col,root)
    wreckage(col,root,pal)
    burst(col,root,pal,paint)
    for frame,label in [(33,'Notice visitor'),(54,'Fright'),(73,'First swipe'),
                        (97,'Second swipe'),(122,'Burst'),(141,'Smoke'),(184,'Needs repair')]:
        scene.timeline_markers.new('04 • '+label,frame=frame)
    cam=camera('Pumpkin • encounter',(1.2,-4.6,1.7),(5.1,-4.6,1),30)
    for f,dist,center,height,elev,lens in [
            (1,3.8,0,1.0,1.74,28),(23,3.8,0,1.0,1.74,28),
            (62,4.92,-.63,1.04,1.83,33),(106,4.72,-.63,1.03,1.82,33),
            (119,4.65,-.59,1.03,1.79,33),(125,5.25,-.36,1.18,2.01,30),
            (140,5.1,-.28,1.1,2.06,32),(181,3.66,0,.64,2.45,34),(END,3.66,0,.64,2.45,34)]:
        cam.location=(5.1-dist,-4.6-center-.71,elev)
        cam.rotation_euler=(V((5.1,-4.6-center,height))-cam.location).to_track_quat('-Z','Y').to_euler()
        for attr in ('location','rotation_euler'):
            cam.keyframe_insert(data_path=attr,frame=f)
        cam.data.lens=lens
        cam.data.keyframe_insert(data_path='lens',frame=f)
    return cam
