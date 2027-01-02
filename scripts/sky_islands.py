"""Basalt cliffs and windswept vegetation shared by the floating landmarks.
Metres, Z up. All the rock faces of a landmark form one batch, all plants another.
"""

import itertools
from math import cos, exp, pi, sin, tau
from random import Random

from mathutils import Vector, noise
from sky_mesh import tint

UP = Vector((0, 0, 1))


def radial(a):
    return Vector((cos(a), sin(a), 0))


def weather(mesh, first_face, size):
    """Split broad faces along their joints before etching the rock surface."""
    faces = mesh.faces[first_face:]
    del mesh.faces[first_face:]
    shared = {}

    def split(ids):
        p = sum((Vector(mesh.points[i]) for i in ids), Vector()) / len(ids)
        c = sum((Vector(mesh.colors[i][:3]) for i in ids), Vector()) / len(ids)
        q = p / size
        q.z *= 1.85
        p += (noise.noise_vector(q * 0.81) * 0.21 + noise.noise_vector(q * 3.8) * 0.086) * size
        return mesh.point(p, tint(c, 0.9 + 0.32 * noise.noise(q)))

    for face in faces:
        edges = []
        for j, i in enumerate(face):
            pair = tuple(sorted((face[j-1], i)))
            if pair not in shared:
                shared[pair] = split(pair)
            edges.append(shared[pair])
        if len(face) != 4:
            mesh.faces.append(tuple(i for pair in zip(edges, face) for i in pair))
            continue
        center = split(face)
        for j, i in enumerate(face):
            mesh.faces.append((edges[j], i, edges[(j+1) % 4], center))


def fir(mesh, rand, foot, h, width, color):
    """Bent trunk with individually forked sprays, bare wood between whorls."""
    lean = radial(rand(0, tau)) * (h * rand(0.03, 0.16))
    top = foot + lean + UP * h
    wood = (0.095, 0.053, 0.033)
    mesh.beam(foot - UP * 0.21, top - UP * (h * 0.12), h * 0.019, wood, 5)
    tiers = 8 if h > 2 else 5
    for tier in range(tiers):
        level = (tier + 0.45) / tiers
        t = 0.14 + level * 0.83
        hub = foot.lerp(top, t)
        radius = width * (1.1 - level * 0.96) ** 0.87
        base = mesh.point(hub - UP * h * 0.016, tint(color, 0.21))
        crest = mesh.point(hub + UP * h * (0.034 if tier+1 < tiers else 0.091), tint(color, 0.58 + level))
        count = 7 if h > 2 else 5
        for j in range(count):
            axis = radial(tier * 2.4 + (j + rand(-0.36, 0.36)) * tau / count)
            length = radius * rand(0.4, 1.34)
            side = UP.cross(axis) * length * 0.82
            # Pendulous lower boughs give way to upturned new growth.
            droop = rand(-0.113, 0.035) + (level - 0.23)*0.079
            end = hub + axis * length + UP * h * droop
            mid = hub.lerp(end, 0.58)
            branch = tint(color, rand(0.45, 1.66) * (0.62 + level * 0.61))
            ridge = mesh.point(mid + UP * length * 0.075, branch)
            # Deep notches expose the sky between this bough and its neighbours.
            fringe = []
            for u, v in [(0.21, -0.24), (0.88, -0.49), (0.55, -0.09),
                         (1.07, 0), (0.58, 0.08), (0.81, 0.43), (0.23, 0.27)]:
                p = hub.lerp(end, u) + side * v + UP * length * rand(-0.21, 0.085)
                fringe.append(mesh.point(p, tint(branch, 0.29 + u * rand(0.39, 1.54))))
            for a, b in itertools.pairwise(fringe):
                mesh.faces.extend([(a, b, ridge), (base, b, a)])
            mesh.faces.extend([(crest, fringe[0], ridge), (crest, ridge, fringe[-1])])
    mesh.bend(foot, 0.061, h)


