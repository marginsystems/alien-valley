# Makes the two pictures of the planet that the fall looks at: its ground and its clouds.
#   uv run --with numpy --with opencv-python-headless python tools/opening/fall/planet.py <folder of the NASA tiles> <out>
# Ground: daily pictures of dry inland by NASA's VIIRS (public domain, fetched by tools/opening/fall/fetch.sh), mirrored, turned,
# bent, laid into each other and coloured as one land. Clouds: the same camera over dark sea, where white can only be cloud.
# All of them were taken shortly after noon in winter: one sun for all, about 35 degrees up. The shader turns the map until that sun stands where ours does.
import sys, os
import numpy as np, cv2
SRC, OUT = sys.argv[1], sys.argv[2]
SIDE, REACH, L = 2560, 1040., 230.          # dots, km from the middle to the rim, km within which the map is evenly fine
SUN = 158.                                  # compass bearing of the baked sun after mirroring
D = np.pi / 180

# What the pictures' bytes mean: NASA stretches reflectance by this curve.
CURVE = np.interp(np.arange(256), [0, 110, 160, 210, 240, 255], np.array([0, 30, 60, 120, 190, 255]) / 255).astype(np.float32)
def tiles(name, x0, y0, nx, ny, step, px):  # one picture, north up, west left, as reflectance
  rows = []
  for j in reversed(range(ny)):
    row = []
    for i in range(nx):
      x, y = x0 + i * step, y0 + j * step
      im = cv2.imread(f'{SRC}/{name.format(x=f"{x:g}", y=f"{y:g}")}')
      if im is None: raise SystemExit(f'no tile {name} {x} {y}')
      row.append(cv2.resize(im, (px, px), interpolation=cv2.INTER_AREA) if im.shape[0] != px else im)
    rows.append(np.hstack(row))
  return CURVE[np.vstack(rows)[..., ::-1]], (x0, y0 + ny * step, px / step)

# The map: finest in the middle, coarser outside, just as an eye above the middle needs it. Where in km (east, north) every dot lies.
K = REACH / np.hypot(L, REACH)
def plane(side=SIDE):
  u = ((np.arange(side) + .5) / side * 2 - 1) * K
  x, y = np.meshgrid(u, -u); r2 = np.minimum(x * x + y * y, .9995 * 1.)
  s = L / np.sqrt(np.maximum(1 - r2, 1e-3)); return (x * s).astype(np.float32), (y * s).astype(np.float32)

def value_noise(x, y, cell, seed):          # smooth noise -1..1 on the plane
  g = np.random.default_rng(seed).uniform(-1, 1, (256, 256)).astype(np.float32)
  return cv2.remap(np.tile(g, (2, 2)), ((x / cell) % 256 + .5).astype(np.float32), ((y / cell) % 256 + .5).astype(np.float32), cv2.INTER_CUBIC)

def lay(picture, x, y, lat0, lon0, turn=0, mirror=True, scale=1.):  # takes a picture of the globe to km around lat0, lon0
  im, (west, north, per) = picture
  a = turn * D; x, y = (x * np.cos(a) - y * np.sin(a)) / scale, (x * np.sin(a) + y * np.cos(a)) / scale
  if mirror: x = -x
  R = 6371.; c = np.hypot(x, y) / R + 1e-9; sc, cc = np.sin(c), np.cos(c); r = c * R
  la = np.arcsin(np.clip(cc * np.sin(lat0 * D) + y * sc * np.cos(lat0 * D) / r, -1, 1))
  lo = lon0 * D + np.arctan2(x * sc, r * np.cos(lat0 * D) * cc - y * np.sin(lat0 * D) * sc)
  px, py = (lo / D - west) * per - .5, (north - la / D) * per - .5
  # Coarse far out: read from a smaller copy so that nothing sparkles.
  step = np.gradient(px, axis=1) ** 2 + np.gradient(py, axis=1) ** 2; step = np.sqrt(np.maximum(step, np.gradient(px, axis=0) ** 2 + np.gradient(py, axis=0) ** 2))
  level = np.log2(np.maximum(step, 1)); out = None; small = im
  for k in range(int(np.ceil(level.max())) + 1):
    s = cv2.remap(small, ((px + .5) / 2 ** k - .5).astype(np.float32), ((py + .5) / 2 ** k - .5).astype(np.float32), cv2.INTER_CUBIC if k < 2 else cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    w = np.clip(1 - abs(level - k), 0, 1); w = w[..., None] if s.ndim == 3 else w
    out = s * w if out is None else out + s * w
    small = cv2.pyrDown(small)
  return out, (lo / D, la / D)

def blend(a, b, m, levels=8):               # b over a where m: every size of detail over its own width
  pa, pb, pm = [a], [b], [m]
  for _ in range(levels): pa.append(cv2.pyrDown(pa[-1])); pb.append(cv2.pyrDown(pb[-1])); pm.append(cv2.pyrDown(pm[-1]))
  out = pa[-1] * (1 - pm[-1][..., None]) + pb[-1] * pm[-1][..., None]
  for k in reversed(range(levels)):
    size = pa[k].shape[1::-1]; up = lambda v: cv2.pyrUp(v, dstsize=size); w = pm[k][..., None]
    out = up(out) + (pa[k] - up(pa[k + 1])) * (1 - w) + (pb[k] - up(pb[k + 1])) * w
  return out
smooth = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
LUMA = np.array([.2126, .7152, .0722], np.float32)
srgb = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-6) ** (1 / 2.4) - .055)

