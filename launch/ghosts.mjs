// Ghost race: champions from several generations of the 420-gen lineage, each raced
// head-to-head against the site's real rival (WASM) in the game's own engine.
// Writes per-tick car positions for a top-down render.
// Usage: node launch/ghosts.mjs <bot.json> <lineageDir> <out.json> gen1 gen2 ...
import {readFileSync, writeFileSync} from 'node:fs';
import {client, controlsFor} from '../game/client.mjs';
import {loadRival} from '../game/rival.mjs';
import {compile} from '../model/inference.mjs';
const [botFile, lineage, out, ...gens] = process.argv.slice(2);
const bot = JSON.parse(readFileSync(botFile, 'utf8'));
const descriptor = bot.inits ? bot.inits[0].options.bot : bot;
const track = client.tracks.g('red-mesa');
const result = {track: {x: Array.from(track.x), y: Array.from(track.y), nx: Array.from(track.nx), ny: Array.from(track.ny),
  halfWidth: track.def.halfWidth, length: track.length}, every: 2, cars: []};
const STRIDE = 2;
for (const g of gens) {
  const cp = JSON.parse(readFileSync(`${lineage}/generations/${String(g).padStart(4, '0')}.json`, 'utf8'));
  const policy = compile(cp.genome);
  const state = client.engine.p({track, laps: 4, countdownTicks: 0}, ['p1', 'p2']);
  client.engine.I(state, {});
  const rival = await loadRival(descriptor, state);
  const ctl = controlsFor(client, 'p1');
  let p2 = {...client.neutral}, ticks = 0;
  const p1t = [], p2t = [];
  const car = id => state.cars.find(c => c.id === id);
  while (state.finished.length < 2 && ticks < 12000) {
    const actions = {p1: ctl.advance(policy(ctl.observe(state)))};
    if (!state.finished.includes('p2')) { p2 = rival.step(p2); actions.p2 = p2; }
    client.engine.I(state, actions);
    ticks++;
    if (ticks % STRIDE === 0) for (const [id, arr] of [['p1', p1t], ['p2', p2t]]) {
      const c = car(id); arr.push([+c.pos.x.toFixed(2), +c.pos.y.toFixed(2), +c.heading.toFixed(3), c.lap, c.onTrack ? 1 : 0]);
    }
  }
  const lapsOf = id => car(id).lapTimes;
  const total = a => a.reduce((s, v) => s + v, 0);
  const entry = {gen: +g, nodes: cp.genome.nodes.length, links: cp.genome.connections.filter(e => e.enabled).length,
    stage: cp.metrics?.stage ?? null, p1: p1t, p2: p2t, p1Laps: lapsOf('p1'), p2Laps: lapsOf('p2'),
    p1Total: total(lapsOf('p1')), p2Total: total(lapsOf('p2')), won: state.finished[0] === 'p1', finished: state.finished};
  console.log(JSON.stringify({gen: entry.gen, won: entry.won, p1Total: entry.p1Total, p2Total: entry.p2Total, p1Laps: entry.p1Laps, nodes: entry.nodes, links: entry.links}));
  result.cars.push(entry);
}
writeFileSync(out, JSON.stringify(result));
