// Seed a population with mutated copies of a trained champion (elite kept verbatim).
import {readFileSync} from 'node:fs';
export function initializeFromCheckpoint(evolution, file) {
  const {genome} = JSON.parse(readFileSync(file, 'utf8'));
  const maxId = Math.max(...genome.nodes.map(n => n.id));
  const byId = new Map(genome.nodes.map(n => [n.id, n]));
  for (let id = evolution.nodes.length; id <= maxId; id++) {
    const n = byId.get(id);
    evolution.node(n ? n.type : 'hidden', n ? n.depth : 0.5);
  }
  for (const n of genome.nodes) if (evolution.nodes[n.id].depth !== n.depth) throw Error('Node depth mismatch ' + n.id);
  const base = () => ({
    nodes: genome.nodes.map(n => evolution.nodes[n.id]),
    connections: genome.connections.map(e => ({...evolution.edge(e.from, e.to, e.weight), enabled: e.enabled}))
      .sort((a, b) => a.id - b.id),
  });
  evolution.population = evolution.population.map((_, i) => i === 0 ? base() : evolution.mutate(base()));
}
