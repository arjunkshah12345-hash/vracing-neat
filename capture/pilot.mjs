// In-worker NEAT pilot for the live VRC page.
//
// The deployed race runs in a dedicated simulation worker at 60 Hz, while the main
// thread only reads the gamepad once per rendered frame. On a CPU-only cloud VM
// (SwiftShader WebGPU) frames take ~0.7 s, so a main-thread policy would only get a
// decision every ~40 ticks, and the trained policies lose with any action repeat.
//
// The worker already has a player-driver slot: each tick runs
//   t.step(h, l?.(t.race), rivalAction)
// where `l` is the site's test-driver hook for p1. We patch only that chunk, in our own
// browser session, so that `l` is the NEAT policy, evaluated every simulation tick with
// the same observation code (site module 920444), decoder (109028) and one-tick
// decision delay used in training (game/client.mjs controlsFor). Physics, the
// rival's neural net and the renderer are not touched.
//
// Optionally the worker clock is slowed by `slow` so the CPU renderer draws more
// frames per simulated second. The recorder retimes the video back to real time.
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const PATCHES = [
  // Per-tick: hand the player-driver slot to the pilot (after the gamepad read).
  ['a?.read(c)&&(0,R.o)(c,h);', 'a?.read(c)&&(0,R.o)(c,h);self.__vrcPilot&&(l=self.__vrcPilot);'],
  // Worker clock used by the fixed-step scheduler.
  ['now:()=>performance.timeOrigin+performance.now()', 'now:()=>performance.timeOrigin+(self.__vrcNow?self.__vrcNow():performance.now())'],
];
export const workerMarker = PATCHES[0][0];

async function source(file) { return readFile(path.join(root, file), 'utf8'); }
const strip = text => text.replace(/^import .*$/mg, '').replace(/^export (function|const|let) /mg, '$1 ')
  .replace(/^export \{[^}]*\};?$/mg, '');

/** Build the self-contained pilot prelude for a checkpoint directory's inference code. */
export async function pilotPrelude({checkpoint, inferenceDir, slow = 1}) {
  const factories = (await source('game/vendor/factories.mjs')).replace('export default [', 'const __factories = [');
  const client = strip(await source('game/client.mjs')).replace('const client = loadClient(factories);', 'const client = loadClient(__factories);');
  const dir = inferenceDir ? path.resolve(inferenceDir) : path.join(root, 'model');
  const read = async name => { try { return await readFile(path.join(dir, name), 'utf8'); } catch { return source('model/' + name); } };
  const road = strip(await read('road-features.mjs'));
  const inference = strip(await read('inference.mjs'));
  if (!client.includes('loadClient(__factories)')) throw Error('pilot: client.mjs shape changed');
  return `;(() => {
if (typeof WorkerGlobalScope === 'undefined' || !(self instanceof WorkerGlobalScope) || self.__vrcPilot) return;
${factories}
${client}
${road}
${inference}
const policy = compile(${JSON.stringify(checkpoint.genome)});
const SLOW = ${Number(slow)};
const base = performance.now();
if (SLOW > 1) self.__vrcNow = () => base + (performance.now() - base) / SLOW;
let ctl = null, raceRef = null, calls = 0, green = 0;
// Per-tick telemetry from the authoritative worker state: both cars plus the policy's inputs/outputs.
const TEL = 18 + 48, BATCH = 120;
let tel = new Float32Array(TEL * BATCH), telN = 0;
const flush = () => { if (!telN) return; const out = tel.slice(0, telN * TEL); telN = 0; try { self.postMessage({type: '__vrc', tel: out.buffer, width: TEL}, [out.buffer]); } catch {} };
const record = (race, obs, outputs, applied) => {
  const o = telN * TEL, cars = ['p1', 'p2'].map(id => race.cars.find(c => c.id === id));
  tel[o] = race.tick; tel[o + 1] = ['grid', 'countdown', 'green', 'finished'].indexOf(race.phase);
  cars.forEach((c, k) => { const b = o + 2 + k * 5; if (!c) return;
    tel[b] = c.pos.x; tel[b + 1] = c.pos.y; tel[b + 2] = c.heading; tel[b + 3] = Math.hypot(c.vel.x, c.vel.y); tel[b + 4] = c.lapTimes.length + (race.finished.includes(c.id) ? 100 : 0); });
  for (let i = 0; i < 4; i++) { tel[o + 12 + i] = outputs ? outputs[i] : NaN; }
  tel[o + 16] = applied.throttle - applied.brake; tel[o + 17] = applied.steer;
  if (obs) tel.set(obs, o + 18);
  if (++telN === BATCH) flush();
};
const send = msg => { try { self.postMessage({type: '__vrc', ...msg}); } catch {} };
self.__vrcPilot = race => {
  calls++;
  if (race !== raceRef) { raceRef = race; ctl = controlsFor(client, 'p1'); green = 0; }
  if (race.phase !== 'green' || race.finished.includes('p1')) {
    if (race.phase === 'green' || race.phase === 'finished' || race.tick % 4 === 0) record(race, null, null, client.neutral);
    if (race.phase === 'finished') flush();
    return {...client.neutral};
  }
  // Same loop as training: observe with the applied controls, decide, apply last tick's decision.
  const obs = ctl.observe(race);
  const outputs = policy(obs);
  const applied = ctl.advance(outputs);
  record(race, obs, outputs, applied);
  green++;
  if (green % 60 === 1) {
    const car = race.cars.find(c => c.id === 'p1');
    send({tick: race.tick, green, calls, outputs: Array.from(outputs, x => +x.toFixed(3)),
      speed: Math.hypot(car.vel.x, car.vel.y), lap: car.lapTimes.length, finished: [...race.finished]});
  }
  return applied;
};
self.addEventListener('message', e => { if (e.data?.type === '__vrcFlush') flush(); });
send({ready: true, slow: SLOW, nodes: ${checkpoint.genome.nodes.length}});
})();
`;
}

/** Route the worker chunk through the patcher. Throws inside the route if the site changed. */
export async function installPilot(context, options) {
  const prelude = await pilotPrelude(options);
  const state = {patched: 0, url: null, error: null};
  await context.route(/\/_next\/static\/.*\/chunks\/[^/]+\.js(\?.*)?$/, async route => {
    let response;
    try { response = await route.fetch(); } catch (error) { return route.abort(); }
    const body = await response.text();
    if (!body.includes(workerMarker)) return route.fulfill({response, body});
    let patched = body;
    for (const [from, to] of PATCHES) {
      const count = patched.split(from).length - 1;
      if (count !== 1) { state.error = `pilot patch matched ${count}x: ${from}`; return route.fulfill({response, body}); }
      patched = patched.replace(from, to);
    }
    state.patched++; state.url = route.request().url();
    return route.fulfill({response, body: prelude + patched});
  });
  // Surface the worker's telemetry on the page.
  await context.addInitScript(() => {
    const Base = window.Worker;
    window.__vrc = {messages: 0, last: null, ready: null, tel: [], width: 0};
    window.Worker = class extends Base {
      constructor(url, opts) {
        super(url, opts);
        if (String(opts?.name || '').startsWith('race-')) window.__vrcWorker = this;
        if (String(opts?.name || '').startsWith('race-')) this.addEventListener('message', ({data}) => {
          if (data?.type !== '__vrc') return;
          window.__vrc.messages++;
          if (data.tel) { window.__vrc.width = data.width; window.__vrc.tel.push(...new Float32Array(data.tel)); return; }
          if (data.ready) window.__vrc.ready = data; else window.__vrc.last = data;
        });
      }
    };
  });
  return state;
}
