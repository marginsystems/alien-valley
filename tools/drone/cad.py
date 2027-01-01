import json
import math
import struct
import sys
import time
from multiprocessing import get_context
from pathlib import Path

from build123d import (
    Box,
    Circle,
    Compound,
    Cylinder,
    Plane,
    Polyline,
    Pos,
    Rot,
    SlotCenterToCenter,
    SlotOverall,
    Sphere,
    Spline,
    Torus,
    Vertex,
    Axis,
    chamfer,
    extrude,
    make_face,
    revolve,
    sweep,
)

BALL, SKIN, CORE = 200, 187, 180
YOKE = (214, 238, 20)
FRAME = (250, 292, 32)
POD = (398, 108)
PLAN = {
    "unit": 0.001,
    "pivots": {
        "pod": [[s * POD[0], 0, -t * POD[1]] for s in (1, -1) for t in (-1, 1)],
        "fan": [0, 30, 0],
        "eye": [0, 0, 206],
    },
    "limits": {"tilt": [-52, 18], "swing": 38},
    "gap": 1.2,
}

FRONT, BACK, SIDE = Rot(90, 0, 0), Rot(-90, 0, 0), Rot(0, 90, 0)
TURN = Rot(0, 0, 180)


def sound(shape):
    v = shape.is_valid
    return v() if callable(v) else v


def turned(points, arc=360):
    return revolve(Plane.XZ * make_face(Polyline(*points, close=True)), Axis.Z, arc)


def hole(a, c=2.5, r=BALL, low=100):
    z = math.sqrt(r * r - a * a)
    e = r - z + 8
    return turned([(0, low), (a, low), (a, z - c), (a + c + e, z + e), (0, z + e)])


def groove(low, w, c, at=0, r=BALL):
    a, b = math.sqrt(r * r - (at - w / 2) ** 2), math.sqrt(r * r - (at + w / 2) ** 2)
    top = max(a, b) + 10
    return turned(
        [
            (low, at - w / 2),
            (a - c, at - w / 2),
            (top, at - w / 2 - (top - a + c)),
            (top, at + w / 2 + (top - b + c)),
            (b - c, at + w / 2),
            (low, at + w / 2),
        ]
    )


def way(x, y, z):
    n = math.sqrt(x * x + y * y + z * z)
    return x / n, y / n, z / n


def on(d, r, turn=0):
    return Plane(origin=tuple(r * v for v in d), z_dir=d).location * Rot(0, 0, turn)


def cheek(polar, round_, side=1):
    p, a = math.radians(polar), math.radians(round_)
    return way(side * math.cos(p), math.sin(p) * math.cos(a), math.sin(p) * math.sin(a))


def nose(up, aside=0):
    u, a = math.radians(up), math.radians(aside)
    return way(math.sin(a), -math.cos(u) * math.cos(a), math.sin(u) * math.cos(a))


def bolt(r=4.2, h=3):
    return turned([(0, -2), (r, -2), (r, h - 1), (r - 1, h), (r * 0.55, h), (0, h - 1.8)])


def spread(n, r, shape, start=0, skip=lambda a: False):
    return [
        Rot(0, 0, start + 360 * i / n) * Pos(r, 0, 0) * shape for i in range(n) if not skip((start + 360 * i / n) % 360)
    ]


def soft(shape, c, pick):
    try:
        out = chamfer(pick(shape), c)
        return out if sound(out) else shape
    except Exception as e:
        print("no chamfer:", str(e)[:80])
        return shape


class Part:
    def __init__(self, name):
        self.name, self.of = name, {}

    def add(self, look, *shapes):
        for s in shapes:
            self.of.setdefault(look, []).extend(s if isinstance(s, (list, tuple)) else [s])
        return self

    def whole(self):
        return Compound([s for l in self.of.values() for one in l for s in one.solids()])


def round_body(radius):
    return SIDE * Sphere(radius)


