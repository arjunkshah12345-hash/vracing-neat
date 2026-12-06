// Measure frame rate + in-page observable tick rate during a live race on the cloud worker.
import {chromium} from 'playwright';
import {installController, readState} from './browser.mjs';
const T=Date.now(); const L=(...a)=>console.log(((Date.now()-T)/1000).toFixed(1),...a);
const W=+(process.env.W||960), H=+(process.env.H||540);
const b = await chromium.launch({channel:'chromium', args:['--no-sandbox','--disable-dev-shm-usage','--ignore-gpu-blocklist','--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-features=Vulkan','--use-webgpu-adapter=swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const ctx = await b.newContext({viewport:{width:W,height:H}});
await ctx.addInitScript(o => localStorage.setItem('formula-v.graphics.v1', JSON.stringify({version:2,preferences:{quality:'low',motionBlur:false,frameLimit:30,resolution:0.5,maxDpr:1,performanceDisplay:'off'}})));
await ctx.addInitScript(installController);
await ctx.addInitScript(`window.captureRead = ${readState.toString()};`);
const p = await ctx.newPage();
await p.goto('https://vracing.vercel.app/',{waitUntil:'domcontentloaded'});
await p.locator('button').filter({hasText:/^\s*skip\s*$/i}).first().click({timeout:30000}).catch(()=>{});
await p.locator('[data-menu-item=race]').click({timeout:60000}); await p.locator('[data-circuit-id=red-mesa]').click(); await p.locator('[data-arcade-confirm]').click(); L('confirmed');
await p.waitForFunction(()=>window.captureRead(), null, {timeout:150000, polling:500}); L('session', await p.evaluate(()=>crossOriginIsolated));
for (let k=0;k<4;k++){
  const r = await p.evaluate(()=>new Promise(res=>{let frames=0,reads=0,ticks=new Set(),t0=performance.now(),gaps=[],last=t0;
    const raf=()=>{frames++; if(performance.now()-t0<8000) requestAnimationFrame(raf)}; requestAnimationFrame(raf);
    const loop=()=>{const n=performance.now(); gaps.push(n-last); last=n; const s=window.captureRead(); reads++; if(s){ticks.add(s.tick); window.captureDrive([1,-1,0,-1]);} if(n-t0<8000) setTimeout(loop,0); else {gaps.sort((a,b)=>a-b); res({frames,reads,ticks:ticks.size,phase:s?.phase,tick:s?.tick,speed:s?.observation?.[0]*120,p50:gaps[gaps.length>>1],p95:gaps[Math.floor(gaps.length*.95)]});}};
    loop();}));
  L(JSON.stringify(r));
}
await b.close();
