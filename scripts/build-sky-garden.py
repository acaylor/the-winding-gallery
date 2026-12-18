"""Rebuild the floating observatory, arch tracery and bridge garden.
blender --background -noaudio --factory-startup --python scripts/build-sky-garden.py

Dimensions are metres, with Z up. Each named object is a reusable part.
The meshes share a vertex palette with painted cavity and height shading.
"""

from math import cos, pi, sin, tau
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
rng = Random(382)
rand = rng.uniform


def surface(name, metal=0, rough=0.78):
    m = bpy.data.materials.new(name)
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Roughness"].default_value = rough
    m.use_backface_culling = True
    return m


stone = surface("Moonstone")
brass = surface("Sun brass", 0.68, 0.31)
light = surface("Candlelight")
rock = surface("Basalt")
leaves = surface("Meadow")
leaves.use_backface_culling = False
flowers = surface("Bellflowers")
flowers.use_backface_culling = False
gold = (0.92, 0.51, 0.14)
opal = (1, 0.45, 0.09)
wall = (0.82, 0.78, 0.86)
roof = (0.033, 0.085, 0.16)
slate = (0.12, 0.14, 0.21)


def tint(color, brightness):
    return tuple(min(1, c * brightness) for c in color)


class Mesh:
    def __init__(self):
        self.points, self.colors, self.faces = [], [], []

    def point(self, p, color):
        self.points.append(tuple(p))
        self.colors.append((*color, 1))
        return len(self.points) - 1

    def finish(self, name, mat):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.update()
        attr = mesh.color_attributes.new("COLOR_0", "BYTE_COLOR", "POINT")
        for i, c in enumerate(self.colors):
            attr.data[i].color = c
        if mat in (rock, stone):
            uv = mesh.uv_layers.new()
            for face in mesh.polygons:
                ax = max(range(3), key=lambda i: abs(face.normal[i]))
                for l in face.loop_indices:
                    p = mesh.vertices[mesh.loops[l].vertex_index].co
                    uv.data[l].uv = (p[(ax + 1) % 3] / 4, p[(ax + 2) % 3] / 4)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        mesh.materials.append(mat)

    def bridge(self, a, b):
        for j in range(len(a)):
            self.faces.append((a[j - 1], a[j], b[j], b[j - 1]))

    def turn(self, x, y, profile, color, sides=12):
        """Revolve a (height, radius) profile, bottom to top."""
        prev = None
        for z, r in profile:
            ring = [
                self.point((x + cos(tau * i / sides) * r, y + sin(tau * i / sides) * r, z), color)
                for i in range(sides)
            ]
            if prev is None:
                self.faces.append(tuple(reversed(ring)))
            else:
                self.bridge(prev, ring)
            prev = ring
        self.faces.append(tuple(prev))

    def arc(self, x, y, z, r, tube, color, a=0, b=tau, steps=32):
        prev = None
        for i in range(steps + 1):
            t = a + (b - a) * i / steps
            ring = []
            for k in range(6):
                s = k * tau / 6
                R = r + cos(s) * tube
                ring.append(self.point((x + cos(t) * R, y + sin(s) * tube, z + sin(t) * R), color))
            if prev:
                self.bridge(prev, ring)
            prev = ring


# A fractured, inverted mountain with layered columns and satellite shards.
crag = Mesh()


def shard(x, y, top, width, depth, n):
    tilt = rand(-0.28, 0.28)
    offsets = [(rand(0.77, 1.12), rand(-0.04, 0.04)) for i in range(n)]
    prev = None
    for h, r, shade in [
        (-1, 0.05, 0.18),
        (-0.73, 0.34, 0.45),
        (-0.50, 0.65, 0.52),
        (-0.17, 1, 0.8),
        (-0.05, 0.98, 0.9),
        (0, 0.82, 1.22),
    ]:
        ring = []
        for i, (w, dz) in enumerate(offsets):
            angle = i * tau / n
            R = width * r * w * rand(0.92, 1.09)
            p = (
                x + R * cos(angle) + width * h * tilt,
                y + R * sin(angle),
                top + (h + dz + rand(-0.022, 0.022)) * depth,
            )
            ring.append(crag.point(p, tint((0.39, 0.44, 0.62), shade * rand(0.6, 1.25))))
        if prev:
            crag.bridge(prev, ring)
        prev = ring
    crag.faces.append(tuple(prev))


