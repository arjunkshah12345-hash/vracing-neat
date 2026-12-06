import factories from './vendor/factories.mjs';

// Only the module operations used by the extracted dependency closure.
export function loadClient(entries) {
  const groups = new Map();
  const namespaces = new Map();
  for (const group of entries) {
    for (const id of group[0]) groups.set(id, group);
  }
  function load(id) {
    if (namespaces.has(id)) return namespaces.get(id);
    const [ids, factory] = groups.get(id);
    for (const key of ids) namespaces.set(key, {});
    const common = {exports: undefined};
    factory({
      i: load,
      s(bindings, target = ids[0]) {
        const ns = namespaces.get(target);
        for (let i = 0; i < bindings.length; i += 3) {
          if (bindings[i + 1] !== 0) throw Error('Unexpected VRC export encoding');
          ns[bindings[i]] = bindings[i + 2];
        }
      }
    }, common, common.exports);
    if (common.exports !== undefined) namespaces.get(ids[0]).default = common.exports;
    return namespaces.get(id);
  }
  return {
    observe: load(920444).f,
    decode: load(109028).a,
    tracks: load(906219),
    engine: load(158735),
    ai: load(286617),
    neutral: load(57096).B
  };
}

export const client = loadClient(factories);

// Features describe the most recently applied controls. At tick t apply
// the decision sampled at t-1 and retain today's decision for t+1.
export function controlsFor(client, id) {
  let applied = client.neutral;
  let pending = client.neutral;
  const observation = new Float32Array(48);
  return {
    observe(state) { return client.observe(state, id, applied, observation); },
    advance(outputs) {
      const next = client.decode(outputs);
      applied = pending;
      pending = next;
      return applied;
    }
  };
}
