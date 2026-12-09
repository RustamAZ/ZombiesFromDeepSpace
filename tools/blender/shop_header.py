"""Copy the authored shop sign and its text anchor into the mobile wall collection."""
import bpy


def install_header(source, destination, housing, prefix):
    def copy_part(suffix, data, parent):
        original = source.objects[prefix + suffix]
        part = bpy.data.objects.new(prefix + suffix + '_LP', data)
        destination.objects.link(part)
        part.parent = parent
        part.matrix_basis = original.matrix_basis.copy()
        return part

    enamel = bpy.data.materials.get('Baked shop header enamel')
    if enamel is None:
        enamel = bpy.data.materials.new('Baked shop header enamel')
        enamel.use_nodes = True
        nodes = enamel.node_tree.nodes
        color = nodes.new('ShaderNodeVertexColor')
        color.layer_name = 'Enamel'
        output = next(n for n in nodes if n.type == 'OUTPUT_MATERIAL')
        enamel.node_tree.links.new(color.outputs['Color'], output.inputs['Surface'])
    plate = source.objects[prefix + '_HeaderPlate'].data.copy()
    plate.materials.clear()
    plate.materials.append(enamel)
    plate.polygons.foreach_set('material_index', [0] * len(plate.polygons))
    frame = copy_part('_HeaderPlate', plate, housing)
    anchor = copy_part('_HeaderAnchor', None, frame)
    anchor.empty_display_size = .09

    ink = bpy.data.materials.get('Shop header preview ink')
    if ink is None:
        ink = bpy.data.materials.new('Shop header preview ink')
        ink.diffuse_color = (1, .91, .76, 1)
    for suffix in ['_HeaderTitle', '_HeaderSubtitle']:
        glyphs = source.objects[prefix + suffix].data.copy()
        glyphs.materials.clear()
        glyphs.materials.append(ink)
        copy_part(suffix, glyphs, anchor)['previewOnly'] = True
