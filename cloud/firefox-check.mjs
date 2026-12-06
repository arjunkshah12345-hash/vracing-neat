import {firefox} from 'playwright';
import {writeFile} from 'node:fs/promises';

const browser = await firefox.launch({
  headless: !process.env.DISPLAY,
  env: {...process.env, MOZ_ENABLE_WAYLAND: '0', MOZ_WEBRENDER: '1',
    VK_DRIVER_FILES: '/usr/share/vulkan/icd.d/lvp_icd.json', WGPU_BACKEND: 'vulkan',
    XDG_RUNTIME_DIR: '/tmp/vrc-xdg'},
  firefoxUserPrefs: {
    'dom.webgpu.enabled': true, 'dom.webgpu.testing.enabled': true,
    'gfx.webgpu.ignore-blocklist': true, 'gfx.webgpu.allow-software-adapter': true,
    'gfx.webrender.all': true, 'gfx.webrender.software': true,
    'media.autoplay.default': 0, 'webgl.force-enabled': true
  }
});
const c=await browser.newContext({viewport:{width:800,height:480}});
await c.addInitScript(()=>{try {localStorage.setItem('formula-v.graphics.v1',JSON.stringify({version:2,preferences:{quality:'low',motionBlur:false,frameLimit:30,resolution:0.65,maxDpr:1}}));}catch{}});
const p=await c.newPage();
const msgs=new Set;
p.on('pageerror',e=>console.log('PAGEERR',e.message.slice(0,250)));
p.on('console',m=>{let s=m.text().slice(0,220);if(['error','warning'].includes(m.type())&&!msgs.has(s)&&msgs.size<25){msgs.add(s);console.log(m.type(),s)}});
await p.goto('https://vracing.vercel.app/',{waitUntil:'domcontentloaded'});
console.log('adapter',await p.evaluate(async()=>{let gpu=navigator.gpu;let a=await gpu?.requestAdapter()||await gpu?.requestAdapter({forceFallbackAdapter:true});return [!!gpu,!!a,a?.info?.description,Array.from(a?.features||[])]}));
await p.locator('button').filter({hasText:/^\s*skip\s*$/i}).first().click({timeout:5000}).catch(()=>{});
await p.waitForTimeout(7000);
console.log('home',(await p.locator('body').innerText()).slice(0,400));
await p.screenshot({path:'/tmp/ff-menu.png'});
try {
 await p.locator('[data-menu-item=race]').click({timeout:12000});
 await p.locator('[data-circuit-id=red-mesa]').click({timeout:12000});
 await p.locator('[data-arcade-confirm]').click({timeout:12000});
 await p.waitForTimeout(22000);
 console.log('scene',(await p.locator('body').innerText()).slice(0,450));
 await p.screenshot({path:'/tmp/ff-scene.png'});
} finally {await browser.close();}
