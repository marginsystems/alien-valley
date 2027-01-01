from ship import *

GRAPHITE = (.072, .084, .081)
ENAMEL = (.174, .207, .202)
SADDLE = (.106, .058, .033)
BRASS = (.57, .34, .123)
BONE = (.73, .665, .523)
YOKE = (0, .826, .613)
QUADRANT = (-.386, .687, .484)
DIALS = Frame((0, .929, .835), (-1, 0, 0), (0, .8, .6))


def front(p):
    return Frame(p, (-1, 0, 0), (0, 1, 0))


def top(p):
    return Frame(p, (-1, 0, 0), (0, 0, 1))


def detail(f, shape, kind, tint, gloss=1., wear=1., group='cabin'):
    add(shape, f, kind, tint, gloss, True, wear, group, up=False)


def screw(f, r=.0042, group='cabin'):
    detail(f, lathe([(1.2*r, 0), (r, .0015), (.84*r, .0021)], 10), 'metal', STEEL, .7, group=group)
    detail(f.on(0, 0, .0025, luck.random() * 3), quad(1.55*r, .0013), 'plastic', BLACK, group=group)


def horn(f, s):
    g = 'yoke'
    spine = [(.038, -.006, 0), (.064, -.018, 0), (.106, -.026, .002),
             (.148, -.020, .005), (.164, -.001, .008), (.168, .021, .011)]
    p = curve([(x*s, y, z) for x, y, z in spine], .011)
    section = rounded(.043, .041, .009, 3)
    mold = sweep(p, section, up=V(0, 0, 1), sharp=70, scale=lambda t: .91 + .2*math.cos(6.1*t))
    mold.wear = np.clip(np.abs(mold.v[:, 2] - .004) * 58, 0, 1)
    detail(f, mold, 'paint', ENAMEL, .96, .91, g)
    for x, y, z in (spine[2], spine[3]):
        screw(f.on(x*s, y, z+.018), .0046, g)

    hand = f.on(s*.168, .014, .011, turn=.085*s, lean=-1.37)
    profile = [(.021, -.009), (.025, -.005), (.026, .003), (.024, .008), (.021, .011),
               (.018, .020), (.0188, .038), (.020, .047), (.0205, .061), (.0199, .070),
               (.019, .085), (.0185, .097), (.020, .109), (.024, .119), (.0235, .123)]
    grip = lathe(profile, 28, 0, 76)
    grip.v[:, 1] *= 1.145
    heights = grip.v[:, 2]
    grip.v[:, 0] += s*.0045*np.sin(heights*28)
    grip.v[:, 1] += .0023*np.cos(heights*240)*np.clip(grip.v[:, 1]*-66, 0, 1)
    detail(hand, grip, 'leather', SADDLE, .66, group=g)
    for z in (.005, .115):
        detail(hand.on(0, 0, z), lathe([(.024, 0), (.026, .001), (.026, .004), (.024, .006)], 24),
               'metal', STEEL, .71, group=g)
    seam = [(s*(.52*r+.0045*math.sin(z*28)), -.86*r*1.145+.0023*math.cos(z*240), z)
            for r, z in profile[4:-1]]
    detail(hand, tube(curve(seam, .006), .00115, 6), 'leather', KHAKI, group=g)
    for x, y, z in seam[1:-1]:
        detail(hand.on(x, y, z, turn=s*.5),
               tube([(-.0028, 0, 0), (.0028, 0, 0)], .00056, 5), 'web', CREAM, group=g)

    palm = hand.on(-s*.008, .002, .124, lean=1.04)
    detail(palm.on(0, 0, -.024), box(.074, .050, .051, .008, 3, .018, back=True),
           'plastic', DARK, 1., .86, g)
    detail(palm.on(0, 0, .026), box(.062, .040, .003, .0014, 2, .014), 'paint', GRAPHITE, group=g)
    cap = palm.on(-s*.010, 0, .029)
    detail(cap, lathe([(.014, 0), (.014, .003), (.012, .004)], 18), 'metal', STEEL, .74, group=g)
    detail(cap, lathe([(.010, .0034), (.0105, .009), (.009, .0115), (.007, .012)], 20),
           'plastic', RED if s < 0 else BONE, .79, group=g)
    toggle_at = palm.on(s*.015, 0, .028)
    detail(toggle_at, box(.014, .025, .006, .001, 1, .003), 'plastic', BLACK, group=g)
    detail(toggle_at.on(0, 0, .004, lean=.24), box(.012, .021, .008, .002, 2, .002),
           'plastic', ORANGE if s > 0 else GREY, group=g)
    for i in range(3):
        detail(toggle_at.on(0, 0, .004, lean=.24).on(0, .003*i-.003, .0076),
               box(.011, .0012, .001, .0004, 1), 'plastic', BLACK, group=g)
    trigger = hand.on(s*.004, .024, .099, lean=-.36)
    detail(trigger, box(.017, .012, .028, .004, 2, .005, back=True), 'paint', RED, group=g)


