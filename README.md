# vracing-neat

A [NEAT](https://nn.cs.utexas.edu/downloads/papers/stanley.ec02.pdf) network, evolved entirely on cloud sandboxes, that beat the AI rival **Kimi K3.1 Pro** in a live race on [vracing.vercel.app](https://vracing.vercel.app).

**Site:** https://arjunkshah12345-hash.github.io/vracing-neat/

| | Lap 1 | Lap 2 | Lap 3 | Lap 4 | Total |
|---|---|---|---|---|---|
| **NEAT** (1st) | 0:30.15 | 0:28.25 | 0:28.63 | 0:28.92 | **1:55.95** |
| Kimi K3.1 Pro | 0:31.68 | 0:29.50 | 0:29.50 | 0:29.50 | 2:00.18 |

Amber Woods (`red-mesa`), 4 laps. The times come from the site's own results screen, which reads "1st place!" ([`runs/winner/race-result.json`](runs/winner/race-result.json)).

## Media

- [`media/gameplay.mp4`](media/gameplay.mp4): the winning race, recorded in Firefox on a CPU-only cloud VM. The game's clock was slowed 25× so the software renderer could draw a steady ~16 frames per race-second, and the footage was retimed to real speed. The re-recorded race reproduced the original win tick for tick.
- [`media/race-and-network.mp4`](media/race-and-network.mp4): the same footage beside the network's live activations. They were recomputed from per-tick telemetry and matched the controls the car actually sent on all 6,957 checked ticks.
- [`media/network-evolution.mp4`](media/network-evolution.mp4): the champion network across all 420 generations.

## How it works

1. **The simulator is the game.** `game/client.mjs` loads the site's own race engine, observation builder and control decoder in Node. The policy sees the same 48 observations as the browser, with the same one-tick control delay, at 60 Hz.
2. **NEAT in three stages** (`model/`), each seeded from the previous champion (`--init checkpoint.json`):
   - gen 1–70: learn to finish 4 laps against the built-in AI (`model/race.mjs`);
   - gen 71–270: fitness prices every tick, so faster finishes dominate (`model/fast.mjs`);
   - gen 271–420: pure time trial (`model/solo.mjs`).
3. **Train against the real rival.** The first live race was lost by under 1%. The rival ships as a WebAssembly program; `game/rival.mjs` runs it in Node with the site's own loader, and its lap times matched the live race. Candidates were re-ranked against it, and the gen-115 champion of the solo stage won every simulated race.
4. **Drive inside the race worker.** A CPU-only browser renders about 1.4 fps, far too slow for per-tick control from the page, and the policies lose with any action repeat. `capture/pilot.mjs` patches the site's race-worker chunk in our own browser session so the policy runs on every simulation tick. Physics, rival and rendering are untouched.
5. **Record on a CPU.** Chromium on SwiftShader drew the HUD but not the 3D scene. Firefox (headed, under Xvfb) with Mesa lavapipe drew everything.

The recorder only allows GET requests: no leaderboard or social writes reached the site.

## Layout

```
model/      NEAT (neat.mjs), trainer (train.mjs), fitness adapters, inference, graph video (video.py)
game/       Node bridge to the game's engine, rival loader. game/vendor/ is generated locally, see its README
capture/    Playwright recorder for the live site, in-worker pilot
cloud/      telemetry + race video renderers, probes used to debug cloud rendering
runs/       winning checkpoint, live race summary/events/telemetry, 420-gen training metrics, the lost race 1
media/      the three videos
site/       the website (Vite + React, dithercn, ascii/cnlibs, gradients.sh, ditherkit)
scripts/    site-data.mjs: builds the site's JSON from runs/
```

## Run it

Needs Node 20+, ffmpeg, and Python 3 with Pillow. Create `game/vendor/factories.mjs` first ([how](game/vendor/README.md)).

```bash
# Fine-tune from the winner (one process per seed; run seeds in parallel)
node model/train.mjs --init runs/winner/checkpoint.json --adapter model/solo.mjs \
  --track red-mesa --laps 4 --maxTicks 9500 --out runs/mine \
  --generations 150 --population 120 --episodes 1 --seed 202

# Render the network-evolution video
python3 model/video.py runs/mine runs/mine/evolution.mp4 --fps 30 --target-seconds 24

# Race it live on the site and record (Linux cloud VM: Firefox + software Vulkan)
cd capture && npm ci && npx playwright install firefox
XDG_RUNTIME_DIR=/tmp/xdg xvfb-run -a node record.mjs --checkpoint ../runs/mine/best.json \
  --track red-mesa --browser firefox --headed --slow 25 --timeout 5000 --out ../runs/live --strict
# then: python3 cloud/finish_recording.py runs/live runs/mine runs/live-final
```

`node capture/record.mjs --help` lists every recorder flag. Each `train.mjs` run writes `run.json`, `metrics.jsonl`, `best.json` and one checkpoint per generation.

## Website

```bash
node scripts/site-data.mjs
cd site && npm ci && npm run dev
```

Pushes to `main` deploy `site/` to GitHub Pages through `.github/workflows/pages.yml`. The videos are copied from `media/` at build time.

## Caveats

One track, one rival build, one winning live race. The site's agents keep retraining, so a newer Kimi K3.1 Pro may be faster. The vendored game code isn't redistributed.

## License

MIT. `site/src/lib/ditherkit/` is vendored from [ditherkit](https://github.com/jvgomg/ditherkit) (MIT, James Greenaway).
