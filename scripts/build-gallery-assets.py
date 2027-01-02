"""Rebuild original gallery props: blender -b --python scripts/build-gallery-assets.py.

Meters, Z up in Blender; GLB exports Y up. Geometry is merged by material
for inexpensive shared clones. No external asset downloads are required.
"""
import bpy
import math
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/assets'
SOURCE = ROOT / 'assets/blender'
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.context.preferences.filepaths.save_version = 0

def material(name, color, metal=0, rough=.5, emission=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    if emission:
        p.inputs['Emission Color'].default_value = (*color, 1)
        p.inputs['Emission Strength'].default_value = emission
    return m

bronze = material('Oil-rubbed bronze', (.115, .089, .063), .78, .48)
gold = material('Worn champagne brass', (.58, .389, .18), .72, .46)
stone = material('Blue limestone', (.24, .29, .31), 0, .86)
dark = material('Recessed slate', (.055, .085, .095), 0, .9)
opal = material('Honey opal', (1, .47, .12), .05, .32, 2.5)
for metal in (bronze, gold):
    attr = metal.node_tree.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'Recess patina'
    metal.node_tree.links.new(attr.outputs['Color'], metal.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
# Real image-backed stone detail survives GLB export (procedural shader nodes do not).
p = stone.node_tree.nodes.get('Principled BSDF')
uv = stone.node_tree.nodes.new('ShaderNodeTexImage')
uv.image = bpy.data.images.load(str(OUT / 'rock-color.jpg'))
stone.node_tree.links.new(uv.outputs['Color'], p.inputs['Base Color'])
n = stone.node_tree.nodes.new('ShaderNodeTexImage')
n.image = bpy.data.images.load(str(OUT / 'rock-normal.jpg'))
n.image.colorspace_settings.name = 'Non-Color'
normal = stone.node_tree.nodes.new('ShaderNodeNormalMap')
normal.inputs['Strength'].default_value = .35
stone.node_tree.links.new(n.outputs['Color'], normal.inputs['Color'])
stone.node_tree.links.new(normal.outputs['Normal'], p.inputs['Normal'])

def finish(obj, name, mat, bevel=0):
    obj.name = name
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new('Crafted edge bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = 1 if bevel <= .005 else 3
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
    for face in obj.data.polygons:
        face.use_smooth = True
    mod = obj.modifiers.new('Weighted corner normals', 'WEIGHTED_NORMAL')
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    if mat == opal:
        # Keep height in the second coordinate for the in-game glass shader.
        uv = obj.data.uv_layers.active
        for face in obj.data.polygons:
            mid = math.atan2(face.center.y, face.center.x) / math.tau
            for loop in face.loop_indices:
                co = obj.data.vertices[obj.data.loops[loop].vertex_index].co
                u = math.atan2(co.y, co.x) / math.tau
                uv.data[loop].uv = (u + round(mid - u), .5 + co.z / .386)
    else:
        scale = 1.6 if mat == stone else .56
        uv = obj.data.uv_layers.active or obj.data.uv_layers.new(name='Surface')
        for face in obj.data.polygons:
            axis = max(range(3), key=lambda k: abs(face.normal[k]))
            axes = [k for k in range(3) if k != axis]
            for loop in face.loop_indices:
                co = obj.matrix_world @ obj.data.vertices[obj.data.loops[loop].vertex_index].co
                uv.data[loop].uv = (co[axes[0]]/scale, co[axes[1]]/scale)
    if mat in (bronze, gold):
        tint = obj.data.color_attributes.new(name='Recess patina', type='FLOAT_COLOR', domain='CORNER')
        for face in obj.data.polygons:
            # Sheltered downward faces darken; upper edges retain rubbed highlights.
            shade = .57 if face.normal.z < -.25 else .94 if face.normal.z > .4 else .80
            for loop in face.loop_indices:
                co = obj.data.vertices[obj.data.loops[loop].vertex_index].co
                wear = .035*math.sin(co.x*97+co.y*71+co.z*39)
                tint.data[loop].color = ((shade+wear)*mat.diffuse_color[0], (shade+wear)*mat.diffuse_color[1], (shade*.94+wear)*mat.diffuse_color[2], 1)
    return obj

def cone(name, z, r1, r2, depth, mat, x=0, y=0, vertices=64, bevel=.008):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=r2,
                                  depth=depth, location=(x, y, z))
    return finish(bpy.context.object, name, mat, bevel)

def box(name, loc, size, mat, bevel=.01):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(o, name, mat, bevel)

def tube(name, points, radius, mat):
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = radius
    curve.bevel_resolution = 3
    spline = curve.splines.new('POLY')
    spline.points.add(len(points)-1)
    for p, co in zip(spline.points, points):
        p.co = (*co, 1)
    o = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target='MESH')
    return finish(o, name, mat)

def export(name):
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for mat in {o.data.materials[0] for o in meshes}:
        bpy.ops.object.select_all(action='DESELECT')
        group = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.data.materials[0] == mat]
        for o in group:
            o.select_set(True)
        bpy.context.view_layer.objects.active = group[0]
        bpy.ops.object.join()
        group[0].name = name + ' — ' + mat.name
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=str(OUT / (name + '.glb')), export_format='GLB',
                              use_selection=True, export_yup=True, export_meshopt_compression_enable=True)
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE / (name + '.blend')), compress=True)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)

