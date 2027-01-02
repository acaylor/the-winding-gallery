"""Moulded stone arches and two-sided wing gates. Metres, Z up.
blender -b --factory-startup --python scripts/build-gallery-architecture.py
"""

import runpy
import sys
from math import cos, pi, sin, tau
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/assets'
SOURCE = ROOT / 'assets/blender'
sys.path.insert(0, str(ROOT / 'scripts'))
from sky_mesh import Mesh, surface, tint

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
rand = Random(71).uniform

LIME = (0.79, 0.755, 0.71)
CHALK = (0.97, 0.92, 0.835)
SLATE = (0.164, 0.195, 0.222)
JOINT = (0.068, 0.057, 0.05)
BRONZE = (0.29, 0.151, 0.062)
GOLD = (0.68, 0.393, 0.127)


def block(x, z, w, d, h, color=LIME, bevel=0.023, *, y=0, target=None):
    """Chamfered ashlar. Darken the bedding surfaces and wear the exposed corners."""
    mesh = target or stone
    if mesh is stone:
        cuts.add(len(mesh.faces))
    u, v = w/2, d/2
    b = min(bevel, h*0.32, u*0.41, v*0.41)
    corners = [rand(0.76, 1.38)*b for _ in range(4)]
    prev = []
    for dz, inset, shade in [(-h/2, b, 0.49), (b-h/2, 0, 0.89),
                              (h/2-b, 0, 1), (h/2, b, 0.76)]:
        a, c = u-inset, v-inset
        ring = []
        for i, (sx, sy) in enumerate([(-1,-1), (1,-1), (1,1), (-1,1)]):
            cut = min(corners[i]*rand(0.71, 1.25), a*0.76, c*0.76)
            pair = [(a, c-cut), (a-cut, c)]
            for dx, dy in (pair if sx == sy else pair[::-1]):
                ring.append(mesh.point((x+sx*dx, y+sy*dy, z+dz), tint(color, shade*rand(0.87, 1.06))))
        if prev:
            mesh.bridge(prev, ring)
        else:
            mesh.faces.append(tuple(reversed(ring)))
        prev = ring
    mesh.faces.append(tuple(prev))


def compass(x, y, z, radius):
    """Eight cut rays in a bronze bezel on the face of each pier."""
    sign = 1 if y > 0 else -1
    stone.beam((x, y-sign*0.025, z), (x, y+sign*0.024, z), radius, SLATE, 24)
    metal.arc(x, y+sign*0.024, z, radius*0.94, 0.012, GOLD, steps=32)
    center = metal.point((x, y+sign*0.089, z), GOLD)
    rim = []
    for j in range(16):
        a = j*tau/16
        r = radius*(0.33 if j % 2 else 0.64 if j % 4 else 0.92)
        rim.append(metal.point((x+r*cos(a), y+sign*0.028, z+r*sin(a)), BRONZE if j % 2 else GOLD))
    for j in range(16):
        metal.faces.append((center, rim[j-1], rim[j]) if sign < 0 else (center, rim[j], rim[j-1]))


def pillar(x, height, width):
    # Tie the stepped corbels into the 2.8 m half-width of the path.
    side = 1 if x > 0 else -1
    for k in range(3):
        reach = abs(x) + width/2 + 0.23 - k*0.27
        block(side*(2.5+reach)/2, -0.133-k*0.26, reach-2.5, 1.41-k*0.13, 0.27,
              tint(SLATE, 1.32-k*0.28), 0.046)
    block(x, 0.117, width+0.34, 1.19, 0.25, tint(LIME, 0.61), 0.044)
    block(x, 0.28, width+0.21, 1.08, 0.11, CHALK)
    block(x, 0.35, width+0.09, 0.99, 0.061, SLATE)
    base, top = 0.37, height-0.24
    block(x, (top+base)/2, width-0.06, 0.79, top-base+0.03, JOINT)
    count = round((top-base)/0.37)
    step = (top-base)/count
    for i in range(count):
        block(x, base+(i+0.5)*step, width, 0.86, step-0.009,
              tint(LIME, rand(0.63, 0.92)), rand(0.014, 0.033))
    block(x, height-0.217, width+0.17, 1.06, 0.099, CHALK)
    block(x, height-0.146, width+0.22, 1.11, 0.066, SLATE)
    block(x, height-0.061, width+0.41, 1.28, 0.134, CHALK)
    for sign in (-1, 1):
        # Paired engaged shafts stop below the abacus. Their feet are
        # darker where dirt collects against the projecting plinth.
        for s in (-1, 1):
            u, v = x+s*(width/2-0.056), sign*0.425
            stone.turn(u, v, [(base-0.03, 0.117), (base+0.047, 0.132), (base+0.09, 0.106),
                              (base+0.12, 0.087), (top-0.19, 0.078), (top-0.13, 0.096),
                              (top-0.074, 0.113), (top-0.038, 0.158), (top, 0.158)], CHALK, 12)
            for h in (base+0.108, top-0.165):
                metal.turn(u, v, [(h-0.012, 0.093), (h, 0.107), (h+0.011, 0.096)], BRONZE)
        center = (top+base)/2
        if height > 2:
            block(x, center, 0.41, 0.064, top-base-0.36, SLATE, y=0.447*sign)
            for s in (-1, 1):
                block(x+s*0.167, center, 0.018, 0.018, top-base-0.51, BRONZE,
                      y=0.482*sign, target=metal)
                tip = center+s*1.03
                metal.beam((x, 0.488*sign, center), (x, 0.488*sign, tip), 0.019, GOLD, 4)
                metal.turn(x, 0.488*sign, [(tip-0.11, 0.001), (tip, 0.049),
                                           (tip+0.11, 0.001)], GOLD, 6)
        compass(x, sign*(0.482 if height > 2 else 0.433), center, 0.222)


