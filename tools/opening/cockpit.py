from ship import *

SLATE = (.104, .128, .125)
BRONZE = (.44, .255, .093)
BONE = (.76, .701, .57)
PANEL = Frame((0, 2.004, .88), (-1, 0, 0), (0, .169, -.986))
SOCKET = (-.81, 1.924, 1.32)


def skin(f, w, h, d, tint, kind='paint', r=.006, back=False):
    add(box(w, h, d, min(.002, d * .3), 2, r, back=back, n=3), f, kind, tint, fine=True)


def breaker(f, number, popped):
    add(lathe([(.014, 0), (.014, .003), (.0115, .004), (.0115, .006), (.009, .006)], 8, .16),
        f, 'metal', STEEL, .68, True)
    add(lathe([(.010, .004), (.010, .007), (.008, .008), (.006, .006)], 14), f, 'rubber', BLACK, fine=True)
    group = 'breakers' if popped else 'cabin'
    add(lathe([(.006, -.007), (.006, .013)], 12), f, 'plastic', BONE, fine=True, group=group)
    add(lathe([(.008, .008), (.010, .010), (.010, .022), (.008, .024), (.0001, .024)], 16),
        f, 'plastic', RED if number in (0, 7) else BLACK, fine=True, group=group)
    add(box(.009, .0018, .0008, 0), f.on(0, 0, .0242, .07 * (number % 3)), 'paint', BONE, fine=True, group=group)


def overhead():
    q = PANEL
    add(box(.62, 1.025, .18, .013, 3, .042, back=True), q.on(0, 0, -.18), 'paint', GREY)
    v = parts[-1]['v']
    v[:, 1] = np.minimum(v[:, 1], 2.122)
    add(box(.592, .995, .012, .003, 2, .028), q, 'rubber', BLACK)
    for side in (-1, 1):
        at = q.on(.144 * side, 0, .012)
        for j, y in enumerate((-.29, -.048, .19, .389)):
            h = (.368, .106, .359, .034)[j]
            tint = SLATE if j in (0, 2) else DARK
            g = at.on(0, y)
            add(box(.278, h, .009, .002, 2, .009), g, 'paint', tint)
            bolts(g.on(0, 0, .009), around(.278, h, .011, .24), .004)
        g = at.on(0, -.29, .009)
        for row, y in enumerate((-.096, .004, .104)):
            for i in range(8):
                f = g.on((i - 3.5) * .032, y)
                if side < 0:
                    toggle(f, (i + row * 3) % 6 != 0, row == 0 and i in (0, 1, 6))
                else:
                    breaker(f, i, (row, i) in ((0, 3), (0, 4), (1, 6), (2, 2)))
            label(g, 'row %d' % ((row + (side > 0)) % 4), .0098, 0, y + .032)
            skin(g.on(0, y - .038), .242, .001, .0007, CREAM, r=0)
        label(g, 'bus %d' % (0 if side < 0 else 1), .016, 0, .160)
        g = at.on(0, -.048, .009)
        for i in range(6):
            x = (i - 2.5) * .038
            c = (GREY, WHITE, KHAKI, DARK, WHITE, RED)[i]
            skin(g.on(x, 0), .035, .048, .006, BLACK, 'plastic', .003)
            skin(g.on(x, 0, .005, lean=.16*(-1)**i), .030, .040, .008, c, 'plastic', .004)
            led(g.on(x, .034), 'led amber' if i in (2, 5) else 'led green')
        g = at.on(0, .19, .009)
        label(g, 'bus %d' % (2 if side < 0 else 3), .015, 0, .154)
        for i in range(3):
            x = (i-1)*.083
            knob(g.on(x, .071), .018, (i - .7)*side)
            toggle(g.on(x, -.013), i != 1, i == 2)
        if side > 0:
            label(g, 'tape 3', .029, .053, -.077, -.09)
            gauge(g.on(-.075, -.091), 2, .043)
            label(g, 'bus 4', .014, .055, -.134)
        else:
            louvres(g.on(0, -.095), .19, .082, .012, BLACK)
        label(at.on(0, .389, .009), 'bus %d' % (5 if side > 0 else 6), .014)
        label(at, 'stripes2', .015, 0, .449, lift=.001)
        handrail([q.to((side*.292, y, deep))[0] for y, deep in ((-.36, -.03), (-.36, .06), (.31, .06), (.31, -.03))],
                 ORANGE if side < 0 else GREY, .010)
    for x in (-.185, -.025, .025, .185):
        skin(q.on(x, .474, .008), .034, .036, .018, STEEL, 'metal')
        bolts(q.on(x, .474, .026), [(0, 0)], .005)


