"""Export a verified race, and the same browser footage alongside its recorded network activity."""
import bisect
import json
import math
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

race, run, dest = map(Path, sys.argv[1:4])
dest.mkdir(parents=True, exist_ok=True)
summary = json.loads((race / 'summary.json').read_text())
if not (summary['ok'] and summary['finishOrder'][0] == 'p1' and len(summary['playerLapTimesTicks']) == 4):
    raise ValueError('Expected a four-lap victory')
events = [json.loads(line) for line in (race / 'events.jsonl').read_text().splitlines()]
laps = [e for e in events if e['type'] == 'lap']
if len(laps) != 4:
    raise ValueError('Missing lap times')
slow = summary['pilot']['slow']
telemetry = dest / 'frames.json'
audit = subprocess.check_output(['node','cloud/telemetry.mjs',race/'telemetry.json',run/'best.json',
                                run/'run.json',telemetry,'2'],text=True)
data = json.loads(telemetry.read_text())
frames = data['frames']
green = next(frame['t'] for frame in frames if frame['act'] is not None)
finish_tick = green + sum(summary['playerLapTimesTicks'])
# Race ticks and video timestamps come from the same browser session.
start = max(0, laps[0]['t']/slow - sum(laps[0]['lapTimes'])/60 - 3)
anchors = [(3.0,green)] + [(e['t']/slow-start, green+sum(e['lapTimes'])) for e in laps]
finish_event = next(e for e in events if e['type'] == 'player-finished')
# The renderer can observe the last lap several ticks after the finish line.
anchors[-1] = (anchors[-1][0] - max(0,finish_event['tick']-finish_tick)/60, finish_tick)
times, ticks = zip(*anchors)
ff = ['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y']
game = dest/'amber-woods-win.mp4'
codec = ['-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart']
subprocess.run(ff+['-ss',str(start),'-i',race/'gameplay.mp4','-map','0:v:0',*codec,game],check=True)
duration = float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration',
                                         '-of','csv=p=0',game],text=True))
if duration < sum(summary['playerLapTimesTicks'])/60:
    raise ValueError('Truncated gameplay video')
W,H,FPS = 520,540,30
base=Image.new('RGB',(W,H),'#11171c')
draw=ImageDraw.Draw(base)
def font(size,bold=False):
    return ImageFont.truetype('DejaVuSans'+('-Bold' if bold else '')+'.ttf',size)
title=font(24,True)
normal=font(13)
small=font(12)
muted='#bac5cd'
draw.text((20,13),'NEAT driver',font=title,fill='white')
draw.text((20,48),'48 inputs   /   12 hidden neurons   /   4 controls',font=normal,fill=muted)
draw.line((20,75,500,75),fill='#425059')
draw.text((20,84),'Connected inputs',font=small,fill=muted)
draw.text((202,84),'Hidden',font=small,fill=muted)
draw.text((413,84),'Outputs',font=small,fill=muted)
nodes, edges = data['nodes'], data['edges']
linked={i for a,b,w in edges for i in (a,b)}
positions={}
def position_column(indices,x,low,high):
    for k,i in enumerate(indices):
        positions[i]=(x,round(low+(high-low)*(k+0.5)/len(indices)))
sensors=[i for i,n in enumerate(nodes) if n['type'] in ('input','bias') and i in linked]
position_column(sensors,123,109,481)
for i in sensors:
    n=nodes[i]
    name='Bias' if n['type']=='bias' else data['inputNames'][n['id']]
    draw.text((112,positions[i][1]),name,font=small,fill=muted,anchor='rm')
depths=sorted({n['depth'] for n in nodes if n['type']=='hidden'})
for k,d in enumerate(depths):
    group=[i for i,n in enumerate(nodes) if n['type']=='hidden' and n['depth']==d]
    position_column(group,round(166+161*k/max(1,len(depths)-1)),140,455)
outputs=[i for i,n in enumerate(nodes) if n['type']=='output']
position_column(outputs,389,145,439)
for i,name in zip(outputs,data['outputNames']):
    draw.text((405,positions[i][1]-10),name,font=normal,fill='white')
draw.line((20,493,500,493),fill='#425059')
draw.text((20,506),'Positive signal',font=small,fill='#41e0ba')
draw.text((137,506),'Negative signal',font=small,fill='#ffa379')
fticks=[f['t'] for f in frames]
palette=[(68,220,181),(255,148,103)]
def color(v):
    t=min(1,math.sqrt(abs(v))); target=palette[v<0]
    return tuple(round(44+t*(c-44)) for c in target)
combined=dest/'race-and-network.mp4'
encoder=subprocess.Popen(ff+['-i',game,'-f','rawvideo','-pixel_format','rgb24','-video_size',
    f'{W}x{H}','-framerate',str(FPS),'-i','pipe:0','-filter_complex',
    '[0:v][1:v]hstack=inputs=2:shortest=1[v]','-map','[v]',*codec,combined],stdin=subprocess.PIPE)
for t in range(math.ceil(duration*FPS)):
    sec=t/FPS
    j=max(0,min(len(times)-2,bisect.bisect_right(times,sec)-1))
    tick=ticks[j]+(sec-times[j])*(ticks[j+1]-ticks[j])/(times[j+1]-times[j])
    f=frames[max(0,min(len(frames)-1,bisect.bisect_right(fticks,tick)-1))]
    act=f['act'] if green<=tick<finish_tick else None
    img=base.copy()
    d=ImageDraw.Draw(img)
    for a,b,w in edges:
        signal=act[a]*w if act else 0
        d.line([positions[a],positions[b]],fill=color(signal),width=1+int(abs(signal)>0.5))
    for i,(x,y) in positions.items():
        radius=3 if i in sensors else 5
        d.ellipse((x-radius,y-radius,x+radius,y+radius),fill=color(act[i] if act else 0))
    if act:
        for i in outputs:
            x,y=positions[i]
            d.text((405,y+6),f'{act[i]:+.2f}',font=small,fill=color(act[i]))
    elif tick>=finish_tick:
        d.text((500,506),'Finished first',font=small,anchor='ra',fill='white')
    encoder.stdin.write(img.tobytes())
encoder.stdin.close()
if encoder.wait():
    raise RuntimeError('Video encoder failed')
proof={k:summary[k] for k in ('origin','track','runId','laps','finishOrder','playerLapTimesTicks',
    'rival','resultText','checkpoint','browser','gpu')}
proof.update(simulationHz=60,lapSeconds=[n/60 for n in summary['playerLapTimesTicks']],
    totalSeconds=sum(summary['playerLapTimesTicks'])/60,networkValidation=json.loads(audit),
    retimingFactor=slow,clipStartSeconds=start,outputDurationSeconds=duration)
(dest/'race-result.json').write_text(json.dumps(proof,indent=2)+'\n')
print(json.dumps({'finished':summary['finishOrder'],'duration':duration,'activation_check':json.loads(audit)}))
