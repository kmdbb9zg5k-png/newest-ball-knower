import assert from 'node:assert/strict';
import {skillVelocity,contactTravel,supportStep,meetLob} from '../public/play-moment-3d/field-motion.js';
import {contactFallProgress} from '../public/play-moment-3d/contact-motion.js';
import {fieldSamples,playFieldSound} from '../public/play-moment-3d/field-audio.js';
import {createFieldLens,fieldFocus} from '../public/play-moment-3d/field-lens.js';
import {Renderer} from '../public/play-moment-3d/renderer.js';
import {scoringRun,advanceScorer,FINISH_SECONDS} from '../public/play-moment-3d/scoring-run.js';

const near=(a,b,tol=1e-6)=>assert(Math.abs(a-b)<tol,a+' differs from '+b);
for(const spin of [false,true])for(const side of [-1,1]){
 const move={spin,dx:side,dz:0,fx:0,fz:1,vx:0,vz:6};
 const start=skillVelocity(move,0,0,7,7);
 near(start.vx,0);near(start.vz,6);
 const distances=[];
 for(const rate of [30,60,120]){
  let travel=0;
  const seconds=spin?.62:.46;
  for(let i=0;i<rate*seconds;i++){
   const v=skillVelocity(move,i/(rate*seconds),0,7,7);
   assert(v.vx*side>=0 && Math.hypot(v.vx,v.vz)<=7.00001);
   travel+=v.vx/rate;
  }
  assert(travel*side>.7);
  distances.push(travel);
 }
 near(distances[0],distances[2],.02);
 const end=skillVelocity(move,1,0,7,7);
 near(end.vx,0);near(end.vz,7);
}
for(const side of [1,-1])for(const incoming of [0,3,6]){
 const c={incoming,duration:.85,carrierDrive:1.2,carrierStart:[0,30],tacklerStart:[-.74*side,30.4],
  dirX:0,dirZ:1,rightX:1,rightZ:0,side,lateral:.12};
 let previous=contactTravel(c,0,0);
 near(previous.tx,c.tacklerStart[0]);near(previous.tz,c.tacklerStart[1]);
 near((contactTravel(c,.00001,0).z-30)/(.00001*c.duration),incoming,.001);
 for(let i=1;i<=120;i++){
  const r=contactTravel(c,i/120,contactFallProgress({fallen:true,action:'wrap',contactRole:'carrier',actionT:i/120}));
  assert(r.z>=previous.z&&r.z<=31.20001);
  assert(Math.hypot(r.tx-r.x,r.tz-r.z)>.59,'Defender clips through the runner');
  assert(Math.hypot(r.tx-previous.tx,r.tz-previous.tz)<.1);
  previous=r;
 }
 near(previous.x,.12*side);near(previous.z,31.2);near(previous.tx,.72*side);near(previous.tz,31.08);
}
for(const variant of ['wrap','big-hit','low-wrap','dive']){
 const fall=contactRole=>contactFallProgress({fallen:true,action:variant,contactVariant:variant,contactRole,actionT:.5});
 const low=variant==='low-wrap'||variant==='dive';
 assert((fall('tackler')-fall('carrier'))*(low?1:-1)>.08,variant);
}

const player={heading:0,x:0,z:0,motion:{speed:7,stridePhase:.33}};
const plant=supportStep(player,.10);
player.x=.14;player.motion.stridePhase=.38;
near(supportStep(player,.12,plant).x,plant.x);
assert.notEqual(supportStep(player,2,plant).x,plant.x,'A new play must discard the old plant');
player.action='dive';assert.equal(supportStep(player,.13,plant),null);

const path=[4,2,15],grip=[4.2,2.1,15];
assert.deepEqual(meetLob(path,grip,0),grip);
assert.equal(meetLob(path,grip,.2),path);
assert.equal(meetLob(path,[8,2,15],0),path);
near(meetLob(path,[5,2,15],0)[0],4.62);
for(const hz of [30,60,120]){
 const p={x:-9,z:110,vx:0,vz:8,distance:6,highPoint:{reach:1,side:-1}};
 const f=scoringRun(p,true);assert(f.dive);
 let dived=false;
 while(f.time<FINISH_SECONDS){
  const z=p.z;
  advanceScorer(p,f,1/hz);
  assert(p.z>=z && p.z-z<9/hz);
  if(p.scoreDive)dived=true;
  if(f.time>.3)assert.equal(p.highPoint,null);
 }
 assert(dived&&p.scoreSalute&&!p.fallen);
 assert.equal(p.action,'celebrate');near(p.z,110+f.distance);
}

const camera=Object.assign(Object.create(Renderer.prototype),{width:800,height:400,fov:90});
camera.camera([0,0,0],[0,0,1]);
assert(camera.inView(6.1,0,3,.25));assert(!camera.inView(8,0,3,.25));
assert(camera.inView(0,3.1,3,.25));assert(!camera.inView(0,5,3,.25));
assert(!camera.inView(0,0,-3,.25));
// No browser audio device required. Check the PCM and reuse of each buffer.
const staged=[],played=[],ctx={
 currentTime:1,destination:{},
 createBuffer(n,len,hz){
  assert(n===1&&hz===24000);
  const samples=new Float32Array(len);
  staged.push(samples);return {getChannelData:()=>samples};
 },
 createBufferSource(){return {connect(node){assert.equal(node,ctx.destination)},start(t){assert.equal(t,1);played.push(this.buffer)}}}
};
// Passing requires a deeper focus range. Expensive or unsupported targets
// must return to the main framebuffer without retrying a failed shader.
const focus=phase=>fieldFocus([0,0,0],[0,3,4],phase,false);
assert.equal(focus('run')[0],5);
for(const phase of ['pass','flight'])assert(focus(phase)[1]<focus('run')[1]);
let attempts=0,restored=false;
const lens=createFieldLens({bindFramebuffer(_,f){restored=f===null}},()=>{attempts++;throw Error('unsupported')});
assert.equal(lens.begin(3000,2000),false);
assert.equal(attempts,0);
assert.equal(lens.begin(800,400),false);
assert(restored);
assert.equal(lens.begin(800,400),false);
assert.equal(attempts,1);
for(const kind of ['cleat','cut','whistle','snap','throw','catch','glance','hit','land','touchdown','chains','breakaway']){
 const samples=fieldSamples(kind,24000);
 assert(samples.every(v=>Number.isFinite(v)&&Math.abs(v)<1));
 assert(samples.some(v=>Math.abs(v)>.04));
 assert(Math.abs(samples.at(-1))<.001);
 playFieldSound(ctx,kind);playFieldSound(ctx,kind);
 assert.equal(played.at(-2),played.at(-1));
 assert.deepEqual(staged.at(-1),samples);
}
assert.equal(staged.length,12);
console.log('PASS directional skills, tackle paths and timing, foot release, reach, score recovery, camera edges and audio');