def pinned(f, name, high, angle, taped=True):
    _, _, _, _, w, h = LABELS['at'][name]
    w *= high / h
    paper = f.on(0, 0, .001, angle)
    skin(paper, w-.001, high-.001, .0013, CREAM, 'cloth', .001, True)
    label(paper, name, high, lift=.00185)
    if taped:
        for x in (-.37*w, .37*w):
            skin(paper.on(x, high*.48, .0021, -.21 if x > 0 else .15), .041, .014, .0006, KHAKI, 'web', .0004)
    else:
        add(lathe([(.006, .002), (.006, .006), (.004, .008), (.0001, .008)], 14),
            paper.on(0, high*.44), 'plastic', RED, fine=True)


def keepsakes():
    bench = Frame((-1.541, 1.18, .81), (0, 0, -1), (0, 1, 0))
    pinned(bench.on(-.479, .022), 'tape 0', .041, -.043)
    pinned(bench.on(.483, -.027), 'print 1', .114, -.082, False)
    soft = Frame((-1.509, 1.225, -.165), (0, 0, -1), (0, 1, 0))
    skin(soft, .355, .295, .018, DARK, 'leather', .021)
    pinned(soft.on(-.044, .023, .018), 'calendar', .228, .053, False)
    pinned(soft.on(.115, -.054, .020), 'print 0', .107, -.089)
    wallboard = wall(1, 2, -.35, .26, .04)
    skin(wallboard, .66, .312, .016, KHAKI, 'leather', .016)
    pinned(wallboard.on(-.138, .01, .016), 'sketch 1', .210, -.053, False)
    pinned(wallboard.on(.136, -.028, .018), 'sketch 0', .175, .081)
    for x in (-.29, .28):
        webbing([wallboard.to((x, y, z))[0] for y, z in ((-.18,-.031), (-.154,.019), (.145,.019), (.18,-.03))],
                .017, up=wallboard.v, soft=False)
    label(FLOOR, 'scuff', .178, .825, .932, 1.44, lift=.0014)
    label(FLOOR, 'scuff', .165, .572, .889, -1.14, lift=.0013)
    label(FLOOR, 'scuff', .142, .63, -.07, -.33, lift=.0012)
    for x in (-.22, .22):
        f = wall(-1, 2, .81, .5).on(x, .235, .018)
        label(f, 'grease', .11, 0, -.019, .4 if x > 0 else -1., group='panel', lift=.0153)
    for s in (-1, 1):
        post = Frame((s*.819, 1.27, 2.368), (-1, -.095*s, .039*s), (0, 1, -.706))
        for i in (-1, 1):
            p = post.on(.010*i, 0, .042)
            cable([p.to((0, y, z))[0] for y, z in ((-.365, 0), (-.345, .026), (-.17, .031),
                  (.046, .028), (.32, .036), (.52, .03), (.668, .029), (.69, -.009))],
                  .006 if i > 0 else .008, BLACK if i > 0 else KHAKI, (.07, .3, .62, .9), n=9)
        for y in (-.176, .37):
            skin(post.on(0, y, .025), .064, .024, .062, DARK, 'rubber', .007, True)
            bolts(post.on(0, y, .087), [(-.023, 0), (.023, 0)], .0038)


def cup():
    base = Frame((-.68, .742, 1.492), (1, 0, 0), (0, 0, -1))
    add(lathe([(.054, -.067), (.060, -.023), (.059, -.012), (.052, -.008), (.052, 0), (.001, 0)], 36),
        base, 'rubber', BLACK, fine=True)
    for i in range(3):
        a = base.on(turn=i*2.094)
        skin(a.on(0, .05, -.005), .014, .005, .068, STEEL, 'metal', .001, True)
    add(lathe([(.048, .051), (.054, .052), (.055, .064), (.052, .066), (.048, .065), (.048, .051)], 40),
        base, 'metal', STEEL, .75, True)
    cup = base.on(0, 0, .001)
    add(lathe([(.038, 0), (.043, .003), (.045, .007), (.046, .102), (.048, .108), (.047, .112),
               (.042, .113), (.041, .109), (.040, .018), (.037, .013), (.0001, .013)], 48),
        cup, 'paint', (.60,.56,.428), .72, True, up=False)
    for y, r, c in ((.109, .0483, SLATE), (.092, .0462, (.104,.235,.232)), (.084, .0461, (.104,.235,.232))):
        stripe = lathe([(r, y-.0023), (r+.0002, y), (r, y+.0023)], 48)
        stripe.f.pop()
        add(stripe, cup, 'paint', c, .76, True)
    stain = lathe([(.0409, .067), (.0405, .069), (.0406, .075), (.0409, .076)], 40)
    stain.f.pop()
    add(stain, cup, 'paint', KHAKI, fine=True, up=False)
    grip = cup.on(turn=.82)
    path = curve([(.044,0,.09), (.068,0,.089), (.078,0,.077), (.076,0,.050), (.065,0,.038), (.044,0,.039)], .006)
    add(tube(path, .006, 12), grip, 'paint', CREAM, .76, True, up=False)