def yoke():
    f = front(YOKE)
    g = 'yoke'
    for s in (-1, 1):
        horn(f, s)
    detail(f.on(0, 0, -.156), lathe([(.022, 0), (.022, .12), (.032, .124), (.034, .132)], 32),
           'metal', STEEL, .66, group=g)
    detail(f.on(0, 0, -.029), box(.139, .105, .066, .010, 4, .035, back=True, n=6), 'paint', ENAMEL, group=g)
    detail(f.on(0, 0, .0365), box(.123, .090, .010, .003, 2, .029, n=6), 'plastic', GRAPHITE, group=g)
    for x in (-.044, .044):
        for y in (-.029, .029):
            screw(f.on(x, y, .0465), .0041, g)
    badge = f.on(0, 0, .0465)
    detail(badge, lathe([(.035, 0), (.035, .003), (.0325, .005), (.030, .005), (.029, .0032)], 40),
           'metal', BRASS, .68, group=g)
    detail(badge, lathe([(.029, .0031), (.028, .004), (.012, .006)], 40), 'paint', DARK, .62, .2, g)
    for s in (-1, 1):
        for j in range(3):
            wing = badge.on(s*(.014-.002*j), .006-.0054*j, .0058, turn=s*.27)
            detail(wing, box(.024-j*.004, .0031, .0014, .00052, 1, .001), 'metal', BRASS, .66, group=g)
    detail(badge.on(0, 0, .0071, math.pi/4), box(.010, .010, .0016, .0006, 1),
           'paint', ORANGE, .82, group=g)


def dial_face(f, name, radius=.043, group='cabin'):
    x, y, w, h, _, _ = LABELS['at'][name]
    rings = tuple(radius * factor for factor in (.21, .56, .837, .995))
    count = 40 if name.startswith('aux') else 20
    points = [(r*math.cos(i*math.tau/count), r*math.sin(i*math.tau/count), .0008)
              for r in rings for i in range(count)]
    faces = [tuple(range(count))]
    for j in range(len(rings)-1):
        for i in range(count):
            a, b = j*count+i, j*count+(i+1)%count
            faces.append((a, a+count, b+count, b))
    uv = np.array([((x + (.5 + u/(2*radius))*w)/LABELS['size'], 1 - (y + (.5 - v/(2*radius))*h)/LABELS['size'])
                   for u, v, _ in points])
    detail(f, Shape(points, faces, [uv[list(face)] for face in faces]), 'decal', (1, 1, 1), group=group)


def instrument(f, name):
    mode = name == 'compass'
    dial = f.on(0, 0, -.012)
    detail(dial, box(.108, .108, .009, .0024, 2, .015), 'paint', GRAPHITE)
    for x, y in ((-.044, -.044), (-.044, .044), (.044, -.044), (.044, .044)):
        screw(dial.on(x, y, .009), .0038)
    detail(dial, lathe([(.051, .008), (.051, .014), (.049, .017), (.0455, .017), (.045, .010)], 48),
           'metal', STEEL if mode else GREY, .71)
    detail(dial, lathe([(.049, .0165), (.049, .022), (.048, .023), (.0445, .024), (.043, .022),
                        (.043, .011), (.042, .0115)], 52), 'plastic', BLACK)
    dial_face(f, 'aux ' + name)
    pin = f.on(0, 0, .003)
    outline = [(-.0024, -.013), (.0024, -.013), (.0021, .014), (0, .0395), (-.0021, .014)]
    tint = BONE if name == 'current' else (.62, .054, .015)
    detail(pin, prism(outline, .0016, .0003, 1, 0, True), 'plastic', tint, group=name)
    if mode:
        detail(pin.on(0, 0, 0, math.pi), prism([(-.003, .005), (.003, .005), (0, .035)], .0018, .0004, 1, 0),
               'paint', BONE, group=name)
    detail(f, lathe([(.0062, .002), (.0062, .005), (.005, .006), (.0023, .006), (.0023, .007)], 16),
           'metal', BRASS if mode else GREY, .62)


