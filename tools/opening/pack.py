# Makes the game's files of the cabin from what export.py and bake.py left: uv run --with numpy --with pillow tools/opening/pack.py [what ...]
import gzip, io, json, math, os, struct, sys
import numpy as np
from PIL import Image
WORK = os.path.expanduser('~/Dev/alien-valley-opening-work'); OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/opening/cabin'); SCANS = WORK + '/scans'; os.makedirs(OUT, exist_ok=True)
GROUPS = ['main', 'accent', 'screens', 'front', 'rear', 'floor', 'window', 'hatch', 'sun']; KINDS = ['paint', 'metal', 'rubber', 'cloth', 'leather', 'web', 'plastic', 'prop', 'lamp', 'screen', 'pitted', 'tread', 'glass', 'decal']
want = sys.argv[1:] or ['mesh', 'map', 'round', 'scan', 'prop', 'label', 'small']; size = lambda f: os.path.getsize(f'{OUT}/{f}')
def octa(n): n = n / np.maximum(1e-9, np.abs(n).sum(1))[:, None]; x, y = n[:, 0], n[:, 1]; f = n[:, 2] < 0; a = np.where(f, (1 - np.abs(y)) * np.where(x >= 0, 1, -1), x); b = np.where(f, (1 - np.abs(x)) * np.where(y >= 0, 1, -1), y); return np.stack([a, b], -1)
def planes(a): return np.frombuffer(np.ascontiguousarray(a).tobytes(), np.uint8).reshape(-1, a.itemsize).T.tobytes()      # all low bytes first, then the high ones: packs better
def steps(a): d = np.diff(np.concatenate([np.zeros((1,) + a.shape[1:], a.dtype), a]), axis=0); return d                      # what changes from one to the next
def pieces(index, n):                                          # the lowest point number of the loose piece that each point belongs to
    t = index.reshape(-1, 3).astype(np.int64); mark = np.arange(n)
    while True:
        low = mark[t].min(1); new = mark.copy(); [np.minimum.at(new, t[:, j], low) for j in range(3)]; new = new[new]
        if (new == mark).all(): return mark
        mark = new
def alone(d):                                                 # the triangles without the ones that lie twice in the same place: they would flicker against each other
    t = d['index'].reshape(-1, 3).astype(np.int64); p = d['pos'][t]; c = p.mean(1); n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]; kind = d['kind'][t[:, 0]]
    key = np.concatenate([np.round(np.sort(p, axis=1) * 2500).reshape(len(t), -1), np.round(n * 20), kind[:, None]], 1).astype(np.int64); first = np.zeros(len(t), bool); first[np.unique(key, axis=0, return_index=True)[1]] = True
    frame = (kind < 2) & (p[:, :, 0].min(1) > 1.424) & (p[:, :, 0].max(1) < 1.551) & (c[:, 1] > -.03) & (c[:, 1] < 1.99) & (c[:, 2] > .26) & (c[:, 2] < 1.36) & (np.abs(n[:, 0]) < .05)      # two rings round the hatch share 13 cm with the tunnel behind them
    frame &= np.einsum('ij,ij->i', n[:, 1:], np.c_[.98 - c[:, 1], .81 - c[:, 2]]) > 0; keep = first & ~frame; print('  twice in one place:', (~first).sum(), 'of the ring:', frame.sum()); return t[keep].reshape(-1)
