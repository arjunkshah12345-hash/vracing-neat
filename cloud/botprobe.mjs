// Capture the rival descriptor the page hands to the race worker (read-only; GETs only).
import {chromium} from 'playwright';
import {writeFileSync} from 'node:fs';
const track = process.argv[2] || 'red-mesa', rivals = +(process.argv[3] || 1);
const b = await chromium.launch({channel:'chromium', args:['--no-sandbox','--disable-dev-shm-usage','--ignore-gpu-blocklist','--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-features=Vulkan','--use-webgpu-adapter=swiftshader']});
const ctx = await b.newContext({viewport:{width:960,height:540}});
await ctx.route('**/*', r => ['GET','HEAD'].includes(r.request().method()) ? r.continue() : r.abort('blockedbyclient'));
await ctx.addInitScript(() => {
  window.__inits = [];
  const post = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (m, t) {
    if (m && m.type === 'init' && m.options) { try { window.__inits.push(JSON.parse(JSON.stringify({options: {...m.options}}))); } catch (e) { window.__inits.push({err: String(e)}); } }
    return post.call(this, m, t);
  };
});
const p = await ctx.newPage();
await p.goto('https://vracing.vercel.app/', {waitUntil: 'domcontentloaded'});
await p.locator('button').filter({hasText:/^\s*skip\s*$/i}).first().click({timeout:30000}).catch(()=>{});
await p.locator('[data-menu-item=race]').click({timeout:60000});
await p.locator(`[data-circuit-id="${track}"]`).click();
const seen = [];
for (let i = 0; i < rivals; i++) {
  if (i) { await p.locator('[data-arcade-next]').click(); await p.waitForTimeout(600); }
  seen.push((await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 260));
}
await p.locator('[data-arcade-confirm]').click();
await p.waitForFunction(() => window.__inits.length > 0, null, {timeout: 120000});
const inits = await p.evaluate(() => window.__inits);
writeFileSync('/tmp/bot.json', JSON.stringify({track, seen, inits}, null, 1));
console.log(JSON.stringify(inits[0].options).slice(0, 2500));
console.log(seen.join('\n'));
await b.close();