def make_ball():
    p = Part("ball")
    armour = round_body(BALL) - round_body(SKIN) - FRONT * hole(100) - BACK * hole(82)
    for s in (1, -1):
        armour -= SIDE * groove(100, 16, 2.5, s * 126)
    seam = groove(194, 2.6, 2) & Pos(0, -150, 0) * Box(236, 300, 60)
    for up in (62, 118, 242, 298):
        armour -= Rot(-up, 0, 0) * seam
    for s in (1, -1):
        ring = turned([(53, 189), (56, 189), (56, 230), (53, 230)])
        armour -= (SIDE if s > 0 else TURN * SIDE) * ring
        for a in range(8):
            armour -= on(cheek(20.5, 22.5 + 45 * a, s), BALL + 2.6) * Cylinder(6.4, 14)
        for a in range(5):
            armour -= on(cheek(33, 204 + 13 * a, s), BALL) * extrude(SlotOverall(26, 6), 30, both=True)
    hatch = extrude(SlotOverall(74, 40), 40) - extrude(SlotOverall(68, 34), 40)
    armour -= on(nose(90), 195.5, 90) * hatch
    skins = sorted(armour.solids(), key=lambda s: abs(s.center().X))
    p.add("Shell", *skins)

    core = round_body(CORE) - FRONT * Pos(0, 0, 160) * Cylinder(99, 120) - BACK * Pos(0, 0, 160) * Cylinder(81.5, 120)
    p.add("Machine", core)
    for s in (1, -1):
        for i in range(56):
            p.add("Copper", SIDE * Rot(0, 0, 360 * i / 56) * Pos(133.5, 0, s * 126) * Cylinder(6.1, 13))
        out = SIDE if s > 0 else TURN * SIDE
        p.add("Machine", out * turned([(0, 184), (36, 184), (36, 202), (33, 205), (14, 205), (0, 205)]))
        p.add("Alloy", out * Pos(0, 0, 218) * Cylinder(14, 26))
        p.add("Bolt", *[out * Pos(0, 0, 205) * b for b in spread(6, 25, bolt(3.6, 2.4), 30)])
        p.add("Bolt", *[on(cheek(20.5, 22.5 + 45 * a, s), BALL - 3) * bolt(4.4, 3) for a in range(8)])
    barrel = turned(
        [
            (98, 100),
            (98, 199),
            (95, 203),
            (71, 203),
            (71, 198),
            (67, 196),
            (67, 191),
            (62, 188),
            (60.4, 183),
            (60.4, 172),
            (54, 170),
            (54, 100),
        ]
    )
    for f in spread(40, 100.2, Pos(0, 0, 187.5) * Cylinder(3.6, 15)):
        barrel -= f
    p.add("Machine", FRONT * barrel)
    p.add("Alloy", FRONT * turned([(67.4, 192), (70.6, 192), (70.6, 200), (69.4, 201), (68, 200)]))
    p.add("Eye", FRONT * (Pos(0, 0, 184 - 67.3) * Sphere(90) & Pos(0, 0, 200) * Cylinder(59.8, 40)))
    p.add("Machine", BACK * turned([(81, 100), (81, 184), (78, 188), (71, 188), (71, 146), (0, 146), (0, 100)]))
    for i in range(-4, 5):
        h = 2 * math.sqrt(70.4**2 - (i * 14.2) ** 2)
        fin = BACK * Pos(i * 14.2, 0, 164) * Box(2.6, h, 37)
        p.add("Alloy", fin - BACK * Pos(0, 0, 170) * Cylinder(16.5, 60) if abs(i) < 2 else fin)
    p.add("Machine", BACK * turned([(0, 140), (16, 140), (16, 186), (14, 189), (9.6, 189), (9.6, 184), (0, 184)]))
    p.add("Tail", BACK * (Pos(0, 0, 178) * Sphere(12) & Pos(0, 0, 192) * Cylinder(9.4, 17)))
    up = on(nose(46), 0)
    p.add("Machine", up * turned([(0, 180), (17, 180), (17, 203), (14.5, 206), (11.6, 206), (11.6, 200), (0, 200)]))
    p.add("Lens", up * (Pos(0, 0, 192) * Sphere(16) & Pos(0, 0, 210) * Cylinder(11.4, 20)))
    low = on(nose(-46), 0, 90)
    plate = soft(
        Pos(0, 0, 180) * extrude(SlotOverall(62, 27), 23), 1.6, lambda s: s.faces().sort_by(Axis.Z)[-1].edges()
    )
    for x in (-15, 15):
        plate -= Pos(x, 0, 203) * Cylinder(8.4, 12)
    p.add("Machine", low * plate)
    p.add("Lens", *[low * Pos(x, 0, 196) * (Sphere(10) & Pos(0, 0, 6) * Cylinder(8.1, 12)) for x in (-15, 15)])
    p.add("Bolt", *[low * Pos(x, 0, 203) * bolt(2.6, 1.6) for x in (-27, 0, 27)])
    top = on(nose(90), 0, 90)
    p.add("Bolt", *[on(nose(90 + a), BALL - 1.2) * bolt(3.4, 2.4) for a in (-13.5, 13.5)])
    p.add("Signal", top * (Pos(0, 0, 199.4) * extrude(SlotOverall(34, 12), 2.4)))
    return p


