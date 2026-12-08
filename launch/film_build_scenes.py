import json, os
os.chdir(os.path.expanduser('~/Projects/vracing-neat-film'))
BASE = """#root{position:absolute;inset:0;background:#0b0f0c;overflow:hidden;font-family:"IBM Plex Mono",monospace;color:#f4fff7}
#%(id)s-cam{position:absolute;inset:0;transform-origin:50%% 50%%}
#%(id)s-cam video{position:absolute;left:0;top:0;width:1920px;height:1080px;object-fit:cover}
.%(id)s-t{position:absolute;font-weight:700;letter-spacing:-0.03em;line-height:1.02;white-space:nowrap}
.%(id)s-t span{display:inline-block;margin-right:0.28em}
.%(id)s-shade{position:absolute;inset:0;pointer-events:none}
"""
HELP = """const tl = gsap.timeline({ paused: true });
const words = (sel, t, gap = 0.067) => gsap.utils.toArray(sel + ' span').forEach((w, i) =>
  tl.fromTo(w, {opacity: 0, filter: 'blur(8px)'}, {opacity: 1, filter: 'blur(0px)', duration: 0.15, ease: 'power4.out'}, t + i * gap));
const out = (sel, t) => tl.to(sel, {opacity: 0, filter: 'blur(8px)', duration: 0.18, ease: 'power3.in'}, t);
"""
def W(text): return ''.join(f'<span>{w}</span>' for w in text.split(' '))
def scene(id, dur, css, body, js):
    html = f"""<template>
<style>
{BASE % {'id': id}}{css}
</style>
<div id="root" data-composition-id="{id}" data-width="1920" data-height="1080" data-start="0" data-duration="{dur}">
{body}
</div>
<script>
{HELP}{js}
window.__timelines["{id}"] = tl;
</script>
</template>
"""
    open(f'compositions/{id}.html', 'w').write(html)
    return id, dur

