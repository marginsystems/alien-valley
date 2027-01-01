# Cuts, layers and levels the raw takes and writes what the game loads:
#   uv run --with numpy --with scipy python tools/opening/sound/mix.py <work dir> [name ...]
# Raw takes come from make.ts and voice.ts. What is deep, and the pad, is made here.
import json, os, re, subprocess, sys, tempfile, wave
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt, fftconvolve, resample_poly
WORK, ONLY = os.path.expanduser(sys.argv[1]), sys.argv[2:]
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '../../..'); OUT = os.path.join(ROOT, 'public/opening/sound'); SR = 44100
os.makedirs(OUT + '/voice', exist_ok=True); os.makedirs(WORK + '/wav', exist_ok=True)

def load(path, sr=SR):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(sr), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(b, np.float32).astype(np.float64)
raw = lambda name: load(f'{WORK}/raw/{name}.mp3')
db = lambda v: 10 ** (v / 20)
def band(x, lo=None, hi=None, order=2):
    if lo: x = sosfilt(butter(order, lo, 'highpass', fs=SR, output='sos'), x)
    if hi: x = sosfilt(butter(order, hi, 'lowpass', fs=SR, output='sos'), x)
    return x
def cut(x, a, b, fade=.004, out=None):
    y = x[int(a * SR):int(b * SR)].copy(); n = int(fade * SR); m = int((out or fade) * SR); y[:n] *= np.linspace(0, 1, n); y[-m:] *= np.linspace(1, 0, m) ** 1.5; return y
def speed(x, k): # like a tape: slower is deeper
    n = int(len(x) / k); return np.interp(np.arange(n) * k, np.arange(len(x)), x)
def norm(x, peak=-1): return x / (np.abs(x).max() + 1e-9) * db(peak)
def lay(secs, *parts): # (when, level in dB, sound)
    o = np.zeros(int(secs * SR))
    for at, level, x in parts: i = int(at * SR); n = min(len(x), len(o) - i); o[i:i + n] += x[:n] * db(level)
    return o
def curve(x, *points): t = np.arange(len(x)) / SR; return x * np.interp(t, [p[0] for p in points], [p[1] for p in points])
def sub(secs, a, b, fall, attack=.004): # a falling deep tone: the weight under a blow
    t = np.arange(int(secs * SR)) / SR; hz = b + (a - b) * np.exp(-t / (fall * .28)); return np.sin(2 * np.pi * np.cumsum(hz) / SR) * np.exp(-t / fall) * np.clip(t / attack, 0, 1) * np.clip((secs - t) / (secs * .4), 0, 1)
def soft(x, drive=1.0): return np.tanh(x * drive) / np.tanh(drive)
def loud(x, sr=SR):
    p = f'{WORK}/wav/.m.wav'; wav(p, np.concatenate([x, np.zeros(sr)]) if x.ndim == 1 else x, sr); t = subprocess.run(['ffmpeg', '-hide_banner', '-i', p, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', t)[-1]), float(re.findall(r'Peak:\s+(-?[\d.]+|-inf) dBFS', t)[-1])
def wav(path, x, sr=SR):
    x = np.atleast_2d(x.T).T if x.ndim == 1 else x
    with wave.open(path, 'wb') as w: w.setnchannels(x.shape[1]); w.setsampwidth(2); w.setframerate(sr); w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())
def write(name, x, sr=SR, kbit=96):
    p = f'{WORK}/wav/{name.replace("/", "-")}.wav'; wav(p, x, sr); f = f'{OUT}/{name}.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', p, '-c:a', 'libmp3lame', '-b:a', f'{kbit}k', '-map_metadata', '-1', '-fflags', '+bitexact', '-id3v2_version', '0', f], check=True)
    l = loud(x, sr); print(f'{name:14s} {len(x) / sr:6.2f} s {l[0]:6.1f} LUFS peak {l[1]:5.1f} {os.path.getsize(f) / 1024:6.0f} KB')

