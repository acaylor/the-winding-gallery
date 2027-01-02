"""Rebuild the floating observatory, arch tracery and bridge garden.
blender --background -noaudio --factory-startup --python scripts/build-sky-garden.py

Dimensions are metres, with Z up. Each named object is a reusable part.
The meshes share a vertex palette with painted cavity and height shading.
"""

import sys
from itertools import pairwise
from math import cos, pi, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "scripts"))
from meadow import groundcover, meadow
from sky_dial import HUB, compass, star_dial
from sky_islands import headland, spillway
from sky_masonry import BRONZE, COPPER, IRON, LIME, SLATE, Building, polar
from sky_mesh import Mesh, surface, tint

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0


stone = surface("Moonstone", rough=0.91)
copper = surface("Verdigris copper", 0.47, 0.62)
brass = surface("Sun brass", 0.68, 0.31)
light = surface("Candlelight")
rock = surface("Basalt", rough=0.95)
grove = surface("Mountain forest", rough=0.96)
grove.use_backface_culling = False
leaves = surface("Meadow")
leaves.use_backface_culling = False
flowers = surface("Bellflowers")
flowers.use_backface_culling = False
gold = (0.52, 0.31, 0.119)
opal = (1, 0.45, 0.09)

crag, treeline = Mesh(), Mesh()
main_angle, side_angle = 0.39, 2.58
headland(crag, treeline, 1237, 0, 8.1, 13.4, outlets=(main_angle, side_angle))
main_outlet = spillway(crag, main_angle, 8.04, 2.68, 406)
side_outlet = spillway(crag, side_angle, 8.62, 1.87, 612)
cliff = crag.finish("crag", rock, project_uv=True, tile=3.2)
cliff["mainOutlet"] = main_outlet
cliff["sideOutlet"] = side_outlet
treeline.finish("grove", grove, smooth=True)

# A tall observing room over a lower circular gallery. Keep the terrace
# inside the two stream sources (5.71 m from the centre).
house = Building(382)
masonry, gilding, glass = house.wall, house.metal, house.glass
house.courses(0, 0, 5.41, -0.86, 0.43, 36, 4, SLATE)
house.cornice(0, 0, 5.41, 0.42, 36)
house.courses(0, 0, 4.38, 0.51, 1.07, 32, 2)
house.arcade(0, 0, 4.38, 1.06, 3.07, 24)
house.cornice(0, 0, 4.38, 3.06, 24)
house.roof(0, 0, [(3.2, 4.67), (3.32, 4.44), (4.28, 2.61)], 32)
house.courses(0, 0, 2.84, 3.8, 4.69, 22, 3)
house.arcade(0, 0, 2.86, 4.66, 7.76, 14, wide=True)
house.cornice(0, 0, 2.86, 4.65, 14)
house.cornice(0, 0, 2.91, 7.74, 28)
house.arcade(0, 0, 2.97, 7.81, 9.37, 24)
house.cornice(0, 0, 2.99, 9.37, 24)

# Sloped buttresses between the tall lancets, with a little pinnacled
# lantern at each alternate pier of the open parapet.
for i in range(14):
    a = i*tau/14
    x, y, _ = polar(2.86, a, 0)
    masonry.turn(x, y, [(3.8, 0.39), (4.56, 0.27), (4.86, 0.16),
                        (7.34, 0.12), (7.7, 0.23)], tint(LIME, 0.75), 8)
    x, y, _ = polar(3.04, a, 0)
    masonry.turn(x, y, [(7.48, 0.085), (7.89, 0.17), (8.03, 0.115),
                        (8.61, 0.082), (8.68, 0.154)], SLATE, 8)
    gilding.turn(x, y, [(8.67, 0.16), (8.84, 0.07), (9.15, 0.006)], BRONZE, 8)
    if not i % 2:
        glass.turn(x, y, [(8.7, 0.069), (8.78, 0.104), (8.89, 0.01)], opal, 6)

for a, r, height in [(0.06, 1.05, 7.31), (1.13, 0.87, 5.62), (2.35, 1.02, 6.94),
                     (3.22, 0.78, 4.34), (4.46, 0.91, 5.18), (5.55, 0.81, 4.05)]:
    x, y, _ = polar(4.37, a, 0)
    house.turret(x, y, r, height)

