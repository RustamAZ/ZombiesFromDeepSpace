"""Reusable scrap barricade. Ground pivot at the centre, front along local -Y."""
import math

import bpy
from mathutils import Euler, Vector

from ammo_storage_mesh import Panels, transverse as front, xy
from ammo_storage_motion import bind, key, linear
from ammo_storage_soda import disc, stroke


COLLECTION = '09 • Scrap barricade'
ASSET = 'Scrap Barricade Mk1'
EXAMPLES = '10 • Barricade placement examples'
WIDTH = 2.85  # Nominal visual width in metres, same everywhere.
PITCH = 2.88  # Centre spacing when joining sections.
BLOCKER_WIDTH = 3.0
BLOCKER_DEPTH = .84
BLOCKER_HEIGHT = 1.08
HITS = ((24,80),(52,60),(80,40),(108,20),(136,0))


def palette(paint):
    colors = {'honey':'F39B30','shade':'804225','wood':'D47A3F','pine':'EE9D54',
              'grain':'A0522A','knot':'8A472C','light':'FFBF71','oak':'B35F31',
              'gold':'FFD53B','rim':'F9AF32','metal':'69667C','edge':'A4A2B5',
              'bolt':'3F3A4C','tape':'BCB4C3','fold':'8E889E','shine':'E0D9D3'}
    return {k:paint('Scrap | '+k,v,.74,.44 if k=='gold' else 0) for k,v in colors.items()}


def pin(p,m,x,z,depth,r=.026):
    disc(p,front,x,z,r,-depth-.006,-depth+.006,m['bolt'],8)
    disc(p,front,x,z,r*.58,-depth-.009,-depth-.005,m['edge'],6)


def tape(p,m,x,z,width,height,depth,angle):
    """A band of overlapping silver tape, in the local face of the part."""
    c,s=math.cos(angle),math.sin(angle)
    def plane(u,v,d):
        return x+c*u-s*v,d,z+s*u+c*v
    a,b=width/2,height/2
    p.panel(plane,-a,a,-b,b,-depth-.012,-depth+.004,m['tape'],.008)
    for offset in (-.37,.09,.39):
        u=width*offset
        p.prism(plane,[(u,-b+.009),(u+.007,-b+.009),(u+.014,b-.008),(u+.01,b-.008)],
                -depth-.015,-depth-.011,m['fold' if offset==.09 else 'shine'])


def face(p,m):
    # A painted smile on both faces of the orange toolbox.
    for sign in (-1,1):
        def plane(u,v,d):
            return sign*u,sign*d,v
        for x in (-.081,.081):
            disc(p,plane,x,.017,.024,.303,.31,m['gold'],12)
        points=[(.141*math.cos(t),.017+.141*math.sin(t))
                for t in [math.radians(206+i*8) for i in range(17)]]
        for a,b in zip(points,points[1:]):
            stroke(p,plane,a,b,.029,.303,.31,m['gold'])
        for x,z in points:
            disc(p,plane,x,z,.0145,.303,.311,m['gold'],8)


def toolbox(p,m):
    p.panel(xy,-.345,.345,-.303,.303,-.373,.319,m['honey'],.058)
    p.panel(xy,-.355,.355,-.321,.321,.272,.364,m['shade'],.043)
    p.panel(xy,-.365,.365,-.333,.333,.303,.398,m['rim'],.046)
    p.panel(xy,-.358,.358,-.322,.322,-.365,-.285,m['rim'],.04)
    for x in (-.298,.298):
        p.panel(front,x-.042,x+.042,-.319,.333,-.327,.327,m['rim'],.018)
        p.panel(front,x-.073,x+.073,-.4,-.226,-.352,.352,m['metal'],.031)
        for d in (-.351,.351):
            disc(p,front,x,-.311,.03,d-.009,d+.009,m['bolt'],8)
    # Open carry handle with a darker rubber grip.
    for x in (-.197,.197):
        p.panel(front,x-.055,x+.055,.39,.606,-.062,.062,m['honey'],.024)
        pin(p,m,x,.515,.064,.022)
    p.panel(front,-.246,.246,.541,.645,-.063,.063,m['honey'],.033)
    p.panel(front,-.123,.123,.546,.651,-.067,.067,m['rim'],.02)
    tape(p,m,0,.222,.157,.745,.343,math.radians(73))
    for sign in (-1,1):
        z=.222-sign*.108
        p.panel(lambda u,v,d:(d,u,v),-.351,.047,z-.079,z+.079,
                sign*.359,sign*.371,m['tape'],.006)
    face(p,m)