def arch():
    for x in (-4.1, 4.1):
        pillar(x, 1.435, 0.895)

    # Each voussoir has a recessed frieze, two moulded lips, and a deep
    # archivolt on both faces. Cut the crown stone proud of its neighbours.
    count = 19
    for i in range(count):
        cuts.add(len(stone.faces))
        key = i == count//2
        inner = 3.619 if key else 3.70+rand(-0.012, 0.012)
        outer = 4.738 if key else 4.55+rand(-0.012, 0.012)
        shade = rand(0.75, 1.03)
        # Radius, half-depth and local occlusion. Start at the soffit
        # and trace the front moulding out to the extrados.
        profile = [
            (inner, 0.377, 0.67), (inner+0.038, 0.455, 0.95), (3.775, 0.475, 1.15),
            (3.803, 0.512, 1.14), (3.858, 0.512, 1.04), (3.891, 0.449, 0.8),
            (3.912, 0.411, 0.48), (4.289, 0.411, 0.46), (4.321, 0.438, 0.61),
            (4.338, 0.494, 1.14), (4.394, 0.494, 1.16), (4.409, 0.453, 0.59),
            (4.433, 0.453, 0.65), (4.473, 0.524, 1.13), (outer-0.036, 0.524, 1.04),
            (outer, 0.446, 0.87)
        ]
        profile = [(r, -d, t) for r, d, t in profile] + profile[::-1]
        prev = []
        for u, bevel in [(0.011, True), (0.054, False), (0.5, False), (0.946, False), (0.989, True)]:
            a = (i+u)*pi/count
            ring = []
            for r, d, t in profile:
                if bevel:
                    r += (4.1-r)*rand(0.041, 0.093)
                    d *= rand(0.923, 0.962)
                tone = t*shade*(0.39 if bevel else rand(0.84, 1.05))
                ring.append(stone.point((r*cos(a), d, 1.4+r*sin(a)), tint(LIME, tone)))
            if prev:
                stone.bridge(prev, ring)
            else:
                stone.faces.append(tuple(reversed(ring)))
            prev = ring
        stone.faces.append(tuple(prev))

    # A continuous dark joint behind the voussoirs stops slivers of sky
    # from shining through when the player stands underneath.
    prev = []
    for i in range(count*3+1):
        a = i*pi/(count*3)
        ring = [stone.point((r*cos(a), d, 1.4+r*sin(a)), JOINT)
                for r, d in [(3.742,-0.367), (4.514,-0.367), (4.514,0.367), (3.742,0.367)]]
        if prev:
            stone.bridge(prev, ring)
        prev = ring
    for sign in (-1, 1):
        compass(0, 0.531*sign, 5.973, 0.132)


def waygate():
    # Recess the name bed behind the runtime panels at +/-0.52 m. Open
    # the end bays around the two existing lights at x=+/-3.5, z=4.19.
    for x in (-3.5, 3.5):
        pillar(x, 3.60, 0.91)
        block(x, 3.68, 1.32, 1.28, 0.19, LIME)
        block(x, 4.55, 1.27, 1.21, 0.18, CHALK)
        block(x, 4.68, 1.02, 0.98, 0.13, SLATE)
        stone.turn(x, 0, [(4.71, 0.46), (4.82, 0.36), (4.91, 0.23)], LIME, 8)
        metal.turn(x, 0, [(4.87, 0.24), (5.01, 0.091), (5.14, 0.15),
                          (5.31, 0.033), (5.52, 0.006)], BRONZE, 12)
        for side in (-1, 1):
            block(x+side*0.453, 4.115, 0.235, 0.952, 0.714)
        metal.turn(x, 0, [(3.76, 0.32), (3.84, 0.328), (3.92, 0.236)], BRONZE, 16)
        metal.turn(x, 0, [(4.37, 0.238), (4.425, 0.323), (4.5, 0.26)], BRONZE, 16)
        for i in range(8):
            a = i*tau/8
            metal.turn(x+0.248*cos(a), 0.248*sin(a), [(3.88, 0.024), (4.41, 0.021)], BRONZE, 6)
        glass.turn(x, 0, [(3.889, 0.214), (4.14, 0.24), (4.398, 0.216)], (1, 0.65, 0.21), 24)

    block(0, 4, 6.09, 0.83, 0.73, JOINT)
    for i in range(9):
        block((i-4)*0.68, 4, 0.669, 0.936, 0.74, tint(LIME, rand(0.61, 1)))
    block(0, 3.6, 6.51, 1.02, 0.13)
    block(0, 3.52, 6.19, 0.88, 0.066, SLATE)
    block(0, 4.4, 6.41, 1.079, 0.135)
    block(0, 4.49, 6.61, 1.16, 0.087, CHALK)
    block(0, 4.567, 6.34, 1.046, 0.086, SLATE)
    for side in (-1, 1):
        block(0, 4, 5.18, 0.041, 0.667, SLATE, y=side*0.482)
        for z in (3.681, 4.319):
            block(0, z, 5.23, 0.018, 0.022, GOLD, y=side*0.503, target=metal)
        for x in (-2.818, 2.818):
            compass(x, side*0.471, 4, 0.172)
        for i in range(-12, 13):
            block(i*0.218, 3.472, 0.12, 0.155, 0.102, CHALK, 0.009, y=side*0.35)