# A real opening between the ribs, with dark inner lining and raised
# running rails on either side of the telescope.
dome = [(9.52 + 2.83*sin(i*1.48/12), 3.19*cos(i*1.48/12)) for i in range(13)]
house.roof(0, 0, dome, 24, opening=(14, 15))
masonry.turn(0, 0, [(z, r*0.91) for z, r in dome], IRON, 40)
for i in range(0, 24, 2):
    rib = [polar(r+0.015, i*tau/24, z) for z, r in dome]
    for p, q in pairwise(rib):
        gilding.beam(p, q, 0.088 if i in (14, 16) else 0.042, BRONZE, 5)
    if i in (14, 16):
        for p, q in pairwise(rib):
            face = [p, q, q-Vector((0, 0, 0.43)), p-Vector((0, 0, 0.43))]
            gilding.face(face if i == 16 else face[::-1], IRON)

axis = polar(cos(0.56), 15*tau/24, sin(0.56))
pivot = Vector((0, 0, 9.58))
for start, end, radius, color in [
    (2.32, 4.38, 0.44, SLATE), (3.01, 3.24, 0.53, BRONZE),
    (4.32, 4.51, 0.53, BRONZE), (4.47, 5.51, 0.49, COPPER),
    (5.37, 5.61, 0.55, BRONZE), (5.6, 5.63, 0.459, IRON),
    (5.62, 5.65, 0.409, (0.023, 0.058, 0.128)),
]:
    gilding.beam(pivot+axis*start, pivot+axis*end, radius, color, 24)

# Convex objective and the smaller parallel finder above it.
up = Vector((0, 0, 1))
across = up.cross(axis).normalized()
above = axis.cross(across)
for t in (3.48, 4.11):
    p = pivot+axis*t
    gilding.beam(p, p+above*0.69, 0.052, BRONZE, 8)
    gilding.beam(p+above*0.65, p+above*0.65+axis*0.07, 0.127, gold, 10)
finder = pivot+above*0.65
gilding.beam(finder+axis*3.27, finder+axis*4.49, 0.085, IRON, 12)
gilding.beam(finder+axis*4.46, finder+axis*4.57, 0.111, gold, 12)
prev = []
for d, r in [(5.644, 0.401), (5.684, 0.28), (5.7, 0.112)]:
    ring = []
    for i in range(24):
        a = i*tau/24
        p = pivot + axis*d + (across*cos(a) + above*sin(a))*r
        ring.append(gilding.point(p, tint((0.035, 0.16, 0.283), 0.67+0.53*sin(a))))
    if prev:
        gilding.bridge(prev, ring)
    prev = ring
gilding.faces.append(tuple(prev))

# An inclined armillary sphere crowns the dome. Its meridian echoes
# the large dial on the next island.
gilding.turn(0, 0, [(12.22, 0.55), (12.4, 0.55), (12.54, 0.29),
                    (12.81, 0.17), (12.91, 0.28)], BRONZE, 24)
for r, tilt, az in [(1.43, 0, 0), (1.24, 0.28, 1.27), (1.55, 1.09, -0.59)]:
    def rim(a, r=r, az=az, tilt=tilt):
        return polar(r*cos(a), az, 14.18+r*sin(a)*cos(tilt)) + polar(r*sin(a)*sin(tilt), az+pi/2, 0)
    for j in range(48):
        gilding.beam(rim(j*tau/48), rim((j+1)*tau/48), 0.046, gold, 5)
        if not tilt and j % 2 == 0:
            p = rim(j*tau/48)
            gilding.beam(p, p.lerp(Vector((0, 0, 14.18)), 0.11 if j % 6 else 0.19), 0.031, gold)
compass(gilding, glass, Vector((0, 0, 14.18)), 0.273)
star_dial(stone, brass, light)
masonry.finish("observatory", stone, project_uv=True, tile=1.6)
gilding.finish("meridian", copper, project_uv=True, tile=1.55)
glass.finish("windows", light)

