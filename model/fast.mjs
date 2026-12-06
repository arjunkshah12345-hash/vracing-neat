// Speed-focused race adapter: same 48 live inputs, but fitness prices every tick so
// faster finishes dominate, plus a bonus for beating the built-in rival.
import {createRace} from '../game/env.mjs';
export {inputCount, inputNames, outputNames, outputCount} from './race.mjs';
export function evaluate(policy, seed, options = {}) {
  const race = createRace({...options, seed});
  let observation = race.observe(), distance = 0, ticks = 0, result;
  while (true) {
    result = race.step(policy(observation));
    ticks++;
    distance = result.info.distance;
    if (result.done) break;
    observation = result.observation;
  }
  const finished = race.state.finished.includes('p1');
  const place = finished ? race.state.finished.indexOf('p1') + 1 : 0;
  const won = place === 1 ? 1 : 0;
  const fitness = distance + (finished ? 30000 - 3 * ticks : 0) + 1500 * won;
  return {fitness, ticks, finished: +finished, won, distance};
}