def stand():
    foot = top((0, 0, .808))
    add(box(.156, .190, .025, .006, 2, .017), foot, 'paint', ENAMEL)
    bolts(foot.on(0, 0, .025), around(.156, .190, .016, .16))
    add(box(.094, .114, .742, .012, 2, .025), foot.on(0, 0, .018), 'paint', GRAPHITE)
    for y in (.066, .668):
        detail(foot.on(0, 0, y), box(.105, .125, .029, .004, 2, .024, back=True), 'metal', GREY)
    for s in (-1, 1):
        cable([(s*.027, .84, .866), (s*.057, .70, .84), (s*.065, .53, .79),
               (s*.062, .29, .78), (s*.05, .079, .84), (s*.026, .016, .855)],
              .011, BLACK, (.15, .42, .74, .93), n=12)
    wheel = front((0, YOKE[1], .788))
    add(box(.138, .166, .130, .014, 3, .032, back=True), wheel.on(0, -.025, -.078), 'paint', ENAMEL)
    detail(wheel.on(0, 0, .050), lathe([(.052, 0), (.052, .006), (.046, .010), (.034, .011)], 32), 'metal', GREY)
    folds = [(.036, .010)]
    for j in range(4):
        folds += [(.042-j*.003, .012+j*.008), (.041-j*.003, .015+j*.008), (.033-j*.003, .018+j*.008)]
    detail(wheel.on(0, 0, .050), lathe(folds, 36), 'rubber', BLACK)
    f = DIALS
    add(box(.444, .142, .092, .014, 3, .032, back=True, n=5), f.on(0, 0, -.109), 'leather', DARK)
    add(box(.431, .132, .011, .003, 2, .025, n=5), f.on(0, 0, -.023), 'paint', ENAMEL)
    for i, name in enumerate(('pressure', 'compass', 'current')):
        instrument(f.on(.116*(i-1)), name)
    for s in (-1, 1):
        knob(f.on(s*.190, -.020, -.012), .0105, s*.52)
        for i in range(2):
            led(f.on(s*.190, .017+.015*i, -.012), 'led green' if s*i <= 0 else 'led amber', .0034)


def arm(s):
    x = s*.386
    f = top((x, .739, .462))
    bar = [(s*.221, .359, .228), (s*.301, .359, .228),
           (s*.334, .422, .245), (s*.342, .516, .366), (s*.36, .652, .39)]
    section = rounded(.046, .036, .009, 3)
    add(sweep(corners(bar, .024), section, sharp=60), None, 'metal', GREY, up=False)
    cable([(s*.303, .422, .201), (s*.344, .418, .255), (s*.373, .491, .338),
           (s*.387, .565, .352), (s*.385, .675, .385)], .011, BLACK, (.18, .42, .77), n=10, step=.017)
    add(box(.188, .287, .106, .012, 3, .024, back=True), f.on(0, 0, -.114), 'paint', ENAMEL)
    detail(f.on(0, 0, -.010), box(.186, .285, .005, .001, 1, .024), 'rubber', BLACK)
    add(box(.19, .291, .006, .002, 2, .023), f.on(0, 0, -.006), 'paint', GRAPHITE)
    for sx in (-1, 1):
        for z in (-.128, .128):
            screw(f.on(.078*sx, z), .0045)
    face = Frame((x+s*.094, .678, .462), (0, 0, -s), (0, 1, 0))
    label(face, 'placard', .050, .044)
    for i in range(5):
        detail(face.on(-.102 + i*.014, 0), box(.006, .043, .002, .0009, 1, .002), 'plastic', BLACK)
    return f


