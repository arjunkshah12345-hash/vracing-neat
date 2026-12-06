#!/usr/bin/env node
// Live browser recording: a NEAT checkpoint plays the real deployed VRC page through
// a virtual gamepad. Read-only network (GET allowlist), no leaderboard/social writes.
import {chromium, firefox} from 'playwright';
import {readFile, writeFile, mkdir, appendFile, rename, rm, readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {pathToFileURL, fileURLToPath} from 'node:url';
import path from 'node:path';
import {installController, readState} from './browser.mjs';
import {allowed, origin} from './network.mjs';
import {installPilot} from './pilot.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const usage = `Usage: node capture/record.mjs --checkpoint runs/neat/best.json --out runs/capture [options]
  --track ID         circuit id: red-mesa|harbor|pinecrest|obelisco (default harbor)
  --rival N          press "next rival" N times before racing (default 0)
  --timeout SEC      max race seconds after the start (default 600)
  --after SEC        seconds to keep recording after the player finishes (default 8)
  --width/--height   viewport (default 1280x720)
  --gpu MODE         auto|metal|swiftshader|egl|none (default auto)
  --browser NAME     chromium or firefox (Linux Firefox uses software Vulkan)
  --headed           headed browser (use xvfb-run on a cloud worker)
  --executable PATH  chromium binary (default: Playwright-managed; env CHROME_PATH)
  --quality Q        graphics preset written to localStorage before load: low|medium|high|auto (default low)
  --resolution R     render scale 0.5|0.65|0.8|1 (default 0.5); --fps 30|60|90|120 frame cap (default 30)
  --pilot MODE       worker (policy runs every simulation tick inside the race worker; default) | page (gamepad per frame)
  --slow N           worker clock divisor so a CPU renderer draws more frames; video is retimed to real speed (default 1)
  --strict           exit 2 unless the player finished first
  --keep-webm        keep the raw webm next to the mp4`;

function parse(argv) {
  const o = {pilot: 'worker', slow: 1, quality: 'low', resolution: 0.5, fps: 30, track: 'harbor', rival: 0, timeout: 600, after: 8, width: 1280, height: 720, gpu: 'auto'};
  const num = new Set(['slow', 'resolution', 'fps', 'rival', 'timeout', 'after', 'width', 'height']);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') { console.log(usage); process.exit(0); }
    if (!a.startsWith('--')) throw Error(`Unexpected argument ${a}\n${usage}`);
    const key = a.slice(2);
    if (['headed', 'strict', 'keep-webm'].includes(key)) { o[key.replace('-w', 'W')] = true; continue; }
    const value = argv[++i];
    if (value === undefined) throw Error(`Missing value for ${a}`);
    o[key] = num.has(key) ? Number(value) : value;
    if (num.has(key) && !Number.isFinite(o[key])) throw Error(`${a} must be a number`);
  }
  if (!o.checkpoint || !o.out) throw Error(usage);
  return o;
}

const opts = parse(process.argv.slice(2));
const outDir = path.resolve(opts.out);
await mkdir(outDir, {recursive: true});
if ((await readdir(outDir)).length) throw Error(`Output directory ${outDir} is not empty; supply a fresh one`);

// Same inference module + checkpoint the trainer uses.
const {compile} = await import(pathToFileURL(path.resolve(here, '../model/inference.mjs')));
const checkpointText = await readFile(opts.checkpoint, 'utf8');
const checkpoint = JSON.parse(checkpointText);
const policy = compile(checkpoint.genome);
const checkpointSha = createHash('sha256').update(checkpointText).digest('hex');

const gpuArgs = {
  metal: ['--use-angle=metal'],
  // Cloud CPU WebGPU: SwiftShader Vulkan adapter (without it the site shows "WebGPU is required" / "graphics stopped").
  swiftshader: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-webgpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--enable-features=Vulkan', '--use-webgpu-adapter=swiftshader'],
  egl: ['--use-gl=angle', '--use-angle=gl-egl'],
  none: [],
};
const gpu = opts.gpu === 'auto' ? (process.platform === 'darwin' ? 'metal' : 'swiftshader') : opts.gpu;
if (!(gpu in gpuArgs)) throw Error(`Unknown --gpu ${opts.gpu}`);

const browser = opts.browser === 'firefox' ? await firefox.launch({
  headless: !opts.headed,
  env: {...process.env, MOZ_ENABLE_WAYLAND:'0', MOZ_WEBRENDER:'1',
    VK_DRIVER_FILES:'/usr/share/vulkan/icd.d/lvp_icd.json', WGPU_BACKEND:'vulkan'},
  firefoxUserPrefs: {'dom.webgpu.enabled':true, 'dom.webgpu.testing.enabled':true,
    'gfx.webgpu.ignore-blocklist':true, 'gfx.webgpu.allow-software-adapter':true,
    'gfx.webrender.all':true, 'gfx.webrender.software':true,
    'media.autoplay.default':0, 'webgl.force-enabled':true}
}) : await chromium.launch({
  channel: 'chromium', // full Chromium (new headless) so WebGL/compositing are real, not the headless shell
  headless: !opts.headed,
  executablePath: opts.executable || process.env.CHROME_PATH || undefined,
  args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--autoplay-policy=no-user-gesture-required',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', ...gpuArgs[gpu]],
});
const viewport = {width: opts.width, height: opts.height};
const context = await browser.newContext({viewport, deviceScaleFactor: 1,
  recordVideo: {dir: path.join(outDir, 'raw'), size: viewport}});
if (opts.quality !== 'auto') await context.addInitScript(o => { try { localStorage.setItem('formula-v.graphics.v1', JSON.stringify({version: 2,
  preferences: {quality: o.quality, motionBlur: false, frameLimit: o.fps, resolution: o.resolution, maxDpr: 1, performanceDisplay: 'off'}})); } catch {} }, opts);
await context.addInitScript(installController);
await context.addInitScript(`window.captureRead = ${readState.toString()};`);

const blocked = [];
await context.route('**/*', route => {
  const request = route.request();
  const method = request.method(), url = request.url();
  if (/^(data|blob):/.test(url) || (['GET','HEAD'].includes(method) && /^(https:|http:)/.test(url))) return route.continue();
  blocked.push({method, url: url.slice(0, 200)});
  return route.abort('blockedbyclient');
});

let pilot = null;
if (opts.pilot === 'worker') pilot = await installPilot(context, {checkpoint, inferenceDir: path.dirname(path.resolve(opts.checkpoint)), slow: opts.slow});
else if (opts.pilot !== 'page') throw Error('--pilot must be worker or page');
const page = await context.newPage();
const t0 = Date.now();
const log = async (type, extra = {}) => {
  const event = {t: +((Date.now() - t0) / 1000).toFixed(3), type, ...extra};
  console.error(JSON.stringify(event));
  await appendFile(path.join(outDir, 'events.jsonl'), JSON.stringify(event) + '\n');
};
const shot = name => page.screenshot({path: path.join(outDir, name)}).catch(() => {});
page.on('pageerror', e => log('pageerror', {message: String(e.message).slice(0, 300)}));

async function step(name, action) {
  try { await action(); await log(name); }
  catch (error) { await shot(`fail-${name}.png`); throw Error(`${name}: ${error.message}`); }
}

await log('start', {origin, track: opts.track, gpu, checkpointSha, generation: checkpoint.generation, fitness: checkpoint.fitness});
let summary = {ok: false};
try {
  let state = null;
  // The public site occasionally drops a connection while streaming track assets; retry the whole entry flow.
  for (let attempt = 1; !state; attempt++) try {
  await page.goto(origin + '/', {waitUntil: 'domcontentloaded'});
  const skip = page.locator('button').filter({hasText: /^\s*skip\s*$/i}).first();
  await skip.waitFor({timeout: 30000}).then(() => skip.click(), () => {}); // intro trailer, if shown
  await step('menu-race', () => page.locator('[data-menu-item=race]').click({timeout: 60000}));
  await step('track', () => page.locator(`[data-circuit-id="${opts.track}"]`).click({timeout: 30000}));
  for (let i = 0; i < opts.rival; i++) {
    await page.locator('[data-arcade-next]').click({timeout: 15000});
    await page.waitForTimeout(500);
  }
  if (opts.opponent) {
    const wanted = opts.opponent.toLowerCase();
    for (let n=0; n<10; n++) {
      const body = (await page.locator('body').innerText()).toLowerCase();
      if (body.includes(wanted)) break;
      if (n === 9) throw Error('Could not select ' + opts.opponent + ': ' + body);
      await page.locator('[data-arcade-next]').click();
      await page.waitForTimeout(450);
    }
  }
  await shot('00-prerace.png');
  await step('confirm', () => page.locator('[data-arcade-confirm]').click({timeout: 30000}));

  // Wait for the real race session (worker simulation + neural rival loaded).
  const loadDeadline = Date.now() + 120000;
  while (!(state = await page.evaluate('window.captureRead()')) && Date.now() < loadDeadline) await page.waitForTimeout(200);
  if (!state) { await shot(`fail-load-${attempt}.png`); throw Error('Race session never became ready'); }
  } catch (error) {
    if (attempt >= 3 || /has been closed/.test(error.message)) throw error;
    await log('retry', {attempt, message: error.message.slice(0, 200)});
  }
  if (pilot) {
    const vrc = await page.evaluate('window.__vrc');
    if (pilot.error || !pilot.patched || !vrc?.ready) throw Error(`NEAT worker pilot not active: ${pilot.error || ''} patched=${pilot.patched} ready=${!!vrc?.ready}`);
    await log('pilot', {mode: 'worker', chunk: pilot.url, ready: vrc.ready});
  }
  await log('session', {runId: state.runId, track: state.track, laps: state.laps, cars: state.cars,
    rival: state.rival, simulation: state.simulation});
  await shot('01-session.png');

  // Control loop: one policy decision per new game tick, applied as virtual gamepad input.
  const trace = [];
  let lastTick = -1, decisions = 0, playerFinishedAt = null, raceStart = null, lastShot = 0, lastLap = 0;
  let controls = [-1, -1, 0, -1];
  let final = state;
  while (true) {
    state = await page.evaluate(c => { window.captureDrive(c); return window.captureRead(); }, pilot ? [-1, -1, 0, -1] : controls);
    if (!state) { if (final.finished.includes('p1')) break; await page.waitForTimeout(50); continue; }
    if (state.runId !== final.runId) throw Error('Race session changed mid-recording');
    final = state;
    if (state.phase !== 'grid' && raceStart === null) { raceStart = Date.now(); await log('race-start', {phase: state.phase}); }
    if (pilot && state.tick !== lastTick) {
      lastTick = state.tick;
      const vrc = await page.evaluate('window.__vrc');
      if (vrc?.last && vrc.last.green !== trace.at(-1)?.green) { trace.push(vrc.last); decisions = vrc.last.green; }
      await page.waitForTimeout(250);
    } else if (state.tick !== lastTick) {
      lastTick = state.tick;
      controls = Array.from(policy(state.observation));
      if (controls.length !== 4 || !controls.every(Number.isFinite)) throw Error('Policy returned invalid controls');
      decisions++;
      if (decisions % 30 === 0) trace.push({tick: state.tick, phase: state.phase, controls: controls.map(x => +x.toFixed(3)), speed: +(state.observation[0] * 120).toFixed(1)});
    } else await page.waitForTimeout(2);
    if (state.playerLaps.length > lastLap) {
      lastLap = state.playerLaps.length;
      await log('lap', {lap: lastLap, lapTimes: state.playerLaps});
    }
    if (Date.now() - lastShot > 15000) { lastShot = Date.now(); await shot(`tick-${String(state.tick).padStart(6, '0')}.png`); }
    if (state.finished.includes('p1') && playerFinishedAt === null) {
      playerFinishedAt = Date.now();
      await log('player-finished', {finished: state.finished, tick: state.tick, lapTimes: state.playerLaps});
      controls = [-1, -1, 0, -1];
    }
    if (playerFinishedAt !== null && (Date.now() - playerFinishedAt > opts.after * 1000 * Math.max(1, opts.slow) || state.finished.length === state.cars.length && Date.now() - playerFinishedAt > 3000)) break;
    if (raceStart !== null && Date.now() - raceStart > opts.timeout * 1000 * Math.max(1, opts.slow)) { await log('timeout'); break; }
  }
  await page.waitForTimeout(1500); // let the results overlay render
  if (pilot) { // authoritative per-tick telemetry from the race worker
    await page.evaluate(() => window.__vrcWorker?.postMessage({type: '__vrcFlush'})).catch(() => {});
    await page.waitForTimeout(1500);
    const tel = await page.evaluate(() => ({width: window.__vrc.width, rows: window.__vrc.tel.length / (window.__vrc.width || 1), data: Array.from(window.__vrc.tel)})).catch(() => null);
    if (tel?.width) { await writeFile(path.join(outDir, 'telemetry.json'), JSON.stringify(tel)); await log('telemetry', {rows: tel.rows}); }
  }
  await shot('99-final.png');
  const finalState = await page.evaluate('window.captureRead()').catch(() => null) || final;
  const resultText = await page.evaluate(() => document.body.innerText.slice(0, 1500)).catch(() => '');
  const order = finalState.finished;
  summary = {ok: true, origin, track: finalState.track, laps: finalState.laps, runId: finalState.runId,
    finishOrder: order, playerFinished: order.includes('p1'), playerWon: order[0] === 'p1',
    playerLapTimesTicks: finalState.playerLaps, rival: finalState.rival, decisions, finalTick: finalState.tick,
    resultText, trace};
} catch (error) {
  summary = {ok: false, error: error.message};
  await log('error', {message: error.message});
  await shot('fail-final.png');
} finally {
  const video = page.video();
  await context.close();
  await browser.close();
  let videoFile = null, videoError = null;
  try {
    const raw = video ? await video.path() : null;
    if (raw) {
      const mp4 = path.join(outDir, 'gameplay.mp4');
      const retime = opts.slow > 1 ? ['-vf', `setpts=PTS/${opts.slow}`] : [];
      const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, ...retime, '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart', '-r', '30', mp4], {stdio: 'inherit'});
      if (r.status === 0) { videoFile = 'gameplay.mp4'; if (opts.keepWebm) await rename(raw, path.join(outDir, 'gameplay.webm')); }
      else { videoFile = 'gameplay.webm'; await rename(raw, path.join(outDir, 'gameplay.webm')); }
    }
  } catch (error) { videoError = error.message; } // never lose summary.json over a video problem
  await rm(path.join(outDir, 'raw'), {recursive: true, force: true});
  summary = {...summary, video: videoFile, videoError, blockedRequests: blocked.length, blocked: blocked.slice(0, 50),
    checkpoint: {path: path.resolve(opts.checkpoint), sha256: checkpointSha, generation: checkpoint.generation, fitness: checkpoint.fitness},
    pilot: pilot ? {mode: 'worker', slow: opts.slow, chunk: pilot.url, patched: pilot.patched, error: pilot.error} : {mode: 'page'},
    browser:opts.browser || 'chromium', gpu:opts.browser === 'firefox' ? 'Mesa lavapipe' : gpu, durationSec: +((Date.now() - t0) / 1000).toFixed(1), nonGetWrites: blocked.filter(b => b.method !== 'GET').length};
  await writeFile(path.join(outDir, 'summary.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ok: summary.ok, finishOrder: summary.finishOrder, playerWon: summary.playerWon,
    video: summary.video && path.join(outDir, summary.video), summary: path.join(outDir, 'summary.json'), error: summary.error}));
  process.exitCode = !summary.ok ? 1 : opts.strict && !summary.playerWon ? 2 : 0;
}