# ---- what goes on: a little longer than needed, the game lays the last .4 s over the first ----
def hum():
    x = cut(raw('hum-1'), .5, 9.5); t = np.arange(len(x)) / SR; e = sum(a * np.sin(2 * np.pi * f * t + p) for f, a, p in [(60, .5, 0), (120, .32, 1), (180.4, .10, 2), (240, .08, .4), (423, .035, 1.3)]) * (1 + .10 * np.sin(2 * np.pi * t * 3 / 8.6))
    return norm(norm(band(x, 90), -6) + e * .05, -6)
def engine(): return norm(soft(norm(band(raw('engine-1')[int(.3 * SR):int(9.6 * SR)], 24, 900)), 1.4), -3)
def wind(): return norm(band(raw('wind-2')[int(.3 * SR):int(9.6 * SR)], 70), -3)
def shake(): return norm(soft(norm(band(raw('rattle-1')[int(.2 * SR):int(7.8 * SR)], 110)), 1.5), -2)
def fire():
    x = sum(k * np.roll(y / np.percentile(np.abs(y), 99.6), int(at * SR)) for k, at, y in [(k, at, band(raw(n), 160)[int(.3 * SR):int(9.7 * SR)]) for k, at, n in [(1, 0, 'camp-3'), (.8, 4.6, 'camp-1'), (.7, 6.9, 'camp-2')]]); x = soft(x, 1.1); g = band(raw('gas-2'), 700)[int(.2 * SR):int(5.8 * SR)]; g = norm(np.concatenate([g, g[::-1]])[:len(x)], -22)
    b = np.cumsum(np.random.default_rng(5).normal(size=len(x))); b = band(b - b.mean(), 45, 240); b = norm(b, -13) * (1 + .5 * np.sin(np.arange(len(x)) / SR * 2 * np.pi * 7 / (len(x) / SR - .4)))
    return norm(norm(x, -3) + g + b, -3)
# ---- single ones ----
def latch(): return norm(cut(raw('latch-3'), .38, 1.4, .002, .3), -3)
def pen(): # one hard tap of a recording, let fall by hand: each bounce sooner and softer
    x = band(raw('tick-1'), 300); hits = [int(i * SR) for i in (.0, .35, .72, 1.06)]; taps = [norm(cut(x, h / SR + int(np.argmax(np.abs(x[h:h + int(.25 * SR)]))) / SR - .004, h / SR + int(np.argmax(np.abs(x[h:h + int(.25 * SR)]))) / SR + .22, .001, .15)) for h in hits]
    return norm(lay(1.1, (0, 0, taps[0]), (.21, -5, taps[1]), (.35, -10, taps[2]), (.44, -14, taps[3]), (.50, -18, taps[1]), (.54, -22, taps[2])), -4)
def bang():
    t = norm(raw('tear-3'))[int(.4 * SR):int(1.5 * SR)]; t *= np.linspace(1, 0, len(t))
    x = lay(4.6, (0, 0, norm(raw('bang-1'))), (0, 0, norm(raw('thud-2'))), (0, -5, norm(raw('release-2'))), (0, -1, sub(1.6, 78, 32, .5)), (.22, -9, t), (.9, -29, norm(speed(raw('creak-1'), .8))))
    return norm(soft(norm(x), 3.2), -1)
def panel(): return norm(lay(2.2, (0, 0, norm(cut(raw('panel-3'), .52, 2.0, .002, .6))), (.34, -8, norm(cut(raw('panel-2'), .38, 1.3, .002, .5))), (.55, -13, norm(cut(raw('rattle-4'), 2.7, 3.6, .03, .5)))), -2)
def spark(): x = band(raw('spark-2'), 500); return norm(lay(.95, (0, 0, cut(x, .0, .27, .001, .05)), (.42, -6, cut(x, .72, .80, .001, .03)), (.60, -10, cut(x, .86, .93, .001, .03))), -3)
def release(): # pod and crawler go 1.1 s apart, each with its own two knocks: they have to be over before the next pair
    k = norm(cut(raw('release-2'), 0, 1.4, .001, .9)); c = norm(speed(cut(raw('latch-3'), .87, 1.4, .001, .3), .5)); p = band(raw('plough-2'), 40, 520); p = norm(curve(cut(p, .3, 3.2, .3, 1.5), (0, .5), (.7, 1), (2.4, 0)))
    return norm(soft(lay(3.2, (0, -4, k), (0, -3, c), (.30, -2, speed(k, .93)), (.30, -2, speed(c, .9)), (0, -9, sub(.3, 70, 42, .12)), (.30, -8, sub(.6, 64, 38, .2)), (.48, -10, p), (.5, -13, norm(speed(cut(raw('creak-2'), 1.2, 3.0, .2, 1), .75)))), 1.3), -1)
