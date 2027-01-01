import numpy as np


def pivots():
    from controls import YOKE, QUADRANT, DIALS
    from cockpit import PANEL, SOCKET
    joints = dict(yoke=YOKE, throttle=QUADRANT)
    for i, name in enumerate(('pressure', 'compass', 'current')):
        joints[name] = DIALS.on(.116 * (i - 1)).at.tolist()
    joints['breakers'] = PANEL.n.tolist()
    joints['lead'] = [SOCKET[0] - .077, SOCKET[1] - .046, SOCKET[2] + .07]
    joints['driver'] = [0., 0., 0.]
    return joints


def linked(work, joints):
    groups = [np.load(f'{work}/out/{name}.npz') for name in joints]
    sizes = [len(g['pos']) for g in groups]
    offsets = np.cumsum([0, *sizes[:-1]]).astype(np.uint32)
    data = {key: np.concatenate([g[key] for g in groups])
            for key in ('pos', 'nor', 'uv', 'kind', 'tint', 'gloss', 'wear', 'lamp')}
    data['only'] = np.repeat(np.arange(2, len(groups) + 2, dtype=np.uint8), sizes)
    data['index'] = np.concatenate([g['index'] + first for first, g in zip(offsets, groups)])
    return data