def thicket(mesh, rand, center, r, color):
    """A broken mass of low shrubs with brighter new growth on the tips."""
    for j in range(5):
        p = center + radial(j*2.4) * rand(0, r*0.75)
        w = r * rand(0.29, 0.66)
        c = tint(color, rand(0.65, 1.18))
        top = mesh.point(p + UP * w * 0.48, tint(c, 0.76))
        low = mesh.point(p - UP * w * 0.52, tint(c, 0.24))
        ring = []
        for i in range(9):
            axis = radial(i*tau/9 + j*2.4)
            v = axis * rand(0.31, 0.68) + UP * rand(-0.26, 0.56)
            start = p + v*w
            root = mesh.point(start, tint(c, rand(0.29, 0.93)))
            ring.append(root)
            # A fork of three narrow leaves emerges from each shaded node.
            tip = start + (axis * rand(0.23, 0.72) + UP * rand(0.13, 0.79))*w
            cross = UP.cross(axis)*w*0.15
            mid = start.lerp(tip, 0.55)
            shade, sun = rand(0.48, 1.38), rand(1.18, 2.26)
            left = mesh.point(mid - cross, tint(c, shade))
            right = mesh.point(mid + cross + UP*w*0.072, tint(c, sun*0.73))
            end = mesh.point(tip, tint(c, sun))
            a = mesh.point(mid - cross*2.42 - UP*w*0.12, tint(c, shade))
            b = mesh.point(mid + cross*2.1 + UP*w*0.17, tint(c, sun))
            mesh.faces.extend([(root, a, left), (root, left, end), (root, end, right), (root, right, b)])
        for i, b in enumerate(ring):
            mesh.faces.extend([(top, ring[i-1], b), (low, b, ring[i-1])])
        mesh.bend(p, 0.19, w*0.7)


def ivy(mesh, rand, edge, out, length):
    """Rooted at the lip of an actual ledge. Paired leaf sprays taper to a runner."""
    side = UP.cross(out)
    color = (0.095, 0.26, 0.081)
    for j in range(4):
        scale = min(1, length * 0.62)
        stem = edge + (side * rand(-0.35, 0.35) + UP * 0.13) * scale
        fall = length * rand(0.32, 1.1)
        phase = rand(0, tau)
        prev = stem
        for k in range(1, 15):
            t = k/14
            p = stem - UP * t * fall + out * (0.09 + 0.15 * sin(3*t)) * scale
            p += side * (0.14 * sin(5*t + phase) + 0.14 * t) * scale
            w = (0.019 + 0.15 * (1-t)) * rand(0.74, 1.4) * scale
            c = tint(color, rand(0.66, 1.64))
            for sign in (-1, 1):
                leaf = p + (out * rand(0.1, 1.1) + sign * side - UP * 0.37) * w
                mesh.face((prev, leaf, p - UP * 0.08 * scale), tint(c, 1 if sign > 0 else 0.66))
            prev = p
        mesh.bend(stem, -0.158, -fall)


