import {chromium} from 'playwright';
const sets=[
 ['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader'],
 ['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--enable-features=Vulkan','--use-vulkan=swiftshader','--use-angle=vulkan','--disable-vulkan-surface'],
 ['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--enable-features=Vulkan','--use-angle=swiftshader','--use-vulkan=swiftshader','--enable-dawn-features=allow_unsafe_apis','--ignore-gpu-blocklist']
];
for(const [i,args] of sets.entries()){
 const b=await chromium.launch({channel:'chromium',args:['--no-sandbox','--disable-dev-shm-usage',...args]});const page=await b.newPage();
 await page.route('https://example.com/',r=>r.fulfill({body:'<html></html>',contentType:'text/html'}));
 await page.goto('https://example.com/');
 console.log(i,await page.evaluate(async()=>{let a=await navigator.gpu?.requestAdapter();return {api:!!navigator.gpu,adapter:!!a,device:a&&!!await a.requestDevice(),name:a?.info?.description}}));
 await b.close();
}
