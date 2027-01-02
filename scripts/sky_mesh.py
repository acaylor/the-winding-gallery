"""Blender mesh and material helpers for the vertex-painted sky kits."""

from math import cos, sin, tau

import bpy
from mathutils import Vector


def surface(name, metal=0, rough=0.78):
    m = bpy.data.materials.new(name)
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Roughness"].default_value = rough
    m.use_backface_culling = True
    return m


def tint(color, brightness):
    return tuple(min(1, c * brightness) for c in color)


class Mesh:
    def __init__(self):
        self.points, self.colors, self.faces = [], [], []
        self.wind = []

    def point(self, p, color):
        self.points.append(tuple(p))
        self.colors.append((*color, 1))
        return len(self.points) - 1

    def bend(self, root, angle, reach=None):
        """Bind the vertices just added to a fixed pivot in glTF metres.

        The angle increases up a stem or down a hanging runner. Omit reach
        to keep a flower and its anthers rigid at the stem's current angle.
        """
        for _, _, z in self.points[len(self.wind):]:
            weight = 1 if reach is None else min(1, max(0, (z-root.z)/reach))
            self.wind.append((angle*weight, root.x, root.z, -root.y))

    def finish(self, name, mat, *, project_uv=False, smooth=False, tile=4):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        if smooth:
            mesh.shade_smooth()
        mesh.update()
        attr = mesh.color_attributes.new("COLOR_0", "BYTE_COLOR", "POINT")
        for i, c in enumerate(self.colors):
            attr.data[i].color = c
        if self.wind:
            assert len(self.wind) == len(self.points)
            # Custom vector attributes are exported without axis conversion.
            mesh.attributes.new("_PIVOT", "FLOAT_VECTOR", "POINT")
            flex = mesh.attributes.new("_FLEX", "FLOAT", "POINT")
            pivot = mesh.attributes["_PIVOT"]
            for i, (angle, x, y, z) in enumerate(self.wind):
                flex.data[i].value = angle
                pivot.data[i].vector = (x, y, z)
        if project_uv:
            uv = mesh.uv_layers.new()
            for face in mesh.polygons:
                ax = max(range(3), key=lambda i: abs(face.normal[i]))
                for l in face.loop_indices:
                    p = mesh.vertices[mesh.loops[l].vertex_index].co
                    uv.data[l].uv = (p[(ax + 1) % 3] / tile, p[(ax + 2) % 3] / tile)
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        mesh.materials.append(mat)
        return obj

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

    def face(self, points, color):
        self.faces.append(tuple(self.point(p, color) for p in points))

    def beam(self, start, end, radius, color, sides=5, *, caps=True):
        """A spar, rope or strut between two arbitrary points."""
        axis = (Vector(end) - Vector(start)).normalized()
        u = axis.orthogonal().normalized() * radius
        v = axis.cross(u)
        offsets = [u * cos(tau * i / sides) + v * sin(tau * i / sides) for i in range(sides)]
        a, b = [[self.point(Vector(p) + delta, color) for delta in offsets] for p in (start, end)]
        self.bridge(a, b)
        if caps:
            self.faces.extend([tuple(reversed(a)), tuple(b)])