S = []
# 1 hook: real launch from the grid
S.append(scene('hook', 3.4, """
#hook-shade{background:linear-gradient(90deg,rgba(11,15,12,.92) 0%,rgba(11,15,12,.55) 45%,rgba(11,15,12,0) 75%)}
#hook-l1{left:110px;top:560px;font-size:132px}
#hook-l2{left:110px;top:700px;font-size:132px;color:#39ff6a}
#hook-dip{position:absolute;inset:0;background:#000;opacity:0}
""", f"""<div id="hook-cam"><video id="hook-vid" class="clip" data-start="0" data-duration="3.4" data-track-index="0" src="assets/launch.mp4" muted playsinline></video></div>
<div id="hook-shade" class="hook-shade"></div>
<div id="hook-l1" class="clip hook-t" data-start="0" data-duration="3.4" data-track-index="1">{W('This car')}</div>
<div id="hook-l2" class="clip hook-t" data-start="0" data-duration="3.4" data-track-index="1">{W('has no driver.')}</div>
<div id="hook-dip"></div>""", """
words('#hook-l2', 0.35, 0.09);
tl.fromTo('#hook-cam', {scale: 1}, {scale: 1.14, duration: 0.5, ease: 'expo.out'}, 1.55);
tl.fromTo('#hook-dip', {opacity: 0}, {opacity: 0.45, duration: 0.1, ease: 'none'}, 3.28);
"""))
# 2 generation 1: slow
S.append(scene('gen1', 4.8, """
#gen1-l1{left:110px;top:110px;font-size:118px}
#gen1-l2{left:114px;top:250px;font-size:64px;color:#6b8577}
""", f"""<div id="gen1-cam"><video id="gen1-vid" class="clip" data-start="0" data-duration="4.8" data-track-index="0" src="assets/td-gen1.mp4" muted playsinline></video></div>
<div id="gen1-l1" class="clip gen1-t" data-start="0" data-duration="4.8" data-track-index="1">{W('Generation 1')}</div>
<div id="gen1-l2" class="clip gen1-t" data-start="0.9" data-duration="3.9" data-track-index="1">{W('Kimi drives away.')}</div>""", """
tl.fromTo('#gen1-cam', {scale: 1.08}, {scale: 1, duration: 0.6, ease: 'expo.out'}, 0);
words('#gen1-l1', 0.05); words('#gen1-l2', 0.9);
out('#gen1-l1 span, #gen1-l2 span', 4.55);
"""))
# 3 generation 70: crash
S.append(scene('crash', 6.2, """
#crash-l1{left:110px;top:110px;font-size:118px}
#crash-l2{left:110px;top:250px;font-size:64px;color:#6b8577}
#crash-stamp{left:50%;top:640px;font-size:220px;color:#ff5050;transform-origin:50% 50%}
#crash-stamp-in{display:inline-block;transform:translateX(-50%)}
""", f"""<div id="crash-cam"><video id="crash-vid" class="clip" data-start="0" data-duration="6.2" data-track-index="0" src="assets/td-crash.mp4" muted playsinline></video></div>
<div id="crash-l1" class="clip crash-t" data-start="0" data-duration="6.2" data-track-index="1">{W('Generation 70')}</div>
<div id="crash-l2" class="clip crash-t" data-start="0.8" data-duration="5.4" data-track-index="1">{W('side by side with Kimi…')}</div>
<div id="crash-stamp" class="clip crash-t" data-start="3.0" data-duration="3.2" data-track-index="2"><div id="crash-stamp-in"><span id="crash-word">CRASHED.</span></div></div>""", """
tl.fromTo('#crash-cam', {x: 260, filter: 'blur(18px)'}, {x: 0, filter: 'blur(0px)', duration: 0.3, ease: 'expo.out'}, 0);
words('#crash-l1', 0.1); words('#crash-l2', 0.8);
out('#crash-l2 span', 2.85);
tl.fromTo('#crash-word', {scale: 1.7, opacity: 0, filter: 'blur(12px)'}, {scale: 1, opacity: 1, filter: 'blur(0px)', duration: 0.28, ease: 'expo.out'}, 3.04);
[[3.05, 14, -8], [3.1, -12, 6], [3.15, 8, -4], [3.2, -4, 2], [3.25, 0, 0]].forEach(([t, x, y]) => tl.to('#crash-cam', {x, y, duration: 0.05, ease: 'none'}, t));
out('#crash-l1 span, #crash-word', 5.98);
"""))
# 4 evolve
S.append(scene('evolve', 4.0, """
#evolve-frame{position:absolute;left:620px;top:150px;width:1210px;height:756px;border:2px solid #1e3a28}
#evolve-frame video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
#evolve-l1{left:110px;top:360px;font-size:92px}
#evolve-l2{left:110px;top:460px;font-size:92px}
#evolve-l3{left:110px;top:560px;font-size:92px;color:#39ff6a}
""", f"""<div id="evolve-cam"><div id="evolve-frame"><video id="evolve-vid" class="clip" data-start="0" data-duration="4.0" data-media-start="5" data-playback-rate="3.6" data-track-index="0" src="assets/evolution.mp4" muted playsinline></video></div></div>
<div id="evolve-l1" class="clip evolve-t" data-start="0" data-duration="4.0" data-track-index="1">{W('So it')}</div>
<div id="evolve-l2" class="clip evolve-t" data-start="0" data-duration="4.0" data-track-index="1">{W('kept')}</div>
<div id="evolve-l3" class="clip evolve-t" data-start="0" data-duration="4.0" data-track-index="1">{W('evolving.')}</div>""", """
tl.fromTo('#evolve-frame', {opacity: 0, filter: 'blur(10px)', scale: 0.94}, {opacity: 1, filter: 'blur(0px)', scale: 1, duration: 0.5, ease: 'expo.out'}, 0);
words('#evolve-l1', 0.15); words('#evolve-l2', 0.35); words('#evolve-l3', 0.55);
out('#evolve-l1 span, #evolve-l2 span, #evolve-l3 span', 3.78);
"""))
# 5 generation 270: lost by half a second
S.append(scene('close', 6.8, """
#close-l1{left:110px;top:110px;font-size:118px}
#close-l2{left:114px;top:250px;font-size:64px;color:#ffb000}
#close-l3{left:110px;top:800px;font-size:132px}
#close-iris{position:absolute;inset:0}
""", f"""<div id="close-iris"><div id="close-cam"><video id="close-vid" class="clip" data-start="0" data-duration="6.8" data-track-index="0" src="assets/td-close.mp4" muted playsinline></video></div></div>
<div id="close-l1" class="clip close-t" data-start="0" data-duration="5.5" data-track-index="1">{W('Generation 270')}</div>
<div id="close-l2" class="clip close-t" data-start="0.8" data-duration="4.7" data-track-index="1">{W('vs Kimi, at the line')}</div>
<div id="close-l3" class="clip close-t" data-start="5.4" data-duration="1.4" data-track-index="2">{W('Lost by half a second.')}</div>""", """
tl.fromTo('#close-iris', {clipPath: 'circle(0% at 50% 50%)'}, {clipPath: 'circle(80% at 50% 50%)', duration: 0.35, ease: 'power3.out'}, 0);
words('#close-l1', 0.15); words('#close-l2', 0.8);
out('#close-l1 span, #close-l2 span', 5.2);
words('#close-l3', 5.45, 0.06);
"""))
# 6 the real rival: every ghost
S.append(scene('rival', 3.4, """
#rival-l1{left:110px;top:780px;font-size:96px}
#rival-l2{left:110px;top:890px;font-size:96px;color:#ffb000}
#rival-shade{background:linear-gradient(0deg,rgba(11,15,12,.95) 0%,rgba(11,15,12,0) 45%)}
""", f"""<div id="rival-cam"><video id="rival-vid" class="clip" data-start="0" data-duration="3.4" data-playback-rate="2.5" data-track-index="0" src="assets/td-ghosts.mp4" muted playsinline></video></div>
<div id="rival-shade" class="rival-shade"></div>
<div id="rival-l1" class="clip rival-t" data-start="0" data-duration="3.4" data-track-index="1">{W('So it trained against')}</div>
<div id="rival-l2" class="clip rival-t" data-start="0" data-duration="3.4" data-track-index="1">{W('the real rival.')}</div>""", """
tl.fromTo('#rival-cam', {opacity: 0}, {opacity: 1, duration: 0.15, ease: 'none'}, 0);
words('#rival-l1', 0.05); words('#rival-l2', 0.4);
out('#rival-l1 span, #rival-l2 span', 3.18);
"""))
# 7 payoff: the real finish
S.append(scene('finish', 7.0, """
#finish-shade{background:linear-gradient(270deg,rgba(11,15,12,.92) 0%,rgba(11,15,12,.55) 38%,rgba(11,15,12,0) 60%)}
#finish-kick{right:110px;top:300px;font-size:44px;color:#39ff6a;text-align:right}
#finish-time{right:96px;top:350px;font-size:210px;color:#39ff6a;letter-spacing:-0.05em}
#finish-kimi{right:112px;top:600px;font-size:52px;color:#ffb000}
""", f"""<div id="finish-cam"><video id="finish-vid" class="clip" data-start="0" data-duration="7.0" data-media-start="1.5" data-track-index="0" src="assets/finish.mp4" muted playsinline></video></div>
<div id="finish-shade" class="finish-shade"></div>
<div id="finish-kick" class="clip finish-t" data-start="3.6" data-duration="3.4" data-track-index="1">{W('Generation 420 · live race')}</div>
<div id="finish-time" class="clip finish-t" data-start="3.6" data-duration="3.4" data-track-index="1"><span id="finish-num">1:55.95</span></div>
<div id="finish-kimi" class="clip finish-t" data-start="4.3" data-duration="2.7" data-track-index="1">{W('Kimi K3.1 Pro 2:00.18')}</div>""", """
tl.fromTo('#finish-shade', {opacity: 0}, {opacity: 1, duration: 0.4, ease: 'power2.inOut'}, 3.3);
tl.fromTo('#finish-cam', {scale: 1, x: 0}, {scale: 1.12, x: -60, duration: 0.55, ease: 'power2.inOut'}, 3.2);
words('#finish-kick', 3.62);
tl.fromTo('#finish-num', {opacity: 0, scale: 1.3, filter: 'blur(14px)'}, {opacity: 1, scale: 1, filter: 'blur(0px)', duration: 0.3, ease: 'expo.out'}, 3.7);
words('#finish-kimi', 4.3, 0.08);
out('#finish-kick span, #finish-num, #finish-kimi span', 6.8);
"""))
# 8 claim over the network panel
S.append(scene('brain', 3.6, """
#brain-cam video{left:-960px;width:2960px;height:1080px;object-fit:fill}
#brain-panel{position:absolute;left:0;top:0;width:960px;height:1080px;background:#0b0f0c}
#brain-l1{left:110px;top:380px;font-size:112px;color:#39ff6a}
#brain-l2{left:110px;top:530px;font-size:64px}
#brain-l3{left:110px;top:610px;font-size:64px}
""", f"""<div id="brain-cam"><video id="brain-vid" class="clip" data-start="0" data-duration="3.6" data-track-index="0" src="assets/finish-brain.mp4" muted playsinline></video></div>
<div id="brain-panel"></div>
<div id="brain-l1" class="clip brain-t" data-start="0" data-duration="3.6" data-track-index="1">{W('65 neurons.')}</div>
<div id="brain-l2" class="clip brain-t" data-start="0" data-duration="3.6" data-track-index="1">{W('Zero lines of')}</div>
<div id="brain-l3" class="clip brain-t" data-start="0" data-duration="3.6" data-track-index="1">{W('driving code.')}</div>""", """
tl.fromTo('#brain-panel', {x: -960}, {x: 0, duration: 0.45, ease: 'power3.out'}, 0);
words('#brain-l1', 0.3); words('#brain-l2', 0.75); words('#brain-l3', 0.95);
out('#brain-l1 span, #brain-l2 span, #brain-l3 span', 3.4);
"""))
# 9 end card
S.append(scene('end', 4.0, """
#end-mark{left:447px;top:400px;font-size:150px}
#end-mark b{color:#39ff6a;font-weight:700}
#end-cur{position:absolute;left:452px;top:418px;width:76px;height:128px;background:#39ff6a}
#end-url{left:50%;top:600px;font-size:40px;color:#8fe6aa;transform:translateX(-50%)}
#end-sub{left:50%;top:670px;font-size:32px;color:#6b8577;transform:translateX(-50%)}
""", f"""<div id="end-mark" class="clip end-t" data-start="0" data-duration="4.0" data-track-index="1"><div id="end-type">vracing-<b>neat</b></div></div>
<div id="end-cur"></div>
<div id="end-url" class="clip end-t" data-start="1.5" data-duration="2.5" data-track-index="1">{W('github.com/arjunkshah12345-hash/vracing-neat')}</div>
<div id="end-sub" class="clip end-t" data-start="1.9" data-duration="2.1" data-track-index="1">{W('open source · MIT · trained in the cloud')}</div>""", """
const CW = 85.5, N = 12;
for (let i = 0; i <= N; i++) {
  const t = 0.15 + i * 0.07;
  tl.fromTo('#end-type', {clipPath: `inset(0 ${(N - Math.max(0, i - 1)) * CW + 40}px 0 0)`}, {clipPath: `inset(0 ${(N - i) * CW}px 0 -20px)`, duration: 0.01, ease: 'none', immediateRender: i === 0}, t);
  tl.fromTo('#end-cur', {x: Math.max(0, i - 1) * CW}, {x: i * CW, duration: 0.01, ease: 'none', immediateRender: i === 0}, t);
}
[1.3, 1.9, 2.5, 3.1].forEach(t => tl.fromTo('#end-cur', {opacity: 1}, {opacity: 0, duration: 0.01, ease: 'none', immediateRender: false}, t).fromTo('#end-cur', {opacity: 0}, {opacity: 1, duration: 0.01, ease: 'none', immediateRender: false}, t + 0.3));
words('#end-url', 1.5, 0.05); words('#end-sub', 1.9, 0.05);
"""))

# root
t = 0; hosts = []
for i, (id, dur) in enumerate(S):
    hosts.append(f'      <div id="{id}" data-composition-id="{id}" data-composition-src="compositions/{id}.html" data-start="{round(t,2)}" data-duration="{dur}" data-track-index="{i % 2}" data-track-kind="graphics" data-width="1920" data-height="1080"></div>')
    t += dur
root = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: #0b0f0c; }}
      #root {{ position: relative; width: 100%; height: 100%; font-family: "IBM Plex Mono", monospace; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{round(t,2)}" data-width="1920" data-height="1080">
{chr(10).join(hosts)}
    </div>
    <script>
      const tl = gsap.timeline({{ paused: true }});
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
"""
open('index.html', 'w').write(root)
print('total', round(t, 2))
