"""Build the nine runtime modules and their baked paint from Enemy_Dropship_High.blend."""
import math
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
TEXELS = 512
SUN = Vector((-.40, -.56, .73)).normalized()


def detail_tree(objects, graph):
    vertices, polys, paints = [], [], []
    for obj in objects:
        evaluated = obj.evaluated_get(graph)
        mesh = evaluated.to_mesh()
        start = len(vertices)
        vertices.extend(obj.matrix_world @ v.co for v in mesh.vertices)
        for face in mesh.polygons:
            polys.append([start+i for i in face.vertices])
            paints.append(mesh.materials[face.material_index])
        evaluated.to_mesh_clear()
    return BVHTree.FromPolygons(vertices, polys), paints


def proxy(name, sources, scene):
    vertices, polys, paints = [], [], []
    for obj in sources:
        if obj.type != 'MESH' or obj.name.startswith(('Enamel chips','Coupling •')):
            continue
        mesh = obj.data
        # The authored meshes consist of disconnected armour plates, tubes and fittings.
        # Bake small fasteners, shallow relief and louvres into the nearest larger plate.
        groups = list(range(len(mesh.vertices)))
        def root(i):
            while groups[i] != i:
                groups[i] = groups[groups[i]]
                i = groups[i]
            return i
        for edge in mesh.edges:
            a,b = edge.vertices
            groups[root(a)] = root(b)
        parts = {}
        for v in mesh.vertices:
            parts.setdefault(root(v.index), []).append(v.index)
        keep = {}
        for indices in parts.values():
            coords = [mesh.vertices[i].co for i in indices]
            d,h,w = sorted(max(v[k] for v in coords)-min(v[k] for v in coords) for k in range(3))
            if h < .19 or (d < .115 and h < .80):
                continue
            for i in indices:
                keep[i] = len(vertices)
                vertices.append(obj.matrix_world @ mesh.vertices[i].co)
        for f in mesh.polygons:
            if f.vertices[0] in keep:
                polys.append([keep[i] for i in f.vertices])
                paints.append(mesh.materials[f.material_index])
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], polys)
    materials = list(dict.fromkeys(paints))
    for mat in materials:
        mesh.materials.append(mat)
    mesh.polygons.foreach_set('material_index', [materials.index(mat) for mat in paints])
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    return obj


def rasterize(obj, sources, graph, pixels, covered):
    tree, paints = detail_tree(sources, graph)
    mesh = obj.data
    mesh.calc_loop_triangles()
    uv = mesh.uv_layers.active.data
    colors = {m:np.array(m.diffuse_color[:3]) for m in set(paints)|set(mesh.materials)}
    luminous = {'canopy','lemon','lime','amber'}
    for tri in mesh.loop_triangles:
        a,b,c = np.array([uv[i].uv[:] for i in tri.loops])*TEXELS-.5
        lo = np.maximum(np.ceil(np.minimum(np.minimum(a,b),c)).astype(int),0)
        hi = np.minimum(np.floor(np.maximum(np.maximum(a,b),c)).astype(int),TEXELS-1)
        if np.any(hi<lo):
            continue
        yy,xx = np.mgrid[lo[1]:hi[1]+1,lo[0]:hi[0]+1]
        u,v = b-a,c-a
        det = u[0]*v[1]-u[1]*v[0]
        if abs(det)<1e-7: continue
        s = ((xx-a[0])*v[1]-(yy-a[1])*v[0])/det
        t = ((yy-a[1])*u[0]-(xx-a[0])*u[1])/det
        inside = (s>=-1e-6)&(t>=-1e-6)&(s+t<=1.000001)
        base,p1,p2 = (mesh.vertices[i].co for i in tri.vertices)
        du,dv = p1-base,p2-base
        normal = tri.normal
        base_mat = mesh.materials[tri.material_index]
        for x,y,k,l in zip(xx[inside],yy[inside],s[inside],t[inside]):
            pos = base+float(k)*du+float(l)*dv
            hit,n,index,_ = tree.ray_cast(pos+normal*.205,-normal,.34)
            mat = paints[index] if index is not None and n.dot(normal)>.18 else base_mat
            if mat==base_mat and (index is None or n.dot(normal)<=.18):
                n=normal
            bright = mat.name in luminous
            gain = 1.10 if bright else .68+.39*max(0,n.dot(SUN))+.09*max(n.z,0)
            if not bright and hit is not None and n.dot(SUN)>.08:
                if tree.ray_cast(hit+n*.022,SUN,2.1)[2] is not None: gain*=.79
            pixels[y,x,:3]=colors[mat]*gain
            covered[y,x]=True