# Circular beads and rolled edges catch highlights on the eaves. A dark
# cast iron body surrounds the glass, with small exposed brass reveals.
iron = (0.062, 0.071, 0.066)
bronze = (0.21, 0.123, 0.064)
brass_edge = (0.64, 0.374, 0.134)


def lantern(body, shade, x, z, scale, *, footlight=False):
    sides = 28 if footlight else 16

    def profile(mesh, coords, color, n=sides):
        mesh.turn(x, 0, [(z + h * scale, r * scale) for h, r in coords], color, n)

    profile(body, [(-0.191, 0.034), (-0.153, 0.092), (-0.15, 0.14),
                   (-0.138, 0.145), (-0.123, 0.128), (-0.116, 0.108)], bronze)
    profile(body, [(-0.154, 0.141), (-0.148, 0.145)], brass_edge)
    cap = [(0.119, 0.103), (0.139, 0.161), (0.154, 0.165), (0.165, 0.156)]
    if not footlight:
        cap.extend([(0.182, 0.107), (0.221, 0.062), (0.243, 0.051), (0.246, 0.032)])
    profile(body, cap, iron)
    profile(body, [(0.148, 0.166), (0.154, 0.166)], brass_edge)
    profile(body, [(0.239, 0.032), (0.248, 0.024), (0.262, 0.034),
                   (0.281, 0.027), (0.314, 0.005)], bronze, 10)
    for i in range(6):
        a = i * tau / 6
        radius = 0.111 * scale
        body.turn(x + radius * cos(a), radius * sin(a),
                  [(z + h * scale, w * scale) for h, w in
                   [(-0.128, 0.012), (-0.09, 0.007), (0.09, 0.007), (0.141, 0.011)]],
                  iron, 5)
    # Hot core and cooler, denser amber glass near the rolled edges.
    first = len(shade.points)
    profile(shade, [(-0.124, 0.084), (-0.092, 0.096), (-0.035, 0.101),
                    (0.02, 0.101), (0.103, 0.094), (0.134, 0.087)], opal)
    for k in range(first, len(shade.points)):
        _, _, pz = shade.points[k]
        t = (pz - z) / scale
        heat = max(0, 1 - abs(t + 0.018) * 7.6)
        shade.colors[k] = (0.48 + 0.5 * heat, 0.137 + heat * 0.57, 0.026 + heat**2 * 0.36, 1)


# A lunar cycle inset in the arch frieze. The terminator is the projection
# of a tilted semicircle. Reverse each face to read the cycle on the return walk.
trim, drops = Mesh(), Mesh()
for side in (-1, 1):
    for r, d in [(3.836, 0.516), (4.368, 0.499)]:
        trim.arc(0, side*d, 1.40, r, 0.019, bronze, 0, pi, 128)
    for i in range(19):
        a = (i+0.5)*pi/19
        x, z = 4.102*cos(a), 1.4+4.102*sin(a)
        if i % 2:
            # A dark, recessed roundel behind the opal.
            trim.beam((x, side*0.389, z), (x, side*0.439, z), 0.166, iron, 28)
            trim.arc(x, side*0.443, z, 0.156, 0.013, brass_edge, steps=32)
            phase = cos((9-i)*pi/10)
            direction = side if i > 9 else -side
            prev = []
            for j in range(21):
                theta = (j/20-0.5)*pi
                w = 0.125*cos(theta)*direction
                y = side*0.446
                row = [drops.point((x+u, y, z+0.125*sin(theta)),
                                   tint((0.87, 0.56, 0.253), 0.62+0.38*cos(theta)))
                       for u in (-phase*w, w)]
                if prev:
                    face = (prev[0], prev[1], row[1], row[0])
                    drops.faces.append(face if side*direction < 0 else face[::-1])
                prev = row
        else:
            # A small compass star separates each pair of moon phases.
            hub = drops.point((x, side*0.467, z), (1, 0.89, 0.48))
            rim = []
            for j in range(16):
                t = j*pi/8
                r = 0.033 if j % 2 else 0.076 if j % 4 else 0.128
                rim.append(drops.point((x+r*cos(t), side*0.412, z+r*sin(t)), (0.56, 0.214, 0.036)))
            for j in range(16):
                drops.faces.append((hub, rim[j-1], rim[j]) if side < 0 else (hub, rim[j], rim[j-1]))
        for sign in (-1, 1):
            u = sign*0.235
            cx, cz = x-u*sin(a), z+u*cos(a)
            trim.beam((cx, side*0.393, cz), (cx, side*0.433, cz), 0.024, brass_edge, 8)