# Where things lie, as seen from the ship: it flies towards AHEAD (the game's sun stands behind its left shoulder).
AHEAD = SUN + 138.7
def at(ahead, right): a = AHEAD * D; return ahead * np.sin(a) + right * np.cos(a), ahead * np.cos(a) - right * np.sin(a)

def ground():
  x, y = plane()
  # Bent a little, so no outline is the one on a map.
  bx = x + 26 * value_noise(x, y, 210, 1) + 9 * value_noise(x, y, 80, 2); by = y + 26 * value_noise(x, y, 210, 3) + 9 * value_noise(x, y, 80, 4)
  sand = tiles('s/{x}_{y}.jpg', -3, 14, 5, 4, 5, 2000); far, _ = lay(sand, bx, by, 23.2, 8.2)
  hills = tiles('i/2021-12-28_{x}_{y}.jpg', 52, 27, 2, 2, 5, 2000)
  ox, oy = at(HERE[0], HERE[1]); near, (lo, la) = lay(hills, bx - ox, by - oy, 32.0, 57.3)
  # Finer than VIIRS can: single gullies from Landsat, as a share of light only.
  fine = tiles('w/i_{x}_{y}.jpg', 52, 27, 4, 4, 2.5, 2000); f, _ = lay(fine, bx - ox, by - oy, 32.0, 57.3); f = np.log(np.maximum(f @ LUMA, .02))
  dot = REACH / K / SIDE * 2; dot = 2 * L * K / SIDE; f = f - cv2.GaussianBlur(f, (0, 0), .75 / dot); near = near * np.exp(np.clip(f * FINE, -.5, .5))[..., None]
  # Keep clear of the sea, the woods and the clouds at the edge of the hills.
  edge = np.minimum.reduce([(lo - 52.9) * 95, (61.8 - lo) * 95, (la - 28.3) * 111, (35.6 - la) * 111, ((lo - 52) * .8 + (la - 27) - 2.9) * 85, (62.5 - lo + 38 - la - 2.2) * 75])
  m = smooth(-10, 60, edge + 45 * value_noise(x, y, 70, 7) + 25 * value_noise(x, y, 30, 8) - 40).astype(np.float32)
  a, b = np.log(np.maximum(far, .015)), np.log(np.maximum(near, .015))
  # One land: both lean towards the same mean colour.
  mean = lambda v, w: (v * w[..., None]).sum((0, 1)) / w.sum()
  ma, mb = mean(a, (np.hypot(x, y) < 700) * 1.), mean(b, m); goal = np.log(np.array(GOAL, np.float32))
  a = (a - ma) * [1.10, 1.12, 1.02] + ma + (goal - ma) * .62; b = (b - mb) * [1.30, 1.34, 1.38] + mb + (goal - mb) * .80
  c = np.exp(blend(a.astype(np.float32), b.astype(np.float32), m))
  # Nothing grows here: green becomes the brown next to it.
  g = np.maximum(c[..., 1] - (c[..., 0] * .62 + c[..., 2] * .38), 0); c[..., 1] -= g * .9; c[..., 0] += g * .25
  l = (c @ LUMA)[..., None]; c = l + (c - l) * COLOUR
  RIM = np.hypot(x, y) > REACH; c[RIM] = np.exp(goal)              # nobody looks there
  return np.clip(c, .012, .8), m

