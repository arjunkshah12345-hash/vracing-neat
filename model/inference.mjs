import {roadFeatures} from './road-features.mjs';
// Genome node IDs and innovation IDs are historical markings, not array offsets.
export function compile(genome) {
  const nodes = [...genome.nodes].sort((a, b) => a.depth - b.depth || a.id - b.id);
  const slots = new Map(nodes.map((node, i) => [node.id, i]));
  const incoming = nodes.map(() => []);
  for (const edge of genome.connections) {
    if (!edge.enabled) continue;
    const source = slots.get(edge.from);
    const target = slots.get(edge.to);
    if (!(source < target)) throw new Error('Invalid feed-forward edge');
    incoming[target].push([source, edge.weight]);
  }
  const values = new Float64Array(nodes.length);
  const inputs = [], outputs = [], computed = [];
  for (const [i, node] of nodes.entries()) {
    if (node.type === 'input') inputs.push(i);
    else if (node.type === 'bias') values[i] = 1;
    else {
      computed.push(i);
      if (node.type === 'output') outputs.push(i);
    }
  }
  const offsets = new Int32Array(nodes.length + 1);
  const sources = [], weights = [];
  for (let i = 0; i < nodes.length; i++) {
    for (const [source, weight] of incoming[i]) {
      sources.push(source);
      weights.push(weight);
    }
    offsets[i + 1] = sources.length;
  }
  const sourceSlots = Int32Array.from(sources);
  const coefficients = Float64Array.from(weights);
  return observation => {
    if (inputs.length === 51 && observation.length === 48) observation = roadFeatures(observation);
    if (observation.length !== inputs.length) throw new Error('Wrong observation size');
    for (let i = 0; i < inputs.length; i++) values[inputs[i]] = observation[i];
    for (let k = 0; k < computed.length; k++) {
      const i = computed[k];
      let sum = 0;
      for (let j = offsets[i]; j < offsets[i + 1]; j++) sum += values[sourceSlots[j]] * coefficients[j];
      values[i] = Math.tanh(sum);
    }
    return outputs.map(i => values[i]);
  };
}