shard(0, 0, 0, 8, 15, 22)
for i in range(32):
    a = tau * i / 32
    r = rand(5.3, 7.2)
    shard(r * cos(a), r * sin(a), rand(-2.2, 0.12), rand(1, 2.5), rand(4, 12), 7)
for i in range(17):
    a, r = rand(0, tau), rand(2, 11)
    shard(r * cos(a), r * sin(a), rand(-10, -3), rand(0.2, 0.78), rand(0.9, 3.2), 5)
crag.finish("crag", rock)

# The observatory has slit windows with lancet heads, terraced galleries,
# oxidised copper roofs and a brass meridian above its dome.
masonry, gilding, glass = Mesh(), Mesh(), Mesh()


def windows(x, y, z, r, h, count):
    r *= cos(pi / count) + 0.012
    for i in range(count):
        a = (i + 0.5) * tau / count
        dx, dy = cos(a), sin(a)
        w = min(r / count * 1.15, h * 0.21)
        pts = [(-w, 0), (w, 0), (w, h * 0.78), (0, h), (-w, h * 0.78)]
        target = glass if rng.random() < 0.76 else masonry
        color = tint(opal, rand(0.5, 1)) if target == glass else roof
        target.faces.append(
            tuple(
                target.point((x + dx * r - dy * u, y + dy * r + dx * u, z + v), color)
                for u, v in pts
            )
        )


def tower(x, y, z, r, h, dome=False):
    n = 16 if dome else 10

    def profile(mesh, coords, color):
        mesh.turn(x, y, [(z + t * h, r * s) for t, s in coords], color, n)

    profile(
        masonry,
        [(0, 1.18), (0.1, 1.18), (0.14, 1), (0.78, 1), (0.82, 1.14), (0.96, 1.14), (1, 1.32)],
        tint(wall, rand(0.55, 1)),
    )
    # Buttresses and a lower gallery cut into the straight walls.
    for k in range(0, n, 2):
        a = k * tau / n
        masonry.turn(
            x + r * cos(a),
            y + r * sin(a),
            [(z, 0.13 * r), (z + 0.42 * h, 0.1 * r), (z + 0.78 * h, 0.07 * r)],
            slate,
            5,
        )
    windows(x, y, z + h * 0.2, r, 0.16 * h, n)
    for t, s in [(0.15, 1.05), (0.45, 1.06), (0.8, 1.16), (0.98, 1.28)]:
        profile(gilding, [(t - 0.01, s), (t + 0.008, s)], gold)
    windows(x, y, z + h * 0.51, r, 0.24 * h, n)
    windows(x, y, z + h * 0.84, r * 1.14, 0.10 * h, n)
    if dome:
        profile(masonry, [(1, 1.25), (1.1, 1.19), (1.2, 0.98), (1.27, 0.67), (1.33, 0.25)], roof)
        profile(gilding, [(1.31, 0.39), (1.34, 0.27), (1.42, 0.11)], gold)
        for radius in [1.47, 1.72]:
            gilding.arc(x, y, z + 1.42 * h + 1.6, radius, 0.065, gold)
        glass.turn(
            x,
            y,
            [(z + 1.42 * h + 0.8, 0.04), (z + 1.42 * h + 1.6, 0.42), (z + 1.42 * h + 2.4, 0.04)],
            opal,
        )
    else:
        profile(masonry, [(1, 1.36), (1.08, 0.93), (1.41, 0.12)], roof)
        profile(gilding, [(1.36, 0.25), (1.44, 0.13), (1.55, 0.01)], gold)


masonry.turn(
    0, 0, [(-1.6, 3), (-0.5, 6.2), (-0.1, 6.2), (0.1, 6.55), (0.25, 6.55), (0.4, 5.7)], slate, 26
)
tower(0, 0, 0.2, 2.3, 9, True)
for i in range(11):
    a = i * tau / 11
    r = rand(3.4, 5.1)
    tower(r * cos(a), r * sin(a), 0.2, rand(0.48, 0.93), rand(3.1, 8.4))
