// Equivalence check: the in-worker pilot prelude, driven tick by tick like the live worker,
// must reproduce the trainer's result for the same checkpoint (same finish order and tick).
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {pilotPrelude} from '../capture/pilot.mjs';
import {client} from '../game/client.mjs';
const file = process.argv[2];
const checkpoint = JSON.parse(readFileSync(file, 'utf8'));
const code = await pilotPrelude({checkpoint, inferenceDir: file.replace(/\/[^/]+$/, '')});
class WorkerGlobalScope {}
const tel = []; let width = 0;
const self = Object.assign(new WorkerGlobalScope(), {postMessage(m) { if (m.tel) { width = m.width; tel.push(...new Float32Array(m.tel)); } }});
const ctx = vm.createContext({self, WorkerGlobalScope, performance, console});
vm.runInContext(code, ctx);
if (typeof self.__vrcPilot !== 'function') throw Error('pilot not installed');
const profile = Object.freeze({pace: 0.7, brakeBias: 0.5, line: 'mid', intent: 'attack'});
const track = client.tracks.g('red-mesa');
const state = client.engine.p({track, laps: 4, countdownTicks: 0}, ['p1', 'p2']);
client.engine.I(state, {});
const line = client.ai.V(track, profile, state.cfg.phys), aiState = client.ai.N();
const [player, rival] = state.cars;
let ticks = 0;
while (!state.finished.includes('p1') && ticks < 12000) {
  const actions = {p1: self.__vrcPilot(state)};
  if (!state.finished.includes('p2')) actions.p2 = client.ai.Z(rival, track, line, profile, player, state.cfg.phys, aiState);
  client.engine.I(state, actions);
  ticks++;
}
for (let k = 0; k < 5; k++) self.__vrcPilot({...state, phase: 'finished'});
const rows = tel.length / width, last = tel.slice((rows - 1) * width, (rows - 1) * width + 18);
if (process.env.TEL_OUT) (await import('node:fs')).writeFileSync(process.env.TEL_OUT, JSON.stringify({width, rows, data: tel}));
console.log(JSON.stringify({rows, width, last: Array.from(last, x => +x.toFixed(2))}));
console.log(JSON.stringify({file, ticks, finished: state.finished, lapTimes: player.lapTimes}));