def services():
    cup()
    parts_tray()
    f = Frame(SOCKET, (-1, 0, 0), (0, 0, -1))
    add(box(.295, .275, .126, .012, 2, .024, back=True), f.on(0, 0, -.135), 'paint', GREY)
    skin(f.on(0, 0, -.009), .264, .246, .006, BLACK, 'rubber', .012)
    for i in range(5):
        g = f.on(-.103 + .032*i, .011)
        skin(g, .027, .178, .009, SLATE)
        for j in range(5):
            skin(g.on(0, -.063+.032*j, .008), .023, .023, .023, (WHITE, RED, KHAKI, WHITE, BLACK)[(i+j)%5], 'plastic', .002)
    lid = f.on(.139, 0, -.006, tip=-.75)
    skin(lid.on(.083, 0), .166, .24, .009, GREY, back=True)
    label(lid, 'warn', .064, .092, .012, lift=.010)
    bolts(lid.on(0, 0, .009), [(.015, -.098), (.015, .098)], .005)
    for y in (-.08, .08):
        add(lathe([(.009, -.023), (.009, .023)], 14), f.on(.137, y, 0, lean=math.pi/2), 'metal', STEEL, fine=True)
    for s in (1, -1):
        for i, tint in enumerate((BLACK, (.32,.05,.02), KHAKI, DARK, (.28,.32,.32))):
            x = s*(.801+.018*i)
            cable([(s*.23, 1.995, .394 + i*.018), (s*.37, 1.974, .29+i*.018), (s*.67, 1.976, .26+i*.018),
                   (x, 1.978, .43), (x+.014, 1.969-.005*i, .76), (x, 1.991, 1.24 if s<0 else 1.34)],
                  .007, tint, (.13, .39, .62, .87), n=8)
        if s > 0:
            w = Frame((.845, 1.994, 1.352), (-1, 0, 0), (0, 0, -1))
            add(box(.233,.176,.068,.012,2,.02,back=True), w.on(0,0,-.058), 'paint', CREAM)
            louvres(w.on(0, 0, .01), .15, .073)
    p = f.on(.077, -.07, 0)
    connector(p, .018, .045)
    plug = p.on(0, 0, .046)
    path = curve([(0, 0, 0), (-.004,.016,.021), (-.009,.098,.048), (.017,.235,.037),
                  (.004,.349,.013), (0,.414,.012)], .013)
    add(tube(path, .009, 12), plug, 'rubber', BLACK, fine=True, up=False, group='lead')
    for i, c in enumerate((BRONZE, RED, STEEL)):
        a = plug.on(0, .396+i*.015, .012, lean=-math.pi/2)
        add(lathe([(.012,0), (.014,.002), (.014,.013), (.011,.015)], 14), a, 'metal' if i!=1 else 'plastic',
            c, .8, True, group='lead')
    for s in (-1,1):
        add(tube([(s*.006,.428,.012), (s*.004,.454,.010+s*.004)], .0028, 7), plug, 'metal', BRONZE,
            .61, True, up=False, group='lead')


