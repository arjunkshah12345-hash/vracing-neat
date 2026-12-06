"""Render a live race from worker telemetry: top-down track + the NEAT network firing in real time.

Usage: python3 cloud/race_video.py frames.json out.mp4 [--fps 30] [--title TEXT]
Input comes from cloud/telemetry.mjs. Frames are emitted at the telemetry step (default 2 ticks),
so 30 fps plays the 60 Hz race at real speed.
"""
import argparse
import json
import math
import os
import subprocess

from PIL import Image, ImageDraw, ImageFont

W, H = 1600, 900
BG, PANEL, INK, MUTED, ROAD, EDGE = '#10161d', '#19222d', '#f2f6fb', '#a5b5c6', '#3a4654', '#56677a'
POS, NEG, P1, P2 = (74, 214, 188), (255, 146, 122), (74, 214, 188), (167, 139, 250)


def font(size):
    return ImageFont.truetype(os.environ.get('NEAT_FONT', 'DejaVuSans.ttf'), size)


TITLE, LABEL, SMALL, MICRO = font(30), font(21), font(16), font(11)


def mix(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def signal_color(v):
    grey = (70, 82, 96)
    v = max(-1.0, min(1.0, v))
    return mix(grey, POS, v) if v >= 0 else mix(grey, NEG, -v)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('frames')
    ap.add_argument('out')
    ap.add_argument('--fps', type=int, default=30)
    ap.add_argument('--title', default='NEAT driver vs. site rival - live race telemetry')
    args = ap.parse_args()
    data = json.load(open(args.frames))
    track, frames, nodes, edges = data['track'], data['frames'], data['nodes'], data['edges']
    laps = data['laps']

    # Track transform into the left panel.
    box = (30, 110, 880, 860)
    inner = (30, 190, 880, 860)
    xs, ys = track['x'], track['y']
    minx, maxx, miny, maxy = min(xs), max(xs), min(ys), max(ys)
    scale = min((inner[2] - inner[0] - 60) / (maxx - minx), (inner[3] - inner[1] - 70) / (maxy - miny))
    ox = inner[0] + (inner[2] - inner[0] - (maxx - minx) * scale) / 2
    oy = inner[1] + (inner[3] - inner[1] - (maxy - miny) * scale) / 2

    def tp(x, y):  # world -> screen (y up in world)
        return (ox + (x - minx) * scale, oy + (maxy - y) * scale)

    base = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(base)
    d.rounded_rectangle(box, 15, fill=PANEL)
    d.rounded_rectangle((900, 110, 1570, 860), 15, fill=PANEL)
    pts = [tp(x, y) for x, y in zip(xs, ys)] + [tp(xs[0], ys[0])]
    road = max(4, round(2 * track['halfWidth'] * scale))
    d.line(pts, fill=EDGE, width=road + 4, joint='curve')
    d.line(pts, fill=ROAD, width=road, joint='curve')
    sx, sy = tp(xs[0], ys[0])
    d.line([(sx - 9, sy - 9), (sx + 9, sy + 9)], fill=INK, width=3)
    d.text((30, 22), args.title, font=TITLE, fill=INK)
    d.text((30, 66), f"{track['name']} · {laps} laps · recorded inside the race worker on vracing.vercel.app",
           font=SMALL, fill=MUTED)
    d.text((925, 124), 'Network activity', font=LABEL, fill=INK)
    d.text((925, 830), 'Node colour = activation  ·  line = weight × input signal', font=MICRO, fill=MUTED)

    # Network layout (consistent with model/video.py: inputs left, hidden by depth, outputs right).
    kinds = {}
    for i, n in enumerate(nodes):
        k = 'input' if n['type'] in ('input', 'bias') else n['type']
        kinds.setdefault(k, []).append(i)
    hidden_depths = sorted({nodes[i]['depth'] for i in kinds.get('hidden', [])})
    place = {}
    for k, ids in kinds.items():
        if k == 'hidden':
            for depth in hidden_depths:
                group = [i for i in ids if nodes[i]['depth'] == depth]
                x = 1110 + 230 * (hidden_depths.index(depth) + 1) / (len(hidden_depths) + 1)
                for j, i in enumerate(group):
                    place[i] = (x, 175 + 620 * (j + 0.5) / len(group))
        else:
            x = 1060 if k == 'input' else 1420
            top, span = (165, 650) if k == 'input' else (240, 480)
            for j, i in enumerate(ids):
                place[i] = (x, top + span * (j + 0.5) / len(ids))
    names = data.get('inputNames') or []
    for i in kinds.get('input', []):
        n = nodes[i]
        label = 'Bias' if n['type'] == 'bias' else (names[n['id']] if n['id'] < len(names) else ('Corner margin', 'Lateral load', 'Drift trend')[min(2, n['id'] - len(names))])
        x, y = place[i]
        d.text((x - 9, y), label[:16], font=MICRO, fill=MUTED, anchor='rm')
    out_names = data.get('outputNames') or ['Throttle', 'Brake', 'Steer', 'Boost']
    outputs = kinds.get('output', [])

    trail = {'p1': [], 'p2': []}
    green = next((f['t'] for f in frames if f['ph'] == 2), frames[0]['t'])
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}',
           '-r', str(args.fps), '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20',
           '-movflags', '+faststart', args.out]
    enc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    finished_at = None
    hold = 0
    for idx, f in enumerate(frames):
        img = base.copy()
        dr = ImageDraw.Draw(img)
        # Cars + trails
        for key, color in (('p2', P2), ('p1', P1)):
            x, y, h, v, lap = f[key]
            if x == 0 and y == 0:
                continue
            p = tp(x, y)
            trail[key].append(p)
            trail[key] = trail[key][-45:]
            if len(trail[key]) > 1:
                dr.line(trail[key], fill=mix((25, 34, 45), color, 0.6), width=3)
            r = 8
            hx, hy = math.cos(h), -math.sin(h)
            dr.polygon([(p[0] + hx * 14, p[1] + hy * 14), (p[0] - hx * 7 - hy * r, p[1] - hy * 7 + hx * r),
                        (p[0] - hx * 7 + hy * r, p[1] - hy * 7 - hx * r)], fill=color, outline=INK)
        p1lap, p2lap = f['p1'][4], f['p2'][4]
        done1, done2 = p1lap >= 100, p2lap >= 100
        race_t = max(0, (f['t'] - green) / 60)
        kmh = track.get('kmhPerUnit')
        dr.text((55, 128), f"{int(race_t // 60)}:{race_t % 60:05.2f}", font=LABEL, fill=INK)
        for row, (key, name, color, lap, done) in enumerate((('p1', 'NEAT', P1, p1lap, done1), ('p2', 'Site rival', P2, p2lap, done2))):
            y = 126 + row * 28
            speed = f[key][3] * kmh if kmh else f[key][3]
            status = 'FINISHED' if done else f"Lap {min(laps, int(lap) + 1)}/{laps}"
            dr.ellipse((470, y + 4, 484, y + 18), fill=color)
            dr.text((494, y), name, font=SMALL, fill=INK)
            dr.text((600, y), status, font=SMALL, fill=INK)
            dr.text((850, y), f"{speed:.0f} {'km/h' if kmh else 'u/s'}", font=SMALL, fill=INK, anchor='ra')
        if (done1 or done2) and finished_at is None:
            finished_at = 'NEAT' if done1 else 'Rival'
        if finished_at:
            dr.text((455, 830), f"{finished_at} crosses the line first", font=LABEL, fill=P1 if finished_at == 'NEAT' else P2, anchor='mm')
        # Network
        act = f['act']
        for a, b, w in edges:
            sig = (act[a] * w) if act else 0
            strength = min(1.0, abs(sig))
            if act and strength < 0.04:
                continue
            col = signal_color(sig) if act else (45, 56, 68)
            dr.line([place[a], place[b]], fill=col, width=1 + round(3 * strength))
        for i, n in enumerate(nodes):
            x, y = place[i]
            v = act[i] if act else 0
            r = 4 if n['type'] in ('input', 'bias') else 8
            dr.ellipse((x - r, y - r, x + r, y + r), fill=signal_color(v), outline=INK if r > 4 else None)
        for j, i in enumerate(outputs):
            x, y = place[i]
            v = act[i] if act else -1.0
            name = out_names[j] if j < len(out_names) else f'O{j}'
            dr.text((x + 16, y - 20), name, font=SMALL, fill=INK)
            dr.rectangle((x + 16, y + 2, x + 136, y + 12), fill=(45, 56, 68))
            if name.lower().startswith('steer'):
                c = x + 76
                dr.rectangle((min(c, c + 60 * v), y + 2, max(c, c + 60 * v), y + 12), fill=signal_color(v))
                dr.line([(c, y), (c, y + 14)], fill=INK)
            else:
                dr.rectangle((x + 16, y + 2, x + 16 + 120 * (v + 1) / 2, y + 12), fill=signal_color(v))
        enc.stdin.write(img.tobytes())
        if finished_at and (done1 and done2 or idx == len(frames) - 1):
            hold += 1
    for _ in range(args.fps * 3):  # hold the final frame
        enc.stdin.write(img.tobytes())
    enc.stdin.close()
    enc.wait()
    print(json.dumps({'frames': len(frames), 'out': args.out}))


if __name__ == '__main__':
    main()