def make_iris():
    p = Part("iris")
    ring = turned([(73, 205), (93, 205), (93, 211), (90, 214.5), (76, 214.5), (73, 211.5)])
    for f in spread(24, 94.6, Pos(0, 0, 210) * Cylinder(3.2, 20)):
        ring -= f
    p.add("Slate", FRONT * ring)
    for i in range(3):
        at = FRONT * Rot(0, 0, 90 + 120 * i) * Pos(82.5, 0, 0)
        p.add(
            "Machine",
            at * turned([(0, 206), (10.5, 206), (10.5, 219), (8.6, 221.5), (6.8, 221.5), (6.8, 217), (0, 217)]),
        )
        p.add("Scan", at * (Pos(0, 0, 211) * Sphere(9.5) & Pos(0, 0, 222) * Cylinder(6.6, 12)))
    p.add(
        "Bolt",
        *[
            FRONT * Pos(0, 0, 214) * b
            for b in spread(9, 83, bolt(3, 2), 10, lambda a: min(abs((a - 90) % 120), 120 - (a - 90) % 120) < 14)
        ],
    )
    return p


def make_yoke():
    p = Part("yoke")
    a, b, w = YOKE
    ring = turned(
        [
            (a + 2, -w),
            (a, -w + 2),
            (a, w - 2),
            (a + 2, w),
            (b - 3, w),
            (b, w - 3),
            (b, 10),
            (b - 5, 10),
            (b - 5, -10),
            (b, -10),
            (b, 3 - w),
            (b - 3, -w),
        ]
    )
    for h in spread(48, (a + b) / 2 - 1, Cylinder(5, 80), 3.75, lambda t: min(t % 90, 90 - t % 90) < 9):
        ring -= h
    ring = FRONT * ring
    for s in (1, -1):
        out, up = (SIDE if s > 0 else TURN * SIDE), (Rot(0, 0, 0) if s > 0 else Rot(180, 0, 0))
        ring -= out * Pos(0, 0, 226) * Cylinder(24, 60)
        p.add("Machine", out * turned([(14.6, 211.5), (29, 211.5), (31, 213.5), (31, 238), (28, 241), (14.6, 241)]))
        p.add("Alloy", out * turned([(0, 233.5), (13.5, 233.5), (13.5, 242), (11.5, 244), (0, 244)]))
        p.add("Bolt", *[out * Pos(0, 0, 240.6) * x for x in spread(6, 22.5, bolt(3.2, 2.2))])
        ring -= up * Pos(0, 0, 226) * Cylinder(13, 60)
        p.add("Alloy", up * turned([(0, 218), (12, 218), (12, 259), (10.5, 260.5), (0, 260.5)]))
        case = soft(Pos(s * 223, 33, 0) * Box(19, 25, 54), 3, lambda q: q.edges())
        p.add("Slate", case)
        p.add("Machine", *[Pos(s * 223, 33, z) * Cylinder(8, 6) for z in (-29, 29)])
        p.add("Bolt", *[Pos(s * 223, 45.5, z) * BACK * bolt(3, 2) for z in (-19, 19)])
    p.add("Machine", ring)
    p.add(
        "Copper",
        FRONT * turned([(b - 5.6, -6), (b - 3.6, -6), (b - 3.6, 6), (b - 5.6, 6)])
        - Rot(0, 0, 0) * Cylinder(13, 600)
        - SIDE * Cylinder(24, 600),
    )
    return p


