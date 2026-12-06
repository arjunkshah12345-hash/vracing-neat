// Feed-forward NEAT with historical markings shared across the whole run.
export function randomSource(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = Math.imul(state ^ state >>> 15, 1 | state);
    x ^= x + Math.imul(x ^ x >>> 7, 61 | x);
    return ((x ^ x >>> 14) >>> 0) / 4294967296;
  };
}

export function distance(a, b) {
  const left = a.connections, right = b.connections;
  let i = 0, j = 0, matches = 0, delta = 0, disjoint = 0;
  while (i < left.length && j < right.length) {
    const x = left[i], y = right[j];
    if (x.id === y.id) {
      delta += Math.abs(x.weight - y.weight);
      matches++; i++; j++;
    } else {
      disjoint++;
      if (x.id < y.id) i++;
      else j++;
    }
  }
  const excess = left.length - i + right.length - j;
  const size = Math.max(left.length, right.length);
  return (disjoint + excess) / (size < 20 ? 1 : size) + 0.5 * delta / Math.max(1, matches);
}

export class Evolution {
  constructor(inputs, outputs, size, seed) {
    this.random = randomSource(seed);
    this.nodes = [];
    this.innovations = new Map();
    this.splits = new Map();
    this.species = [];
    this.threshold = 1;
    this.nextSpecies = 0;
    for (let i = 0; i < inputs; i++) this.node('input', 0);
    this.node('bias', 0);
    for (let i = 0; i < outputs; i++) this.node('output', 1);
    this.population = Array.from({length: size}, () => {
      const genome = {nodes: [...this.nodes], connections: []};
      for (const target of this.nodes.slice(inputs + 1)) {
        for (const source of this.nodes.slice(0, inputs + 1)) {
          genome.connections.push(this.edge(source.id, target.id, this.weight()));
        }
      }
      return genome;
    });
  }
  node(type, depth) {
    const node = {id: this.nodes.length, type, depth};
    this.nodes.push(node);
    return node;
  }
  edge(from, to, weight) {
    const key = from + '/' + to;
    if (!this.innovations.has(key)) this.innovations.set(key, this.innovations.size);
    return {id: this.innovations.get(key), from, to, weight, enabled: true};
  }
  pick(items) { return items[Math.floor(this.random() * items.length)]; }
  weight() { return this.random() * 4 - 2; }

  mutate(genome) {
    const edges = genome.connections;
    for (const edge of edges) {
      if (this.random() < 0.8) {
        edge.weight = this.random() < 0.08 ? this.weight() :
          Math.max(-8, Math.min(8, edge.weight + this.weight() * 0.25));
      }
    }
    if (this.random() < 0.09) {
      const old = this.pick(edges.filter(e => e.enabled));
      if (old) {
        let node = this.splits.get(old.id);
        const left = this.nodes[old.from].depth, right = this.nodes[old.to].depth;
        const mid = (left + right) / 2;
        if (!node && mid > left && mid < right) {
          node = this.node('hidden', mid);
          this.splits.set(old.id, node);
        }
        if (node && !genome.nodes.some(n => n.id === node.id)) {
          old.enabled = false;
          genome.nodes.push(node);
          edges.push(this.edge(old.from, node.id, 1), this.edge(node.id, old.to, old.weight));
        }
      }
    }
    if (this.random() < 0.18) {
      for (let attempt = 0; attempt < 30; attempt++) {
        const from = this.pick(genome.nodes), to = this.pick(genome.nodes);
        if (from.depth >= to.depth) continue;
        const existing = edges.find(e => e.from === from.id && e.to === to.id);
        if (existing?.enabled) continue;
        if (existing) existing.enabled = true;
        else edges.push(this.edge(from.id, to.id, this.weight()));
        break;
      }
    }
    edges.sort((a, b) => a.id - b.id);
    return genome;
  }

  // The fitter parent supplies excess/disjoint genes. Break equal-fitness ties at random.
  cross(a, b) {
    if (b.fitness > a.fitness || (a.fitness === b.fitness && this.random() < 0.5)) [a,b] = [b,a];
    const other = new Map(b.connections.map(e => [e.id, e]));
    const connections = a.connections.map(edge => {
      const match = other.get(edge.id);
      const gene = {...(match && this.random() < 0.5 ? match : edge)};
      if (match && (!match.enabled || !edge.enabled)) gene.enabled = this.random() >= 0.75;
      return gene;
    });
    return {nodes: [...a.nodes], connections};
  }

  classify() {
    for (const group of this.species) group.members = [];
    for (const genome of this.population) {
      let group = this.species.find(s => distance(genome, s.rep) <= this.threshold);
      if (!group) {
        group = {id: this.nextSpecies++, rep: genome, members: []};
        this.species.push(group);
      }
      group.members.push(genome);
    }
    this.species = this.species.filter(s => s.members.length);
    for (const group of this.species) {
      group.rep = this.pick(group.members);
      group.members.sort((a, b) => b.fitness - a.fitness);
    }
    const target = Math.ceil(Math.sqrt(this.population.length / 2));
    this.threshold = Math.max(0.15, this.threshold + 0.05 * Math.sign(this.species.length - target));
  }

  reproduce() {
    const size = this.population.length;
    const min = Math.min(...this.population.map(g => g.fitness));
    // Sharing fitness across each niche makes reproductive mass proportional to its mean.
    const masses = this.species.map(s =>
      s.members.reduce((sum, g) => sum + (g.fitness - min), 0) / s.members.length + 1e-9);
    const total = masses.reduce((a,b) => a+b, 0);
    const next = [];
    const best = this.population.reduce((a,b) => a.fitness >= b.fitness ? a : b);
    for (const group of this.species) {
      if (group.members.length >= 5 || group.members.includes(best)) next.push(group.members[0]);
    }
    while (next.length < size) {
      let draw = this.random() * total, i = 0;
      while (i < masses.length - 1 && draw >= masses[i]) draw -= masses[i++];
      const members = this.species[i].members;
      const parent = () => members[Math.floor(this.random() * Math.ceil(members.length / 2))];
      const first = parent();
      const child = this.random() < 0.75 ? this.cross(first, parent()) :
        {nodes: [...first.nodes], connections: first.connections.map(e => ({...e}))};
      next.push(this.mutate(child));
    }
    this.population = next;
  }
}