def parts_tray():
    f = Frame((1.052, .934, 1.965), (-1, 0, 0), (0, 0, 1))
    add(box(.326, .127, .012, .003, 2, .017), f.on(0, 0, -.012), 'rubber', BLACK)
    add(ring(.30, .10, .009, .009, .024, .002, 4), f, 'paint', SLATE, fine=True)
    bolts(f, [(x, y) for x in (-.139, .139) for y in (-.041, .041)], .004)
    for y in (-.034, .034):
        skin(f.on(0, y), .298, .005, .012, DARK, 'rubber')
    key = f.on(0, 0, .00935, tip=math.pi/2)
    for profile, kind, tint in [
        ([(.002,-.059),(.003,-.041),(.004,.004)], 'metal', STEEL),
        ([(.005,-.006),(.008,.001),(.009,.014),(.009,.054),(.006,.058),(.0001,.058)], 'plastic', ORANGE),
        ([(.0093,.008),(.0093,.014)], 'rubber', BLACK),
    ]:
        add(lathe(profile, 14), key, kind, tint, .7, True, group='driver', up=False)
    for x in (-.12, .12):
        skin(f.on(x, 0, .025), .011, .082, .003, GREY, 'metal', .002, True)


def trunk():
    post = Frame((1.377, .75, 1.52), (-.78, 0, .625), (0, 1, 0))
    add(box(.231, 1.08, .065, .012, 3, .023, back=True), post.on(0, .155, -.035), 'paint', GREY)
    add(box(.187, .985, .012, .004, 2, .014), post.on(0, .148, .030), 'rubber', BLACK)
    for i, tint in enumerate((KHAKI, BLACK, (.219,.06,.027), DARK, GREY)):
        x = (i - 2) * .031
        cable([post.to((x + .008*math.sin(i+y*6), y, .06+.011*math.cos(i+y*5)))[0]
               for y in (-.34, -.295, -.185, .08, .29, .415, .63)], .009 if i%2 else .013,
              tint, (.12, .73), n=9)
    for y in (-.31, -.10, .33, .608):
        skin(post.on(0, y, .081), .19, .024, .008, STEEL, 'metal', .002, True)
        for s in (-1, 1):
            skin(post.on(.092*s, y, .031), .017, .03, .055, DARK, 'rubber')
            bolts(post.on(.09*s, y, .089), [(0,0)], .005)
    b = post.on(0, .105, .083)
    add(box(.211, .31, .072, .008, 2, .022, back=True), b, 'paint', CREAM)
    skin(b.on(0, 0, .072), .19, .287, .006, SLATE, r=.014)
    bolts(b.on(0, 0, .078), around(.19, .287, .013, .155), .0045)
    label(b, 'bus 7', .017, 0, .113, lift=.079)
    gauge(b.on(0, .036, .078), 0, .051)
    valve(b.on(0, -.075, .078), .044)
    skin(post.on(0, -.353, .025), .224,.049,.072, DARK, 'rubber', .009, True)
    kick = wall(1, 0, 1.52, .50, .024)
    skin(kick,.316,.506,.047, GREY,'paint',.035,True)
    skin(kick.on(0,0,.047),.272,.432,.009, DARK,'rubber',.023)
    for y in np.linspace(-.161,.161,7):
        skin(kick.on(0,y,.056),.204,.012,.006, BLACK,'rubber',.004)
    bolts(kick.on(0,0,.057),around(.272,.432,.018,.24),.0055)
    for s in (-1, 1):
        p = Frame((s*.447, .339, 1.276), (-1, 0, 0), (0, .985, .174))
        cable([p.to((x*s, y, z))[0] for x, y, z in
               ((.278,.256,.009), (.21,.255,.055), (.125,.229,.068), (-.16,.25,.068),
                (-.24,.184,.077), (-.218,-.19,.083), (-.15,-.205,.055), (-.107,-.18,-.03))],
              .013, KHAKI, (.16, .39, .61, .79), n=10)
        for i in (-1,1):
            connector(p.on(i*.1, .256, 0), .016, .055)
        a = p.on(.004,-.178,.04)
        skin(a, .285,.115,.021,GREY, 'paint', .014, True)
        webbing([a.to((x,y,z))[0] for x,y,z in ((-.093,0,.022),(-.087,.038,.064),(.003,.055,.085),
                 (.09,.034,.065),(.098,0,.022))], .031, .004, STRAP, V(0,0,1))
        bolts(a.on(0,0,.021), [(-.093,0),(.098,0)])
    for x in (-.323, .323):
        g = PANEL.on(x, -.018, .105)
        skin(g, .036, .676, .032, DARK, 'metal', .009, True)
        for y in (-.196,.183):
            at = g.on(-.017 if x>0 else .017, y, .012, tip=-2.04 if x>0 else 2.04)
            add(box(.028, .256, .009, .001, 1, .005), at, 'lamp', (1,.82,.60), lamp='accent')
        for y in (-.305, .305):
            skin(g.on(0, y, -.123), .032, .034, .124, GREY, back=True)
    h = Frame((-.887, 1.866, .965), (-1,0,0), (0,0,-1))
    skin(h.on(0, 0, -.143), .043,.035,.118, DARK, 'rubber', .012, True)
    hook = [(.021*math.cos(t), .021*math.sin(t), 0) for t in np.linspace(-.26, math.pi+.26, 21)]
    add(sweep(hook, rounded(.005,.028,.0015,2), up=V(0,0,1)), h.on(0,0,0,lean=-math.pi/2),
        'metal', GREY, .72, True, up=False)