def sky(name):                              # what is cloud in a picture of the sea: red, because there the sea is darkest
  im, where = tiles(name, -76, 27, 5, 3, 5, 2000); b = im[..., 0]; h, w = b.shape
  low = cv2.erode(cv2.resize(cv2.GaussianBlur(b, (0, 0), 3), (w // 40, h // 40), interpolation=cv2.INTER_AREA), np.ones((5, 5))); low = cv2.resize(cv2.GaussianBlur(low, (0, 0), 3), (w, h), interpolation=cv2.INTER_CUBIC)
  return np.clip((b - np.clip(low, .02, .08) - .010) / .84, 0, 1), where
def clouds():
  x, y = plane(); a = np.sin(AHEAD * D), np.cos(AHEAD * D); ahead, right = x * a[0] + y * a[1], x * a[1] - y * a[0]
  n1, n2, n3 = value_noise(x, y, 240, 11), value_noise(x, y, 95, 12), value_noise(x, y, 40, 13)
  spot = lambda f, s, r, q=None: np.exp(-((ahead - f) / r) ** 2 - ((right - s) / (q or r)) ** 2)
  storm, lanes, out = sky('c1/{x}_{y}.jpg'), sky('c2/{x}_{y}.jpg'), 0
  # Where each picture is laid (km ahead, to the right), which place of it, turned, at what scale, and how much of it stays: thin cloud goes first.
  for scene, where, lat, lon, turn, scale, stay in [
    (storm, (500, 180), 38.4, -57.9, 0, .80, 1.35 * smooth(330, 150, np.hypot(ahead - 500, (right - 180) * .9) + 60 * n2 + 25 * n3)),       # the swirl
    (storm, (-40, 60), 34.0, -67.5, 14, .80, np.maximum(1.4 * spot(-10, 0, 150), .34 + .40 * n1 + .22 * n2 - 1.2 * spot(270, -40, 190, 260) - .9 * spot(520, 160, 300))),   # broken fields; the bank we fall into
    (lanes, (430, -430), 29.6, -70.5, 24, .85, 1.05 * smooth(.1, .75, spot(430, -430, 340, 250) + .20 * n2)),                                  # long streets on the left
    (lanes, (860, -330), 34.5, -61.0, -12, .9, 1.15 * smooth(.2, .7, spot(900, -250, 170, 520) + .15 * n2)),                                   # a front at the horizon
    (lanes, (150, 640), 30.2, -72.0, -30, .85, .95 * smooth(.2, .8, spot(150, 640, 420, 230) + .20 * n2)),
    (storm, (-600, -200), 30.5, -66.0, 0, .9, .75 * smooth(.2, .8, spot(-620, -200, 330, 600) + .25 * n1)),
  ]:
    cx, cy = at(*where); c, _ = lay(scene, x - cx, y - cy, lat, lon, turn, True, scale); c = np.clip(c, 0, 1); stay = np.clip(stay, 0, 1)
    out = 1 - (1 - out) * (1 - np.clip(c - .55 * (1 - stay), 0, 1) * smooth(0, .35, stay) * (1 + .25 * (1 - stay)))
  out[np.hypot(x, y) > REACH] = 0; return np.clip(out, 0, 1).astype(np.float32)
GOAL, COLOUR, FINE, HERE = (.350, .232, .142), 1.40, 1., (150, 0)
if __name__ == '__main__':
  os.makedirs(OUT, exist_ok=True); c, m = ground(); np.save(f'{OUT}/ground.npy', c.astype(np.float16))
  cv2.imwrite(f'{OUT}/ground.png', (srgb(c) * 255 + .5).astype(np.uint8)[..., ::-1]); print('ground', c.mean((0, 1)), c.min(), c.max())
  b = clouds(); np.save(f'{OUT}/clouds.npy', b.astype(np.float16)); cv2.imwrite(f'{OUT}/clouds.png', (np.sqrt(b) * 255 + .5).astype(np.uint8)); print('clouds', b.mean(), (b > .2).mean())