def through(d):                                               # a cheek and a corner of the ceiling beside the hatch reach out through the ship's skin: that part is cut off and marked, the game shows it only to those inside
    d = {k: d[k] for k in d.files}; t = d['index'].reshape(-1, 3).astype(np.int64); p = d['pos'][t]; n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]; skin = np.array([.697, .447, .5595])
    cheek = (np.abs(n[:, 2]) > .99) & (np.abs(p[:, :, 2] - p[:, :1, 2]).max(1) < .003) & (p[:, :, 2].min(1) > 1.4) & (p[:, :, 2].max(1) < 1.5) & (p[:, :, 1].min(1) > 1.38); roof = (np.abs(n[:, 1]) > .99) & (np.abs(p[:, :, 1] - 2.055).max(1) < .004) & (p[:, :, 0].min(1) > .9) & (p[:, :, 2].max(1) > 1)
    cut = np.flatnonzero((cheek | roof) & ((p @ skin).max(1) > 2.53)); keep = np.ones(len(t), bool); keep[cut] = False; keys = [k for k in d if k not in ('index', 'hinge')]; more = {k: [] for k in keys}; only = [np.zeros(len(d['pos']), np.uint8)]; faces = []; at = len(d['pos'])
    for f in cut:
        side = d['pos'][t[f]] @ skin - 2.53
        for sign in (-1, 1):
            poly = []
            for i in range(3):
                a, b = side[i] * sign, side[(i + 1) % 3] * sign; e = np.eye(3)
                if a >= 0: poly.append(e[i])
                if a * b < 0: r = a / (a - b); poly.append(e[i] * (1 - r) + e[(i + 1) % 3] * r)
            if len(poly) < 3: continue
            w = np.array(poly)
            for k in keys: v = d[k][t[f]]; more[k].append(np.repeat(v[:1], len(w), 0) if v.dtype == np.uint8 else (w @ v.astype(np.float64)).astype(v.dtype))
            only.append(np.full(len(w), 1 if sign > 0 else 0, np.uint8)); faces += [(at, at + i, at + i + 1) for i in range(1, len(w) - 1)]; at += len(w)
    for k in keys: d[k] = np.concatenate([d[k], *more[k]])
    d['index'] = np.concatenate([t[keep], np.array(faces, np.int64).reshape(-1, 3)]).reshape(-1).astype(np.uint32); d['only'] = np.concatenate(only); print('  through the skin:', len(cut), 'triangles'); return d
