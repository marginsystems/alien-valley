from ship import *


TEAL = (.041, .112, .114)
RUSSET = (.25, .076, .036)
PAPER = (.66, .593, .442)


def small(f, shape, tint, kind='paint', gloss=1):
    add(shape, f, kind, tint, gloss, fine=True, up=False)


def tile(f, w, h, d, tint, kind='paint', r=.003, back=False):
    small(f, box(w, h, d, .0015, 1, r, back=back, n=2), tint, kind)


def cord(f, path, r, tint, kind='metal', n=8, step=.019):
    small(f, tube(curve(path, step), r, n), tint, kind)


def notebooks():
    base = Frame((-1.415, .860, .323), (0, 0, -1), (-1, 0, 0))
    for i, (tint, turn, x) in enumerate(((RUSSET, .07, .004), (TEAL, -.08, -.015), (KHAKI, .184, .005))):
        g = base.on(x, .002 * i, i * .026, turn)
        tile(g, .143, .194, .003, tint, 'leather', .008)
        tile(g.on(0, 0, .003), .139, .189, .020, PAPER, 'cloth', .006)
        tile(g.on(0, 0, .0225), .143, .194, .0035, tint, 'leather', .008, True)
        tile(g.on(-.068, 0, .001), .011, .193, .024, tint, 'leather', .005)
        for j, colour in enumerate((ORANGE, CREAM, TEAL)):
            tile(g.on(.071, -.057 + j * .044, .007 + j * .005, .042 * (j - 1)),
                 .021, .017, .0012, colour, 'web', .001, True)
        tile(g.on(0, -.097, .005), .028, .005, .016, CREAM, 'cloth')
        label(g.on(0, -.0996, .013, lean=math.pi / 2), ('n A1', 'n A2', 'n A3')[i], .012)
    label(g.on(-.009, .048, .026, -.04), 'tape 0', .021)
    strap(g.on(.048, 0, 0, math.pi / 2), [(-.099, 0, .003), (-.099, 0, .026),
          (-.087, 0, .028), (.087, 0, .028), (.099, 0, .026), (.099, 0, .003)], .012, BLACK)


def sprout():
    g = Frame((-1.287, .860, 1.325), (0, 0, -1), (-1, 0, 0))
    small(g, lathe([(.061, 0), (.061, .006), (.058, .013), (.049, .014)], 32), DARK, 'rubber')
    small(g, lathe([(.043, .009), (.047, .016), (.055, .084), (.059, .085),
                    (.059, .096), (.051, .099), (.049, .089)], 36), (.47, .34, .212))
    small(g, lathe([(.049, .0894), (.046, .090), (.014, .092)], 28), (.048, .025, .013), 'rubber')
    small(g, lathe([(.050, .036), (.052, .052), (.051, .054)], 32), TEAL, 'web')
    for i in range(14):
        angle = i * 2.40
        a = g.on(turn=angle)
        reach = .105 - .005 * i
        height = .106 + i * .007
        stem = [(0, 0, .090), (reach * .16, -.004, height), (reach * .45, 0, height + .018)]
        cord(a, stem, .0016, (.136, .18, .036), 'cloth', 6, .012)
        leaf = quad(1, 1, 8, 4)
        t, u = leaf.v[:, 0] + .5, leaf.v[:, 1] * 2
        width = (.019 + .005 * math.sin(i)) * (.05 + np.sin(t * math.pi))
        arch = .022 * np.sin(t * math.pi) + t * (.006 * i - .027)
        leaf.v = np.stack([reach * .45 + t * (.076 - .002 * i), width * u,
                           height + .018 + arch + width * (u * (.6 - t) - .25 * np.abs(u))], axis=1)
        colour = ((.054, .161, .040), (.10, .215, .048), (.148, .234, .064))[i % 3]
        small(a, leaf, colour, 'leather', .74)
        cord(a, leaf.v[18:25] + V(0, 0, .0002), .00062, (.25, .30, .064), 'cloth', 5)
    tag = g.on(.035, -.018, .085, -.26, lean=1.37)
    tile(tag.on(0, .019), .006, .040, .002, WHITE, 'plastic')
    tile(tag.on(0, .044, .002), .034, .017, .002, CREAM, 'plastic', back=True)
    label(tag.on(0, .044, .004), 'n C1', .012)