# Serrated conifers and ivy spilling over the rim. These also stand
# around the armillary on alternate islands.
treeline = Mesh()
for i in range(128):
    a = i * tau / 128
    h, radius = rand(0.6, 3.4), rand(5.8, 7.5)
    x, y = radius * cos(a), radius * sin(a)
    c = tint((0.035, 0.22, 0.13), rand(0.45, 1.2))
    treeline.turn(
        x,
        y,
        [
            (-1.6, 0.20),
            (0.13, 0.30),
            (0.15 + h * 0.12, 0.46),
            (0.15 + h * 0.5, 0.21),
            (0.15 + h * 0.37, 0.37),
            (0.15 + h, 0.014),
        ],
        c,
        6,
    )
    if i % 2 == 0:
        x, y = 7.4 * cos(a), 7.4 * sin(a)
        length = rand(1.4, 5)
        for k in range(7):
            w = rand(0.15, 0.56) * (1 - k / 8)
            z = -length * k / 7
            treeline.turn(
                x + rand(-0.22, 0.22),
                y + rand(-0.22, 0.22),
                [(z - 0.7, w * 0.2), (z, w), (z + 0.34, w * 0.4)],
                tint(c, rand(0.45, 1.35)),
                5,
            )
treeline.finish("grove", stone)

orrery = Mesh()
orrery.turn(
    0,
    0,
    [(-1.3, 3.9), (0.2, 5.8), (0.58, 5.8), (0.6, 3.7), (1.3, 3.4), (1.55, 1.7), (2, 1.3)],
    gold,
    24,
)
for r in [4.55, 4.76, 5.2]:
    orrery.arc(0, 0, 7.2, r, 0.072, gold, steps=64)
for i in range(48):
    a = i * tau / 48
    x, z = cos(a) * 4.96, 7.2 + sin(a) * 4.96
    orrery.turn(x, 0, [(z - 0.16, 0.01), (z, 0.109), (z + 0.16, 0.01)], opal, 4)
orrery.finish("orbit", brass)
core = Mesh()
core.turn(0, 0, [(4.7, 0.01), (6.95, 0.47), (7.2, 1.87), (7.45, 0.47), (9.7, 0.01)], opal, 8)
core.finish("orbit-star", light)
masonry.finish("observatory", stone)
gilding.finish("meridian", brass)
glass.finish("windows", light)

# Tracery fits the existing 4.1 m arch. Three lanterns hang from its soffit.
trim, drops = Mesh(), Mesh()
for y in [-0.46, 0.46]:
    for r in [3.84, 4.31]:
        trim.arc(0, y, 1.40, r, 0.037, gold, 0, pi, 64)
    for i in range(19):
        a = (i + 0.5) * pi / 19
        x, z = 4.08 * cos(a), 1.4 + 4.08 * sin(a)
        trim.arc(x, y, z, 0.132, 0.018, gold, steps=12)
        drops.turn(x, y, [(z - 0.12, 0.005), (z, 0.06), (z + 0.12, 0.005)], opal, 5)
for x, h in [(-2.88, 2.64), (0, 4.26), (2.88, 2.64)]:
    trim.turn(x, 0, [(h + 0.33, 0.014), (1.52 + (3.8**2 - x**2) ** 0.5, 0.014)], gold, 5)
    trim.turn(x, 0, [(h - 0.46, 0.008), (h - 0.23, 0.16), (h - 0.20, 0.16)], gold, 8)
    trim.turn(x, 0, [(h + 0.20, 0.17), (h + 0.25, 0.17), (h + 0.41, 0.025)], gold, 8)
    drops.turn(x, 0, [(h - 0.22, 0.10), (h, 0.15), (h + 0.23, 0.10)], opal, 8)
for x in [-4.1, 4.1]:
    trim.turn(x, 0, [(1.4, 0.24), (3.02, 0.19), (3.4, 0.28), (3.5, 0.19), (4.26, 0.012)], gold, 8)
trim.finish("arch-tracery", brass)
drops.finish("arch-drops", light)

# A bronze footlight and its opal shade, repeated along the edges.
foot, flame = Mesh(), Mesh()
foot.turn(
    0,
    0,
    [
        (-0.13, 0.16),
        (0.09, 0.16),
        (0.14, 0.115),
        (0.42, 0.074),
        (0.47, 0.14),
        (0.51, 0.14),
        (0.54, 0.1),
    ],
    gold,
    8,
)
foot.turn(0, 0, [(0.75, 0.14), (0.8, 0.14), (0.88, 0.034), (0.97, 0.005)], gold, 8)
flame.turn(0, 0, [(0.5, 0.09), (0.61, 0.108), (0.78, 0.082)], opal, 8)
foot.finish("footlight", brass)
flame.finish("shade", light)