if 'mesh' in want:
    blob = b''; head = {'meshes': {}, 'groups': GROUPS, 'unit': 1 / 9000, 'uv': 1 / 4000, 'grid': dict(at=(-1.5, .15, -2.6), step=(.5, .475, .5), n=(7, 5, 11))}; tops = {}
    names = ['cabin', 'ramp', 'panel', 'fine', 'decals', 'charm', 'pen', 'glass', 'glass small', 'ramp glass']; data = {k: np.load(f'{WORK}/out/{k}.npz') for k in names}; data['cabin'] = through(data['cabin'])
    from linkage import linked
    head['joints'] = json.load(open(WORK + '/joints.json'))
    data['linkage'] = linked(WORK, head['joints'])
    names.append('linkage')
    lit = [data[k]['lit'] for k in names if 'lit' in data[k]]; top = np.percentile(np.concatenate(lit), 99.7, axis=0) if lit else np.ones(9); maps = [f'{WORK}/bake/{g}-calm.npy' for g in GROUPS]
    top = np.array([max(t, np.percentile(np.load(m)[::4, ::4], 99.8)) if os.path.exists(m) else t for t, m in zip(top, maps)]); head['top'] = [float(x) for x in top]
    def put(b): global blob; at = len(blob); blob += b; return [at, len(b)]
    for k in names:
        d = data[k]; n = len(d['pos']); K = d['kind']; small = np.isin(K, [KINDS.index(x) for x in ('prop', 'screen', 'decal')]); uv = d['uv'].astype(float) * np.where(small, 8, 1)[:, None]; big = ~small
        if big.any():                                            # whole tiles away for each loose piece by itself: a shift inside of a piece would squeeze the picture there
            part = pieces(d['index'], n); low = np.full((n, 2), np.inf); np.minimum.at(low, part, uv); uv[big] -= (np.floor(low[part] / 10) * 10)[big]
        if uv.max() > 16.38 or uv.min() < 0: print('  uv of', k, 'does not fit', uv.min(0), uv.max(0)); uv = np.clip(uv, 0, 16.38)
        m = {'points': n, 'pos': put(planes(steps(np.round(d['pos'] * 9000).astype(np.int16)).astype(np.int16).T.copy())), 'nor': put(planes(np.round(octa(d['nor']) * 32767).astype(np.int16).T.copy())), 'uv': put(planes(steps(np.round(uv * 4000).astype(np.uint16)).astype(np.uint16).T.copy())), 'tint': put(np.round(np.sqrt(np.clip(np.c_[d['tint'], d['gloss'] ** 2], 0, 1)) * 255).astype(np.uint8).T.tobytes()), 'tag': put(np.stack([d['kind'], d['lamp'], np.round(np.clip(d['wear'], 0, 1) * 255).astype(np.uint8), d['only'] if 'only' in d else d['kind'] * 0]).astype(np.uint8).tobytes())}
        if k in ('cabin', 'ramp', 'panel'): m['light'] = put(planes(steps(np.round(d['uvl'] * 65535).astype(np.uint16)).astype(np.uint16).T.copy()))
        if 'lit' in d and k in ('fine', 'decals'): m['lit'] = put(np.round(np.sqrt(np.clip(d['lit'] / top, 0, 1)) * 255).astype(np.uint8).T.tobytes())
        i = alone(d) if k in ('cabin', 'fine') else d['index'].astype(np.int64); s = np.diff(np.r_[0, i]); m['index'] = [*put(planes(((s << 1) ^ (s >> 63)).astype(np.uint32))), len(i)]; head['meshes'][k] = m; print('  %-12s %7d points %7d triangles' % (k, n, len(i) // 3))
    h = data['panel']['hinge']; head['hinge'] = [round(float(x), 5) for x in h]
    # light in the room: what falls on six sides of a speck, as mean and lean, for each light
    P = []
    for g in GROUPS:
        f = f'{WORK}/bake/{g}-probes.npy'
        if not os.path.exists(f): P.append(np.zeros((385, 4), np.float32)); continue
        e = np.load(f).reshape(-1, 6, 4).mean(2); shape = (11, 5, 7); dark = (e < np.percentile(e, 99) * 2e-4).sum(1) >= 5; e = e.reshape(*shape, 6); bad = dark.reshape(shape)
        for _ in range(12):                                   # points inside of things take over from their neighbours
            if not bad.any(): break
            s, c = np.zeros_like(e), np.zeros(shape)
            for ax in range(3):
                for d in (1, -1): r = np.roll(e, d, ax); ok = ~np.roll(bad, d, ax); idx = [slice(None)] * 3; idx[ax] = 0 if d == 1 else -1; ok[tuple(idx)] = False; s += r * ok[..., None]; c += ok
            new = bad & (c > 0); e[new] = (s / np.maximum(c, 1)[..., None])[new]; bad = bad & ~new
        e = e.reshape(-1, 6); P.append(np.stack([(e[:, 0] - e[:, 1]) / 2, (e[:, 2] - e[:, 3]) / 2, (e[:, 4] - e[:, 5]) / 2, e.mean(1)], -1))
    P = np.stack(P).astype(np.float16); head['probes'] = put(P.tobytes()); h = json.dumps(head).encode(); h += b' ' * (-len(h) % 4); raw = struct.pack('<I', len(h)) + h + blob; open(f'{OUT}/cabin.bin', 'wb').write(gzip.compress(raw, 9)); print('cabin.bin', size('cabin.bin'), 'of', len(raw)); json.dump(head['top'], open(WORK + '/top.json', 'w'))
def fill(a, ok):                                              # spreads the edges of the islands into the empty parts, so that small copies stay clean
    levels = [(a * ok[..., None], ok.astype(np.float32))]
    while levels[-1][0].shape[0] > 4: q, w = levels[-1]; f = lambda x: x.reshape(x.shape[0] // 2, 2, x.shape[1] // 2, 2, *x.shape[2:]).sum((1, 3)); levels.append((f(q), f(w)))
    out = None
    for q, w in levels[::-1]: mine = q / np.maximum(w, 1e-6)[..., None]; out = mine if out is None else np.where((w > 0)[..., None], mine, out.repeat(2, 0).repeat(2, 1))
    return out
if 'map' in want:
    top = np.array(json.load(open(WORK + '/top.json')))
    outside = np.load(WORK + '/bake/outside.npy') if os.path.exists(WORK + '/bake/outside.npy') else False; share = np.load(WORK + '/bake/share.npy')[..., None] if os.path.exists(WORK + '/bake/share.npy') else 1      # from seams.py
    for j in range(3):
        m = np.stack([np.load(f'{WORK}/bake/{g}-calm.npy') for g in GROUPS[j * 3:j * 3 + 3]], -1); raw = np.stack([np.load(f'{WORK}/bake/{g}-map.npy') for g in GROUPS[j * 3:j * 3 + 3]], -1); ok = (raw.max(-1) > 0) & ~np.asarray(outside); m = m * share if j == 2 else m; v = np.sqrt(np.clip(fill(m, ok) / top[j * 3:j * 3 + 3], 0, 1)); im = Image.fromarray(np.round(v[::-1] * 255).astype(np.uint8)); im.save(f'{OUT}/light{j}.avif', quality=82, subsampling='4:4:4', speed=4); print(f'light{j}.avif', im.size, size(f'light{j}.avif'), 'filled %.2f' % ok.mean())
if 'round' in want:                                           # what is mirrored: sharp to blurred copies one above the other, each twice as small
    top = []; W, H = 512, 256; LEVELS = [(512, 256, .10), (256, 128, .22), (128, 64, .38), (64, 32, .56), (32, 16, .78), (32, 16, 1.)]
    def way(w, h): u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); a, b = (u - .5) * 2 * math.pi, (v - .5) * math.pi; return np.stack([np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)], -1)     # left is +x, up +y, the middle looks to +z
    def blur(src, w, h, rough, n=192):                        # GGX, view along the normal
        a = rough * rough; i = np.arange(n) + .5; phi = 2 * math.pi * i * .61803398875; x = i / n; c = np.sqrt((1 - x) / (1 + (a * a - 1) * x)); s = np.sqrt(1 - c * c); N = way(w, h).reshape(-1, 3); up = np.where(np.abs(N[:, 1:2]) < .95, [[0, 1, 0]], [[1, 0, 0]]); T = np.cross(up, N); T /= np.linalg.norm(T, axis=1)[:, None]; B = np.cross(N, T); acc = np.zeros((len(N), src.shape[2])); wsum = 0; sh, sw = src.shape[:2]
        for p, cc, ss in zip(phi, c, s):
            hx, hy, hz = ss * math.cos(p), ss * math.sin(p), cc; lz = 2 * hz * hz - 1
            if lz <= 0: continue
            L = T * (2 * hz * hx) + B * (2 * hz * hy) + N * lz; u = (np.arctan2(L[:, 0], L[:, 2]) / (2 * math.pi) + .5) * sw - .5; v = (np.arcsin(np.clip(L[:, 1], -1, 1)) / math.pi + .5) * sh - .5; iu, iv = np.floor(u).astype(int), np.floor(v).astype(int); fu, fv = (u - iu)[:, None], (v - iv)[:, None]; g = lambda i, j: src[np.clip(j, 0, sh - 1), i % sw]; acc += lz * ((g(iu, iv) * (1 - fu) + g(iu + 1, iv) * fu) * (1 - fv) + (g(iu, iv + 1) * (1 - fu) + g(iu + 1, iv + 1) * fu) * fv); wsum += lz
        return (acc / wsum).reshape(h, w, -1)
    def small(a, w, h): return a.reshape(h, a.shape[0] // h, w, a.shape[1] // w, -1).mean((1, 3))
    pictures = []
    for i in (0, 1):
        full = [np.load(f'{WORK}/bake/{g}-round{i}.npy').astype(np.float64) for g in GROUPS]; grey = np.stack([f @ [.2126, .7152, .0722] for f in full], -1); mix = sum(f / max(1e-9, np.percentile(f, 95)) for f in full); tone = mix / np.maximum(1e-9, (mix @ [.2126, .7152, .0722])[..., None]); stack = np.concatenate([grey, np.clip(tone, 0, 3)], -1); stack = stack[:, ::-1]                 # Blender's picture has -x on its right
        base = np.stack([np.asarray(Image.fromarray(stack[..., c].astype(np.float32)).resize((W, H), Image.BOX)) for c in range(12)], -1); t = 0; sheet = np.zeros((H * 2 + 16, W + 4, 12))
        for (w, h, r) in LEVELS: s = base if w == 512 else small(base, *(max(w, 128), max(h, 64))); b = blur(s, w, h, r, 48 if w == 512 else 256); sheet[t:t + h, 2:w + 2] = b; sheet[t:t + h, 0:2] = b[:, -2:]; sheet[t:t + h, w + 2:w + 4] = b[:, :2]; t += h
        pictures.append(sheet)
    both = np.concatenate(pictures, 1); top = np.maximum(1e-6, np.percentile(both[..., :9], 99.9, axis=(0, 1))); print('round', both.shape, top.round(3)); json.dump([float(x) for x in top], open(f'{OUT}/round.json', 'w'))
    for j in range(4): q = np.sqrt(np.clip(both[..., j * 3:j * 3 + 3] / (top[j * 3:j * 3 + 3] if j < 3 else 3), 0, 1)); im = Image.fromarray(np.round(q * 255).astype(np.uint8)); im.save(f'{OUT}/round{j}.webp', quality=90, method=5) if j == 3 else im.save(f'{OUT}/round{j}.avif', quality=85, subsampling='4:4:4', speed=4)
    print('round', [size(f'round{j}.' + ('webp' if j == 3 else 'avif')) for j in range(4)])
lum = lambda im: (np.asarray(im.convert('RGB'), np.float32) / 255) ** 2.2 @ np.array([.2126, .7152, .0722], np.float32)
def surface(scan, px): d = Image.open(f'{SCANS}/{scan}/Diffuse.jpg'); g = lambda n: Image.open(f'{SCANS}/{scan}/{n}.jpg').convert('RGB'); r = lambda im: im if im.size[0] == px else im.resize((px, px), Image.LANCZOS); L = lum(r(d.convert('RGB'))); L = L / L.mean(); arm = np.asarray(r(g('arm')), np.uint8); n = np.asarray(r(g('nor_gl')), np.uint8); return np.dstack([np.clip(np.sqrt(L / 4) * 255, 0, 255).astype(np.uint8), arm[..., 1], arm[..., 0]]), np.dstack([n[..., 0], n[..., 1], arm[..., 2]])   # light (sqrt of a quarter), rough, hollow; lean x y, metal
if 'scan' in want:
    for name, list_, px, q in (('scan', ['blue_metal_plate', 'metal_plate_02', 'rubber_tiles'], 4096, 50), ('cloth', ['scuba_suede', 'leather_white', 'waffle_pique_cotton', 'green_metal_rust', 'metal_plate'], 2048, 50)):
        for i, s in enumerate(list_):
            a, b = surface(s, px)
            for k, im, qq in (('a', a, q), ('b', b, q + 8)): f = f'{name}{i}{k}.avif'; Image.fromarray(im).save(f'{OUT}/{f}', quality=qq, subsampling='4:4:4', speed=5); print(f, im.shape, size(f))
if 'prop' in want:
    PROPS = json.load(open(WORK + '/props.json')); px = 1024; A, B = [], []
    for name in PROPS:
        raw = open(f'{SCANS}/m_{name}/model.glb', 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; doc = json.loads(raw[20:20 + n]); base = 28 + n; bin_ = raw[base:]
        def tex(t): im = doc['images'][doc['textures'][t['index']]['source']]; v = doc['bufferViews'][im['bufferView']]; o = v.get('byteOffset', 0); return Image.open(io.BytesIO(bin_[o:o + v['byteLength']])).convert('RGB').resize((px, px), Image.LANCZOS)
        m = doc['materials'][0]; p = m['pbrMetallicRoughness']; c = np.asarray(tex(p['baseColorTexture'])); r = np.asarray(tex(p['metallicRoughnessTexture'])) if 'metallicRoughnessTexture' in p else np.full((px, px, 3), 128, np.uint8); nn = np.asarray(tex(m['normalTexture'])); A.append(c); B.append(np.dstack([nn[..., 0], nn[..., 1], r[..., 1]])); r[..., 2].mean() > 100 and print('  metal', name, r[..., 2].mean())
    for k, l, q in (('a', A, 60), ('b', B, 62)): im = Image.fromarray(np.concatenate(l)); im.save(f'{OUT}/prop{k}.avif', quality=q, subsampling='4:4:4', speed=5); print(f'prop{k}.avif', im.size, size(f'prop{k}.avif'))
if 'label' in want: im = Image.open(WORK + '/decals.png'); im.save(f'{OUT}/label.webp', quality=94, method=6, alpha_quality=100); print('label.webp', size('label.webp'))

if 'small' in want:                                           # for phones, which have no room to unfold a picture of 4096 dots
    os.makedirs(OUT + '/small', exist_ok=True)
    for f, px in [(f'scan{i}{k}', 1024) for i in range(3) for k in 'ab'] + [(f'cloth{i}{k}', 512) for i in range(5) for k in 'ab'] + [('propa', 512), ('propb', 512)] + [(f'light{i}', 1536) for i in range(3)]:
        im = Image.open(f'{OUT}/{f}.avif').convert('RGB'); im.resize((px, im.size[1] * px // im.size[0]), Image.BOX).save(f'{OUT}/small/{f}.avif', quality=74, subsampling='4:4:4', speed=5)
    print('small', sum(size('small/' + f) for f in os.listdir(OUT + '/small')))
