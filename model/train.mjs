import {appendFileSync, copyFileSync, mkdirSync, readdirSync, renameSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Evolution, randomSource} from './neat.mjs';
import {compile} from './inference.mjs';

const defaults = {out: 'runs/neat', generations: 60, population: 100, episodes: 3,
  seed: 42, init: 'random', adapter: '', track: '', laps: 1, maxTicks: 7200};
const options = {...defaults};
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i += 2) {
  const key = args[i].slice(2);
  const value = args[i + 1];
  if (!args[i].startsWith('--') || !Object.hasOwn(defaults, key) || !value)
    throw new Error('Invalid option ' + args[i]);
  options[key] = typeof defaults[key] === 'number' ? Number(value) : value;
}
for (const key of ['generations', 'population', 'episodes', 'laps', 'maxTicks', 'seed']) {
  if (!Number.isSafeInteger(options[key]) || options[key] < (key === 'seed' ? 0 : 1))
    throw new Error('Invalid ' + key);
}
const adapter = await import(options.adapter ? pathToFileURL(resolve(options.adapter)) : './race.mjs');
const {inputCount, outputCount, evaluate, inputNames, outputNames} = adapter;
if (![inputCount, outputCount].every(n => Number.isSafeInteger(n) && n > 0) || typeof evaluate !== 'function')
  throw new Error('Invalid evaluation adapter');

const out = resolve(options.out);
mkdirSync(out, {recursive: true});
if (readdirSync(out).length) throw new Error('Output directory must be empty');
mkdirSync(join(out, 'generations'));
const writeJSON = (file, data) => {
  const dest = join(out, file);
  writeFileSync(dest + '.tmp', JSON.stringify(data) + '\n');
  renameSync(dest + '.tmp', dest);
};
const rng = randomSource(options.seed ^ 0x25e38aaf);
const seeds = Array.from({length: options.episodes}, () => Math.floor(rng() * 2 ** 32));
const raceOptions = {laps: options.laps, maxTicks: options.maxTicks};
if (options.track) raceOptions.track = options.track;
writeJSON('run.json', {version: 1, options, seeds, inputCount, outputCount, inputNames, outputNames});
copyFileSync(new URL('./inference.mjs', import.meta.url), join(out, 'inference.mjs'));
const evolution = new Evolution(inputCount, outputCount, options.population, options.seed);
copyFileSync(new URL('./road-features.mjs', import.meta.url), join(out, 'road-features.mjs'));
if (['driving','technical'].includes(options.init)) {
  const {initializeDrivingPopulation} = await import('./racing-prior.mjs');
  initializeDrivingPopulation(evolution, options.init === 'technical');
} else if (options.init.endsWith('.json')) {
  const {initializeFromCheckpoint} = await import('./seed-checkpoint.mjs');
  initializeFromCheckpoint(evolution, resolve(options.init));
} else if (options.init !== 'random') throw Error('Unknown initialization');
let record = -Infinity;
for (let generation = 1; generation <= options.generations; generation++) {
  const results = new Map();
  for (const genome of evolution.population) {
    const policy = compile(genome), sums = {}, counts = {};
    for (const seed of seeds) {
      const result = evaluate(policy, seed, raceOptions);
      const metrics = typeof result === 'number' ? {fitness: result} : result;
      if (!Number.isFinite(metrics?.fitness)) throw new Error('Evaluation returned invalid fitness');
      for (const [key, value] of Object.entries(metrics)) {
        if (Number.isFinite(value)) {
          sums[key] = (sums[key] ?? 0) + value;
          counts[key] = (counts[key] ?? 0) + 1;
        }
      }
    }
    for (const key of Object.keys(sums)) sums[key] /= counts[key];
    genome.fitness = sums.fitness;
    results.set(genome, sums);
  }
  evolution.classify();
  const ranked = [...evolution.population].sort((a,b) => b.fitness-a.fitness);
  const best = ranked[0];
  const metrics = {generation, bestFitness: best.fitness,
    meanFitness: ranked.reduce((sum, g) => sum + g.fitness, 0) / ranked.length,
    recordFitness: Math.max(record, best.fitness), species: evolution.species.length,
    nodes: best.nodes.length, edges: best.connections.filter(e => e.enabled).length};
  const checkpoint = {version: 1, generation, fitness: best.fitness, metrics,
    episodeAverages: results.get(best), genome: {nodes: best.nodes, connections: best.connections}};
  writeJSON('generations/' + String(generation).padStart(4, '0') + '.json', checkpoint);
  if (best.fitness > record) {
    record = best.fitness;
    writeJSON('best.json', checkpoint);
  }
  const row = JSON.stringify(metrics);
  appendFileSync(join(out, 'metrics.jsonl'), row + '\n');
  console.log(row);
  if (generation < options.generations) evolution.reproduce();
}
