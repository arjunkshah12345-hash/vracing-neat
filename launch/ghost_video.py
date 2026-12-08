"""Vertical (1080x1920) top-down ghost-race video from launch/ghosts.mjs output.

python3 launch/ghost_video.py ghosts.json out.mp4 [--speed 5] [--fps 30]
"""
import argparse, json, math, os, subprocess, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ap = argparse.ArgumentParser()
ap.add_argument('data'); ap.add_argument('out')
ap.add_argument('--speed', type=float, default=5); ap.add_argument('--fps', type=int, default=30)
ap.add_argument('--gens', default='1,70,140,270,340,420')
ap.add_argument('--frames', default='')
ap.add_argument('--head', default='420 GENERATIONS APART.')
ap.add_argument('--punch1', default='Only the last two')
ap.add_argument('--punch2', default="beat the game's AI.")
ap.add_argument('--safe', action='store_true')  # debug: comma list of frame indices to dump as png
args = ap.parse_args()

W, H, SS = 1080, 1920, 2
BG = (11, 15, 12); P = (57, 255, 106); SOFT = (143, 230, 170); TEXT = (244, 255, 247)
MUT = (107, 133, 119); DIM = (30, 58, 40); AMBER = (255, 176, 0); RED = (255, 80, 80)
FB = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf'
FR = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'
font = lambda s, b=True: ImageFont.truetype(FB if b else FR, s)

data = json.load(open(args.data))
T = data['track']; EVERY = data['every']
tx, ty = np.array(T['x']), np.array(T['y']); nx, ny = np.array(T['nx']), np.array(T['ny'])
L = T['length']; HW = T['halfWidth']
want = [int(g) for g in args.gens.split(',')]
bygen = {c['gen']: c for c in data['cars']}
COLORS = {1: (138, 143, 152), 70: (170, 110, 255), 140: (63, 167, 255), 270: (43, 240, 255),
          340: (184, 255, 92), 420: P}
cars = []
for g in want:
    c = bygen[g]
    cars.append(dict(name=f'GEN {g}', short=str(g), color=COLORS.get(g, SOFT), traj=np.array(c['p1']),
                     total=c['p1Total'] or None, info=f"{c['nodes']} neurons · {c['links']} links", hero=g == max(want)))
k = bygen[max(want)]
cars.append(dict(name='KIMI K3.1 PRO', short='KIMI', color=AMBER, traj=np.array(k['p2']), total=k['p2Total'],
                 info="the game's own AI", hero=False))

# --- progress along the track (unwrapped), for ordering ---------------------------------
def progress(traj):
    out = np.empty(len(traj)); prev = None; off = 0.0
    for i, (x, y, *_r) in enumerate(traj):
        j = int(np.argmin((tx - x) ** 2 + (ty - y) ** 2)); s = j / len(tx) * L
        if prev is None:
            if s > L / 2: off = -L
        else:
            d = s - prev
            if d < -L / 2: off += L
            elif d > L / 2: off -= L
        prev = s; out[i] = s + off
    return out
for c in cars:
    c['prog'] = progress(c['traj'])
    c['dnf'] = c['total'] is None

# --- timeline -----------------------------------------------------------------------------
tpf = 60 * args.speed / args.fps                      # race ticks per video frame
finishers = [c['total'] for c in cars if c['total']]
leader_done = sorted(finishers)
race_end_tick = sorted(finishers)[min(3, len(finishers) - 1)] + 90             # run until the 4th finisher (+1.5 s)
INTRO = int(0.6 * args.fps); RACE = int(math.ceil(race_end_tick / tpf))
RESULTS = int(4.2 * args.fps); CARD = int(2.8 * args.fps)
N = INTRO + RACE + RESULTS + CARD

def state(c, tick):
    i = max(0, min(len(c['traj']) - 1, int(tick / EVERY) - 1))
    return c['traj'][i], c['prog'][i], i

