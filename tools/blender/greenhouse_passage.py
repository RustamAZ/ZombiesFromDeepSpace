"""Use the reactor's detachable leaves for both greenhouse ports."""
from pathlib import Path
import bpy
from mathutils import Matrix

MODELS = Path(__file__).resolve().parents[2] / 'art/models'


def install_doors(scene, collection, *, mobile):
    # PassageDoorSkin covers 9 x 12 x 3 quarter-metre cells per leaf.
    # Only the frame is static. WorkshopDoors creates the actual leaves at runtime.
    variant = 'Mobile' if mobile else 'High'
    names = [('Passage_PreviewLeaf_' + side if mobile else 'Door_Leaf_' + side + '_HP')
             for side in ('L', 'R')]
    with bpy.data.libraries.load(str(MODELS / f'Reactor_Room_{variant}.blend')) as (_, dst):
        dst.objects = names
    for side, donor in zip((-1, 1), dst.objects):
        mesh = donor.data
        lo, hi = [tuple(fn(v.co[i] for v in mesh.vertices) for i in range(3)) for fn in (min, max)]
        assert abs(hi[1] - lo[1] - .75) < .001
        # The sculpt was made taller than the gameplay opening. Match the same
        # vertical fit as its front/back bake, keeping the track thickness.
        scale = Matrix.Diagonal((2.25/(hi[0]-lo[0]), 1, 3/(hi[2]-lo[2]), 1))
        mesh.transform(scale @ Matrix.Translation(tuple(-(a+b)/2 for a,b in zip(lo,hi))))
        mesh.update()
        for end in ('Boarding', 'Reactor'):
            port = scene.objects['Port_' + end]
            assert tuple(round(a, 2) for a in port['opening_m']) == (4.2, 3.0)
            name = end + ' • preview door ' + str(side)
            leaf = collection.objects.get(name)
            if leaf is None:
                leaf = bpy.data.objects.new(name, mesh)
                collection.objects.link(leaf)
            else:
                leaf.data = mesh
            leaf.matrix_world = port.matrix_world @ Matrix.Translation((side*1.125, .125, 1.5))
            leaf['previewOnly'] = True
        bpy.data.objects.remove(donor, do_unlink=True)
    bpy.context.view_layer.update()
