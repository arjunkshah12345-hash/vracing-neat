// Is the race worker busy (CPU-bound bot init) or idle when the rival load stalls?
import {chromium} from 'playwright';
const T=Date.now(); const L=(...a)=>console.log(((Date.now()-T)/1000).toFixed(1),...a);
const extra = process.argv.slice(2).filter(a=>a.startsWith('--'));
const b = await chromium.launch({channel:'chromium', headless: !process.env.HEADED, args:(process.env.ARGS?process.env.ARGS.split(' '):['--no-sandbox','--disable-dev-shm-usage','--ignore-gpu-blocklist','--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-unsafe-swiftshader']).concat(extra)});
const ctx = await b.newContext({viewport:{width:896,height:560}});
const q = process.env.QUALITY || 'low';
await ctx.addInitScript(q => { try { localStorage.setItem('formula-v.graphics.v1', JSON.stringify({version:2, preferences:{quality:q, motionBlur:false, frameLimit:'auto', resolution:'auto', maxDpr:'auto', performanceDisplay:'off'}})); } catch {} }, q);
const p = await ctx.newPage();
const workers=[];
p.on('worker', w=>{workers.push(w); w.on('close',()=>L('WCLOSE', workers.indexOf(w)));});
p.on('pageerror', e=>L('PAGEERR', e.message.slice(0,250)));
await p.goto('https://vracing.vercel.app/',{waitUntil:'domcontentloaded'});
await p.locator('button').filter({hasText:/^\s*skip\s*$/i}).first().click({timeout:30000}).catch(()=>{});
await p.waitForTimeout(3000); await p.screenshot({path:'/tmp/menu.png'}); L('menutext', (await p.locator('body').innerText()).slice(0,300).replace(/\n/g,' | ')); L('gpuapi', await p.evaluate(()=>JSON.stringify({webgpu:!!navigator.gpu, webgl2:!!document.createElement('canvas').getContext('webgl2')}))); await p.locator('[data-menu-item=race]').click({timeout:60000}); await p.locator('[data-circuit-id=red-mesa]').click();
await p.locator('[data-arcade-confirm]').click(); L('confirmed');
for (let i=0;i<8;i++){
  await p.waitForTimeout(12000);
  const status = await Promise.race([p.evaluate(()=>document.querySelector('#garage-plan-status')?.textContent ?? (document.querySelector('canvas[data-race-tick]')?'RACE CANVAS':'?')), new Promise(r=>setTimeout(()=>r('MAIN BUSY'),5000))]);
  const pings = await Promise.all(workers.map((w,j)=>Promise.race([w.evaluate(()=>'ok').catch(e=>'closed'), new Promise(r=>setTimeout(()=>r('BUSY'),3000))]).then(v=>j+':'+v)));
  L(status, pings.join(' '));
  L('canvases', await p.evaluate(()=>JSON.stringify([...document.querySelectorAll('canvas')].map(c=>({...c.dataset, w:c.width})))));
  if(i===0) L('graphics', await p.evaluate(()=>{const g=window.formulaVGraphics?.();return JSON.stringify({pref:g?.settings?.preferences, rec:g?.settings?.recommended, resolved:g?.settings?.resolved, cal:g?.settings?.calibration}).slice(0,1500)}));
  L('session', await p.evaluate(()=>{const out=[];for(const el of document.querySelectorAll('div')){const key=Object.keys(el).find(k=>k.startsWith('__reactFiber$'));if(!key)continue;for(let f=el[key];f;f=f.return){for(let h=f.memoizedState;h&&typeof h==='object';h=h.next){const c=h.memoizedState?.current;if(c&&typeof c==='object'&&'rivalReady' in c&&c.race){out.push(JSON.stringify({started:c.started,solo:c.solo,rivalReady:c.rivalReady,phase:c.race.phase,tick:c.race.tick,keys:Object.keys(c).slice(0,40)}));}}} if(out.length)break;} return [...new Set(out)].join('\n');}));
  if (status==='RACE CANVAS') break;
}
await b.close();