for x, h in [(-2.88, 2.64), (0, 4.26), (2.88, 2.64)]:
    trim.turn(x, 0, [(h + 0.32, 0.013), (1.52 + (3.8**2 - x**2) ** 0.5, 0.013)], bronze, 6)
    lantern(trim, drops, x, h, 1.42)
    trim.turn(x, 0, [(h - 0.392, 0.006), (h - 0.30, 0.056), (h - 0.258, 0.05)], brass_edge, 10)
trim.finish("arch-tracery", brass, project_uv=True, tile=0.56)
drops.finish("arch-drops", light)

foot, flame = Mesh(), Mesh()
# The stone seat is level at local zero. A short tenon locates the casting.
foot.turn(0, 0, [(-0.044, 0.085), (0, 0.085), (0, 0.171), (0.009, 0.178),
                 (0.024, 0.178), (0.034, 0.168), (0.034, 0.116), (0.049, 0.112),
                 (0.055, 0.121), (0.061, 0.12), (0.082, 0.105),
                 (0.091, 0.104), (0.105, 0.087), (0.154, 0.082), (0.182, 0.061),
                 (0.385, 0.048), (0.408, 0.067), (0.432, 0.066), (0.449, 0.053),
                 (0.465, 0.085)], iron, 28)
for j in range(4):
    a = tau*(j+0.5)/4
    foot.turn(0.142*cos(a), 0.142*sin(a),
              [(0.033, 0.019), (0.039, 0.019), (0.04, 0.014),
               (0.051, 0.014), (0.054, 0.011)], bronze, 6)
for j in range(8):
    a = tau*j/8
    foot.beam((0.058*cos(a), 0.058*sin(a), 0.174),
              (0.046*cos(a), 0.046*sin(a), 0.394), 0.007, bronze, 5)
for h, r in [(0.087, 0.109), (0.153, 0.083), (0.422, 0.07)]:
    foot.turn(0, 0, [(h - 0.005, r), (h + 0.005, r)], brass_edge, 28)
lantern(foot, flame, 0, 0.635, 1, footlight=True)
# Spun copper rain cap with a rolled drip edge and six standing seams.
foot.turn(0, 0, [(0.799, 0.157), (0.811, 0.144), (0.845, 0.078),
                 (0.861, 0.061), (0.878, 0.051), (0.881, 0.032)], bronze, 28)
for j in range(6):
    a = tau*j/6
    foot.beam((0.151*cos(a), 0.151*sin(a), 0.808),
              (0.055*cos(a), 0.055*sin(a), 0.86), 0.004, brass_edge, 4)
# Smooth the turned metal around its axis while retaining the steps and
# sharp corners of the bolt heads and cast ribs.
casting = foot.finish("footlight", brass, smooth=True, project_uv=True, tile=0.56)
casting.data.set_sharp_from_angle(angle=pi/6)
flame.finish("shade", light, smooth=True)

# Keep the silhouette and cage in the distance. Both bodies fit the
# same opal insert and share a level flange at zero.
distant = Mesh()
distant.turn(0, 0, [(0, 0.178), (0.034, 0.178), (0.042, 0.116),
                    (0.104, 0.105), (0.18, 0.059), (0.402, 0.051),
                    (0.42, 0.071), (0.455, 0.062)], iron, 12)
distant.turn(0, 0, [(0.44, 0.04), (0.49, 0.145), (0.514, 0.112)], bronze, 12)
distant.turn(0, 0, [(0.754, 0.103), (0.78, 0.166), (0.801, 0.157),
                    (0.878, 0.045), (0.908, 0.034), (0.949, 0.005)], bronze, 12)
for j in range(6):
    a = tau*j/6
    x, y = 0.111*cos(a), 0.111*sin(a)
    distant.beam((x, y, 0.5), (x, y, 0.775), 0.009, iron, 4)
