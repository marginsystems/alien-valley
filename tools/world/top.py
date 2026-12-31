"""Reads and writes public/world/top.bin: the committed heights are the truth, so the middle of the valley is never grown again."""
import json
from pathlib import Path
import numpy as np
from numba import njit

OUT = Path(__file__).parent / '../../public/world'


@njit(cache=True)
def unrice(b, total, stride):
    """Undoes `rice` in bake.py, like `unpack` in src/world/ground.js."""
    out = np.empty(total, np.int64); bit = 0; k = 0
    for i in range(total):
        if i % 32 == 0:
            k = 0
            for n in range(4): k |= ((b[bit >> 3] >> (bit & 7)) & 1) << n; bit += 1
        q = 0
        while q < 20 and (b[bit >> 3] >> (bit & 7)) & 1: q += 1; bit += 1
        r = 0
        if q < 20:
            bit += 1
            for n in range(k): r |= ((b[bit >> 3] >> (bit & 7)) & 1) << n; bit += 1
            r |= q << k
        else:
            for n in range(20): r |= ((b[bit >> 3] >> (bit & 7)) & 1) << n; bit += 1
        d = -((r + 1) >> 1) if r & 1 else r >> 1
        x = i % stride; p = 0
        if i >= stride: p = out[i - stride] if x == 0 else out[i - 1] + out[i - stride] - out[i - stride - 1]
        elif x > 0: p = out[i - 1]
        out[i] = d + p
    return out


@njit(cache=True)
def rice(v, stride, buf):
    """Each value minus what its three neighbours foretell, in groups of 32 with their own Rice length."""
    total = v.shape[0]; r = np.empty(total, np.int64)
    for i in range(total):
        x = i % stride; p = 0
        if i >= stride: p = v[i - stride] if x == 0 else v[i - 1] + v[i - stride] - v[i - stride - 1]
        elif x > 0: p = v[i - 1]
        d = v[i] - p
        r[i] = d * 2 if d >= 0 else -d * 2 - 1
    bit = 0
    for g in range(0, total, 32):
        e = min(g + 32, total); best = 1 << 60; k = 0
        for c in range(15):
            s = 0
            for i in range(g, e):
                h = r[i] >> c
                s += (h + 1 + c) if h < 20 else 40
            if s < best: best = s; k = c
        for b in range(4):
            if (k >> b) & 1: buf[bit >> 3] |= 1 << (bit & 7)
            bit += 1
        for i in range(g, e):
            h = r[i] >> k; ones = min(h, 20)
            for _ in range(ones): buf[bit >> 3] |= 1 << (bit & 7); bit += 1
            if h < 20: bit += 1
            for b in range(k if h < 20 else 20):
                if (r[i] >> b) & 1: buf[bit >> 3] |= 1 << (bit & 7)
                bit += 1
    return (bit + 7) >> 3


def pack(v, stride):
    v = np.ascontiguousarray(v).ravel().astype(np.int64); buf = np.zeros(v.size * 6 + 64, np.uint8)
    n = rice(v, stride, buf)
    return buf[:n + (-n % 4)].tobytes()


def read(at=OUT):
    """Grids as the page sees them, and the bytes they came from."""
    blob = (Path(at) / 'top.bin').read_bytes(); info = json.loads((Path(at) / 'top.json').read_text()); b = np.frombuffer(blob, np.uint8); H = {}
    for g in info['grids']:
        part = np.concatenate([b[g['at']:g['at'] + g['bytes']], np.zeros(8, np.uint8)])
        H[g['name']] = (unrice(part, g['n'] ** 2, g['n']).reshape(g['n'], g['n']) * g['step'] + g['min']).astype(np.float32)
    return H, info, blob


def stones(info, blob):
    """What the scanned rocks of the middle add, 8192 x 8192 at 1/64 m, in metres."""
    R = info['rocks']; b = np.frombuffer(blob, np.uint8); S = R['block']; nb = R['n'] // S
    used = np.unpackbits(b[R['map']:R['map'] + nb * nb // 8], bitorder='little').astype(bool)
    v = unrice(np.concatenate([b[R['at']:R['at'] + R['bytes']], np.zeros(8, np.uint8)]), R['count'] * S * S, S).reshape(-1, S, S)
    all_ = np.zeros((nb * nb, S, S), np.float32); all_[used] = v * R['step']
    return all_.reshape(nb, nb, S, S).transpose(0, 2, 1, 3).reshape(R['n'], R['n'])
