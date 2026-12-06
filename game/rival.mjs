// Run the site's published rival (a WASM "program driver") in Node, using the site's own
// driver loader code. Chunks and bot.wasm are fetched once (GET) into game/vendor/site/.
//
//   import {loadRival} from './rival.mjs';
//   const rival = await loadRival(descriptor, state);      // descriptor = race options.bot from the page
//   actions.p2 = rival.step(lastAppliedP2Controls);         // once per tick, like the race worker
import vm from 'node:vm';
import {readFileSync, existsSync, mkdirSync, writeFileSync, readdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const vendor = path.join(here, 'vendor', 'site');
const ORIGIN = 'https://vracing.vercel.app';
// Race worker chunks + the async driver chunks it loads (from the deployed site).
export const CHUNKS = ['2u477j9160et4', '2-ie3rxabbhnh', '1kd0cgjctt563', '2r-bgu5m_433w',
  '1pusoa665tf41', '0-6fhhc3vsxpf', '28kpxpfnx_99z'];

export async function fetchVendor(descriptor) {
  mkdirSync(vendor, {recursive: true});
  for (const c of CHUNKS) {
    const file = path.join(vendor, c + '.js');
    if (existsSync(file)) continue;
    const r = await fetch(`${ORIGIN}/_next/static/immutable/chunks/${c}.js`);
    if (!r.ok) throw Error(`chunk ${c}: HTTP ${r.status}`);
    writeFileSync(file, await r.text());
  }
  if (descriptor) {
    const file = path.join(vendor, descriptor.manifest.id + '.wasm');
    if (!existsSync(file)) {
      const r = await fetch(new URL(descriptor.url, ORIGIN));
      if (!r.ok) throw Error(`bot.wasm: HTTP ${r.status}`);
      writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    }
    writeFileSync(path.join(vendor, descriptor.manifest.id + '.json'), JSON.stringify(descriptor));
  }
}

function registry(extracted) {
  const sandbox = {TURBOPACK: [], console, performance, setTimeout, clearTimeout, queueMicrotask,
    TextDecoder, TextEncoder, URL, AbortController, AbortSignal, DOMException, WebAssembly, crypto: globalThis.crypto,
    Response, Headers, Blob};
  sandbox.globalThis = sandbox; sandbox.self = sandbox;
  const ctx = vm.createContext(sandbox);
  for (const c of CHUNKS) vm.runInContext(readFileSync(path.join(vendor, c + '.js'), 'utf8'), ctx, {filename: c + '.js'});
  // id -> {ids, factory}. Site chunks first; the engine's extracted factories fill shared modules.
  const groups = new Map();
  for (const [ids, factory] of extracted) for (const id of ids) groups.set(id, {ids, factory});
  for (const entry of sandbox.TURBOPACK) {
    for (let i = 1; i < entry.length; i++) if (typeof entry[i] === 'number' && typeof entry[i + 1] === 'function') {
      groups.set(entry[i], {ids: [entry[i]], factory: entry[i + 1]}); i++;
    }
  }
  const spaces = new Map(), values = new Map(), ran = new Set();
  const space = id => { if (!spaces.has(id)) spaces.set(id, {}); return spaces.get(id); };
  function load(id) {
    const group = groups.get(id);
    if (!group) throw Error('rival: missing site module ' + id);
    if (ran.has(group)) return space(id);
    ran.add(group);
    const own = group.ids[0];
    const common = {exports: space(own)};
    group.factory({
      i: load,
      r: x => { const ns = load(x); return values.get(x) ?? ns; },
      s(bindings, target = own) {
        const ns = space(target);
        for (let k = 0; k < bindings.length; k += 3) {
          const [name, kind, v] = [bindings[k], bindings[k + 1], bindings[k + 2]];
          if (kind === 0) ns[name] = v;
          else if (kind === 1) Object.defineProperty(ns, name, {get: v, enumerable: true, configurable: true});
          else throw Error('rival: unsupported export kind ' + kind);
        }
      },
      v(value) { values.set(own, value); space(own).default = value; },
      n(ns) { Object.assign(space(own), ns); },
      A: x => { load(x); return Promise.resolve(values.get(x)(y => load(y))); },
      l: () => Promise.resolve(),
      g: sandbox,
    }, common, common.exports);
    if (common.exports !== space(own) && common.exports !== undefined) space(own).default = common.exports;
    return space(id);
  }
  return {load, sandbox};
}

let site = null;
/** Load the published rival for a race state built by game/env.mjs (same simulator version). */
export async function loadRival(descriptor, state) {
  await fetchVendor(descriptor);
  site ??= registry((await import('./vendor/factories.mjs')).default);
  const {loadProgramDriver} = site.load(426850);
  const wasm = readFileSync(path.join(vendor, descriptor.manifest.id + '.wasm'));
  // The driver fetches descriptor.url inside the site code; serve the pinned local copy (no network).
  site.sandbox.fetch = async url => {
    if (String(url) !== descriptor.url) throw Error('rival: unexpected fetch ' + url);
    return new Response(wasm, {status: 200, headers: {'content-type': 'application/wasm'}});
  };
  return loadProgramDriver(descriptor, state, new AbortController().signal, () => {});
}

export function cachedDescriptor(id) {
  const f = path.join(vendor, id + '.json');
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null;
}
export const vendorFiles = () => existsSync(vendor) ? readdirSync(vendor) : [];