def make_frame():
    p = Part("frame")
    a, b, w = FRAME
    ring = turned(
        [
            (a, -w + 2),
            (a, w - 2),
            (a + 2, w),
            (b - 4, w),
            (b, w - 3),
            (b, 25),
            (a + 8, 25),
            (a + 8, -25),
            (b, -25),
            (b, 3 - w),
            (b - 4, -w),
            (a + 2, -w),
        ]
    )
    for h in spread(36, 274, Cylinder(5.5, 90), 5, lambda t: min(t % 90, 90 - t % 90) < 9):
        ring -= h
    ring = FRONT * ring
    for i in range(8):
        at = FRONT * Rot(0, 0, 45 * i + 22.5)
        lid = turned([(284, -24.2), (294.5, -24.2), (298, -20.7), (298, 20.7), (294.5, 24.2), (284, 24.2)], 34)
        cut = turned([(295.4, -13), (300, -13), (300, 13), (295.4, 13)], 22)
        p.add("Signal" if i in (1, 2) else "Shell", at * Rot(0, 0, -17) * lid - at * Rot(0, 0, -11) * cut)
        p.add(
            "Bolt",
            *[at * Rot(0, 0, t) * Pos(297.6, 0, z) * SIDE * bolt(3.6, 2.6) for t in (-14, 14) for z in (-15, 15)],
        )
        if i % 2 == 0:
            p.add("Alloy", FRONT * Rot(0, 0, 45 * i + 45) * Pos(271, 0, 0) * Box(20, 12, 49.4))
    p.add("Copper", *[FRONT * Pos(0, 0, z) * Torus(268, 3.4) for z in (-13, 0)])
    p.add("Rubber", FRONT * Pos(0, 0, 12) * Torus(268, 5))
    for s in (1, -1):
        up = Rot(0, 0, 0) if s > 0 else Rot(180, 0, 0)
        ring -= up * Pos(0, 0, 270) * Cylinder(20, 60)
        p.add(
            "Machine",
            up * turned([(12.6, 246), (25, 246), (27, 248), (27, 300), (24, 304), (0, 304), (0, 264), (12.6, 264)]),
        )
        p.add("Bolt", *[up * Pos(0, 0, 303.4) * x for x in spread(6, 19.5, bolt(3, 2.2))])
    p.add("Slate", turned([(0, 302), (14, 302), (14, 312), (12, 314), (0, 314)]))
    p.add("Beacon", turned([(0, 313), (10, 313), (10, 322), (8.6, 326.5), (5, 329.4), (0, 330.4)]))
    for s in (1, -1):
        at = Pos(s * 21, 21, 296) * Rot(-16, s * 9, 0)
        p.add("Machine", at * turned([(0, -10), (6, -10), (6, 14), (3.4, 20), (3.4, 30), (0, 30)]))
        p.add("Rubber", at * turned([(0, 28), (1.9, 28), (1.2, 158), (0, 158)]))
        p.add("Bolt", at * Pos(0, 0, 158) * Sphere(2.8))
    down = Rot(180, 0, 0)
    p.add("Slate", down * turned([(0, 302), (22, 302), (22, 314), (16, 326), (13, 326), (13, 319), (0, 319)]))
    p.add("Lens", down * (Pos(0, 0, 310) * Sphere(16) & Pos(0, 0, 330) * Cylinder(12.7, 24)))
    sk = SlotCenterToCenter(2 * POD[1], 52) + Circle(43)
    for s in (1, -1):
        sk -= Pos(s * 58, 0) * SlotOverall(46, 23)
    for s in (1, -1):
        sk -= Pos(s * POD[1], 0) * Circle(11.6)
    arm = extrude(Plane.YZ.offset(316) * sk, 16)
    arm = soft(
        arm,
        2.2,
        lambda q: (
            q.faces().sort_by(Axis.X)[-1].outer_wire().edges() + q.faces().sort_by(Axis.X)[0].outer_wire().edges()
        ),
    )
    boss = SIDE * turned([(0, 257), (25, 257), (25, 312), (30, 317), (0, 317)])
    ring -= SIDE * Cylinder(24, 640)
    lead = []
    for t in (1, -1):
        path = Spline((300, t * 24, 7), (308, t * 42, 17), (311, t * 60, 20), (320, t * 74, 19))
        lead.append(sweep(Plane(origin=path @ 0, z_dir=path % 0) * Circle(4), path=path))
    for m in (Rot(0, 0, 0), TURN):
        p.add("Slate", m * arm)
        p.add("Machine", m * boss)
        p.add("Rubber", *[m * x for x in lead])
        p.add("Alloy", m * SIDE * turned([(0, 330), (22, 330), (22, 335), (19, 338), (0, 338)]))
        p.add("Bolt", *[m * SIDE * Pos(0, 0, 331.6) * x for x in spread(8, 33, bolt(3.8, 2.8), 22.5)])
    p.add("Machine", ring)
    return p


