// These functions execute in the deployed page. The controller is the only input.
export function installController() {
  let pad = null;
  Object.defineProperty(navigator, 'getGamepads', {value: () => [pad, null, null, null]});
  window.captureDrive = ([gas, brake, steer, boost]) => {
    const trigger = value => value === 0 ? 0 : 0.04 + 0.96 * value;
    const buttons = Array.from({length: 17}, () => ({pressed: false, touched: false, value: 0}));
    for (const [index, value] of [[7, trigger((gas + 1) / 2)], [6, trigger((brake + 1) / 2)], [5, Number(boost > 0)]]) {
      buttons[index] = {value, pressed: value > 0.5, touched: value > 0};
    }
    const axis = steer === 0 ? 0 : Math.sign(steer) * (0.12 + 0.88 * Math.abs(steer));
    pad = {id: 'Capture standard controller', index: 0, mapping: 'standard', connected: true,
      axes: [axis, 0, 0, 0], buttons, timestamp: performance.now()};
  };
}

export function readState() {
  const canvas = document.querySelector('canvas[data-simulation="worker"][data-race-tick]');
  if (!canvas) return null;
  // The canvas is created imperatively; its React fiber hangs off the nearest React-owned ancestor.
  let owner = canvas, key;
  while (owner && !(key = Object.keys(owner).find(key => key.startsWith('__reactFiber$')))) owner = owner.parentElement;
  if (!owner) return null;
  for (let fiber = owner[key]; fiber; fiber = fiber.return) {
    for (let hook = fiber.memoizedState; hook; hook = hook.next) {
      const session = hook.memoizedState?.current;
      if (!session?.started || session.solo || !session.rivalReady || !session.race?.track) continue;
      const {race, driving} = session;
      const track = race.track;
      const car = race.cars.find(car => car.id === 'p1');
      const rival = race.cars.find(car => car.id === 'p2' && !race.finished.includes(car.id));
      const cos = Math.cos(car.heading), sin = Math.sin(car.heading);
      const idx = track.idxAt(car.s);
      const angle = Math.atan2(track.ty[idx], track.tx[idx]) - car.heading;
      const width = track.def.halfWidth;
      const last = driving.get('p1');
      const observation = [
        (car.vel.x*cos + car.vel.y*sin)/120, (-car.vel.x*sin + car.vel.y*cos)/30,
        Math.sin(angle), Math.cos(angle), car.lateral/width, car.ersLeft/350,
        car.surface, width/30, last?.throttle ?? 0, last?.brake ?? 0, last?.steer ?? 0, last?.boost ?? 0
      ];
      for (const distance of [5,10,20,35,55,80,115,160]) {
        const s = car.s + distance, i = track.idxAt(s);
        const x = track.x[i] - car.pos.x, y = track.y[i] - car.pos.y;
        observation.push((x*cos + y*sin)/distance, (-x*sin + y*cos)/distance, 40*track.k[i], track.gripAt(s));
      }
      observation.push(rival ? (rival.distance-car.distance)/100 : 0,
        rival ? (rival.lateral-car.lateral)/width : 0,
        rival ? ((rival.vel.x-car.vel.x)*cos + (rival.vel.y-car.vel.y)*sin)/120 : 0, Number(!!rival));
      if (!observation.every(Number.isFinite)) throw Error('Nonfinite live observation');
      return {runId: session.runId, tick: race.tick, phase: race.phase, track: track.def.id,
        cars: race.cars.map(car => car.id), laps: race.cfg.laps, playerLaps: [...car.lapTimes],
        finished: [...race.finished], simulation: canvas.dataset.simulation,
        rival: canvas.dataset.neuralBot, observation: observation.map(x => Math.fround(Math.max(-4, Math.min(4,x))))};
    }
  }
  return null;
}