distant.finish("far-footlight", brass, project_uv=True, tile=0.56)

for far in (False, True):
    groundcover(leaves, far=far)
    for variant in range(2):
        meadow(variant, leaves, flowers, far=far)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(
    filepath=str(root / "public/assets/sky-garden.glb"),
    export_format="GLB",
    export_yup=True,
    export_extras=True,
    export_attributes=True,
    export_vertex_color="ACTIVE",
    export_meshopt_compression_enable=True,
)
# Separate reusable parts in the source scene after exporting at local origins.
for obj in bpy.context.scene.objects:
    if obj.name.startswith("far-"):
        obj.location.x = 23 if obj.name == "far-footlight" else 25 + int(obj.name[-1]) * 2
        obj.hide_render = True
        obj.hide_set(True)
    if obj.name.startswith("orbit"):
        obj.location.x = -16
        if obj.name == "orbit-wheel":
            obj.location.z = HUB
            obj.rotation_euler.x = 0.76
    if obj.name.startswith("arch-"):
        obj.location.x = 15
    if obj.name in ("shade", "footlight"):
        obj.location.x = 23
    if obj.name.startswith(("foliage-", "petals-", "groundcover-")):
        obj.location.x = 25 + int(obj.name[-1]) * 2
for mat in (stone, brass, copper, light, rock, grove, leaves, flowers):
    nodes = mat.node_tree.nodes
    palette = nodes.new("ShaderNodeVertexColor")
    palette.layer_name = "COLOR_0"
    inputs = nodes["Principled BSDF"].inputs
    mat.node_tree.links.new(palette.outputs["Color"], inputs["Base Color"])
    if mat == light:
        mat.node_tree.links.new(palette.outputs["Color"], inputs["Emission Color"])
        inputs["Emission Strength"].default_value = 3

bpy.ops.wm.save_as_mainfile(filepath=str(root / "assets/blender/sky-garden.blend"), compress=True)


def render_preview():
    """Stage the exported parts after saving, leaving the source at metre scale."""
    scene = bpy.context.scene
    # Keep the observatory central. Enlarge the small parts for inspection.
    for obj in scene.objects:
        if obj.name.startswith("orbit"):
            obj.location = (-17, 0, obj.location.z - 4)
            obj.rotation_euler.z = 0.25
        elif obj.name.startswith("arch-"):
            obj.location = (17, 0, 1)
            obj.scale *= 1.45
        elif obj.name in ("footlight", "shade"):
            obj.location = (17, 0, -6)
            obj.scale *= 5
        elif obj.name.startswith(("foliage-", "petals-", "groundcover-")):
            obj.location = (13.25 + int(obj.name[-1]) * 7.5, 0, -6)
            obj.rotation_euler.z = pi / 2
            obj.scale *= 3.8

    scene.world = bpy.data.worlds.new("Twilight")
    scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (
        0.015,
        0.026,
        0.075,
        1,
    )
    for pos, power, color in [
        ((-14, -18, 23), 14500, (1, 0.78, 0.54)),
        ((18, -12, 6), 8500, (0.60, 0.76, 1)),
        ((-5, 12, 14), 18000, (0.48, 0.64, 1)),
        ((-4, -12, -17), 3200, (0.5, 0.54, 1)),
    ]:
        bpy.ops.object.light_add(type="AREA", location=pos)
        lamp = bpy.context.object
        lamp.data.energy = power
        lamp.data.color = color
        lamp.data.size = 16
        lamp.rotation_euler = (-lamp.location).to_track_quat("-Z", "Y").to_euler()

    bpy.ops.object.camera_add(location=(0, -80, 13))
    scene.camera = bpy.context.object
    scene.camera.rotation_euler = (
        (Vector((0, 0, 1)) - scene.camera.location).to_track_quat("-Z", "Y").to_euler()
    )
    scene.camera.data.type = "ORTHO"
    scene.camera.data.ortho_scale = 51
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1800, 1280
    scene.render.resolution_percentage = 100
    scene.render.filepath = str(root / "assets/blender/sky-garden-preview.png")
    bpy.ops.render.render(write_still=True)


render_preview()
