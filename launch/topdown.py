"""Top-down shot renderer for launch films (no titles; those are added in HyperFrames).

python3 launch/topdown.py ghosts.json out.mp4 --cars 70:p1,70:p2 --ticks 0:420 --speed 1.5 \
    [--size 1920x1080] [--follow 0 --zoom 3.2] [--tags]
Cars are <gen>:<p1|p2>; p2 is Kimi K3.1 Pro from that generation's head-to-head race.
"""
import argparse, json, math, os, subprocess, shutil
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ap = argparse.ArgumentParser()
ap.add_argument('data'); ap.add_argument('out')
ap.add_argument('--cars', required=True); ap.add_argument('--ticks', default='0:7300')
ap.add_argument('--speed', type=float, default=1); ap.add_argument('--fps', type=int, default=30)
ap.add_argument('--size', default='1920x1080'); ap.add_argument('--follow', type=int, default=-1)
ap.add_argument('--zoom', type=float, default=3.0); ap.add_argument('--tags', action='store_true')
ap.add_argument('--pad', type=float, default=0.08); ap.add_argument('--still', type=int, default=-1)
args = ap.parse_args()
W, H = map(int, args.size.split('x')); SS = 2
BG = (11, 15, 12); P = (57, 255, 106); AMBER = (255, 176, 0); TEXT = (244, 255, 247)
COLORS = {1: (150, 156, 165), 70: (170, 110, 255), 140: (63, 167, 255), 270: (43, 240, 255), 340: (184, 255, 92), 420: P}
FB = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf'

data = json.load(open(args.data)); T = data['track']; EVERY = data['every']
tx, ty = np.array(T['x']), np.array(T['y']); nx, ny = np.array(T['nx']), np.array(T['ny']); HW = T['halfWidth']
bygen = {c['gen']: c for c in data['cars']}
cars = []
for spec in args.cars.split(','):
    g, who = spec.split(':'); c = bygen[int(g)]
    kimi = who == 'p2'
    cars.append(dict(traj=np.array(c[who]), color=AMBER if kimi else COLORS[int(g)], tag='KIMI' if kimi else f'GEN {g}',
                     hero=(not kimi and int(g) == 420)))
t0, t1 = map(int, args.ticks.split(':'))
tpf = 60 * args.speed / args.fps
N = int(math.ceil((t1 - t0) / tpf)) if args.still < 0 else 1

def pos(c, tick):
    i = max(0, min(len(c['traj']) - 1, int(tick / EVERY) - 1)); return c['traj'][i], i

# full-track fit
ex = np.concatenate([tx + nx * HW, tx - nx * HW]); ey = np.concatenate([ty + ny * HW, ty - ny * HW])
mx, Mx, my, My = ex.min(), ex.max(), ey.min(), ey.max()
fit = min(W * (1 - 2 * args.pad) / (Mx - mx), H * (1 - 2 * args.pad) / (My - my))
cxf, cyf = (mx + Mx) / 2, (my + My) / 2

def camera(tick):
    if args.follow < 0: return cxf, cyf, fit
    # smoothed follow: average of the followed car over +-20 samples
    tr = cars[args.follow]['traj']; _, i = pos(cars[args.follow], tick)
    seg = tr[max(0, i - 20):i + 21, :2]; cx, cy = seg.mean(0)
    return cx, cy, fit * args.zoom

def frame(f):
    tick = t0 + (f if args.still < 0 else args.still) * tpf
    cx, cy, sc = camera(tick)
    to = lambda x, y: ((W / 2 + (x - cx) * sc) * SS, (H / 2 + (y - cy) * sc) * SS)
    im = Image.new('RGB', (W * SS, H * SS), BG); d = ImageDraw.Draw(im, 'RGBA')
    pts = [to(x, y) for x, y in zip(tx, ty)] + [to(tx[0], ty[0])]
    rw = HW * 2 * sc * SS
    d.line(pts, fill=(30, 58, 40), width=int(rw + 5 * SS), joint='curve')
    d.line(pts, fill=(19, 28, 22), width=int(rw), joint='curve')
    for i in range(0, len(tx) - 8, 24):
        d.line([to(tx[i], ty[i]), to(tx[i + 8], ty[i + 8])], fill=(40, 58, 46), width=max(2, int(sc * 0.4)) * SS)
    a, b = to(tx[0] + nx[0] * HW, ty[0] + ny[0] * HW), to(tx[0] - nx[0] * HW, ty[0] - ny[0] * HW)
    for k in range(8):  # chequered start/finish
        p = (a[0] + (b[0] - a[0]) * k / 8, a[1] + (b[1] - a[1]) * k / 8); q = (a[0] + (b[0] - a[0]) * (k + 1) / 8, a[1] + (b[1] - a[1]) * (k + 1) / 8)
        d.line([p, q], fill=TEXT if k % 2 == 0 else (60, 70, 64), width=int(max(4, sc * 1.2) * SS))
    unit = max(1.0, sc / fit)  # car size grows with zoom
    for c in sorted(cars, key=lambda c: c['hero']):
        _, i = pos(c, tick); n = int(80 / max(1, args.speed ** .5)) if args.speed > 1 else 60
        seg = c['traj'][max(0, i - n):i + 1]
        for j in range(1, len(seg)):
            al = int(235 * (j / len(seg)) ** 1.5)
            d.line([to(*seg[j - 1][:2]), to(*seg[j][:2])], fill=c['color'] + (al,), width=int((6 if c['hero'] else 4) * SS * unit ** .5))
    for c in sorted(cars, key=lambda c: c['hero']):
        (x, y, h, *_), _ = pos(c, tick); X, Y = to(x, y)
        s = (11 if c['hero'] else 9) * SS * unit ** .6
        ca, sa = math.cos(h), math.sin(h)
        d.polygon([(X + ca * s * 1.5, Y + sa * s * 1.5), (X - ca * s + sa * s * .9, Y - sa * s - ca * s * .9),
                   (X - ca * s - sa * s * .9, Y - sa * s + ca * s * .9)], fill=c['color'])
        if args.tags:
            d.text((X + s * 1.6, Y - s * 2.6), c['tag'], font=ImageFont.truetype(FB, int(22 * SS * unit ** .35)),
                   fill=c['color'], stroke_width=4 * SS, stroke_fill=BG)
    return im.resize((W, H), Image.LANCZOS)

def render(f):
    frame(f).save(f'{TMP}/{f:05d}.png', compress_level=1); return f

TMP = '/tmp/td_' + os.path.basename(args.out).split('.')[0]
if __name__ == '__main__':
    if args.still >= 0:
        frame(0).save(args.out); raise SystemExit
    shutil.rmtree(TMP, ignore_errors=True); os.makedirs(TMP)
    with Pool(os.cpu_count()) as p: list(p.imap_unordered(render, range(N), chunksize=6))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(args.fps), '-i', f'{TMP}/%05d.png', '-c:v', 'libx264',
                    '-pix_fmt', 'yuv420p', '-crf', '17', '-movflags', '+faststart', args.out], check=True)
    shutil.rmtree(TMP); print('done', args.out, N / args.fps)
