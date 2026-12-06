// Build the website's data files from the committed run artifacts.
//   node scripts/site-data.mjs
import {readFileSync, writeFileSync} from 'node:fs';
// Same labels as model/race.mjs (kept here so this script runs without the game engine).
const inputNames = ['Fwd speed','Side speed','Heading sin','Heading cos','Offset','Boost left','Surface','Half width',
  'Prev gas','Prev brake','Prev steer','Prev boost', ...[5,10,20,35,55,80,115,160].flatMap(
  m => ['Fwd','Side','Curve','Grip'].map(k => k + ' ' + m + 'm')), 'Rival gap','Rival offset','Closing speed','Rival present'];
const outputNames = ['Throttle', 'Brake', 'Steer', 'Boost'];

const read = f => JSON.parse(readFileSync(new URL('../' + f, import.meta.url), 'utf8'));
const out = (f, d) => writeFileSync(new URL('../site/src/data/' + f, import.meta.url), JSON.stringify(d) + '\n');

const result = read('runs/winner/race-result.json');
const checkpoint = read('runs/winner/checkpoint.json');
// The site's results screen lists the rival first, then "You".
const times = [...result.resultText.matchAll(/Lap \d\n(\d+:\d+\.\d+)/g)].map(m => m[1]);
const totals = [...result.resultText.matchAll(/Total\n(\d+:\d+\.\d+)/g)].map(m => m[1]);
const seconds = t => { const [m, s] = t.split(':'); return +m * 60 + +s; };
out('race.json', {
  origin: result.origin, track: 'Amber Woods (red-mesa)', laps: result.laps, browser: result.browser,
  finishOrder: result.finishOrder, generation: checkpoint.generation, fitness: checkpoint.fitness,
  checkpointSha: result.checkpoint.sha256, validation: result.networkValidation,
  lapsNeat: times.slice(4, 8).map(seconds), lapsRival: times.slice(0, 4).map(seconds),
  totalNeat: seconds(totals[1]), totalRival: seconds(totals[0]), rivalName: 'Kimi K3.1 Pro',
});

const metrics = readFileSync(new URL('../runs/training-metrics.jsonl', import.meta.url), 'utf8')
  .trim().split('\n').map(l => JSON.parse(l))
  .map(r => ({g: r.generation, best: Math.round(r.bestFitness), mean: Math.round(r.meanFitness),
    species: r.species, nodes: r.nodes, edges: r.edges, stage: r.stage}));
out('metrics.json', metrics);

const {nodes, connections} = checkpoint.genome;
out('network.json', {
  nodes: nodes.map(n => ({id: n.id, type: n.type, depth: n.depth,
    label: n.type === 'input' ? inputNames[n.id] : n.type === 'output' ? outputNames[n.id - 49] : n.type === 'bias' ? 'Bias' : ''})),
  edges: connections.filter(e => e.enabled).map(e => ({from: e.from, to: e.to, w: +e.weight.toFixed(3)})),
});
console.log('site data written', times, totals);
