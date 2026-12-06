// Race a NEAT checkpoint against the site's published rival (WASM program driver) in Node.
// Usage: node cloud/rivalcheck.mjs /tmp/bot.json red-mesa runs/x/best.json [more checkpoints...]
import {readFileSync} from 'node:fs';
import {client, controlsFor} from '../game/client.mjs';
import {loadRival} from '../game/rival.mjs';
import {compile} from '../model/inference.mjs';
const [botFile, trackId, ...cpFiles] = process.argv.slice(2);
const bot = JSON.parse(readFileSync(botFile, 'utf8'));
const descriptor = bot.inits ? bot.inits[0].options.bot : bot;
const results = [];
for (const cpFile of cpFiles) {
const policy = compile(JSON.parse(readFileSync(cpFile, 'utf8')).genome);
const track = client.tracks.g(trackId || 'red-mesa');
const state = client.engine.p({track, laps: 4, countdownTicks: 0}, ['p1', 'p2']);
client.engine.I(state, {});
const t0 = performance.now();
const rival = await loadRival(descriptor, state);

const ctl = controlsFor(client, 'p1');
let p2 = {...client.neutral}, ticks = 0, first = null;
const t1 = performance.now();
while (state.finished.length < 2 && ticks < 12000) {
  const actions = {p1: ctl.advance(policy(ctl.observe(state)))};
  if (!state.finished.includes('p2')) { p2 = rival.step(p2); actions.p2 = p2; }
  client.engine.I(state, actions);
  ticks++;
  if (state.finished.length && !first) { first = {who: state.finished[0], ticks}; }
}
const car = id => state.cars.find(c => c.id === id);
console.log(JSON.stringify({cp: cpFile, win: state.finished[0] === 'p1', ticks, first: first, finished: state.finished, p1: car('p1').lapTimes, p2: car('p2').lapTimes,
  msPerTick: +((performance.now() - t1) / ticks).toFixed(3)}));
}
