"""Shared ashlar, recessed glazing and standing-seam roofs for the sky buildings."""

from math import cos, pi, sin, tau
from random import Random

from mathutils import Vector
from sky_mesh import Mesh, tint

LIME = (0.83, 0.765, 0.665)
SLATE = (0.16, 0.185, 0.245)
IRON = (0.049, 0.046, 0.042)
BRONZE = (0.39, 0.223, 0.087)
COPPER = (0.075, 0.276, 0.265)


def polar(r, a, z):
    return Vector((r*cos(a), r*sin(a), z))


def panel(mesh, points, inset, depth, color):
    """A dressed face with a dark bed joint. Points wind outwards."""
    mid = sum(points, Vector()) / len(points)
    outer = [mesh.point(p, tint(color, 0.29)) for p in points]
    inner = [mesh.point(p.lerp(mid, inset) + depth, color) for p in points]
    mesh.bridge(outer, inner)
    mesh.faces.append(tuple(inner))


class Building:
    """Batch the entire building by its three finishes, including all its turrets."""

    def __init__(self, seed):
        self.rand = Random(seed).uniform
        self.wall, self.metal, self.glass = Mesh(), Mesh(), Mesh()

    def courses(self, x, y, r, bottom, top, n, rows, color=LIME):
        """Stagger the blocks over a continuous recessed mortar core."""
        origin = Vector((x, y, 0))
        self.wall.turn(x, y, [(bottom, r), (top, r)], tint(color, 0.31), n*2)
        for j in range(rows):
            for i in range(n):
                a = (i + (j % 2)*0.5)*tau/n
                b = a + tau/n
                z = bottom + j*(top-bottom)/rows
                h = z + (top-bottom)/rows
                # Each course spans two facets of the core.
                radius = r / cos(pi/n)
                points = [origin + polar(radius, u, v) for u, v in [(a,z), (b,z), (b,h), (a,h)]]
                panel(self.wall, points, 0.086, polar(self.rand(0.016, 0.042), (a+b)/2, 0),
                      tint(color, self.rand(0.62, 1.04)))

    def arcade(self, x, y, r, base, top, count, *, wide=False):
        """One complete storey. Fold the reveal back to the leaded glass.
        The sill and hood follow the opening, including on the unlit bays.
        """
        half = r*sin(pi/count)
        plane = r*cos(pi/count)
        height = top-base
        w = half*(0.66 if wide else 0.48)
        recess = min(0.18, half*0.36)
        rise = min(w*1.46, height*0.32)
        spring = height*0.87 - rise
        for i in range(count):
            a = (i+0.5)*tau/count
            out = polar(1, a, 0)
            side = polar(1, a+pi/2, 0)
            center = Vector((x, y, base)) + out*plane

            def at(u, v, d=0, center=center, side=side, out=out):
                return center + side*u + out*d + Vector((0, 0, v))

            def outline(width, bottom, extra):
                return [(-width, bottom), (width, bottom), (width, spring),
                        (0.8*width, spring + (rise+extra)*0.45),
                        (0.45*width, spring + (rise+extra)*0.78), (0, spring+rise+extra),
                        (-0.45*width, spring + (rise+extra)*0.78),
                        (-0.8*width, spring + (rise+extra)*0.45), (-width, spring)]

            # Concentric loops run anticlockwise as seen from outside.
            edge = [(-half, 0), (half, 0), (half, spring), (half, height),
                    (half*0.5, height), (0, height), (-half*0.5, height),
                    (-half, height), (-half, spring)]
            foot = height*0.11
            cut = min(half*0.21, height*0.083)
            stone = tint(LIME, self.rand(0.69, 1.06))
            power = self.rand(0.51, 1.04) if self.rand(0, 1) > 0.19 else 0
            prev = None
            for ring, depth, color in [
                (edge, 0, tint(stone, 0.58)),
                (outline(w+cut, foot-cut, cut), 0, tint(stone, 0.76)),
                (outline(w+cut*0.68, foot-cut*0.68, cut*0.68), cut*0.54, LIME),
                (outline(w, foot, 0), cut*0.54, tint(stone, 0.88)),
                (outline(w*0.93, foot+cut*0.27, -cut*0.26), -recess, (0.42,0.172,0.05) if power else SLATE),
            ]:
                row = [self.wall.point(at(u, v, depth), color) for u, v in ring]
                if prev:
                    self.wall.bridge(prev, row)
                prev = row

            # Dark glass at the jambs, a pool of warm light toward the lower panes.
            pane = self.glass if power else self.wall
            hub = pane.point(at(0, height*0.42, -recess),
                             tint((1.32, 0.89, 0.46), power) if power else SLATE)
            border = []
            for u, v in ring:
                color = tint((1, 0.41, 0.084), power*(0.98 - 0.57*v/height)) if power else IRON
                border.append(pane.point(at(u, v, -recess), color))
            for j in range(len(border)):
                pane.faces.append((hub, border[j-1], border[j]))
            if w > 0.18:
                for t in ([spring, height*0.35] if height > 1.65 else [spring]):
                    self.wall.beam(at(-w, t, -recess*0.8), at(w, t, -recess*0.8), 0.019, IRON, 4)
                self.wall.beam(at(0, foot, -recess*0.7), at(0, spring+rise, -recess*0.7),
                               min(0.036, w*0.11), SLATE, 4)
                if wide:
                    for sign in (-1, 1):
                        self.wall.beam(at(0, spring-rise*0.22, -recess*0.7),
                                       at(sign*w*0.8, spring+rise*0.46, -recess*0.7), 0.024, SLATE, 4)

    def cornice(self, x, y, r, z, n, scale=1):
        """Stepped projecting sill with a narrow recessed drip groove."""
        self.wall.turn(x, y, [(z+t*scale, r+dr*scale) for t, dr in
                       [(-0.22, -0.05), (-0.12, 0.12), (-0.075, 0.12),
                        (-0.065, 0.06), (-0.03, 0.06), (0, 0.18), (0.083, 0.18),
                        (0.133, 0.034)]], LIME, n)

    def roof(self, x, y, profile, count, color=COPPER, *, opening=()):
        """Folded copper sheets. The raised standing seams darken both edges."""
        for i in range(count):
            if i in opening:
                continue
            sheet = tint(color, self.rand(0.68, 1.21))
            prev = []
            for z, r in profile:
                row = []
                for t, dr, light in [(0, 0.028, 1.27), (0.065, 0, 0.48), (0.5, 0, 1.1),
                                      (0.935, 0, 0.63), (1, 0.028, 1.27)]:
                    p = polar(r + dr*min(1, r*3), (i+t)*tau/count, z)
                    c = tint(sheet, light*self.rand(0.76, 1.18))
                    row.append(self.metal.point(p + Vector((x, y, 0)), c))
                if prev:
                    for j in range(4):
                        self.metal.faces.append((prev[j], prev[j+1], row[j+1], row[j]))
                prev = row
        z, r = profile[0]
        self.metal.turn(x, y, [(z-0.098, r*0.94), (z-0.056, r+0.021), (z+0.03, r+0.021)],
                        BRONZE, count*2)

    def turret(self, x, y, r, h):
        n = 8 if r < 1 else 12
        self.courses(x, y, r, -0.59, h*0.36, n+6, max(2, round(h*0.86)), SLATE if r < 1 else LIME)
        self.arcade(x, y, r, h*0.35, h*0.88, n)
        self.cornice(x, y, r, h*0.35, n, 0.7)
        self.wall.turn(x, y, [(h*0.86, r), (h-0.12, r*1.14), (h, r*1.14)], SLATE, n)
        self.cornice(x, y, r*1.07, h-0.15, n, 0.78)
        self.roof(x, y, [(h, 1.37*r), (h+0.18*r, 1.16*r), (h+0.53*r, 0.89*r),
                         (h+1.88*r, 0.22*r), (h+2.37*r, 0.07*r)], n)
        self.metal.turn(x, y, [(h+2.16*r, 0.15*r), (h+2.41*r, 0.11*r),
                              (h+2.47*r, 0.16*r), (h+2.6*r, 0.071*r),
                              (h+3.14*r, 0.009)], BRONZE, 8)