def sample_case(f):
    tile(f, .326, .233, .049, DARK, 'rubber', .015, True)
    small(f.on(0, 0, .038), ring(.312, .222, .012, .012, .018, .001, 4), (.45, .366, .206))
    for i in range(5):
        g = f.on((i - 2) * .058, -.018, .049)
        tile(g, .048, .171, .006, BLACK, 'cloth', .016)
        vial = g.on(0, -.071, .013, lean=-math.pi / 2)
        colour = ((.31, .146, .044), (.14, .083, .038), (.183, .182, .094))[i % 3]
        small(vial, lathe([(.011, 0), (.018, .006), (.018, .10), (.014, .111)], 18), colour, 'plastic', .65)
        small(vial, lathe([(.0185, .107), (.020, .109), (.020, .139), (.018, .141)], 18), ORANGE if i == 3 else GREY)
        small(vial, lathe([(.0184, .050), (.0184, .089)], 18), PAPER, 'cloth')
        label(g.on(0, -.001, .0315), ('n A1', 'n A2', 'n A3', 'n B1', 'n B2')[i], .012)
    label(f.on(-.074, .085, .049), 'tape 1', .024)
    strap(f, [(-.162, -.055, .048), (-.14, -.055, .079), (0, -.055, .082),
              (.14, -.055, .079), (.162, -.055, .048)], .016, KHAKI)


def instrument_roll(f):
    tile(f, .365, .261, .035, TEAL, 'paint', .016, True)
    tile(f.on(0, 0, .035), .35, .246, .009, DARK, 'rubber', .012)
    for i in range(3):
        g = f.on(-.132 + .049 * i, .021 - .014 * i, .044)
        tile(g, .041, .19, .004, BLACK, 'cloth', .016)
        grip = g.on(0, -.091, .011, lean=-math.pi / 2)
        small(grip, lathe([(.009, 0), (.015, .007), (.015, .021), (.012, .055), (.016, .072),
                            (.016, .082), (.011, .084)], 16, squash=lambda a, r, z: 1 + .055 * math.sin(8 * a)),
              (RUSSET, KHAKI, ORANGE)[i], 'rubber')
        small(grip, lathe([(.0157, .012), (.0157, .017)], 16), CREAM, 'plastic')
        small(grip, lathe([(.009, .084), (.009, .093), (.0033, .095), (.0033, .177), (.0015, .183)], 10), STEEL, 'metal')
        tile(g.on(0, .039, .015), .026, .012, .004, KHAKI, 'web')
    for i in range(2):
        g = f.on(.025 + .06 * i, .002, .044)
        tile(g, .030, .188, .004, BLACK, 'cloth', .013)
        tile(g.on(0, -.002, .005), .016, .141, .007, STEEL, 'metal')
        small(g.on(0, -.069, .005), ring(.020, .020, .009, .007, .010, .001, 3), STEEL, 'metal')
        for s in (-1, 1):
            jaw = [(0, .054), (.019, .062), (.021, .089), (.013, .091), (.011, .072), (0, .070)]
            points = [(s * (x + .0002), y) for x, y in jaw[::s]]
            small(g.on(0, 0, .006, .048), prism(points, .008, .001, 1), STEEL, 'metal')
        tile(g.on(0, -.009, .013), .035, .017, .003, KHAKI, 'web')
    for i in range(5):
        g = f.on(.141, .082 - .041 * i, .044)
        small(g, lathe([(.018, 0), (.018, .005)], 16), BLACK, 'cloth')
        r = .016 - .0011 * i
        small(g.on(0, 0, .004), lathe([(r, 0), (r, .018), (.67*r, .018), (.67*r, .007)], 12), STEEL, 'metal')
        small(g.on(0, 0, .0113), lathe([(.66*r, 0), (.66*r, .001)], 6), BLACK, 'rubber')
    bolts(f.on(0, 0, .044), [(s * .159, t * .112) for s in (-1, 1) for t in (-1, 1)], .0035)