def radio(f):
    for i in range(2):
        row = f.on(0, .101-i*.073)
        detail(row, box(.137, .068, .007, .002, 2, .005), 'paint', ENAMEL)
        led(row.on(.020, .020, .007), 'led green' if i == 0 else 'led amber', .0032)
        label(row.on(0, 0, .007), 'ctl guard' if not i else 'ctl vhf', .014, -.026, .021)
        detail(row.on(-.018, -.009, .007), box(.093, .036, .007, .002, 2, .005), 'plastic', BLACK)
        label(row.on(-.018, -.009, .014), 'ctl com ' + str(i), .027)
        knob(row.on(.048, -.005, .007), .014, .39-i*1.1, False, DARK)
        for x in (-.073, .073):
            screw(row.on(x, .002), .003)
    row = f.on(0, -.048)
    for x, name in ((-.057, 'vol'), (-.017, 'sql')):
        knob(row.on(x, -.004), .009, x*32, tint=CREAM)
        label(row, 'ctl ' + name, .0115, x, .020)
    for x, name, state in ((.024, 'mic', True), (.061, 'bus', False)):
        toggle(row.on(x, -.004), state)
        label(row, 'ctl ' + name, .0115, x, .020)
    detail(f.on(0, -.106), box(.134, .052, .004, .0014, 1, .008), 'paint', ENAMEL)
    for j, name in enumerate(('rcs', 'cut')):
        x = -.047 + j*.035
        toggle(f.on(x, -.109, .004), j == 0, True)
        label(f.on(x, -.089, .004), 'ctl ' + name, .011)
    for j in range(3):
        button(f.on(.017+j*.018, -.108, .004), .012, .017, tint=(BONE, ORANGE, DARK)[j])


def thumbwheel(f):
    shaft = f.on(-.075, 0, .062, tip=math.pi/2)
    detail(f.on(-.075, 0, .052), box(.025, .116, .005, .002, 1, .006), 'plastic', BLACK)
    tire = [(.0002, -.009), (.037, -.009), (.044, -.008), (.046, -.007), (.046, .007), (.044, .008), (.037, .009)]
    detail(shaft, lathe(tire, 64, 0, 38, lambda a, r, z: 1 - .034*(r > .045 and math.cos(a*32) > 0)),
           'plastic', DARK, .87)
    for i in range(12):
        at = shaft.on(0, 0, 0, turn=i*math.pi/6).on(.045, 0, 0, tip=math.pi/2)
        detail(at, box(.015, .004, .0016, .0005, 1), 'plastic', BONE, .83)
    label(f.on(-.075, .077, .052, turn=-math.pi/2), 'ctl trim', .012)


def throttle(f):
    pivot = top(QUADRANT)
    g = 'throttle'
    thumbwheel(pivot)
    for s in (-1, 1):
        x = s*.026
        plate = Frame(pivot.to((x-.0275, 0, 0))[0], (0, 0, 1), (0, 1, 0))
        for offset in (0, .033):
            a = plate.on(0, 0, offset+.002)
            sweep_top = [(.120*math.sin(t), .120*math.cos(t)) for t in np.linspace(.77, -.77, 29)]
            profile = [(-.0836, .051), (.0836, .051)] + sweep_top
            detail(a, prism(profile, .018, .002, 2, .004, True), 'paint', ENAMEL)
        slot = pivot.on(x, 0, 0)
        p = [(0, .116*math.sin(t), .116*math.cos(t)) for t in np.linspace(-.78, .78, 25)]
        for edge in (-.0071, .0071):
            detail(slot.on(edge), sweep(p, rounded(.0037, .007, .001, 2), up=V(0, 0, 1)), 'rubber', BLACK)
        for i in range(-7, 8):
            scale = pivot.on(x+s*.016, 0, 0, lean=i*.094)
            detail(scale.on(0, 0, .1197), box(.011 if not i % 3 else .006, .0019, .001, .0003, 1),
                   'paint', ORANGE if i > 4 else BONE, wear=.45)
        lever = pivot.on(x, 0, 0)
        detail(lever.on(0, 0, .068), box(.009, .025, .114, .003, 2, .004), 'metal', STEEL, .62, 1., g)
        detail(lever.on(0, 0, .138), box(.010, .028, .036, .002, 2, .003, back=True), 'paint', ORANGE, group=g)
        handle = lever.on(0, 0, .180, tip=math.pi/2)
        barrel = [(.019, -.024), (.023, -.022), (.025, -.018), (.024, -.007), (.024, .007),
                  (.025, .018), (.023, .022), (.021, .024)]
        detail(handle, lathe(barrel, 32), 'leather', GRAPHITE, .68, group=g)
        for t in (-1, 1):
            cover = handle.on(0, 0, 0, tip=math.pi if t < 0 else 0)
            detail(cover, lathe([(.025, .018), (.025, .020), (.022, .023), (.020, .0245)], 24),
                   'metal', GREY, .73, group=g)
            detail(cover, lathe([(.017, .024), (.014, .025)], 24), 'plastic', BLACK, group=g)
        for i in range(-2, 3):
            at = handle.on(0, 0, 0, turn=i*.21).on(-.023, 0, 0, tip=-math.pi/2)
            detail(at, box(.032, .0027, .0022, .0008, 1, .001), 'plastic', GREY, group=g)
        end = lever.on(0, -.024, .180, lean=math.pi/2)
        detail(end.on(0, 0, -.003), box(.028, .015, .005, .001, 1, .003), 'paint', ORANGE, group=g)
        for i in range(1 if s < 0 else 2):
            detail(end.on(-.0035*(s > 0) + i*.007, 0, .0023), box(.003, .009, .0008, 0),
                   'plastic', BONE, group=g)
    label(f, 'ctl thrust', .012, 0, .126)
    label(f, 'ctl idle', .012, 0, -.077)
    for x, name in ((-.046, 'cut'), (.046, 'gate')):
        toggle(f.on(x, -.107), False, True)
        label(f, 'ctl ' + name, .011, x, -.082)
    for j in range(4):
        led(f.on(.074, -.041 + .028*j), 'led amber' if j == 0 else 'led green')


