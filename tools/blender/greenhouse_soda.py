"""Orange soda variant of the ship vending machine. Coordinates in metres."""
from math import cos, sin, pi
from ammo_storage_mesh import transverse
from ammo_storage_soda import build_soda_machine, disc, stroke
from ammo_storage_motion import soda_purchase

CITRUS = {
    'cream': ('FFE0C7',0), 'teal': ('2F737E',0), 'pine': ('542F23',0),
    'shadow': ('251F2A',0), 'apple': ('FF8100',.32), 'leaf': ('BF6A36',0),
    'lime': ('FFB00C',2.4), 'spark': ('FFF2A3',2.3), 'orange': ('F57B0A',.15),
    'gold': ('FFAA11',3.3), 'pulp': ('FFAD09',.55), 'peel': ('FFE23E',1.25)
}


def slice_mark(p,plane,m):
    # Four juicy segments cut into a semicircular peel, with a white pith border.
    def point(a,r):
        return r*cos(a),r*sin(a)
    for i in range(4):
        for j in range(6):
            a=pi+(i*6+j)*pi/24
            b=a+pi/24
            p.prism(plane,[point(a,.906),point(a,1),point(b,1),point(b,.906)],0,.3,m['peel'])
            p.prism(plane,[(0,0),point(a,.91),point(b,.91)],0,.28,m['spark'])
            a+=.054 if j==0 else 0
            b-=.054 if j==5 else 0
            p.prism(plane,[point(a,.136),point(a,.811),point(b,.811),point(b,.136)],
                    .26,.41,m['pulp'])
    for j in range(16):
        # Split the straight edge so the print hugs the cylinder.
        u=j/8-1
        p.panel(plane,u,u+.125,-.078,.025,.24,.45,m['spark'])


def can_art(p,wrap,m):
    def tilted(u,v,d):
        return wrap((.866*u-.5*v)*.064,(.5*u+.866*v)*.064+.017,.0018+.004*d)
    slice_mark(p,tilted,m)
    for x,z,r in ((-.034,.039,.006),(-.012,.055,.004),(.043,-.043,.005),(.026,-.058,.003)):
        disc(p,wrap,x,z,r,.001,.0028,m['peel'])
        disc(p,wrap,x,z,.56*r,.0028,.0034,m['apple'])
    p.prism(wrap,[(-.057,-.068),(-.046,-.034),(-.029,-.041)],.001,.002,m['peel'])


def orange_sign(p,x,m):
    # This sign is on the mirrored section of the cabinet.
    def face(u,v,d):
        return transverse(x-u,1.914+v,-.548-d)
    disc(p,face,-.038,-.014,.107,0,.005,m['spark'],32)
    disc(p,face,-.038,-.014,.097,.005,.009,m['apple'],32)
    stroke(p,face,(-.04,.081),(-.06,.14),.012,.009,.014,m['peel'])
    p.prism(face,[(-.052,.101),(-.015,.15),(.028,.16),(.087,.148),(.041,.107),(.002,.097)],
            .006,.012,m['peel'])
    for u,v,r in ((.119,.061,.018),(.145,.027,.008),(-.102,.017,.009),(-.085,.042,.006)):
        disc(p,face,u,v,r,.009,.013,m['spark'])
    def tilted(u,v,d):
        return face(.046+.092*u-.049*v,-.043+.049*u+.092*v,.013+.006*d)
    slice_mark(p,tilted,m)


def build_citrus(scene,paint):
    def enamel(name,hex_value,roughness,glow):
        return paint(name,hex_value,glow,roughness)

    group=build_soda_machine(scene,enamel,palette=CITRUS,logo=orange_sign,
                             label=can_art,controls_left=True)
    soda_purchase(scene)
    group.name='15 • Citrus soda'
    scene.render.fps=24
    scene.frame_start,scene.frame_end=1,72
    for frame,title in [(1,'Idle'),(9,'Press'),(15,'Release can'),(20,'Bounce'),
                        (36,'Ready'),(59,'Collect')]:
        scene.timeline_markers.new(title,frame=frame)
    scene.frame_set(1)
    return group
