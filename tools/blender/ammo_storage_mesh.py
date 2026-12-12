import bmesh
import bpy


def clipped(x0, x1, y0, y1, cut):
    cut = min(cut, (x1 - x0) * .45, (y1 - y0) * .45)
    if not cut:
        return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    return [(x0+cut, y0), (x1-cut, y0), (x1, y0+cut), (x1, y1-cut),
            (x1-cut, y1), (x0+cut, y1), (x0, y1-cut), (x0, y0+cut)]


def xy(u, v, d):
    return u, v, d


def section(u, v, d):
    return d, u, v


def transverse(u, v, d):
    return u, d, v


class Panels:
    """Independent closed solids in a single editable mesh per architectural assembly."""

    def __init__(self, name, bevel=.018):
        self.name, self.bevel = name, bevel
        self.vertices, self.faces, self.colors, self.slots = [], [], [], []

    def prism(self, plane, points, back, front, mat):
        if mat not in self.slots:
            self.slots.append(mat)
        n, start = len(points), len(self.vertices)
        for d in (back, front):
            self.vertices.extend(plane(u, v, d) for u, v in points)
        rings = [tuple(range(start+n-1, start-1, -1)), tuple(range(start+n, start+2*n))]
        for i in range(n):
            a, b = start+i, start+(i+1) % n
            rings.append((a, b, b+n, a+n))
        self.faces.extend(rings)
        self.colors.extend([self.slots.index(mat)] * len(rings))

    def panel(self, plane, x0, x1, y0, y1, back, front, mat, cut=0):
        self.prism(plane, clipped(x0, x1, y0, y1, cut), back, front, mat)

    def finish(self, collection):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.vertices, [], self.faces)
        for mat in self.slots:
            mesh.materials.append(mat)
        for face, index in zip(mesh.polygons, self.colors):
            face.material_index = index
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        obj = bpy.data.objects.new(self.name, mesh)
        collection.objects.link(obj)
        if self.bevel:
            bevel = obj.modifiers.new('Machined edges', 'BEVEL')
            bevel.width, bevel.segments = self.bevel, 2
            normal = obj.modifiers.new('Panel normals', 'WEIGHTED_NORMAL')
            normal.keep_sharp = True
        return obj