def touch(): # the belly finds the ground, .6 s before the blow
    s = norm(band(raw('plough-2'), 90)); i = int(np.argmax(np.convolve(np.abs(s), np.ones(SR // 10) / (SR // 10), 'same'))); i = max(0, min(i - int(.35 * SR), len(s) - int(.9 * SR)))
    return norm(soft(lay(.9, (0, 0, norm(cut(raw('thud-3'), 0, .8, .001, .4))), (0, -9, sub(.4, 84, 46, .10)), (.01, -3, curve(norm(s[i:i + int(.9 * SR)]), (0, .5), (.25, .7), (.6, 1), (.82, .8), (.89, 0)))), 1.2), -1)
def impact():
    t, p = norm(raw('tear-2')), norm(raw('plough-3')); x = lay(2.56,
        (0, 0, norm(raw('impact-5'))), (0, -1, norm(raw('thud-2'))), (0, 1, sub(1.5, 82, 27, .5)), (.06, -5, curve(cut(p, .9, 3.4, .02), (0, .9), (.45, .7), (.95, 1), (1.7, .8), (2.3, .6))), (.12, -11, curve(cut(t, .3, 2.8, .05), (0, .7), (.3, 1), (.7, .35), (1.05, 1), (1.45, .4), (2.4, .4))),
        (.95, -2, norm(raw('impact-3'))), (.95, -3, sub(1.1, 70, 30, .35)), (1.70, -5, norm(raw('thud-3'))), (.30, -9, norm(raw('glass-2'))[int(.35 * SR):]), (1.1, -11, norm(raw('glass-1'))), (1.78, -10, norm(raw('panel-2'))[int(.38 * SR):]))
    x = norm(soft(norm(band(x, 22)), 2.6), -.6); n = int(.012 * SR); x = x[:int(2.5 * SR)]; x[-n:] *= np.linspace(1, 0, n); return x
def buckle(): return norm(cut(band(raw('buckle-1'), 180), .10, 1.45, .01, .2), -3)
def hiss():
    v = norm(raw('valve-2')); h = norm(band(raw('hiss-2'), 900)[int(.35 * SR):]); n = norm(band(np.random.default_rng(9).normal(size=int(2.1 * SR)), 1800, 9000)) # the recordings start it, the noise keeps it even
    return norm(lay(2.2, (0, -11, norm(cut(raw('hiss-1'), .0, .3, .001, .2))), (0, -16, sub(.3, 110, 60, .07)), (.04, -1, curve(cut(v, 0, 2.1, .01, .4), (0, .6), (.15, .9), (1.0, 1), (1.6, .35), (2.1, 0))), (.06, -7, curve(h, (0, 0), (.1, 1), (1.4, .8), (1.9, 0))), (.05, -15, curve(n, (0, 0), (.12, 1), (1.0, .6), (1.6, .15), (2.0, 0)))), -2)
def ramp():
    m = band(raw('ramp-4'), 90)[int(.6 * SR):int(2.5 * SR)]; n = int(2.4 * SR); at = np.cumsum(np.interp(np.arange(n) / SR, [0, .15, .4, 1.95, 2.4], [.45, .85, .93, .90, .60])); m = np.interp(at % (len(m) - 1), np.arange(len(m)), m)
    l = band(raw('servo-4'), 90)[int(.15 * SR):int(2.9 * SR)]; l = np.interp((at * .8) % (len(l) - 1), np.arange(len(l)), l); e = np.interp(np.arange(n) / SR, [0, .08, 2.15, 2.38, 2.4], [0, 1, .9, .3, 0])
    return norm(lay(4.2, (0, -12, norm(m) * e), (0, -13, norm(l) * e), (0, -10, norm(cut(raw('latch-3'), .88, 1.2, .001, .1))), (2.4, 0, norm(cut(raw('sand-2'), .13, 1.6, .001, .7))), (2.4, -2, sub(1, 78, 36, .22)), (2.42, -8, norm(cut(raw('sand-1'), .22, 1.7, .004, .8))), (2.64, -13, norm(cut(raw('creak-3'), 1.7, 3.2, .05, .7)))), -1)
def step(): return norm(cut(raw('step-2'), 0, 2.45, .002, .2), -2)
def flare():
    p = norm(band(cut(raw('flare-1'), 0, 3.2, .002, 1.8), 70, 1900)); f = norm(band(raw('gas-1'), 1800, 6500)[int(.3 * SR):int(5.5 * SR)])
    return norm(lay(6.0, (0, 0, p), (.38, -14, band(p, None, 700)), (.71, -20, band(p, None, 500)), (.5, -17, curve(f, (0, 0), (.9, 1), (2.6, .7), (5.1, 0)))), -2)
def creak(): return norm(curve(speed(raw('creak-1'), .80)[int(.5 * SR):int(4.1 * SR)], (0, 0), (.3, 1), (2.8, 1), (3.6, 0)), -3)
def tick(): return norm(cut(band(raw('tick-2'), 700), 1.38, 1.78, .002, .2), -4)
def drop(): return norm(cut(band(raw('drip-1'), 180), .84, 1.6, .002, .4), -4)

# ---- the light comes in: one chord that opens slowly, D with everything that shines on it. No beat, no tune ----
def music():
    sr, secs = 24000, 40; t = np.arange(sr * secs) / sr; rng = np.random.default_rng(1961); L, R = np.zeros(len(t)), np.zeros(len(t)); ease = lambda a, b: np.clip((t - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((t - a) / (b - a), 0, 1))
    bright = .38 + .62 * ease(1, 14) * (1 - .8 * ease(23, 38))
    for hz, a, b, level in [(73.42, 2, 12, .30), (146.83, 0, 3, .50), (220, .4, 4, .50), (369.99, 2, 8, .40), (329.63, 9, 17, .24), (440, 6, 13, .30), (554.37, 12, 20, .17), (659.26, 14, 22, .13), (880, 16, 23, .06)]:
        env = ease(a, b) * (1 - ease(24 + rng.uniform(-1, 1), 39)) * level
        for k in range(5):
            cents = (k - 2) * 3.4 + rng.uniform(-1, 1); drift = 2.2 * np.sin(2 * np.pi * rng.uniform(.05, .13) * t + rng.uniform(0, 6)); turn = np.cumsum(hz * 2 ** ((cents + drift) / 1200)) / sr + rng.uniform(); v = np.zeros(len(t))
            for h in range(1, 9):
                if hz * h > 5200: break
                v += np.sin(2 * np.pi * turn * h) / h ** 1.55 * bright ** (.55 * (h - 1))
            v *= env / 5 * (1 + .18 * np.sin(2 * np.pi * rng.uniform(.07, .19) * t + rng.uniform(0, 6))); p = (k - 2) / 2 * .75 * (1 if hz > 100 else .1) + rng.uniform(-.1, .1); L += v * np.cos((p + 1) * np.pi / 4); R += v * np.sin((p + 1) * np.pi / 4)
    breath = rng.normal(size=len(t)); breath = sosfilt(butter(2, [500, 2600], 'bandpass', fs=sr, output='sos'), breath) * ease(4, 18) * (1 - ease(22, 36)) * .035; L += breath; R += np.roll(breath, 341)
    n = int(sr * 5); q = np.arange(n) / sr; o = []
    for c in (L, R):
        h = sosfilt(butter(1, 3200, 'lowpass', fs=sr, output='sos'), rng.normal(size=n) * np.exp(-q / 1.35)) * np.clip(q / .03, 0, 1); h /= np.sqrt((h * h).sum()); o.append(c * .62 + fftconvolve(c, h)[:len(c)] * .55)
    x = np.stack(o, 1); x = sosfilt(butter(2, 45, 'highpass', fs=sr, output='sos'), x, axis=0); n = int(sr * 1.5); x[-n:] *= np.linspace(1, 0, n)[:, None] ** 2; return x / np.abs(x).max() * db(-3)

# ---- speech: the calmest of the takes, trimmed, one fixed gain, no pumping ----
TAKE = 'river-v4'; PICK = {}
def pitch(x, sr=24000):
    n, hop, o = int(.04 * sr), int(.01 * sr), []
    for i in range(0, len(x) - n, hop):
        s = x[i:i + n]
        if np.sqrt((s * s).mean()) < .01: continue
        a = np.fft.irfft(np.abs(np.fft.rfft((s - s.mean()) * np.hanning(n), 2 * n)) ** 2)[:n]; lo, hi = sr // 400, sr // 70; k = lo + np.argmax(a[lo:hi])
        if a[k] > .45 * a[0]: o.append(12 * np.log2(sr / k / 200))
    return np.array(o)
def speech(id):
    best = None
    for seed in (4177, 4178, 4179):
        f = f'{WORK}/voice/{id}-{TAKE}-{seed}.mp3'
        if not os.path.exists(f) or PICK.get(id, seed) != seed: continue
        x = load(f, 24000); q = pitch(x); s = (np.percentile(q, 95) - np.percentile(q, 5)) + .5 * abs(np.median(q)) # little up and down, near the voice's middle
        if best is None or s < best[0]: best = (s, seed, x)
    _, seed, x = best; sr = 24000; x = sosfiltfilt(butter(2, 75, 'highpass', fs=sr, output='sos'), x); n = 240; e = np.sqrt(np.add.reduceat(x * x, np.arange(0, len(x), n)) / n); on = np.where(e > max(.0035, e.max() * .02))[0]; a, b = max(0, on[0] * n - int(.03 * sr)), min(len(x), (on[-1] + 1) * n + int(.09 * sr))
    x = x[a:b]; i, o = int(.012 * sr), int(.07 * sr); x[:i] *= np.linspace(0, 1, i); x[-o:] *= np.linspace(1, 0, o)
    x *= db(-18 - loud(x, sr)[0]); top = db(-1.5); y = np.abs(x) > top * .7; x[y] = np.sign(x[y]) * top * (.7 + .3 * np.tanh((np.abs(x[y]) / top - .7) / .3)); return x, seed # the few highest peaks bend, nothing is cut
if __name__ == '__main__':
    names = ['hum', 'engine', 'wind', 'shake', 'fire', 'latch', 'pen', 'bang', 'panel', 'spark', 'release', 'touch', 'impact', 'buckle', 'hiss', 'ramp', 'step', 'flare', 'creak', 'tick', 'drop']
    for n in names:
        if not ONLY or n in ONLY: write(n, globals()[n](), kbit=64 if n in ('hum', 'engine') else 96)
    if not ONLY or 'music' in ONLY: write('music', music(), 24000, 96)
    if not ONLY or 'voice' in ONLY:
        src = os.path.join(ROOT, 'src/opening/sound'); secs = {}
        for id in re.findall(r"^  (\w+): '", open(f'{src}/lines.ts').read(), re.M): x, seed = speech(id); print(seed, end=' '); write('voice/' + id, x, 24000, 64); secs[id] = f'{len(x) / 24000:.2f}'.rstrip('0').rstrip('.')
        open(f'{src}/lengths.ts', 'w').write('export const LENGTHS = {\n' + ''.join(f'  {k}: {v},\n' for k, v in secs.items()) + '}\n')
    print('all files', sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(OUT) for f in fs) / 1e6, 'MB')