def make_pod():
    p = Part("pod")
    cowl = turned([(44, 46), (52, 46), (53, 44), (53, -22), (50, -30), (43, -30)])
    for f in spread(14, 52, Pos(0, 0, 8) * Box(12, 4.6, 26), 360 / 28, lambda a: 160 < a < 200):
        cowl -= f
    p.add("Shell", cowl)
    p.add("Alloy", turned([(44, 46.6), (44.4, 54), (47, 58), (51, 58), (54.5, 53), (54.5, 46.6)]))
    p.add("Signal", turned([(52.6, 33), (54.2, 34), (54.2, 41), (52.6, 42)]))
    p.add("Machine", turned([(42.4, -31), (49, -31), (49, -36), (45.5, -38), (40, -66), (36.8, -66), (40.5, -40)]))
    p.add(
        "Machine",
        *[Rot(0, 0, 60 * i) * Pos(28.5, 0, -14) * Rot(0, 0, 0) * Box(31, 3, 20) for i in range(6)],
        turned([(0, 14), (14, 14), (14, -26), (8, -52), (0, -58)]),
    )
    p.add("Heat", Pos(0, 0, -43) * Torus(33, 3.2))
    p.add("Copper", *[Pos(0, 0, z) * Torus(41.6, 2.2) for z in (-8, -14, -20)])
    out = TURN * SIDE
    p.add("Machine", out * turned([(0, 45), (24, 45), (24, 56), (20, 62), (0, 62)]))
    p.add("Alloy", out * Pos(0, 0, 71) * Cylinder(11, 28))
    p.add("Alloy", out * turned([(0, 84.6), (17, 84.6), (17, 89), (15, 91), (0, 91)]))
    p.add("Bolt", *[out * Pos(0, 0, 61.4) * x for x in spread(4, 15.5, bolt(2.6, 2), 45)])
    p.add("Bolt", *[Rot(0, 0, 45 + 90 * i) * Pos(52.6, 0, -14) * SIDE * bolt(3.2, 2.4) for i in range(4)])
    return p


def make_fan():
    p = Part("fan")
    p.add("Alloy", turned([(0, 15), (6, 13.6), (11, 9), (13.5, 2), (13.5, -9), (0, -9)]))
    p.add("Slate", *[Rot(0, 0, 360 * i / 7) * Pos(27, 0, 0) * Rot(32, 0, 0) * Box(29.5, 13, 1.6) for i in range(7)])
    return p


FINE = {
    "Eye": (0.05, 0.09),
    "Shell": (0.12, 0.13),
    "Slate": (0.15, 0.22),
    "Signal": (0.15, 0.16),
    "Bolt": (0.6, 0.85),
    "Copper": (0.5, 0.62),
    "Rubber": (0.4, 0.5),
    "Lens": (0.1, 0.3),
    "Heat": (0.4, 0.4),
}


FAR_ENOUGH = 3
MAKERS = (make_ball, make_iris, make_yoke, make_frame, make_pod, make_fan)
IN_BEARINGS = ("ball yoke", "yoke frame", "pod frame")
SOLIDS = {}


class Extent:
    def __init__(self, solid):
        box = solid.bounding_box()
        self.solid = solid
        self.low = (box.min.X, box.min.Y, box.min.Z)
        self.high = (box.max.X, box.max.Y, box.max.Z)
        points = [math.sqrt(v.X**2 + v.Y**2 + v.Z**2) for v in solid.tessellate(0.1, 0.2)[0]]
        self.inner = solid.distance_to(Vertex(0, 0, 0))
        self.outer = max(points) + 0.1

    def least_gap(self, other):
        sides = [max(a - d, c - b, 0) for a, b, c, d in zip(self.low, self.high, other.low, other.high)]
        return max(math.hypot(*sides), self.inner - other.outer, other.inner - self.outer)


