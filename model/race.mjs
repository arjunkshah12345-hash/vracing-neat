import {createRace} from '../game/env.mjs';

export const inputCount = 48;
export const inputNames = ['Fwd speed','Side speed','Heading sin','Heading cos','Offset','Boost left','Surface','Half width',
  'Prev gas','Prev brake','Prev steer','Prev boost', ...[5,10,20,35,55,80,115,160].flatMap(
  m => ['Fwd','Side','Curve','Grip'].map(k => k + ' ' + m + 'm')), 'Rival gap','Rival offset','Closing speed','Rival present'];
export const outputNames = ['Throttle', 'Brake', 'Steer', 'Boost'];
export const outputCount = outputNames.length;
export function evaluate(policy, seed, options = {}) {
  const race = createRace({...options, seed});
  let observation = race.observe();
  let fitness = 0, ticks = 0;
  while (true) {
    const result = race.step(policy(observation));
    fitness += result.reward;
    ticks++;
    if (result.done) {
      const finishOrder = race.state.finished.indexOf('p1') + 1;
      return {fitness: fitness + (finishOrder === 1 ? 60 : 0), ticks, finishOrder};
    }
    observation = result.observation;
  }
}
