// Time-trial adapter: same 48 live inputs, no opponent, fitness dominated by finishing time.
// Used to shave ticks before re-ranking candidates against the site's real rival (game/rival.mjs).
import {createRace} from '../game/env.mjs';
export {inputCount, inputNames, outputNames, outputCount} from './race.mjs';
export function evaluate(policy, seed, options = {}) {
  const race = createRace({...options, seed, opponent: false});
  let observation = race.observe(), distance = 0, ticks = 0, result;
  while (true) {
    result = race.step(policy(observation));
    ticks++;
    distance = result.info.distance;
    if (result.done) break;
    observation = result.observation;
  }
  const finished = race.state.finished.includes('p1');
  return {fitness: distance + (finished ? 40000 - 4 * ticks : 0), ticks, finished: +finished, distance};
}