# Supply the colour and mineral maps once in the browser. Link the same
# maps in the editable files after exporting the lightweight models.
limestone = runpy.run_path(str(ROOT/'scripts/gallery-stone.py'))['limestone'](0.39)
nodes = limestone.node_tree.nodes
links = limestone.node_tree.links
albedo = nodes['Principled BSDF'].inputs['Base Color']
mix = nodes.new('ShaderNodeMixRGB')
mix.blend_type = 'MULTIPLY'
mix.inputs[0].default_value = 1
links.new(albedo.links[0].from_socket, mix.inputs[1])
links.new(nodes.new('ShaderNodeVertexColor').outputs['Color'], mix.inputs[2])
links.new(mix.outputs['Color'], albedo)
brass = surface('Worn champagne brass', 0.76, 0.42)
brass.node_tree.links.new(brass.node_tree.nodes.new('ShaderNodeVertexColor').outputs['Color'],
                          brass.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
masonry = surface('Carved limestone', rough=0.93)
light = surface('Gate glass')
bsdf = light.node_tree.nodes['Principled BSDF']
bsdf.inputs['Emission Color'].default_value = (1, 0.4, 0.075, 1)
bsdf.inputs['Emission Strength'].default_value = 2.6
studio = []
for name, build, shift in [('gallery-arch', arch, -5.2), ('gallery-waygate', waygate, 5.2)]:
    stone, metal, glass = Mesh(), Mesh(), Mesh()
    cuts = set()
    build()
    parts = [stone.finish(name+'-stone', masonry, project_uv=True, tile=1.41),
             metal.finish(name+'-metal', brass, project_uv=True, tile=0.56)]
    # Break the grain at a joint, keeping the projection continuous
    # across the bevels of each individual block.
    data = parts[0].data
    uv = data.uv_layers.active.data
    for face in data.polygons:
        if face.index in cuts:
            offset = Vector((rand(0, 1), rand(0, 1)))
        for loop in face.loop_indices:
            uv[loop].uv += offset
    if glass.faces:
        parts.append(glass.finish('gate-glass', light))
    bpy.ops.export_scene.gltf(filepath=str(OUT / (name+'.glb')), export_format='GLB',
                              export_yup=True, export_vertex_color='ACTIVE',
                              export_meshopt_compression_enable=True)
    parts[0].data.materials[0] = limestone
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE / (name+'.blend')), compress=True)
    for obj in parts:
        bpy.context.collection.objects.unlink(obj)
        obj.location.x = shift
        studio.append(obj)

for obj in studio:
    bpy.context.collection.objects.link(obj)

scene = bpy.context.scene
scene.world = bpy.data.worlds.new('Evening')
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.12,.16,.2,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.45
for loc,power,color,size in [((0,-8,12),3500,(1,.8,.59),9),((-8,2,10),3000,(.52,.72,1),8)]:
    bpy.ops.object.light_add(type='AREA',location=loc)
    o=bpy.context.object
    o.data.energy=power
    o.data.color=color
    o.data.shape='DISK'
    o.data.size=size
    o.rotation_euler=(Vector((0,0,2))-o.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(11,-27,12))
scene.camera=bpy.context.object
scene.camera.rotation_euler=(Vector((0,0,2.7))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=22
scene.render.engine='CYCLES'
scene.cycles.samples=16
scene.cycles.use_denoising=True
scene.render.resolution_x=1800
scene.render.resolution_y=900
scene.render.resolution_percentage=100
scene.render.filepath=str(SOURCE/'architecture-preview.png')
bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/'architecture-studio.blend'), compress=True)
bpy.ops.render.render(write_still=True)