def sleeping_bag():
    f = Frame((-1.521, .809, -2.235), (0, 0, -1), (0, 1, 0))
    profile = pad(.522, .542, .079, 1, 6, step=.010, wrinkle=2.6, seam=.018, seed=724)
    x, y, z = profile.v.T
    x *= .86 + .119 * np.cos((y - .028) * 5)
    z -= .015 * np.exp(-((x + .129) / .027) ** 2)
    y += np.sin(x * 10 + y * 6) * .009 - .038 * np.exp(-((x - .069) / .123) ** 2) * (y > .16) * (y - .16) * 9
    add(profile, f, 'cloth', TEAL, .87, True, up=False)
    grid = profile.v.reshape(-1, 53, 3)
    for side in (0, 52):
        cord(f, grid[:, side], .0055, KHAKI, 'web', 7)
    cord(f, grid[-1], .008, PAPER, 'cloth', 8)
    cord(f, grid[:, 12], .006, DARK, 'web', 7)
    cord(f, grid[:, 12] + V(0, 0, .004), .0028, STEEL, 'metal', 6)
    small(f.on(*grid[-4, 12]).on(.005, -.017, .006, .39), ring(.008, .021, .003, .003, .004, .00045, 3), STEEL, 'metal')
    for y in (-.148, .066):
        belt = [(-.304, y, -.014), (-.25, y, .044), (-.17, y, .079), (0, y, .086),
                (.17, y, .080), (.244, y, .054), (.304, y, -.014)]
        strap(f, belt, .042, STRAP)
        buckle(f.on(.076, y - .01, .085, math.pi / 2), .042, .034)


def strap(f, points, w, colour):
    section = [(-.0016, -w / 2), (.0016, -w / 2), (.0016, w / 2), (-.0016, w / 2)]
    small(f, sweep(curve(points, .026), section, up=V(0, 1, 0)), colour, 'web')


def boot(f):
    outline = [(.049, -.122), (.063, .033), (.064, .104), (.054, .14), (.028, .151), (-.031, .15),
               (-.054, .138), (-.062, .105), (-.062, .058), (-.051, -.029), (-.058, -.126), (-.040, -.143), (.037, -.143)]
    small(f, prism(outline, .033, .005, 2, back=True), BLACK, 'rubber')
    small(f.on(0, 0, .028), prism([(x * .986, y * .989) for x, y in outline], .010, .003, 2), KHAKI, 'leather')
    def vamp(v):
        x, y, z = v.T
        z += .023 * np.exp(-((y + .035) / .046) ** 2) * np.maximum(0, 1 - (x / .057) ** 2)
        return v
    small(f.on(0, .01, .035), cushion(.119, .267, .05, .042, .008, step=.008, seed=419, bend=vamp), RUSSET, 'leather')
    small(f.on(.001, .105, .038), cushion(.12, .088, .049, .032, .009, step=.009, seed=224), DARK, 'rubber')
    g = f.on(0, -.077, .045, lean=.15)
    small(g, lathe([(.056, 0), (.056, .052), (.059, .076), (.061, .108), (.058, .124),
                    (.050, .13), (.045, .126), (.044, .078)], 24), RUSSET, 'leather')
    small(g, lathe([(.061, .100), (.062, .113), (.061, .124), (.055, .132), (.045, .132),
                    (.043, .114), (.042, .084)], 24), DARK, 'cloth')
    small(g.on(0, 0, .085), lathe([(.042, 0), (.042, .002)], 20), BLACK, 'cloth')
    for s in (-1, 1):
        path = [(s * .020 * (-1)**i, .061 - .017 * i, .09 + .007 * i) for i in range(5)]
        path.extend([(s * .018, -.023, .132), (-s * .019, -.035, .15)])
        cord(f, path, .0025, PAPER, 'web', 7, .011)
        for x, y, z in path[:5]:
            small(f.on(x, y, z - .006), lathe([(.004, -.005), (.005, .005), (.0025, .005)], 10), STEEL, 'metal')


def boots():
    f = wall(-1, 0, -2.235).on(-.047, -.01, .026)
    tile(f, .347, .319, .009, DARK, 'rubber', .024)
    for side in (-1, 1):
        boot(f.on(side * .077, 0, .008, side * -.051))
    strap(f, [(-.180, .044, 0), (-.132, .044, .084), (-.086, .044, .111),
              (.085, .044, .112), (.132, .044, .084), (.18, .044, 0)], .03, STRAP)
    buckle(f.on(0, .044, .111, math.pi / 2), .034, .025)