def headland(stone, plants, seed, x, radius, depth, *, outlets=(), tree_limit=None):
    """A continuous bedrock core with seeded joints, scree and ledges.
    The slope of each bedding plane continues across adjacent blocks.
    """
    # Blender seeds vector noise independently of Python's placement RNG.
    # Make the rock beside a spillway reproducible across exports.
    noise.seed_set(seed)
    rand = Random(seed).uniform
    origin = Vector((x, 0, 0))
    strike = radial(rand(0, tau))
    slope = strike * rand(0.09, 0.19)
    bend = radial(rand(0, tau)) * radius * 0.38
    offset = Vector((rand(-13, 13), rand(-7, 3), rand(0, 6)))
    size = radius / 8
    chalk = (0.49, 0.445, 0.39)
    basalt = (0.32, 0.335, 0.39)
    moss = (0.25, 0.5, 0.143)

    def channel(angle):
        # The garden's streams run towards (sin(a), -cos(a)) in Blender space.
        return max((exp(-((1 - cos(angle + pi/2 - a)) * 59)) for a in outlets), default=0)

    def rock(center, width, thickness, profile, sides, shear, color, cap=False):
        """Irregular cross sections, split along the beds and chipped at the edges."""
        start = len(stone.faces)
        angles = [(k + rand(-0.23, 0.23))*tau/sides for k in range(sides)]
        edges = [radial(a) * rand(0.81, 1.15) for a in angles]
        prev = None
        for t, r, light in profile:
            ring = []
            for a, edge in zip(angles, edges):
                pos = center + shear * (1-t) + edge * (width*r*rand(0.95, 1.05))
                height = (pos - origin).dot(slope) * min(1, 1.45*(1-t)) if cap else (pos-center).dot(slope)
                p = pos + UP * (height - thickness*(1-t))
                q = (p-origin) / size + offset
                erode = noise.noise_vector(q * 0.65) * 0.33 + noise.noise_vector(q * 2.5) * 0.115
                p += erode * (size * min(1, width))
                # Shared offsets carry the fault through neighbouring blocks.
                p += noise.noise_vector(q * 0.21) * (size * 0.88 * (1-t))
                if cap and t > 0.9:
                    p.z -= channel(a) * 0.38
                hue = tint(color, light * rand(0.81, 1.21))
                if t == 1 and (cap or rand(0, 1) > 0.59):
                    hue = tint(moss, rand(0.58, 1.22))
                ring.append(stone.point(p, hue))
            if prev:
                stone.bridge(prev, ring)
            else:
                stone.faces.append(tuple(reversed(ring)))
            prev = ring
        stone.faces.append(tuple(prev))
        if len(profile) > 4:
            weather(stone, start, size)
        return [Vector(stone.points[i]) for i in prev]

    # The island breaks along an oblique fault. Its heel is broad and offset.
    rock(origin, radius, depth, [
        (0, 0.14, 0.51), (0.071, 0.27, 0.63), (0.18, 0.46, 0.78),
        (0.23, 0.43, 0.43), (0.265, 0.59, 0.95), (0.47, 0.65, 0.83),
        (0.58, 0.8, 0.95), (0.61, 0.76, 0.46), (0.69, 0.84, 0.94),
        (0.9, 0.94, 0.87), (0.95, 1, 0.94), (1, 0.98, 1.2)
    ], 39, bend, basalt, True)

    # Offset buttresses and slabs create horizontal seams and vertical faults.
    for i in range(26):
        angle = (i + rand(-0.19, 0.19))*tau/26
        out = radial(angle)
        bank = channel(angle)
        reach = radius * rand(0.79, 0.96) - bank * size
        top = -rand(0.18, 1.26)*size - bank*1.38
        width = radius * rand(0.135, 0.242)
        foot = -depth * rand(0.42, 0.84)
        center = origin + out * reach + UP * top
        shear = bend*0.45 - out*radius*rand(0.12, 0.29)
        rim = rock(center, width, top-foot, [
            (0, 0.38, 0.44), (0.086, 0.64, 0.86), (0.39, 0.72, 0.87),
            (0.45, 0.67, 0.5), (0.53, 0.81, 1.16), (0.88, 1, 0.88),
            (0.97, 1.03, 1.1), (1, 0.88, 1.42)
        ], 10, shear, tint(basalt, rand(0.7, 1.37)))
        edge = max(rim, key=lambda p: (p-origin).dot(out))
        if bank < 0.28:
            thicket(plants, rand, edge - out * 0.24, size * rand(0.54, 1.06), (0.092, 0.235, 0.067))
            if rand(0, 1) < 0.8:
                ivy(plants, rand, edge, out, size * rand(1.25, 4.3))
        for k in range(1, 6):
            if rand(0, 1) < 0.22:
                continue
            t = k/6 + rand(-0.077, 0.077)
            point = center.lerp(center + shear + UP * (foot-top), t)
            point += out * width * (0.54 - t*0.31)
            point += UP.cross(out) * width * rand(-0.55, 0.55)
            w = width * rand(0.39, 0.82)
            ledge = rock(point, w, size*rand(0.37, 1.19), [
                (0, 0.46, 0.44), (0.24, 0.94, 0.85), (0.82, 1, 1.07), (1, 0.74, 1.4)
            ], 8, -out*w*0.46, tint(chalk if rand(0, 1) < 0.21 else basalt, rand(0.71, 1.24)))
            if k < 4 and bank < 0.21 and rand(0, 1) < 0.4:
                lip = max(ledge, key=lambda p: (p-origin).dot(out))
                thicket(plants, rand, lip - out * 0.22, size * rand(0.32, 0.72), (0.09, 0.19, 0.095))
                if rand(0, 1) < 0.54:
                    ivy(plants, rand, lip, out, size * rand(0.65, 2.1))

    # Openings between groups keep individual trunks and crowns readable.
    for i in range(63):
        a = (i + rand(-0.33, 0.33)) * tau/63
        if channel(a) > 0.23:
            continue
        foot = origin + radial(a) * radius * rand(0.76, 0.89)
        h = rand(0.82, 2.76) * (0.81 + 0.34*sin(6*a) + 0.17*sin(3*a + seed)) * size**0.6
        if tree_limit:
            h = min(h, tree_limit(foot))
        if h > 1.08:
            fir(plants, rand, foot, h, h*rand(0.18, 0.33),
                tint((0.06, 0.218, 0.14), rand(0.46, 1.23)))
        thicket(plants, rand, foot, rand(0.46, 0.98)*size, (0.081, 0.253, 0.094))


