import {chromium} from 'playwright';
const args = ['--no-sandbox','--disable-dev-shm-usage','--ignore-gpu-blocklist','--enable-unsafe-webgpu', ...process.env.ARGS.split(' ').filter(Boolean)];
const b = await chromium.launch({channel:'chromium', headless: !process.env.HEADED, args});
const p = await b.newPage();
await p.goto('chrome://gpu'); await p.waitForTimeout(4000);
const t = await p.evaluate(()=>{const host=document.querySelector('info-view');const root=host?.shadowRoot||document;return root.body?root.body.innerText:root.textContent||document.body.innerText});
for (const k of ['WebGPU:','Vulkan:','GL_RENDERER','Skia Backend','Display type','WebGPU Status','Dawn','adapter','llvmpipe','lavapipe','SwiftShader']) { let i=-1, n=0; while ((i=t.indexOf(k,i+1))>=0 && n++<2) console.log(k,'=>',t.slice(i,i+140).replace(/\s+/g,' ')); }
await b.close();