def bake_module(col, studio, graph):
    family,index=col['family'],col['variant']
    groups={}
    for obj in col.objects:
        if obj.type not in ('FONT','MESH'): continue
        part=next((s for s in ('L','R') if obj.name.startswith('Boarding leaf '+s)),None)
        key=f'{family}{index}'+(f'_Leaf{part}' if part else '')
        groups.setdefault(key,[]).append(obj)
    targets=[proxy(name,objects,studio) for name,objects in groups.items()]
    bpy.ops.object.select_all(action='DESELECT')
    for obj in targets: obj.select_set(True)
    bpy.context.view_layer.objects.active=targets[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(65),island_margin=.005)
    bpy.ops.object.mode_set(mode='OBJECT')
    pixels=np.ones((TEXELS,TEXELS,4),np.float32)
    pixels[:,:,:3]=.08
    covered=np.zeros((TEXELS,TEXELS),bool)
    for obj in targets:
        rasterize(obj,groups[obj.name],graph,pixels,covered)
    for _ in range(6):
        old=covered.copy()
        for shift in ((0,1),(0,-1),(1,0),(-1,0)):
            fill=~covered & np.roll(old,shift,(0,1))
            pixels[fill]=np.roll(pixels,shift,(0,1))[fill]
            covered|=fill
    image=bpy.data.images.new(f'{family}{index}_Paint',TEXELS,TEXELS,alpha=False)
    # Blender byte images accept encoded texels here. The glTF base-colour sampler decodes sRGB.
    rgb=np.clip(pixels[:,:,:3],0,1)
    pixels[:,:,:3]=np.where(rgb<=.0031308,12.92*rgb,1.055*np.power(rgb,1/2.4)-.055)
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    mat=bpy.data.materials.new(image.name)
    mat.use_nodes=True
    mat.use_backface_culling=True
    tex=mat.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image=image
    # The paint, metal shading, contact shadows and light strips are already in the atlas.
    glow=mat.node_tree.nodes.new('ShaderNodeBackground')
    mat.node_tree.links.new(tex.outputs['Color'],glow.inputs['Color'])
    output=next(n for n in mat.node_tree.nodes if n.type=='OUTPUT_MATERIAL')
    mat.node_tree.links.new(glow.outputs[0],output.inputs['Surface'])
    for obj in targets:
        obj.data.materials.clear()
        obj.data.materials.append(mat)
    return targets


def export():
    bpy.ops.wm.open_mainfile(filepath=str(ROOT/'art/models/Enemy_Dropship_High.blend'))
    studio=bpy.data.scenes.new('Boarding export')
    bpy.context.window.scene=studio
    modules=sorted((c for c in bpy.data.collections if c.get('family') in ('Bow','Bay','Drive')),key=lambda c:c.name)
    output=[]
    for col in modules:
        studio.collection.children.link(col)
        bpy.context.view_layer.update()
        result=bake_module(col,studio,bpy.context.evaluated_depsgraph_get())
        studio.collection.children.unlink(col)
        output.extend(result)
        print('Baked',col.name,flush=True)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in output: obj.select_set(True)
    assert len(output)==15
    bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/assets/models/boarding-ship.glb'),
        use_selection=True,export_format='GLB',export_yup=True,export_animations=False,
        export_texcoords=True,export_normals=False,export_cameras=False,export_lights=False)


if __name__=='__main__':
    export()
