import {createRace} from '../game/env.mjs';
const result=[];
for(const speed of [0.38,0.50,0.64,0.83,1.05]) for(const idx of [21,25,29,33,37]) for(const gain of [1.3,3,6]) {
  const r=createRace({track:'red-mesa',laps:1,maxTicks:4500}); let obs=r.observe(), info;
  for(;;){const err=speed-obs[0];const out=[Math.tanh(err*14),Math.tanh(-err*15-1.8),Math.tanh(gain*obs[idx]+0.6*obs[2]),1];const step=r.step(out);obs=step.observation; if(step.done){info=step.info;break;}}
  result.push({speed,idx,gain,d:Math.round(info.distance),ticks:info.ticks,rank:info.position,finish:info.reason});
}
console.log(result.sort((a,b)=>(b.finish==='finish')-(a.finish==='finish')||b.d-a.d||a.ticks-b.ticks).slice(0,15));