def stowage():
    f = wall(1, 2, -2.235, .47, .042)
    for i, tint in enumerate((OLIVE, KHAKI, (.25, .082, .021))):
        a = f.on(.208*(i-1), -.034, 0, -.11 + i*.065)
        add(pad(.202, .322, .088, 1, 1, step=.013, wrinkle=4.5, seed=113+i), a, 'cloth', tint, fine=True)
        skin(a.on(0, -.045, .087), .081, .04, .002, CREAM, 'web', .003)
        label(a.on(0, -.045, .089), 'n '+('A1','B2','D4')[i], .027)
    for s in (-1, 1):
        for a in np.arange(-.50, .51, .083):
            lo, hi = max(-.23, -.36-a), min(.23, .36-a)
            def net(y):
                x = a+y
                depth = .115 - .101*(max(abs(x)/.36, abs(y)/.23))**12
                return (x, s*y, depth + s*.0026)
            add(tube([net(y) for y in np.linspace(lo,hi,13)], .003, 6), f, 'web', DARK, fine=True, up=False)
    for s in (-1, 1):
        skin(f.on(s*.36, 0, -.024), .022, .477, .04, DARK, 'rubber')
        skin(f.on(0, s*.23, -.019), .703, .022, .037, DARK, 'rubber')
        bolts(f.on(0, s*.23, .017), [(x,0) for x in (-.36, -.15, .15, .36)], .006)
    b = Frame((0, .86, -.095), (1,0,0), (0,math.cos(math.pi/15),-math.sin(math.pi/15)))
    for s in (-1,1):
        g = b.on(s*.189, .428, .002)
        skin(g, .076,.064,.011,DARK,'rubber',.009)
        skin(g.on(0,0,.011), .06,.044,.004,STEEL,'metal',.005)
        label(g.on(0,0,.016), 'warn' if s>0 else 'n 07', .031)
        bolts(g.on(0,0,.012), [(x, 0) for x in (-.033,.033)],.003)
        h = b.on(s*.092,.288,.111, -.055*s)
        skin(h,.050,.073,.009,DARK,'rubber',.004,True)
        skin(h.on(0,0,.008),.041,.050,.003,KHAKI,'web',.003)
        label(h.on(0,0,.011),'n 07',.025)
        for y in (-.029,.029):
            skin(h.on(0,y,.009),.058,.009,.005,STEEL,'metal',.002,True)
        lap = Frame((.078*s,.498,.264), (1,0,0), (0,.06,-1)).on(turn=s*.68)
        add(ring(.036,.018,.003,.006,.005,.0009,4),lap,'metal',STEEL,.63,True)
        skin(lap.on(0,-.017),.030,.018,.004,STEEL,'metal',.002,True)
        skin(lap.on(0,-.017,.004),.015,.007,.001,BLACK,'rubber',.002)
        for offset in (-.019,.019):
            for i in range(14):
                stitch = b.on(s*(.075+.00072*i)+offset,.373-i*.008,.102+min(i*.0017,.01))
                add(tube([(0,0,0),(.0005,-.005,0)],.00054,5),stitch,'web',KHAKI,fine=True,up=False)
    for x in (-.16,.16):
        webbing([b.to((x, y, z))[0] for y,z in ((-.274,-.026),(-.25,-.107),(-.22,-.115),(-.05,-.116),(-.035,-.026))],
                .028, .004, OLIVE, up=V(0,1,0))
    k = Frame(b.on(0,-.15,-.052).at, -b.u, b.v)
    add(pad(.34,.196,.062,3,1,step=.012,wrinkle=3.,seed=912),k,'cloth',KHAKI,fine=True)
    skin(k.on(0,0,.064), .125,.081,.003,WHITE,'web')
    label(k.on(0,0,.067),'cross',.073)
