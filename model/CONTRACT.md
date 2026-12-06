# Cloud NEAT model

Run from workspace root on a cloud worker with Node 20+. Training uses one persistent Node process.

    node model/train.mjs --out runs/neat --generations 60 --population 100 --episodes 3 --seed 42
    python3 model/video.py runs/neat runs/neat/evolution.mp4

The renderer requires Pillow, a TrueType font (DejaVu Sans recommended), and ffmpeg with libx264. Supply a fresh output directory per run.

Every evaluated generation writes generations/0001.json (one-based), containing generation, fitness, metrics and genome. best.json holds the highest observed fitness. metrics.jsonl contains one numeric summary per generation. The inference module is portable ES modules JS. Import compile from model/inference.mjs as a named export and call compile(checkpoint.genome)(observation) to get an array of tanh output values. Each run includes a copy of inference.mjs.

Training accepts --adapter path/to/adapter.mjs. The adapter exports inputCount, outputCount (positive integers) and synchronous evaluate(policy, seed), returning a finite scalar fitness or {fitness, ...numericMetrics}. The policy accepts a numeric observation vector and returns an output vector. Optional inputNames and outputNames label the graph. Every genome faces the same episode seeds across generations. The default adapter imports createRace from game/env.mjs. It forwards seed, --laps (default 1), --maxTicks (default 7200), and optionally --track. Fitness is total environment reward averaged across episodes. When racing a deterministic fixed circuit, use --episodes 1 to avoid duplicate work. The race has 48 sensor inputs and outputs throttle, brake, steer, boost in that order.

Compile once per champion before the simulation loop:

```js
import {compile} from './inference.mjs';
const checkpoint = await (await fetch('./best.json')).json();
const policy = compile(checkpoint.genome);
const controls = policy(observation);
```

Evolution starts with input and bias connections to the four outputs. Mutation perturbs weights, splits enabled connections to insert hidden neurons, and adds forward connections. Shared innovation IDs align crossover genes. Speciation uses disjoint/excess genes and weight distance, with fitness sharing and niche champions.

The video follows generation champions, with consistent node positions, weighted signed connections, topology changes and fitness history.
