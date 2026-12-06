import {client, controlsFor} from './client.mjs';

export const tracks = Object.freeze(client.tracks.w.map(({id}) => id));
const linePlans = new WeakMap();
const profile = Object.freeze({pace: 0.7, brakeBias: 0.5, line: 'mid', intent: 'attack'});

function positiveInteger(value, name) {
  if (!Number.isSafeInteger(value) || value <= 0) throw Error('Invalid ' + name);
  return value;
}

export function createRace({
  seed = 0, track: trackId, laps = 1, maxTicks = 7200, stallTicks = 600,
  opponent = true, playerSlot = 0
} = {}) {
  if (!Number.isSafeInteger(seed)) throw Error('Invalid seed');
  trackId ??= tracks[(seed >>> 0) % tracks.length];
  if (!tracks.includes(trackId)) throw Error('Unknown circuit: ' + trackId);
  if (playerSlot !== 0 && (playerSlot !== 1 || !opponent)) throw Error('Invalid playerSlot');
  positiveInteger(laps, 'laps');
  positiveInteger(maxTicks, 'maxTicks');
  positiveInteger(stallTicks, 'stallTicks');
  const track = client.tracks.g(trackId);
  const ids = opponent ? ['p1', 'p2'] : ['p1'];
  if (playerSlot) ids.reverse();
  const state = client.engine.p({track, laps, countdownTicks: 0}, ids);
  client.engine.I(state, {}); // Use the real transition from countdown to green.
  const player = state.cars[playerSlot];
  const rival = state.cars[1 - playerSlot];
  const control = controlsFor(client, player.id);
  const aiState = client.ai.N();
  let line = linePlans.get(track);
  if (rival && !line) {
    line = client.ai.V(track, profile, state.cfg.phys);
    linePlans.set(track, line);
  }
  const actions = {};
  const progress = () => client.engine.D(player, track);
  let best = progress(), lastGain = 0, ticks = 0, done = false;
  return {
    state, track,
    observe: () => control.observe(state),
    step(outputs) {
      if (done) throw Error('Race has ended');
      const previous = progress();
      actions.p1 = control.advance(outputs);
      if (rival && !state.finished.includes(rival.id)) {
        actions.p2 = client.ai.Z(rival, track, line, profile, player, state.cfg.phys, aiState);
      }
      const events = client.engine.I(state, actions);
      ticks++;
      const distance = progress();
      if (distance > best + 1) { best = distance; lastGain = ticks; }
      const finished = state.finished.includes(player.id);
      const reason = finished ? 'finish' : ticks >= maxTicks ? 'limit' :
        ticks - lastGain >= stallTicks ? 'stall' : null;
      done = reason !== null;
      return {
        observation: control.observe(state), done,
        reward: distance - previous + (finished ? track.length / (1 + ticks / 3600) : 0),
        info: {reason, ticks, track: trackId, distance, lap: player.lap, events,
          position: state.order.indexOf(player.id) + 1}
      };
    }
  };
}
