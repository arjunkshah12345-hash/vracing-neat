"""Render the saved champion trajectory on a cloud worker (Pillow + ffmpeg)."""
import argparse
import json
import math
import os
from pathlib import Path
import subprocess
import tempfile

from PIL import Image, ImageDraw, ImageFont

WIDTH, HEIGHT = 1600, 1000
# Phosphor palette, shared with the project site.
BG, PANEL, INK, MUTED = '#0b0f0c', '#0e1512', '#f4fff7', '#6b8577'
POS, NEG, NEW = '#39ff6a', '#ffb000', '#ffffff'


def font(size):
    return ImageFont.truetype(os.environ.get('NEAT_FONT', 'DejaVuSansMono.ttf'), size)


TITLE, LABEL, SMALL, MICRO = (font(s) for s in (42, 23, 18, 13))


def positions(checkpoints):
    nodes = {n['id']: n for c in checkpoints for n in c['genome']['nodes']}
    places = {}
    layers = {}
    for n in nodes.values():
        group = (n['type'] if n['type'] != 'bias' else 'input', n['depth'])
        layers.setdefault(group, []).append(n['id'])
    depths = sorted(d for kind, d in layers if kind == 'hidden')
    for (kind, depth), ids in layers.items():
        if kind == 'input':
            x = 145
        elif kind == 'output':
            x = 1000
        else:
            x = 230 + 680 * (depths.index(depth) + 1) / (len(depths) + 1)
        for i, node in enumerate(sorted(ids)):
            y = 162 + 710 * (i + 0.5) / len(ids)
            places[node] = (round(x), round(y))
    return places