def poses():
    lo, hi = PLAN["limits"]["tilt"]
    far = PLAN["limits"]["swing"]
    still = Rot(0, 0, 0)
    for t in (lo, lo * 0.75, lo / 2, lo / 4, 0, hi / 2, hi):
        for inner in ("ball", "iris"):
            yield inner, "yoke", Rot(-t, 0, 0), still, f"tilt {t}"
            for pan in (0, 45, 90):
                yield inner, "frame", Rot(0, 0, pan) * Rot(-t, 0, 0), still, f"tilt {t} pan {pan}"
    for pan in (0, 8, 20, 45, 70, 90, 135, 180):
        yield "yoke", "frame", Rot(0, 0, pan), still, f"pan {pan}"
    for turn in (0, 20, 40, 60, 100):
        yield "iris", "ball", FRONT * Rot(0, 0, turn) * FRONT.inverse(), still, f"turn {turn}"
    for s in (-far, -far / 2, 0, far / 2, far):
        front, back = Pos(POD[0], -POD[1], 0), Pos(POD[0], POD[1], 0)
        yield "pod", "frame", front * Rot(s, 0, 0), still, f"swing {s} in front"
        yield "pod", "frame", back * Rot(s, 0, 0), still, f"swing {s} behind"
        yield "pod", "pod", front * Rot(s, 0, 0), back * Rot(-s, 0, 0), f"swing {s}"
    for turn in (0, 9, 18, 27, 36, 45):
        yield "fan", "pod", Pos(0, 0, 30) * Rot(0, 0, turn), still, f"turn {turn}"


def smallest_gap(pose):
    a, b, move_a, move_b, name = pose
    ours = [Extent(move_a * solid) for solid in SOLIDS[a]]
    theirs = [Extent(move_b * solid) for solid in SOLIDS[b]]
    pairs = sorted(((x.least_gap(y), i, j) for i, x in enumerate(ours) for j, y in enumerate(theirs)))
    gap = FAR_ENOUGH
    for least, i, j in pairs:
        if least >= gap:
            break
        gap = min(gap, ours[i].solid.distance_to(theirs[j].solid))
    return f"{a} {b}", round(gap, 3), name


def build():
    for make in MAKERS:
        part = make()
        SOLIDS[part.name] = part.whole().solids()


def checks():
    found = {}
    with get_context("spawn").Pool(initializer=build) as pool:
        for pair, gap, pose in pool.imap_unordered(smallest_gap, list(poses())):
            if pair not in found or gap < found[pair][0]:
                found[pair] = (gap, pose)
    return found


if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    began = time.time()
    parts = {}
    for make in MAKERS:
        p = make()
        parts[p.name] = p
        bad = [l for l, all_ in p.of.items() for s in all_ if not sound(s)]
        box = p.whole().bounding_box()
        print(
            p.name,
            "solids",
            len(p.whole().solids()),
            "size",
            [round(v) for v in (box.size.X, box.size.Y, box.size.Z)],
            "not valid",
            bad,
            f"{time.time() - began:.0f} s",
            flush=True,
        )
        if bad:
            sys.exit("a solid is not valid")
    windows = [(0, y, 0) for y in (-(BALL + SKIN) / 2, (BALL + SKIN) / 2)]
    if any(solid.is_inside(window) for solid in parts["ball"].of["Shell"] for window in windows):
        sys.exit("a window of the shell is closed")
    blob, index = bytearray(), {}
    for name, p in parts.items():
        index[name] = {}
        for look, shapes in p.of.items():
            tol, ang = FINE.get(look, (0.2, 0.26))
            points, faces = [], []
            for s in shapes:
                v, f = s.tessellate(tol, ang)
                at = len(points)
                points += [(q.X, q.Z, -q.Y) for q in v]
                faces += [(at + i, at + j, at + k) for i, j, k in f]
            a = len(blob)
            blob += struct.pack(f"<{len(points) * 3}f", *[c * 0.001 for q in points for c in q])
            b = len(blob)
            blob += struct.pack(f"<{len(faces) * 3}I", *[i for f in faces for i in f])
            index[name][look] = [a, len(points), b, len(faces)]
        print(name, {l: v[3] for l, v in index[name].items()}, flush=True)
    (out / "raw.bin").write_bytes(blob)
    (out / "raw.json").write_text(json.dumps({"parts": index, "plan": PLAN}))
    print("written", f"{time.time() - began:.0f} s", flush=True)
    if "--quick" not in sys.argv:
        found = checks()
        low = []
        for k, (d, pose) in sorted(found.items(), key=lambda x: x[1][0]):
            need = 0.5 if k in IN_BEARINGS else PLAN["gap"]
            print(f"gap {k:12} {d:8} mm at {pose}")
            low += [k] if d < need - 1e-3 else []
        (out / "gaps.json").write_text(json.dumps(found))
        print("checked", f"{time.time() - began:.0f} s")
        if low:
            sys.exit("too close: " + ", ".join(low))
