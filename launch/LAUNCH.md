# Launch kit

Two vertical (1080×1920) videos, rendered on a cloud sandbox:

| File | Length | What it is |
|---|---|---|
| `ghost-race-vertical.mp4` | 32 s | Champions from generations 1, 70, 140, 270, 340 and 420 each raced Kimi K3.1 Pro head-to-head in the game's own engine, overlaid on one top-down track at 5× speed. Only 340 and 420 win; 70 crashes. |
| `race-brain-vertical.mp4` | 50 s | The real recorded winning race (top) with the network firing live (bottom), with captions. Real time at the start and finish, 6× in the middle. |

Rebuild with `node launch/ghosts.mjs <bot.json> <lineageDir> ghosts.json 1 70 140 270 340 420`, then `python3 launch/ghost_video.py ghosts.json out.mp4` and `launch/vertical_cut.sh media/race-and-network.mp4 out.mp4`.

## Ghost race results (game engine, head-to-head with Kimi K3.1 Pro, red-mesa, 4 laps)

| Gen | Neurons / links | Time | vs Kimi |
|---|---|---|---|
| 1 | 53 / 9 | 2:13.75 | lost |
| 70 | 57 / 16 | DNF, crashed on lap 1 | lost |
| 140 | 62 / 30 | 2:06.03 | lost |
| 270 | 62 / 38 | 2:00.68 | lost by ~0.5 s |
| 340 | 64 / 49 | 1:58.00 | **won** |
| 420 | 65 / 52 | 1:55.95 | **won**: identical lap ticks to the live race |

Gen 1 is not a random network. The lineage starts from a sparse "driving prior" (9 links), so it can already drive.
