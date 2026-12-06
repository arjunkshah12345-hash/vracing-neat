// A sparse initial topology connects track lookahead and speed observations to the controls.
// Each genome draws different gains and lookahead. Evolution may change every connection.
export function initializeDrivingPopulation(evolution, technical = false) {
  const sample = (lo, hi) => lo + evolution.random() * (hi - lo);
  for (const g of evolution.population) {
    const lookahead = evolution.pick([21, 25, 29, 33]);
    const weights = new Map();
    for (const [source, output, value] of [
      [48, 49, sample(3, 7)], [0, 49, sample(-6, -1)], [48, 50, sample(-7, -3)],
      [0, 50, sample(1, 6)], [lookahead, 51, sample(1, 8)], [2, 51, sample(-0.3, 2.2)],
      [4, 51, sample(-0.2, 0.2)], [1, 51, sample(-0.6, 0.3)], [48, 52, sample(0.2, 3)]
    ]) weights.set(source + '/' + output, value);
    if (technical) {
      // The three derived observations occupy slots 48..50, shifting bias and outputs.
      weights.clear();
      for (const [source,target,value] of [
        [51,52,sample(-0.5,2.5)],[48,52,sample(3,8)],
        [51,53,sample(-3,-0.8)],[48,53,sample(-7,-2)],
        [lookahead,54,sample(0.8,4.5)],[2,54,sample(0,2)],
        [49,54,sample(-0.1,1.2)],[50,54,sample(0,2.3)],
        [4,54,sample(-0.3,0.3)],[51,55,sample(0.5,3)]
      ]) weights.set(source + '/' + target,value);
    }
    g.connections = g.connections.filter(edge => weights.has(edge.from + '/' + edge.to));
    for (const edge of g.connections) edge.weight = weights.get(edge.from + '/' + edge.to);
  }
}