# Two patches with arcing, folded blades and tapering spikes of clustered bells.
for variant in range(2):
    patch, petals = Mesh(), Mesh()
    for i in range(165):
        x, y = rand(-0.23, 0.23), rand(-0.69, 0.69)
        a = rand(0, tau)
        h, w = rand(0.14, 0.57), rand(0.009, 0.026)
        lean = rand(0.1, 0.32)
        base = rng.choice(
            [(0.08, 0.27, 0.16), (0.20, 0.32, 0.10), (0.04, 0.17, 0.19), (0.19, 0.39, 0.22)]
        )
        rows = []
        for t in [0, 0.57, 1]:
            s = lean * t * t
            p = Vector((x + s * cos(a), y + s * sin(a), h * (1.6 * t - 0.6 * t * t) - 0.05))
            side = Vector((-sin(a), cos(a), 0)) * w * (1 - t * 0.65)
            c = tint(base, 0.16 + 1.45 * t)
            if rows and t == 1:
                patch.faces.append((*rows, patch.point(p, c)))
            else:
                row = [patch.point(p - side, c), patch.point(p + side, c)]
                if rows:
                    patch.faces.append((*rows, *reversed(row)))
                rows = row
    for i in range(14):
        x, y = rand(-0.18, 0.18), rand(-0.65, 0.65)
        h = rand(0.33, 0.86)
        patch.turn(x, y, [(0, 0.008), (h, 0.004)], (0.20, 0.4, 0.13), 3)
        color = rng.choice(
            [(0.32, 0.19, 0.96), (0.72, 0.29, 0.91), (0.28, 0.53, 1), (0.95, 0.83, 0.64)]
        )
        for j in range(8):
            a = j * 2.4
            size = 0.041 - j * 0.0025
            center = Vector((x, y, h * (0.66 + 0.047 * j)))
            side = Vector((-sin(a), cos(a), 0)) * size
            tip = center + Vector((cos(a), sin(a), 0.45)) * size * 1.45
            p = petals.point(center, tint(color, 0.25))
            ring = []
            for n in range(6):
                offset = side * cos(n * tau / 6) + Vector((0, 0, size * sin(n * tau / 6)))
                ring.append(petals.point(tip + offset, tint(color, rand(0.66, 1.25))))
            for k in range(6):
                petals.faces.append((p, ring[k - 1], ring[k]))
    patch.finish("foliage-" + str(variant), leaves)
    petals.finish("petals-" + str(variant), flowers)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(
    filepath=str(root / "public/assets/sky-garden.glb"),
    export_format="GLB",
    export_yup=True,
    export_vertex_color="ACTIVE",
    export_meshopt_compression_enable=True,
)
# Separate reusable parts in the source scene after exporting at local origins.
for obj in bpy.context.scene.objects:
    if obj.name.startswith("orbit"):
        obj.location.x = -16
    if obj.name.startswith("arch-"):
        obj.location.x = 15
    if obj.name in ("shade", "footlight"):
        obj.location.x = 23
    if obj.name.startswith(("foliage-", "petals-")):
        obj.location.x = 25 + int(obj.name[-1]) * 2
bpy.ops.wm.save_as_mainfile(filepath=str(root / "assets/blender/sky-garden.blend"), compress=True)


def render_preview():
    """Stage the exported parts after saving, leaving the source at metre scale."""
    scene = bpy.context.scene
    for mat in (stone, brass, light, rock, leaves, flowers):
        nodes = mat.node_tree.nodes
        palette = nodes.new("ShaderNodeVertexColor")
        palette.layer_name = "COLOR_0"
        inputs = nodes["Principled BSDF"].inputs
        mat.node_tree.links.new(palette.outputs["Color"], inputs["Base Color"])
        if mat == light:
            mat.node_tree.links.new(palette.outputs["Color"], inputs["Emission Color"])
            inputs["Emission Strength"].default_value = 3

    # Keep the observatory central. Enlarge the small parts for inspection.
    for obj in scene.objects:
        if obj.name.startswith("orbit"):
            obj.location = (-17, 0, -4)
            obj.rotation_euler.z = 0.25
        elif obj.name.startswith("arch-"):
            obj.location = (17, 0, 1)
            obj.scale *= 1.45
        elif obj.name in ("footlight", "shade"):
            obj.location = (17, 0, -6)
            obj.scale *= 5
        elif obj.name.startswith(("foliage-", "petals-")):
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