def jacket():
    f = REAR.on(-1.055, 1.695, .015)
    tile(f.on(0, -.03), .056, .121, .016, GREY)
    cord(f, [(0, -.036, .012), (0, -.036, .081), (0, -.025, .106), (0, .009, .113)], .009, STEEL)
    cord(f, [(-.029, -.09, .064), (0, -.019, .077), (.025, -.081, .068)], .006, KHAKI, 'web')
    def drape(v):
        x, y, z = v.T
        x *= 1 - .25 * np.exp(-((y - .294) / .10)**2)
        x += .009 * np.cos(15 * y) - .014 * np.sin(6 * y)
        y += .025 * np.sin(x * 14) + .023 * np.cos(34 * x + y * 4)
        z += .033 + .012 * np.sin(x * 69 + y * 4) + .006 * np.sin(118 * x + y * 7)
        return v
    coat = f.on(0, -.452)
    cloth = cushion(.416, .725, .067, .068, .026, step=.013, panels=1, seed=792, bend=drape)
    add(cloth, coat, 'cloth', (.29, .091, .042), fine=True, up=False)
    grid = cloth.v.reshape(-1, 33, 3)
    cord(coat, grid[:, 16], .010, (.067, .046, .031), 'web', 9)
    cord(coat, grid[:, 16] + V(0, 0, .008), .004, STEEL, 'metal', 6)
    cord(coat, grid[1], .009, RUSSET, 'web')
    for s in (-1, 1):
        arm = f.on(s * .186, -.42, .042, -.060 * s, .056, -.18 * s)
        def sleeve(v):
            x, y, z = v.T
            x *= .86 + .16 * np.sin(y * 5.7)
            x += s * (.04 * np.sin(9 * y + 1) - .014 * np.sin(21 * y))
            z += .020 + .008 * np.sin(67 * y + x * 19) + .005 * np.sin(123 * y - 20 * x)
            return v
        draped = cushion(.142, .574, .076, .062, .027, step=.009, seed=s + 540, bend=sleeve)
        small(arm, draped, (.325, .112, .047), 'cloth')
        edge = draped.v.reshape(-1, 16, 3)
        for row, tint, radius in ((4, DARK, .022), (42, KHAKI, .012), (44, CREAM, .006)):
            cord(arm, edge[row], radius, tint, 'web')
        flap = coat.on(.087 * s, .128, .113, -.08 * s, tip=s * .18)
        tile(flap, .112, .118, .012, RUSSET, 'cloth', .009, True)
        tile(flap.on(0, .037, .010), .113, .036, .009, KHAKI, 'web', .006)
        small(flap.on(0, .034, .019), lathe([(.007, 0), (.006, .003)], 10), DARK, 'metal')
        collar = [(.112 * s, -.165, .055), (.068 * s, -.084, .086), (.04 * s, -.126, .134), (0, -.215, .123)]
        cord(f, collar, .031, KHAKI, 'cloth', 12)
    tile(coat.on(-.087, .106, .126, -.078), .079, .037, .003, CREAM, 'web')
    label(coat.on(-.087, .106, .129, -.078), 'ship', .021)


def supplies():
    f = REAR.on(1.024, .705, .014)
    tile(f, .667, .32, .019, GREY, 'paint', .013)
    for i, tint in enumerate((OLIVE, PAPER, KHAKI)):
        g = f.on(-.227 + .135 * i, -.018 + .011 * i, .022, .025 * (1 - i))
        tile(g, .13, .223, .006, tint, 'web', .004)
        small(g.on(0, 0, .004), pad(.114, .192, .036, 1, 1, step=.008, wrinkle=5.2, seed=95 + i), tint, 'cloth')
        tile(g.on(0, .036, .041), .073, .062, .003, CREAM, 'web')
        label(g.on(0, .051, .044), 'rations', .017)
        label(g.on(0, .024, .044), ('n A1', 'n B1', 'n D4')[i], .024)
    q = f.on(.20, .0, .019)
    for i in range(4):
        g = q.on(-.081 + .053 * i, -.014, .022, lean=-math.pi / 2)
        small(g, lathe([(.018, -.088), (.014, -.078), (.014, .066), (.021, .079)], 16), STEEL, 'metal')
        for d in (-.091, .068):
            small(g.on(0, 0, d), lathe([(.022, 0), (.022, .019), (.018, .022)], 8), DARK, 'metal')
    label(q.on(0, .118), 'tape 2', .023)
    for x, w in ((-.094, .216), (.20, .118)):
        strap(f.on(x, -.058), [(-w, 0, .011), (.012 - w, 0, .065),
                               (w - .012, 0, .065), (w, 0, .011)], .038, STRAP)
        buckle(f.on(x, -.058, .064, math.pi / 2), .042, .028)


def fieldwork():
    notebooks()
    sprout()
    mid = Frame((-1.513, .811, -.35), (0, 0, -1), (0, 1, 0))
    instrument_roll(mid.on(-.194, .016))
    sample_case(mid.on(.189, .019))
    supplies()
    sleeping_bag()
    boots()
    jacket()