def post(p,m):
    for i,x in enumerate((-.144,.144)):
        p.panel(xy,x-.139,x+.139,-.211,.211,-.512,.511,m['pine' if i else 'wood'],.029)
        p.panel(front,x-.146,x+.146,.376,.525,-.238,.238,m['honey'],.021)
        p.panel(front,x-.146,x+.146,-.527,-.355,-.241,.241,m['metal'],.025)
        for offset in (-.072,.057):
            p.prism(front,[(x+offset,-.287),(x+offset+.014,-.129),
                           (x+offset+.004,.183),(x+offset-.009,.062)],-.214,-.209,m['grain'])
        pin(p,m,x,.447,.24)
        pin(p,m,x,-.448,.242)
    tape(p,m,-.027,.27,.152,.516,.246,.157)
    p.panel(xy,-.144,.009,-.254,.218,.521,.535,m['tape'],.005)
    p.panel(front,-.144,.009,.208,.532,.216,.249,m['tape'],.007)
    tape(p,m,-.077,-.237,.139,.533,.246,-.34)
    p.panel(front,.139,.234,-.026,.107,-.338,-.208,m['shade'],.012)


def board(p,m,length,height,depth,tone,seed):
    """Tapered end cuts, painted growth lines, knots and inset nail heads."""
    w,h,d=length/2,height/2,depth/2
    outline=[(-w+.021,-h),(w-.037,-h),(w,-h+.019),(w,.018),
             (w-.056,.029),(w,.039),(w,h-.032),(w-.022,h),
             (-w+.047,h),(-w,h-.021),(-w,-.022),(-w+.086,-.044),(-w,-.052)]
    p.prism(front,outline,-d,d,m[tone])
    for side in (-1,1):
        def plane(u,v,t):
            return u,side*t,v
        for i in range(4):
            u=(-.86+.37*i+.107*math.sin(seed+i))*w
            z=((-1)**(seed+i))*(.32+.106*i)*h
            length=min(.32+.16*math.sin(seed+2*i),w-u-.06)
            p.prism(plane,[(u,z),(u+.083,z+.009),(u+length,z+.005),
                           (u+.147,z-.007),(u+.061,z-.005)],d-.003,d+.002,
                    m['light' if i%3==0 else 'grain'])
        u=w*.38*math.cos(seed*2.4)
        for radius,step,mat in [(.047,.003,'grain'),(.027,.005,'knot')]:
            pts=[(u+radius*math.cos(i*math.tau/9),.42*radius*math.sin(i*math.tau/9))
                 for i in range(9)]
            p.prism(plane,pts,d-.002,d+step,m[mat])
        for x in (-w+.086,w-.086):
            disc(p,plane,x,0,.021,d-.002,d+.009,m['bolt'],8)
            disc(p,plane,x,0,.011,d+.008,d+.012,m['edge'],6)


def base(p,m):
    p.panel(front,-.754,.817,-.067,.067,-.146,.092,m['shade'],.026)
    p.panel(front,-.706,.747,-.058,.056,-.158,-.137,m['oak'],.02)
    for x in (-.642,.688):
        p.panel(front,x-.074,x+.074,-.075,.073,-.143,.112,m['metal'],.022)
        pin(p,m,x,.011,.143)


def build_parts(group,m):
    def piece(name,at,angle=0):
        p=Panels('Scrap_'+name,.006)
        def finish():
            obj=p.finish(group)
            obj.scale.x=WIDTH/3.0
            obj.location=(at[0]*obj.scale.x,at[1],at[2])
            obj.rotation_euler.y=math.radians(angle)
            return obj
        return p,finish

    p,done=piece('SmileCase',(-1.12,0,.404))
    toolbox(p,m)
    done()
    p,done=piece('TimberPost',(1.188,0,.531))
    post(p,m)
    done()
    p,done=piece('Foot',(.076,.048,.079))
    base(p,m)
    done()
    for i,(name,z,tone) in enumerate([('Lower',.261,'pine'),('Middle',.479,'wood'),
                                       ('Upper',.697,'oak')]):
        p,done=piece(name,(.075,.069,z))
        board(p,m,1.615 if i==2 else 1.638,.206,.157,tone,i)
        done()
    for i,(name,y,angle,tone) in enumerate([('Slash',-.105,18,'wood'),('Cross',-.232,-19,'pine')]):
        p,done=piece(name,(.075,y,.51),angle)
        board(p,m,1.646,.189,.111,tone,4+i)
        done()
    p,done=piece('Splice',(1.095,-.393,.558),-6)
    board(p,m,.76,.18,.084,'oak',2)
    tape(p,m,.078,.004,.159,.249,.046,.23)
    done()
    p,done=piece('Strap',(.64,-.311,.308),-21)
    p.panel(front,-.091,.091,-.257,.257,-.019,.019,m['metal'],.027)
    tape(p,m,0,0,.16,.344,.023,.019)
    for z in (-.207,.207):
        pin(p,m,0,z,.02)
    done()


