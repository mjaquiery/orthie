"""Train the digit recogniser and write js/digit-model.js.

    # about 5 minutes on 2 CPU cores
    pip install jax optax scikit-image
    curl -O https://storage.googleapis.com/tensorflow/tf-keras-datasets/mnist.npz
    python3 tools/train_digits.py mnist.npz --out js/digit-model.js --fixture test/digits.json

MNIST digits are thinned to a line, wobbled, and drawn on the game's pixel grid as a finger would. Class 10 is "not a
digit": scribbles, blobs, part-drawn digits. Rerun this if the digit grid in js/pixels.js changes size.
"""
import argparse, base64, json, os
from multiprocessing import Pool
import numpy as np

NP = 320  # points kept per digit
JUNK = 10


def thin(img):
    from skimage.morphology import skeletonize
    from skimage.transform import resize
    big = resize(img.astype(np.float32) / 255, (112, 112), order=1)
    yx = np.argwhere(skeletonize(big > 0.4)).astype(np.float32)
    if not len(yx):
        yx = np.array([[56, 56]], np.float32)
    idx = np.arange(NP) % len(yx) if len(yx) <= NP else np.linspace(0, len(yx) - 1, NP).astype(int)
    return yx[idx][:, ::-1] / 4  # x, y


def points(path):
    cache = path + '.points.npz'
    if not os.path.exists(cache):
        d = np.load(path)
        with Pool() as p:
            tr, te = (np.stack(p.map(thin, d[k], chunksize=500)) for k in ('x_train', 'x_test'))
        np.savez(cache, tr=tr, te=te, ytr=d['y_train'], yte=d['y_test'])
    d = np.load(cache)
    return d['tr'], d['ytr'].astype(int), d['te'], d['yte'].astype(int)