# A forged arm with a joined, tapered return scroll and a collared post.
for z, a, b, h, mat in [(.06,.26,.26,.12,stone),(.16,.19,.15,.08,bronze),
                        (.225,.15,.094,.05,bronze),(.334,.094,.065,.17,bronze),
                        (1.36,.052,.041,1.9,bronze),(2.34,.066,.066,.06,bronze)]:
    cone('Turned post',z,a,b,h,mat,vertices=32)
for z, r in [(.197,.154),(.259,.1),(.403,.072),(.441,.057),(2.23,.049),(2.30,.06),(2.37,.066)]:
    cone('Rolled collar',z,r,r,.017,gold,vertices=32,bevel=.005)
for i in range(10):
    a = i * math.tau / 10
    tube('Post fluting',[(.051*math.cos(a),.051*math.sin(a),.44),
                         (.042*math.cos(a),.042*math.sin(a),2.25)],.0045,bronze)
points = [(.37-.37*math.cos(t),0,2.32+.48*math.sin(t))
          for t in [i*math.pi/64 for i in range(65)]]
tube('Swan neck',points,.031,bronze)
scroll = [(.016,0,2.17),(.045,0,2.31),(.092,0,2.438)]
for i in range(81):
    t = i * math.pi * 2.34 / 80
    r = .252 * (1 - .86*i/80)
    scroll.append((.344-r*math.cos(t),0,2.438+r*math.sin(t)))
tube('Inner scroll',scroll,.012,bronze)
tube('Scroll tie',[(.307,0,2.63),(.307,0,2.806)],.014,gold)
cone('Suspension',2.322,.036,.027,.1,bronze,x=.74,vertices=24)
# The overhanging copper hood shelters a pierced chimney. Thin beads pick
# out its seams. Leave open air between the vent struts and the inner flue.
for z,r1,r2,h,mat in [(1.58,.011,.037,.066,bronze),(1.63,.037,.07,.041,gold),
                      (1.69,.066,.211,.08,bronze),(1.733,.213,.219,.014,gold),
                      (1.754,.219,.199,.029,bronze),(1.951,.174,.174,.386,opal),
                      (2.148,.197,.213,.024,bronze),(2.164,.221,.221,.01,gold),
                      (2.18,.254,.25,.023,bronze),(2.191,.258,.256,.008,gold),
                      (2.227,.256,.104,.066,bronze),(2.28,.067,.062,.045,bronze),
                      (2.308,.113,.045,.028,bronze),(2.328,.051,.039,.017,gold)]:
    cone('Lantern housing',z,r1,r2,h,mat,x=.74,vertices=8,bevel=min(.004,h*.24))
for i in range(8):
    a = i*math.tau/8
    def point(r,z):
        return (.74+r*math.cos(a),r*math.sin(a),z)
    tube('Canopy seam',[point(.254,2.193),point(.101,2.26)],.004,bronze)
    tube('Vent strut',[point(.092,2.25),point(.092,2.297)],.009,bronze)
    tube('Cage mullion',[point(.181,1.75),point(.181,2.15)],.012,bronze)
    for z in [1.78,2.12]:
        x,y,_ = point(.181,z)
        cone('Ferrule',z,.016,.016,.018,gold,x=x,y=y,vertices=10,bevel=.002)
    # Bent wire gallery around each panel.
    x,y,z = point(.181,2.036)
    end = (.74+.181*math.cos(a+math.pi/4),.181*math.sin(a+math.pi/4))
    tube('Arched light guard',[(x+(end[0]-x)*t/10,y+(end[1]-y)*t/10,
                               z+.074*math.sin(math.pi*t/10)) for t in range(11)],.0038,bronze)
export('keeper-lantern')

# An octagonal carved pedestal with inset panels, brass fillets and a stepped cornice.
for z,r1,r2,h,mat in [(.055,.82,.82,.11,stone),(.145,.79,.72,.07,stone),
                     (.205,.7,.7,.05,dark),(.25,.69,.58,.06,stone),
                     (.64,.55,.49,.72,stone), (1.025,.5,.59,.07,stone),
                     (1.077,.61,.61,.025,gold),(1.12,.64,.66,.06,stone),
                     (1.185,.69,.69,.07,stone),(1.23,.67,.64,.02,dark)]:
    cone('Carved octagonal courses',z,r1,r2,h,mat,vertices=8,bevel=.012)