# --- static background ----------------------------------------------------------------------
TRK = (40, 470, 1040, 1085) if args.safe else (40, 400, 1040, 1330)
HY = 140 if args.safe else 0                           # track viewport (x0,y0,x1,y1)
ex = np.concatenate([tx + nx * HW, tx - nx * HW]); ey = np.concatenate([ty + ny * HW, ty - ny * HW])
mx, Mx, my, My = ex.min(), ex.max(), ey.min(), ey.max()
sc = min((TRK[2] - TRK[0] - 40) / (Mx - mx), (TRK[3] - TRK[1] - 40) / (My - my))
ox = TRK[0] + ((TRK[2] - TRK[0]) - (Mx - mx) * sc) / 2 - mx * sc
oy = TRK[1] + ((TRK[3] - TRK[1]) - (My - my) * sc) / 2 - my * sc
to = lambda x, y: ((ox + x * sc) * SS, (oy + y * sc) * SS)

def background():
    im = Image.new('RGB', (W * SS, H * SS), BG)
    glow = Image.new('RGB', im.size, (0, 0, 0)); gd = ImageDraw.Draw(glow)
    pts = [to(x, y) for x, y in zip(tx, ty)] + [to(tx[0], ty[0])]
    rw = HW * 2 * sc * SS
    gd.line(pts, fill=(20, 90, 45), width=int(rw + 26 * SS), joint='curve')
    glow = glow.filter(ImageFilter.GaussianBlur(18 * SS))
    im = Image.fromarray(np.clip(np.asarray(im, dtype=np.int16) + np.asarray(glow, dtype=np.int16), 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    d.line(pts, fill=DIM, width=int(rw + 6 * SS), joint='curve')
    d.line(pts, fill=(18, 26, 21), width=int(rw), joint='curve')
    # centre dashes
    for i in range(0, len(tx) - 8, 24):
        d.line([to(tx[i], ty[i]), to(tx[i + 8], ty[i + 8])], fill=(36, 52, 42), width=2 * SS)
    # start/finish line
    a, b = to(tx[0] + nx[0] * HW, ty[0] + ny[0] * HW), to(tx[0] - nx[0] * HW, ty[0] - ny[0] * HW)
    d.line([a, b], fill=TEXT, width=4 * SS)
    # header
    d.text((60 * SS, (70 + HY) * SS), 'NEAT  ·  vracing.vercel.app', font=font(28 * SS, False), fill=P)
    d.text((56 * SS, (112 + HY) * SS), 'SAME AI.', font=font(118 * SS), fill=TEXT)
    d.text((60 * SS, (250 + HY) * SS), args.head, font=font(62 * SS), fill=P)
    d.text((60 * SS, (1300 if args.safe else 1872) * SS), f'{args.speed:g}× speed · each ghost raced Kimi head-to-head in the game\'s engine',
           font=font(20 * SS, False), fill=MUT)
    return im
BGIMG = background()

def tri(d, x, y, h, size, col):
    ca, sa = math.cos(h), math.sin(h)
    p = [(x + ca * size * 1.4, y + sa * size * 1.4), (x - ca * size + sa * size * .9, y - sa * size - ca * size * .9),
         (x - ca * size - sa * size * .9, y - sa * size + ca * size * .9)]
    d.polygon(p, fill=col)

def clock(tick):
    s = tick / 60; m = int(s // 60); return f'{m}:{s - 60 * m:05.2f}'

# leaderboard ordering, smoothed row positions, computed sequentially
ROW0, ROWH = (1100, 64) if args.safe else (1380, 66)
def rank_at(tick):
    if tick < 420: tick = 420
    def key(c):
        if c['total'] and tick >= c['total']: return (0, c['total'])
        if c['dnf'] and tick > 300: return (2, 0)
        return (1, -round(state(c, tick)[1] / 6))
    return sorted(range(len(cars)), key=lambda i: (key(cars[i]), i))
rowy = []; cur = {i: ROW0 + r * ROWH for r, i in enumerate(rank_at(0))}
for f in range(N):
    tick = max(0, min(race_end_tick, (f - INTRO) * tpf))
    tgt = {i: ROW0 + r * ROWH for r, i in enumerate(rank_at(tick))}
    cur = {i: cur[i] + (tgt[i] - cur[i]) * 0.22 for i in cur}; rowy.append(dict(cur))

final_order = sorted(range(len(cars)), key=lambda i: (cars[i]['total'] is None, cars[i]['total'] or 0))
best_kimi = cars[-1]['total']

def ease(t): return 1 - (1 - max(0, min(1, t))) ** 3

def frame(f):
    if f >= INTRO + RACE + RESULTS:
        return end_card((f - INTRO - RACE - RESULTS) / args.fps)
    im = BGIMG.copy(); d = ImageDraw.Draw(im, 'RGBA')
    tick = max(0, min(race_end_tick, (f - INTRO) * tpf))
    # trails
    for c in sorted(cars, key=lambda c: c['hero']):
        _, _, i = state(c, tick); n = 70 if c['hero'] else 45
        seg = c['traj'][max(0, i - n):i + 1]
        for j in range(1, len(seg)):
            a = int(255 * (j / len(seg)) ** 1.6 * (0.9 if c['hero'] else 0.6))
            d.line([to(*seg[j - 1][:2]), to(*seg[j][:2])], fill=c['color'] + (a,), width=(7 if c['hero'] else 4) * SS)
    # cars + tags
    for c in sorted(cars, key=lambda c: c['hero']):
        (x, y, h, lap, on), _, _ = state(c, tick); X, Y = to(x, y)
        done = c['total'] and tick >= c['total']
        size = (12 if c['hero'] else 9) * SS
        if c['hero']:
            d.ellipse([X - 26 * SS, Y - 26 * SS, X + 26 * SS, Y + 26 * SS], fill=P + (40,))
        tri(d, X, Y, h, size, c['color'] + ((110,) if done else (255,)))
        tag = c['short']; fz = font((24 if c['hero'] else 19) * SS)
        d.text((X + 16 * SS, Y - 30 * SS) if not c['dnf'] else (X - 16 * SS, Y - 30 * SS), tag, font=fz, anchor='la' if not c['dnf'] else 'ra', fill=c['color'] + ((120,) if done else (255,)),
               stroke_width=4 * SS, stroke_fill=BG)
        if c['dnf'] and tick > len(c['traj']) * 0 + 400:
            prog_still = state(c, tick)[1] - state(c, max(0, tick - 120))[1]
            if abs(prog_still) < 1:
                d.text((X - 16 * SS, Y - 2 * SS), 'CRASHED', anchor='ra', font=font(19 * SS), fill=RED, stroke_width=4 * SS, stroke_fill=BG)
    # race clock + lap of leader
    lead = cars[rank_at(tick)[0]]; lap = min(4, int(max(0, state(lead, tick)[1]) // L) + 1)
    d.text((TRK[2] * SS - 10 * SS, TRK[1] * SS - 8 * SS), clock(tick), font=font(44 * SS), fill=TEXT, anchor='ra')
    d.text((TRK[2] * SS - 10 * SS, TRK[1] * SS + 46 * SS), f'LAP {lap}/4', font=font(24 * SS), fill=P, anchor='ra')
    # leaderboard
    ry = rowy[f]
    for i, c in enumerate(cars):
        y = ry[i] * SS; done = c['total'] and tick >= c['total']
        if c['hero']: d.rectangle([40 * SS, y - 6 * SS, 1040 * SS, y + (ROWH - 10) * SS], fill=(57, 255, 106, 28))
        d.rectangle([56 * SS, y + 8 * SS, 74 * SS, y + 40 * SS], fill=c['color'])
        d.text((96 * SS, y), c['name'], font=font(32 * SS), fill=TEXT if (c['hero'] or c['short'] == 'KIMI') else SOFT)
        d.text((96 * SS, y + 38 * SS), c['info'], font=font(17 * SS, False), fill=MUT)
        if done: right, col = clock(c['total']), (P if c['total'] < best_kimi else TEXT if c['short'] == 'KIMI' else MUT)
        elif c['dnf'] and tick > 300: right, col = 'DNF', RED
        else:
            lp = min(4, int(max(0, state(c, tick)[1]) // L) + 1); right, col = f'LAP {lp}/4', MUT
        d.text((1030 * SS, y + 4 * SS), right, font=font(32 * SS), fill=col, anchor='ra')
    # results overlay
    if f >= INTRO + RACE:
        t = (f - INTRO - RACE) / args.fps; a = ease(t / 0.5)
        ov = Image.new('RGBA', im.size, BG + (int(225 * a),)); im.paste(ov, (0, 0), ov); d = ImageDraw.Draw(im, 'RGBA')
        d.text((80 * SS, 470 * SS), 'FINAL · 4 LAPS', font=font(30 * SS), fill=P + (int(255 * a),))
        for r, i in enumerate(final_order):
            c = cars[i]; ra = ease((t - 0.25 - r * 0.12) / 0.4)
            if ra <= 0: continue
            y = (540 + r * 104 + (1 - ra) * 30) * SS
            d.rectangle([80 * SS, y + 14 * SS, 100 * SS, y + 54 * SS], fill=c['color'] + (int(255 * ra),))
            d.text((126 * SS, y + 6 * SS), c['name'], font=font(44 * SS), fill=(TEXT if c['hero'] or c['short'] == 'KIMI' else SOFT) + (int(255 * ra),))
            tt = 'DNF · crashed' if c['dnf'] else clock(c['total'])
            col = RED if c['dnf'] else P if c['total'] < best_kimi else AMBER if c['short'] == 'KIMI' else MUT
            d.text((1000 * SS, y + 6 * SS), tt, font=font(44 * SS), fill=col + (int(255 * ra),), anchor='ra')
        ba = ease((t - 1.6) / 0.5)
        if ba > 0:
            d.text((80 * SS, (1000 if args.safe else 1290) * SS), args.punch1, font=font(54 * SS), fill=TEXT + (int(255 * ba),))
            d.text((80 * SS, (1066 if args.safe else 1356) * SS), args.punch2, font=font(54 * SS), fill=P + (int(255 * ba),))
    return im.resize((W, H), Image.LANCZOS)

def end_card(t):
    im = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(im, 'RGBA')
    a1, a2, a3 = ease(t / .35), ease((t - .45) / .35), ease((t - 1.0) / .4)
    d.text((W // 2, 760), '65 neurons.', font=font(110), fill=P + (int(255 * a1),), anchor='mm')
    d.text((W // 2, 900), '0 lines of', font=font(80), fill=TEXT + (int(255 * a2),), anchor='mm')
    d.text((W // 2, 990), 'driving code.', font=font(80), fill=TEXT + (int(255 * a2),), anchor='mm')
    d.text((W // 2, 1180), 'github.com/arjunkshah12345-hash', font=font(34, False), fill=MUT + (int(255 * a3),), anchor='mm')
    d.text((W // 2, 1226), '/vracing-neat', font=font(34, False), fill=MUT + (int(255 * a3),), anchor='mm')
    return im

def render(f):
    frame(f).save(f'/tmp/ghostframes/{f:05d}.png', compress_level=1); return f

if __name__ == '__main__':
    os.makedirs('/tmp/ghostframes', exist_ok=True)
    if args.frames:
        for f in [int(x) for x in args.frames.split(',')]: frame(f).save(f'/tmp/ghost_debug_{f}.png')
        print('N', N, 'INTRO', INTRO, 'RACE', RACE); sys.exit()
    with Pool(os.cpu_count()) as p:
        for k, _ in enumerate(p.imap_unordered(render, range(N), chunksize=8)):
            if k % 200 == 0: print(k, '/', N, flush=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(args.fps), '-i', '/tmp/ghostframes/%05d.png',
                    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'slow', '-movflags', '+faststart', args.out], check=True)
    print('done', args.out, N / args.fps, 's')