def pedal(s):
    x = s*.158
    base = top((x, .012, .988))
    add(box(.137, .210, .024, .004, 2, .014, back=True), base, 'paint', GRAPHITE)
    bolts(base.on(0, 0, .024), around(.137, .210, .014, .185), .005)
    for dx in (-.044, .044):
        foot = base.on(dx, .029, .021)
        detail(foot, box(.016, .095, .050, .006, 2, .007), 'metal', GREY)
        detail(foot.on(0, 0, .045, lean=.18), box(.013, .034, .138, .005, 2, .006), 'paint', ENAMEL)
        joint = foot.on(0, 0, .042, tip=math.pi/2)
        detail(joint.on(0, 0, -.012), lathe([(.021, 0), (.022, .018), (.019, .024)], 20), 'metal', STEEL, .68)
        detail(joint.on(0, 0, -.014), lathe([(.012, 0), (.012, .032)], 6), 'metal', DARK)
    f = Frame((x, .166, .935), (-1, 0, 0), (0, .76, .65))
    detail(f.on(0, 0, -.035), box(.114, .102, .038, .006, 2, .013, back=True), 'paint', GRAPHITE)
    detail(f.on(0, 0, -.004), box(.134, .229, .016, .005, 2, .018, back=True), 'paint', ENAMEL)
    detail(f.on(0, 0, .012), box(.115, .205, .004, .001, 1, .009), 'tread', STEEL)
    for i in range(10):
        y = -.081+i*.018
        detail(f.on(0, y, .016), box(.095, .010, .005, .002, 2, .003), 'rubber', BLACK, .88)
        if i in (1, 2, 6, 7, 8):
            detail(f.on(s*.004, y, .0212), quad(.044 + .011*math.sin(i*3), .004), 'metal', GREY, .6)
    for dx in (-.057, .057):
        screw(f.on(dx, -.102, .012))
        screw(f.on(dx, .102, .012))
    detail(f.on(0, -.114, .009), box(.120, .009, .041, .002, 2, .004), 'metal', GREY)
    toes = [(-.060, .024, .010), (-.063, .024, .049), (-.047, .024, .080), (-.010, .024, .091),
            (.031, .024, .084), (.059, .024, .051), (.060, .024, .010)]
    strap = sweep(curve(toes, .011), rounded(.0036, .031, .0015, 1), up=V(0, 1, 0))
    detail(f, strap, 'web', STRAP)
    buckle(f.on(.026, .024, .089, tip=.26), .029, .027)


def controls():
    stand()
    yoke()
    radio(arm(1))
    throttle(arm(-1))
    for s in (-1, 1):
        pedal(s)