for i in range(8):
    a = (i+.5)*math.tau/8
    # Follow the taper of the drum so the lower edge stays proud.
    normal = Vector((math.cos(a), math.sin(a), 0))
    center = normal * .491 + Vector((0,0,.66))
    o = box('Inset slate panel',center,(.02,.269,.48),dark,.009)
    o.rotation_euler = (0,.077,a)
    for side in [-1,1]:
        tangent = Vector((-math.sin(a),math.cos(a),0)) * side*.145
        o = box('Panel fillet',center+tangent,(.024,.014,.507),gold,.004)
        o.rotation_euler = (0,.077,a)
        z = side*.246
        o = box('Panel bead',center+Vector((0,0,z))-normal*(z*.077),
                (.024,.289,.014),gold,.003)
        o.rotation_euler = (0,.077,a)
    # Compass inlay centred on the inset.
    for angle, length in [(0,.18),(math.pi/2,.12),(math.pi/4,.085),(-math.pi/4,.085)]:
        o = box('Compass rays',center+normal*.014,(.013,.014,length),gold,.004)
        o.rotation_euler = (angle,.077,a)
    o = box('Compass boss',center+normal*.022,(.026,.055,.055),gold,.008)
    o.rotation_euler = (math.pi/4,.077,a)
# Seat the frame behind the plaque, leaving its aspect-dependent upper edge free.
for x in [-.34, .34]:
    box('Easel heel',(x,.04,1.379),(.055,.065,.298),bronze,.009)
    box('Easel collar',(x,.04,1.471),(.079,.096,.028),gold,.006)
export('gallery-plinth')

# A pressed laurel spray follows each mitre. Two curved halves meet in
# a ridge so light moves across the leaf as the visitor approaches.
for vertical in [False, True]:
    def orient(x, y, z):
        return (y, x, z) if vertical else (x, y, z)

    vein = [orient(.073 - i*.026, .073 + .005*math.sin(i*.52), .093) for i in range(9)]
    tube('Corner leaf vein', vein, .0038, gold)
    for sign in [-1, 1]:
        for i in range(5):
            verts, faces = [], []
            for j in range(6):
                t = j/5
                x = .061 - i*.036 - t*.053
                w = math.sin(t*math.pi)
                y = .074 + sign*t*(.022 + .012*w)
                for k in [-1, 0, 1]:
                    verts.append(orient(x, y + .009*k*(w+.02), .093 + w*(.011 - .007*abs(k))))
                if j:
                    for k in [j*3, j*3+1]:
                        face = (k-3, k-2, k+1, k)
                        faces.append(face[::-1] if vertical else face)
            mesh = bpy.data.meshes.new('Laurel')
            mesh.from_pydata(verts, [], faces)
            mesh.update()
            leaf = bpy.data.objects.new('Laurel', mesh)
            bpy.context.collection.objects.link(leaf)
            finish(leaf, 'Laurel', gold)
ornament=box('Corner diamond',(.073,.073,.095),(.06,.06,.025),gold,.008)
ornament.rotation_euler.z=math.pi/4
for o in list(bpy.context.scene.objects):
    if o.type == 'MESH':
        # Bake before the global rotation so the kit retains a zero corner origin.
        bpy.context.view_layer.objects.active=o
        bpy.ops.object.select_all(action='DESELECT');o.select_set(True)
        bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
        o.rotation_euler.x=math.pi/2
export('gallery-frame-corner')

# A reusable studio scene also provides a quick honest geometry/material review.
for name, x in [('keeper-lantern',-1),('gallery-plinth',1)]:
    bpy.ops.import_scene.gltf(filepath=str(OUT / (name+'.glb')))
    for o in bpy.context.selected_objects:
        if o.parent is None:
            o.location.x += x
box('Studio floor',(0,0,-.08),(200,200,.1),dark)
world = bpy.context.scene.world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (.12,.16,.2,1)
world.node_tree.nodes['Background'].inputs[1].default_value = .4
for loc,power,color,size in [((1,-4,5),950,(1,.8,.59),4),((-3,1,4),1200,(.52,.72,1),3),((3,3,3),800,(1,.9,.7),2)]:
    bpy.ops.object.light_add(type='AREA',location=loc)
    o=bpy.context.object
    o.data.energy=power
    o.data.color=color
    o.data.shape='DISK'
    o.data.size=size
    o.rotation_euler=(Vector((0,0,1.2))-o.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(4,-7,3.8))
camera=bpy.context.object
camera.rotation_euler=(Vector((0,0,1.35))-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.type='ORTHO'
camera.data.ortho_scale=4.8
scene=bpy.context.scene
scene.camera=camera
scene.render.engine='CYCLES'
scene.cycles.samples=32
scene.cycles.use_denoising=True
scene.render.resolution_x=1400
scene.render.resolution_y=1200
scene.render.resolution_percentage=100
scene.render.filepath=str(SOURCE/'props-preview.png')
bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/'props-studio.blend'))
bpy.ops.render.render(write_still=True)
