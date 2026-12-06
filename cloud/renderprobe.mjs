// Which Chromium GPU flags make the WebGPU race canvas visible on a CPU-only VM?
import {chromium} from 'playwright';
const T=Date.now(); const L=(...a)=>console.log(((Date.now()-T)/1000).toFixed(1),...a);
const args = ['--no-sandbox','--disable-dev-shm-usage','--ignore-gpu-blocklist','--enable-unsafe-webgpu', ...process.env.ARGS.split(' ').filter(Boolean)];
const b = await chromium.launch({channel:'chromium', headless: !process.env.HEADED, args});
const ctx = await b.newContext({viewport:{width:960,height:540}});
await ctx.addInitScript(() => localStorage.setItem('formula-v.graphics.v1', JSON.stringify({version:2,preferences:{quality:'low',motionBlur:false,frameLimit:30,resolution:0.5,maxDpr:1,performanceDisplay:'off'}})));
const p = await ctx.newPage();
await p.goto('https://vracing.vercel.app/',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(12000);
await p.screenshot({path: process.env.OUT + '-menu.png'});
L('menu', (await p.locator('body').innerText()).slice(0,160).replace(/\n/g,' | '));
L('gpu', await p.evaluate(async()=>{try{const a=await navigator.gpu.requestAdapter()||await navigator.gpu.requestAdapter({forceFallbackAdapter:true});return JSON.stringify({info:a?.info&&{vendor:a.info.vendor,arch:a.info.architecture,desc:a.info.description,fallback:a.info.isFallbackAdapter}})}catch(e){return 'err '+e.message}}));
const shot = (await p.screenshot()).toString('base64');
L('showroom', await p.evaluate(async b64=>{const bm=await createImageBitmap(await (await fetch('data:image/png;base64,'+b64)).blob());const o=new OffscreenCanvas(bm.width,bm.height);const g=o.getContext('2d');g.drawImage(bm,0,0);const d=g.getImageData(450,80,500,340).data;const set=new Set();let sum=0;for(let i=0;i<d.length;i+=16){set.add((d[i]>>3)<<10|(d[i+1]>>3)<<5|(d[i+2]>>3));sum+=d[i];}return JSON.stringify({colors:set.size,meanR:Math.round(sum/(d.length/16))})}, shot));
L('dataset', await p.evaluate(()=>JSON.stringify([...document.querySelectorAll('canvas')].map(c=>({...c.dataset})))));
await b.close();
