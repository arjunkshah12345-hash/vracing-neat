// Probe why the neural rival never finishes loading in the cloud browser.
import {chromium} from 'playwright';
const mode = process.argv[2] || 'swiftshader';
const args = {swiftshader: ['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
  nowebgpu: ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-features=WebGPU'],
  vulkan: ['--enable-unsafe-webgpu','--enable-features=Vulkan','--use-angle=swiftshader','--enable-unsafe-swiftshader','--use-webgpu-adapter=swiftshader']}[mode];
const T=Date.now(); const L=(...a)=>console.log(((Date.now()-T)/1000).toFixed(1),...a);
const b = await chromium.launch({channel:'chromium', args:['--no-sandbox','--disable-dev-shm-usage','--ignore-gpu-blocklist',...args]});
const ctx = await b.newContext({viewport:{width:896,height:560}});
const p = await ctx.newPage();
let confirmed=false;
p.on('console', m=>L('CONSOLE',m.type(),m.text().slice(0,250)));
p.on('pageerror', e=>L('PAGEERR', e.message.slice(0,250)));
p.on('requestfailed', r=>L('FAILED', r.url().slice(0,140), r.failure()?.errorText));
p.on('response', r=>{ const u=r.url(); if(/api|wasm|bot|guard/i.test(u)) L('RESP', r.status(), r.request().method(), u.slice(0,160)); });
ctx.on('weberror', e=>L('WEBERR', String(e.error()).slice(0,200)));
p.on('worker', w=>{L('WORKER', decodeURIComponent(w.url()).slice(0,900)); w.on('console', m=>L('WCONSOLE', m.type(), m.text().slice(0,250))); w.on('close',()=>L('WCLOSE'));});
await p.goto('https://vracing.vercel.app/',{waitUntil:'domcontentloaded'});
await p.locator('button').filter({hasText:/^\s*skip\s*$/i}).first().click({timeout:30000}).catch(()=>L('noskip'));
await p.locator('[data-menu-item=race]').click({timeout:60000}); await p.locator('[data-circuit-id=red-mesa]').click();
L('webgpu', await p.evaluate(async()=>{try{const a=await navigator.gpu?.requestAdapter();return a?JSON.stringify(a.info||{}):'no adapter'}catch(e){return 'err '+e.message}}));
await p.locator('[data-arcade-confirm]').click(); confirmed=true; L('confirmed');
const ok = await p.waitForSelector("canvas[data-simulation=worker][data-race-tick]",{timeout:100000}).then(()=>true,()=>false);
L('state', await p.evaluate(()=>JSON.stringify({coi:crossOriginIsolated, sab:typeof SharedArrayBuffer}))); L('canvas', ok, await p.evaluate(()=>{const c=document.querySelector('canvas[data-race-tick]');return c?JSON.stringify(c.dataset):'none'}));
L('text', (await p.locator('body').innerText()).slice(0,400).replace(/\n/g,' | '));
await p.screenshot({path:'/tmp/probe-'+mode+'.png'});
await b.close();