def animate(group):
    # Preview only. Every part has its own pivot and release threshold so the
    # game can choose pieces at runtime without playing this fixed sequence.
    action=bpy.data.actions.new('Barricade_DamagePreview')
    # HP, delay in frames, resting X/Y, roll and yaw in degrees, hop velocity.
    falls={
        'Strap':     (80,0, .67,-1.42,-90, 37,.43),
        'Splice':    (80,0,1.29,-1.91,-90,-27,.64),
        'Cross':     (60,0, .05,-2.19,-90, -14,.95),
        'Slash':     (40,0,-.553,-1.53,-90, 14,.85),
        'Upper':     (20,0, .049,-1.014,-90, -6,.68),
        'Middle':    (0,0, .08,-.55,-90,  5,.57),
        'Lower':     (0,1, .074, .293, 90, -1,1.03),
        'Foot':      (0,1, .07,-.118,  0,  2,.16),
        'SmileCase': (0,0,-1.155,-.526,-90, -4,.48),
        'TimberPost':(0,2,1.524,-.48,-90, 19,.47),
    }
    for obj in group.objects:
        hp,delay,x,y,roll,yaw,kick=falls[obj.name.removeprefix('Scrap_')]
        obj['release_hp_percent']=hp
        bind(obj,action)
        start=obj.location.copy()
        rest=Vector(obj.rotation_euler)
        key(obj,1,location=start,rotation_euler=rest)
        for frame,health in HITS:
            if health==hp:
                break
            for tick,recoil in [(0,0),(2,1),(4,-.41),(7,0)]:
                tilt=.033*recoil
                pos=Vector((start.x,start.y+tilt*start.z,start.z-tilt*start.y+.003*abs(recoil)))
                key(obj,frame+tick,location=pos,rotation_euler=rest-Vector((tilt,0,0)))
        frame+=delay
        final=Vector((math.radians(roll),0,math.radians(yaw)))
        vertices=[v.co*obj.scale for v in obj.data.vertices]
        def support(rot):
            row=Euler(rot).to_matrix()[2]
            return .004-min(row.dot(v) for v in vertices)
        # Rotate to the resting face, then let a small damped bounce settle.
        duration=max(8,round(24*(kick+math.sqrt(kick*kick+19.62*max(0,start.z-support(final))))/9.81))
        for tick in range(duration+10):
            t=min(1,tick/duration)
            rot=rest.lerp(final,t*t*(3-2*t))
            slide=1-(1-min(1,tick/(duration+5)))**1.6
            pos=start.lerp(Vector((x,y,0)),slide)
            if hp>0:
                pos.x=start.x+(x-start.x)*slide**3
            floor=support(rot)
            sec=tick/24
            if tick<duration:
                pos.z=max(floor,start.z+kick*sec-4.905*sec*sec)
            else:
                bounce=min(1,(tick-duration)/6)
                pos.z=floor+.14*bounce*(1-bounce)
            key(obj,frame+tick,location=pos,rotation_euler=rot)
    linear(action)


def add_blockers(asset,group,root):
    """One local enemy movement proxy per instance, independent of falling pieces."""
    asset['width_m']=WIDTH
    asset['placement_pitch_m']=PITCH
    asset['blocker_width_m']=BLOCKER_WIDTH
    x,y,z=BLOCKER_WIDTH/2,BLOCKER_DEPTH/2,BLOCKER_HEIGHT/2
    mesh=bpy.data.meshes.new('Mk1_EnemyBlocker_Box')
    mesh.from_pydata([(a,b,c) for c in (-z,z) for a,b in ((-x,-y),(x,-y),(x,y),(-x,y))],
                     [],[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
    mesh.update()
    proxy=bpy.data.objects.new('Mk1_EnemyBlocker',mesh)
    proxy.location=(0,-.05,z)
    proxy.display_type='WIRE'
    proxy.hide_viewport=True
    proxy.hide_render=True
    proxy['collision_role']='enemy_movement'
    proxy['disable_at_hp_percent']=0
    asset.objects.link(proxy)

    preview=proxy.copy()
    preview.name='Scrap_EnemyBlocker'
    preview.parent=root
    group.objects.link(preview)
    death=next(frame for frame,hp in HITS if hp==0)
    key(preview,death-1,scale=(1,1,1))
    key(preview,death,scale=(0,0,0))
    linear(preview.animation_data.action)


def make_asset(group):
    """Capture the undamaged local pose, sharing the ten source meshes."""
    asset=bpy.data.collections.new(ASSET)
    asset.asset_mark()
    for piece in group.objects:
        part=piece.copy()
        part.animation_data_clear()
        part.parent=None
        part.name='Mk1_'+piece.name.removeprefix('Scrap_')
        asset.objects.link(part)
    return asset


def place(collection,asset,name,position,yaw=0):
    obj=bpy.data.objects.new(name,None)
    obj.location=position
    obj.rotation_euler.z=yaw
    obj.empty_display_size=.21
    obj.instance_type='COLLECTION'
    obj.instance_collection=asset
    collection.objects.link(obj)
    return obj


def setup_preview(scene,group):
    scene.frame_set(1)
    asset=make_asset(group)
    root=bpy.data.objects.new('Barricade_DamagePreview',None)
    root.empty_display_size=.28
    group.objects.link(root)
    for obj in group.objects:
        if obj.type=='MESH':
            obj.parent=root
    add_blockers(asset,group,root)
    scene.frame_set(1)
    return asset,root


def build_barricade(scene,paint):
    group=bpy.data.collections.new(COLLECTION)
    scene.collection.children.link(group)
    build_parts(group,palette(paint))
    animate(group)
    for frame,hp in HITS:
        scene.timeline_markers.new(f'Barricade {hp}%',frame=frame)
    return setup_preview(scene,group)