def spillway(stone, angle, radius, width, seed):
    """Cut a notch and build a sloping, wet sill. Store the water surface as
    quadratic guide curves in glTF coordinates, one per column across the lip.
    """
    rand = Random(seed).uniform
    out, side = radial(angle - pi/2), radial(angle)

    def point(r, s, h):
        return out*r + side*s + UP*h

    # Recess the projecting ledges behind the spillway, including the overhang
    # below the narrower outlet. Keep the flank buttresses on both sides.
    for i, xyz in enumerate(stone.points):
        p = Vector(xyz)
        r, s = p.dot(out), abs(p.dot(side))
        if r < 5.5 or s > width/2 + 2.2:
            continue
        bank = max(0, s - width/2 - 0.35)
        p -= out * max(0, r - (radius - 0.58 + 1.3*bank))
        p.z = min(p.z, -0.11 + bank*0.81)
        stone.points[i] = tuple(p)

    guides, prev = [], []
    wet = (0.098, 0.136, 0.174)
    for i in range(17):
        u = i/16
        s = (u - 0.5) * width
        reach = radius - 0.19*s*s + 0.13*sin(13*u + seed) + rand(-0.06, 0.06)
        start = point(5.71, s*0.85, 0.204)
        control = point((5.71 + reach)*0.5, s*0.95, 0.23 + rand(-0.023, 0.023))
        lip = point(reach, s, 0.028 + 0.06*sin(15*u) + rand(-0.029, 0.029))
        for p in (start, control, lip):
            guides.extend((p.x, p.z, -p.y))

        # The dark bed meets the edges of the sheet. A chipped stone face
        # under the lip ties it into the fractured rock below.
        section = []
        for j in range(7):
            t = j/6
            p = start.lerp(control, t).lerp(control.lerp(lip, t), t)
            # Extend the bed beyond the guide edges, including the source.
            if j == 0:
                p -= out*0.065
            if i in (0, 16):
                p += side * (0.046 if i else -0.046)
            p.z -= rand(0.052, 0.094) * (0.55 if i in (0, 16) else 1)
            section.append(stone.point(p, tint(wet, rand(0.54, 1.3))))
        for step, h, value in [(0.08, -0.21, 1.6), (0.29, -0.49, 0.8),
                               (0.44, -0.84, 1.4), (1.54, -2.6, 1.3)]:
            p = point(reach-step-rand(0, 0.11), s*1.08, h+rand(-0.12, 0))
            section.append(stone.point(p, tint(wet, value*rand(0.7, 1.4))))
        if prev:
            for j in range(len(section)-1):
                stone.faces.append((prev[j], prev[j+1], section[j+1], section[j]))
        prev = section

    # Offset slabs flank the running water. The inside faces are darker
    # where the spray wets them, with a trace of moss above the waterline.
    for sign in (-1, 1):
        for k in range(7):
            t = k/6
            r = 5.93 + t*(radius-6.4) + rand(-0.16, 0.16)
            w = rand(0.29, 0.6)
            s = sign*(width*0.5 + w + rand(0.006, 0.089))
            h = rand(0.29, 0.68) - t*0.19
            prev = []
            for z, scale in [(-1.85, 0.63), (-0.55, 1.06), (-0.04, 1), (h-0.07, 0.94), (h, 0.68)]:
                ring = []
                for j in range(8):
                    a = j*tau/8
                    p = point(r + min(z, 0)*0.64 + cos(a)*w*scale*rand(0.7, 1.18),
                              s + sin(a)*w*scale, z+rand(-0.08, 0.08))
                    c = (0.23, 0.224, 0.25) if z < -0.5 else wet
                    if z == h:
                        c = (0.19, 0.26, 0.12)
                    ring.append(stone.point(p, tint(c, rand(0.66, 1.92))))
                if prev:
                    stone.bridge(prev, ring)
                prev = ring
            stone.faces.append(tuple(prev))
    return guides
