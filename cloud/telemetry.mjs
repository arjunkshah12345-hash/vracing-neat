// Turn live worker telemetry (capture/pilot.mjs) into render-ready frames:
// track geometry, both cars, and every neuron's activation, recomputed from the
// logged observations with the exact inference arithmetic (model/inference.mjs).
// Usage: node cloud/telemetry.mjs runs/live/telemetry.json runs/x/best.json runs/x/run.json out.json [ticksPerFrame=2]
import {readFileSync, writeFileSync} from 'node:fs';
import {client} from '../game/client.mjs';
import {roadFeatures} from '../model/road-features.mjs';

const [telFile, checkpointFile, runFile, outFile, stepArg] = process.argv.slice(2);
const step = Number(stepArg || 2);
const tel = JSON.parse(readFileSync(telFile, 'utf8'));
const checkpoint = JSON.parse(readFileSync(checkpointFile, 'utf8'));
const run = JSON.parse(readFileSync(runFile, 'utf8'));
const genome = checkpoint.genome;

// Mirror of compile() that exposes all node values.
const nodes = [...genome.nodes].sort((a, b) => a.depth - b.depth || a.id - b.id);
const slots = new Map(nodes.map((n, i) => [n.id, i]));
const incoming = nodes.map(() => []);
for (const e of genome.connections) if (e.enabled) incoming[slots.get(e.to)].push([slots.get(e.from), e.weight]);
const inputs = nodes.flatMap((n, i) => n.type === 'input' ? [i] : []);
const values = new Float64Array(nodes.length);
nodes.forEach((n, i) => { if (n.type === 'bias') values[i] = 1; });
function activate(obs) {
  if (inputs.length === 51 && obs.length === 48) obs = roadFeatures(obs);
  inputs.forEach((slot, i) => { values[slot] = obs[i]; });
  nodes.forEach((n, i) => {
    if (n.type !== 'hidden' && n.type !== 'output') return;
    let sum = 0; for (const [s, w] of incoming[i]) sum += values[s] * w;
    values[i] = Math.tanh(sum);
  });
  return Array.from(values, v => +v.toFixed(4));
}

const W = tel.width, rows = tel.data.length / W;
const frames = [];
let lastTick = -Infinity, mismatch = 0, checked = 0;
for (let r = 0; r < rows; r++) {
  const row = tel.data.slice(r * W, (r + 1) * W);
  const tick = row[0];
  const hasObs = Number.isFinite(row[12]);
  let act = null;
  if (hasObs) {
    act = activate(row.slice(18));
    // Cross-check the recomputed outputs against what the live pilot emitted.
    const outs = nodes.flatMap((n, i) => n.type === 'output' ? [act[i]] : []);
    checked++; if (outs.some((v, i) => Math.abs(v - row[12 + i]) > 1e-3)) mismatch++;
  }
  if (tick - lastTick < step && r !== rows - 1) continue;
  lastTick = tick;
  frames.push({t: tick, ph: row[1], p1: row.slice(2, 7).map(v => +v.toFixed(3)), p2: row.slice(7, 12).map(v => +v.toFixed(3)),
    out: hasObs ? row.slice(12, 16).map(v => +v.toFixed(3)) : null, act});
}
const track = client.tracks.g(run.options.track);
const stride = Math.max(1, Math.floor(track.x.length / 1500));
const geometry = {id: track.def.id, name: track.def.name || track.def.id, halfWidth: track.def.halfWidth,
  x: Array.from(track.x).filter((_, i) => i % stride === 0).map(v => +v.toFixed(2)),
  y: Array.from(track.y).filter((_, i) => i % stride === 0).map(v => +v.toFixed(2)),
  kmhPerUnit: track.def.kmhPerUnit || null};
writeFileSync(outFile, JSON.stringify({track: geometry, step, laps: run.options.laps,
  inputNames: run.inputNames, outputNames: run.outputNames, inputCount: run.inputCount,
  nodes: nodes.map(n => ({id: n.id, type: n.type, depth: n.depth})),
  edges: genome.connections.filter(e => e.enabled).map(e => [slots.get(e.from), slots.get(e.to), e.weight]),
  frames}));
console.log(JSON.stringify({rows, frames: frames.length, checked, mismatch, track: geometry.name}));
if (mismatch) process.exitCode = 3;