def centre(g):
    """Move the ink's bounding box to the middle. js/recognise.js must do exactly the same."""
    n, R, C = g.shape
    r, c = g.any(2), g.any(1)
    def shift(a, size):
        lo, hi = a.argmax(1), size - 1 - a[:, ::-1].argmax(1)
        return np.where(a.any(1), (size - (hi - lo + 1)) // 2 - lo, 0)
    dr, dc = shift(r, R), shift(c, C)
    ri, ci = (np.arange(R) - dr[:, None]) % R, (np.arange(C) - dc[:, None]) % C
    return g[np.arange(n)[:, None, None], ri[:, :, None], ci[:, None, :]]


def draw(p, rng, cols, rows, keep=None, messy=1.0):
    """Points (n, NP, 2) -> pixel grids (n, rows, cols), drawn at random size, slant and wobble."""
    n = len(p)
    U = lambda lo, hi, *s: rng.uniform(lo, hi, (n, *(s or (1,)))).astype(np.float32)
    p = p - p.mean(1, keepdims=True)
    a, sh, asp = U(-.22, .22) * messy, U(-.2, .2) * messy, np.exp(U(-.22, .22) * messy)
    x, y = p[..., 0] * asp + sh * p[..., 1], p[..., 1]
    x, y = x * np.cos(a) - y * np.sin(a), x * np.sin(a) + y * np.cos(a)
    for _ in range(2):  # slow bends, like an unsteady hand
        amp = U(0, .9) * messy
        x, y = (x + amp * np.sin(U(.15, .5) * y + U(0, 6.3)), y + amp * np.sin(U(.15, .5) * x + U(0, 6.3)))
    x, y = x - x.min(1, keepdims=True), y - y.min(1, keepdims=True)
    h, w = np.maximum(y.max(1, keepdims=True), 1), np.maximum(x.max(1, keepdims=True), 1)
    k = np.minimum(U(.6, 1) * (rows - 1) / h, (cols - 1) / w)
    x, y = x * k + U(0, 1) * (cols - 1 - w * k), y * k + U(0, 1) * (rows - 1 - h * k)
    xi, yi = np.clip(np.rint(x), 0, cols - 1).astype(int), np.clip(np.rint(y), 0, rows - 1).astype(int)
    keep = np.ones((n, p.shape[1]), bool) if keep is None else keep
    b = np.broadcast_to(np.arange(n)[:, None], xi.shape)
    g = np.zeros((n, rows, cols), bool)
    g[b[keep], yi[keep], xi[keep]] = True
    # gone over again, one pixel off
    t = keep & (rng.random((n, 1)) < .3 * messy) & (y < np.quantile(y, .5, axis=1, keepdims=True) + U(-3, 9))
    d = rng.integers(-1, 2, (n, 2))
    g[b[t], np.clip(yi + d[:, 1:], 0, rows - 1)[t], np.clip(xi + d[:, :1], 0, cols - 1)[t]] = True
    g &= ~((rng.random((n, 1, 1)) < .3 * messy) & (rng.random(g.shape) < .06))  # missed pixels
    g |= (rng.random((n, 1, 1)) < .2 * messy) & (rng.random(g.shape) < 1.5 / (rows * cols))  # stray taps
    return g


def junk(p, y, rng, cols, rows):
    """len(p) things that are not digits; may return slightly fewer."""
    n = len(p) // 4
    U = lambda lo, hi, *s: rng.uniform(lo, hi, s).astype(np.float32)
    t = np.linspace(0, 1, NP, dtype=np.float32)
    f = rng.integers(2, 8, (n, 3, 2, 1))  # looping scribbles
    s = (U(.3, 1, n, 3, 2, 1) * np.sin(6.283 * f * t + U(0, 6.3, n, 3, 2, 1))).sum(1).transpose(0, 2, 1) * 10
    v = U(-10, 10, n, 5, 2)  # random straight strokes joined up or not
    seg = np.minimum((t * 4).astype(int), 3)
    fr = (t * 4 - seg)[None, :, None]
    z = v[:, seg] * (1 - fr) + v[:, seg + 1] * fr
    yy, xx = np.mgrid[:rows, :cols]  # coloured-in areas
    r0, c0 = rng.integers(0, rows // 2, (n, 1, 1)), rng.integers(0, cols // 2, (n, 1, 1))
    blob = (yy >= r0) & (yy < r0 + rng.integers(rows // 3, rows + 1, (n, 1, 1))) & (xx >= c0) & (xx < c0 + rng.integers(cols // 2, cols + 1, (n, 1, 1)))
    blob &= rng.random(blob.shape) < U(.5, 1.1, n, 1, 1)
    q = p[-n:]  # part-drawn digits; straight bits are left out because they are fair 1s
    ang = U(0, 6.3, n, 1)
    proj = q[..., 0] * np.cos(ang) + q[..., 1] * np.sin(ang)
    keep = proj <= np.take_along_axis(np.sort(proj, 1), (U(.25, .5, n, 1) * NP).astype(int), 1)
    part = draw(q, rng, cols, rows, keep)
    part = part[(part.any(1).sum(1) > cols * .4) & (y[-n:] != 1)]
    return np.concatenate([draw(s, rng, cols, rows), draw(z, rng, cols, rows), blob, part])


def forward(P, x):
    import jax, jax.numpy as jnp
    conv = lambda x, w, b: jax.nn.relu(jax.lax.conv_general_dilated(x, w, (1, 1), 'SAME', dimension_numbers=('NHWC', 'HWIO', 'NHWC')) + b)
    x = conv(x, P['w1'], P['b1'])
    x = conv(x, P['w2'], P['b2'])
    x = jax.lax.reduce_window(x, -jnp.inf, jax.lax.max, (1, 2, 2, 1), (1, 2, 2, 1), 'VALID')
    x = conv(x, P['w3'], P['b3'])
    return x.reshape(len(x), -1) @ P['w4'] + P['b4']


def main():
    import jax, jax.numpy as jnp, optax
    ap = argparse.ArgumentParser()
    ap.add_argument('mnist')
    ap.add_argument('--cols', type=int, default=8)
    ap.add_argument('--rows', type=int, default=12)
    ap.add_argument('--steps', type=int, default=2500)
    ap.add_argument('--out')
    ap.add_argument('--fixture')
    A = ap.parse_args()
    C, R = A.cols, A.rows
    rng = np.random.default_rng(0)
    tr, ytr, te, yte = points(A.mnist)

    def batch(n):
        i, j = rng.integers(0, len(tr), n), rng.integers(0, len(tr), n // 4)
        J = junk(tr[j], ytr[j], rng, C, R)
        x = np.concatenate([draw(tr[i], rng, C, R), J])
        return centre(x)[..., None].astype(np.float32), np.concatenate([ytr[i], np.full(len(J), JUNK)])

    c1, c2, c3 = 16, 32, 32
    init = lambda *s: jnp.asarray(rng.normal(0, np.sqrt(2 / np.prod(s[:-1])), s), jnp.float32)
    P = dict(w1=init(3, 3, 1, c1), w2=init(3, 3, c1, c2), w3=init(3, 3, c2, c3), w4=init((R // 2) * (C // 2) * c3, 11) * .3,
             b1=jnp.zeros(c1), b2=jnp.zeros(c2), b3=jnp.zeros(c3), b4=jnp.zeros(11))
    opt = optax.adamw(optax.cosine_onecycle_schedule(A.steps, 4e-3), weight_decay=1e-3)
    O = opt.init(P)

    @jax.jit
    def step(P, O, x, y):
        loss = lambda P: optax.softmax_cross_entropy(forward(P, x), optax.smooth_labels(jax.nn.one_hot(y, 11), .03)).mean()
        l, g = jax.value_and_grad(loss)(P)
        u, O = opt.update(g, O, P)
        return optax.apply_updates(P, u), O, l

    for s in range(A.steps):
        x, y = batch(400)
        k = rng.permutation(len(x))[:460]  # fixed shape, so it compiles once
        P, O, l = step(P, O, x[k], y[k])
        if s % 1000 == 999: print(s + 1, float(l), flush=True)

    # weights as int8, one scale per tensor
    Q = {k: (np.clip(np.rint(np.asarray(v) / (float(jnp.abs(v).max()) / 127)), -127, 127).astype(np.int8), float(jnp.abs(v).max()) / 127) for k, v in P.items()}
    P8 = {k: jnp.asarray(q * s, jnp.float32) for k, (q, s) in Q.items()}

    print(f'grid {C}x{R}, unseen writers (MNIST test set):')
    sets = {m: centre(draw(te, np.random.default_rng(1), C, R, messy=v)) for m, v in (('neat', 0.), ('messy', 1.), ('very messy', 1.6))}
    for name, g in sets.items():
        pr = np.asarray(jax.nn.softmax(forward(P8, g[..., None].astype(np.float32))))
        print(f'  {name}: top guess right {(pr.argmax(1) == yte).mean():.3f}')
        for th in (.05, .1, .2, .3):
            ok = pr[:, :10] >= np.maximum(th, pr.max(1, keepdims=True) * th * 2)
            right = ok[np.arange(len(te)), yte].mean()
            print(f'    threshold {th}: accepts right digit {right:.3f}, wrong digit {(ok.sum(1).mean() - right) / 9:.4f}')
    J = junk(te, yte, np.random.default_rng(2), C, R)
    pr = np.asarray(jax.nn.softmax(forward(P8, centre(J)[..., None].astype(np.float32))))
    print('  junk accepted for a given digit, threshold .1:', (pr[:, :10] >= np.maximum(.1, pr.max(1, keepdims=True) * .2)).mean().round(4))

    if A.out:
        with open(A.out, 'w') as f:
            f.write('// Generated by tools/train_digits.py. Weights are int8 (base64) times a scale.\nexport default {\n')
            f.write(f'  cols: {C},\n  rows: {R},\n')
            for k, (q, s) in Q.items():
                f.write(f"  {k}: {{ shape: {list(q.shape)}, scale: {s:.8g}, data: '{base64.b64encode(q.tobytes()).decode()}' }},\n")
            f.write('};\n')
    if A.fixture:
        out = []
        for name, g in sets.items():
            for i in range(100):
                pr = np.asarray(jax.nn.softmax(forward(P8, g[i:i + 1, ..., None].astype(np.float32))))[0] if i < 10 else None
                out.append(dict(set=name, digit=int(yte[i]), rows=[''.join('.#'[v] for v in r) for r in g[i].astype(int)], **({} if pr is None else {'probs': [round(float(v), 4) for v in pr]})))
        with open(A.fixture, 'w') as f:
            f.write('[\n' + ',\n'.join(json.dumps(o) for o in out) + '\n]\n')


if __name__ == '__main__':
    main()