def panel(checkpoint, previous, run, places, history, index, total, is_winner):
    img = Image.new('RGB', (WIDTH, HEIGHT), BG)
    draw = ImageDraw.Draw(img)
    genome, metrics = checkpoint['genome'], checkpoint['metrics']

    def label(x, y, value, face=SMALL, fill=INK):
        draw.text((x, y), str(value), font=face, fill=fill)

    label(45, 26, 'Evolution of the race controller', TITLE)
    label(1180, 39, f"Generation {checkpoint['generation']} / {total}", LABEL)
    stage = checkpoint.get('stage')
    description = {'four': 'Stage 1 · Circuit progress', 'fast33': 'Stage 2 · Head-to-head pace',
                   'solo202': 'Stage 3 · Time trial'}.get(stage)
    if description:
        label(48, 78, f"{description}   ·   Generation {index+1} of {len(history)}", SMALL, MUTED)
    if is_winner:
        label(1210, 77, 'Winning checkpoint', SMALL, POS)
    draw.rounded_rectangle((36, 105, 1182, 916), 15, fill=PANEL)
    label(58, 124, 'Sensors', LABEL)
    label(490, 124, 'Hidden neurons', LABEL)
    label(988, 124, 'Controls', LABEL)
    old_edges = {e['id'] for e in previous['connections'] if e['enabled']} if previous else None
    old_nodes = {n['id'] for n in previous['nodes']} if previous else None
    edges = [e for e in genome['connections'] if e['enabled']]
    # Show every enabled connection quietly, emphasizing dominant incoming signals.
    strong = set()
    incoming = {}
    for e in edges:
        incoming.setdefault(e['to'], []).append(e)
    for group in incoming.values():
        strong.update(e['id'] for e in sorted(group, key=lambda e: -abs(e['weight']))[:3])
    for e in sorted(edges, key=lambda e: e['id'] in strong):
        prominent = e['id'] in strong
        positive = e['weight'] >= 0
        color = (POS if positive else NEG) if prominent else ('#1e3a28' if positive else '#3d3016')
        width = min(6, 1 + round(abs(e['weight']))) if prominent else 1
        a, b = places[e['from']], places[e['to']]
        draw.line([a, b], fill=color, width=width)
        if old_edges is not None and e['id'] not in old_edges:
            x, y = (round(p + 0.65 * (q-p)) for p, q in zip(a, b))
            draw.ellipse((x-2, y-2, x+2, y+2), fill=NEW)

    for n in genome['nodes']:
        x, y = places[n['id']]
        kind = n['type']
        radius = 4 if kind in ('input', 'bias') else 9
        added = old_nodes is not None and n['id'] not in old_nodes
        draw.ellipse((x-radius, y-radius, x+radius, y+radius),
                     fill=NEW if added else INK, outline=BG)
        if kind == 'input':
            names = run.get('inputNames') or []
            idx = n['id']
            draw.text((x-9, y), names[idx][:14] if idx < len(names) else f'S{idx+1:02}',
                      anchor='rm', font=MICRO, fill=MUTED)
        elif kind == 'bias':
            draw.text((x-9, y), 'Bias', anchor='rm', font=MICRO, fill=MUTED)
        elif kind == 'output':
            idx = n['id'] - run['inputCount'] - 1
            names = run.get('outputNames') or []
            label(x+17, y-11, names[idx] if idx < len(names) else f'O{idx+1}')
    label(1210, 131, 'Generation metrics', LABEL)
    values = [('Champion fitness', f"{metrics['bestFitness']:.3f}"),
              ('Population mean', f"{metrics['meanFitness']:.3f}"),
              ('Species', metrics['species']), ('Enabled connections', len(edges)),
              ('Hidden neurons', sum(n['type'] == 'hidden' for n in genome['nodes']))]
    for i, (name, value) in enumerate(values):
        y = 199 + i*74
        label(1210, y, name, SMALL, MUTED)
        label(1210, y+22, value, LABEL)
    label(1210, 598, 'Fitness within stage' if stage else 'Fitness by generation', LABEL)
    low = min(m['meanFitness'] for m in history)
    high = max(m['bestFitness'] for m in history)
    label(1210, 640, f'{high:.2f}', MICRO, MUTED)
    label(1210, 815, f'{low:.2f}', MICRO, MUTED)
    for key, color in [('meanFitness', '#95a8be'), ('bestFitness', POS)]:
        points = [(1275 + 275*i/max(1, len(history)-1),
                   824 - 175*(m[key]-low)/(high-low) if high > low else 735)
                  for i, m in enumerate(history[:index+1])]
        if len(points) > 1:
            draw.line(points, fill=color, width=3)
        x, y = points[-1]
        draw.ellipse((x-3, y-3, x+3, y+3), fill=color)
    label(1210, 858, 'Champion', SMALL, POS)
    label(1340, 858, 'Population mean', SMALL, MUTED)
    label(46, 945, 'Positive weight', SMALL, POS)
    label(225, 945, 'Negative weight', SMALL, NEG)
    label(417, 945, 'New since previous champion', SMALL, NEW)
    label(819, 945, 'Bright lines show the three strongest inputs per neuron.', SMALL, MUTED)
    return img


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('run', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--fps', type=int, default=24)
    parser.add_argument('--seconds-per-generation', type=float, default=1.0)
    parser.add_argument('--target-seconds', type=float, default=0,
                        help='fit the whole run into this many seconds, giving generations whose champion changed more time')
    args = parser.parse_args()
    if args.fps < 1 or not math.isfinite(args.seconds_per_generation) or args.seconds_per_generation <= 0:
        parser.error('fps and seconds-per-generation must be positive')
    run = json.loads((args.run / 'run.json').read_text())
    checkpoints = sorted((json.loads(p.read_text()) for p in (args.run / 'generations').glob('*.json')),
                         key=lambda c: c['generation'])
    if not checkpoints:
        parser.error('Run contains no generation checkpoints')
    places = positions(checkpoints)
    stages = {}
    for c in checkpoints:
        stages.setdefault(c.get('stage'), []).append(c['metrics'])
    best_file = args.run / 'best.json'
    winner = json.loads(best_file.read_text()) if best_file.exists() else {}
    stage_counts = {}
    frames = max(1, round(args.seconds_per_generation * args.fps))
    fade = min(frames // 3, round(args.fps * .25))
    schedule = None
    if args.target_seconds > 0:
        # Unchanged champions flash by; a changed champion (new weights or wiring) gets ~5x the time.
        def key(c):
            return json.dumps(c['genome'], sort_keys=True)
        weights = [5 if i == 0 or key(c) != key(checkpoints[i-1]) else 1 for i, c in enumerate(checkpoints)]
        budget = max(len(checkpoints), round(args.target_seconds * args.fps) - args.fps * 2)
        scale = budget / sum(weights)
        schedule = [max(1, round(w * scale)) for w in weights]
        fade = round(args.fps * .2)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=args.output.parent) as tmp:
        path = Path(tmp) / 'evolution.mp4'
        command = ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-f', 'rawvideo',
                   '-pix_fmt', 'rgb24', '-s', f'{WIDTH}x{HEIGHT}', '-r', str(args.fps),
                   '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'veryfast',
                   '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(path)]
        with subprocess.Popen(command, stdin=subprocess.PIPE) as process:
            previous = None
            try:
                for i, c in enumerate(checkpoints):
                    stage = c.get('stage')
                    local = stage_counts.get(stage, 0)
                    stage_counts[stage] = local + 1
                    prior = checkpoints[i-1]['genome'] if i and local else None
                    is_winner = bool(stage and c['genome'] == winner.get('genome'))
                    img = panel(c, prior, run, places, stages[stage], local, len(checkpoints), is_winner)
                    raw = img.tobytes()
                    n = schedule[i] if schedule else frames
                    blend = min(n - 1, fade) if schedule else fade
                    for f in range(n):
                        data = (Image.blend(previous, img, (f+1)/(blend+1)).tobytes()
                                if previous is not None and f < blend else raw)
                        process.stdin.write(data)
                    previous = img
                for _ in range(args.fps * 2):  # hold the final champion
                    process.stdin.write(previous.tobytes())
            finally:
                process.stdin.close()
            if process.wait():
                raise RuntimeError('ffmpeg failed to encode the video')
        path.replace(args.output)


if __name__ == '__main__':
    main()
