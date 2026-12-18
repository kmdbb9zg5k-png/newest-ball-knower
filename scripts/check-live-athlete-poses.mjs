import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseGLB} from '../public/play-moment-3d/meshy-athlete.js';
import {MeshyAthletes} from '../public/play-moment-3d/reference-athlete.js';
import {advanceMotion} from '../public/play-moment-3d/motion.js';
import {mul,point} from '../public/play-moment-3d/renderer.js';
import {QB_THROW_RELEASE} from '../public/play-moment-3d/quarterback.js';

// Run the shipped skeleton and animation tracks without requiring a GPU.
const file=readFileSync('public/play-moment-3d/assets/reference-helmeted-athlete-v1.glb');
const {json,accessor}=parseGLB(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
const rig=Object.create(MeshyAthletes.prototype);
rig.parents=new Int16Array(json.nodes.length).fill(-1);
json.nodes.forEach((n,i)=>(n.children||[]).forEach(c=>rig.parents[c]=i));
rig.namedNodes=Object.fromEntries(json.nodes.map((n,i)=>[n.name,i]));
rig.base=json.nodes.map(n=>({t:n.translation||[0,0,0],r:n.rotation||[0,0,0,1],s:n.scale||[1,1,1]}));
rig.joints=json.skins[0].joints;
rig.inverseBind=accessor(json.skins[0].inverseBindMatrices);
for(const name of ['poseStates','handTransforms','supports','frameModels'])rig[name]=new Map();
rig.renderer={shadowAvailable:false};
rig.ready=rig.fieldMotion=true;
rig.clips=json.animations.map(a=>{
 let duration=0;
 const channels=a.channels.map(c=>{
  const sampler=a.samplers[c.sampler],times=accessor(sampler.input);
  duration=Math.max(duration,times.at(-1));
  return {node:c.target.node,path:c.target.path,times,values:accessor(sampler.output),size:c.target.path==='rotation'?4:3};
 });
 return {duration,channels};
});
const length=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const actor=(index,role)=>({index,role,team:0,heading:0,x:0,z:0,vx:0,vz:0,distance:0,hasBall:true});
function sample(p,phase,i){
 advanceMotion(p,1/60,phase);
 rig.queueShadows([p],phase,i/60);
 assert(rig.frameBones.get(p.index).every(Number.isFinite));
 const m=rig.modelFor(p),hands=rig.handTransforms.get(p.index);
 const joint=k=>[...mul(m,hands[k])].slice(12,15);
 const feet=rig.supports.get(p.index).slice(0,2).map(s=>point(m,s.point));
 return {left:joint('left'),right:joint('right'),feet,chest:joint('chest'),ball:rig.ballAnchor(p,phase).center};
}
// A cadence moves the actual hands while the QB and the clock stay set.
{
 const set={...actor(5,'QB'),hasBall:false};
 rig.cadence=0;
 const ready=sample(set,'pre',0);
 rig.cadence=.84;
 const clap=sample(set,'pre',0);
 assert(length(ready.left,ready.right)-length(clap.left,clap.right)>.18);
 assert(ready.feet.every((foot,i)=>length(foot,clap.feet[i])<.01),'Clap must not shift either foot');
 assert.equal(set.x,0);assert.equal(set.z,0);
 rig.cadence=0;
}
// Broken tackles used to select a two-footed blocking clip mid-stride.
for(const action of ['break-tackle','stumble'])for(const index of [6,7]){
 rig.poseStates.clear();
 const p={...actor(index,'RB'),action,actionSide:index===6?1:-1,vz:7};
 const frames=[];
 for(let i=0;i<=45;i++){
  p.z+=7/60;p.distance=p.z;p.actionT=i/45;
  frames.push(sample(p,'run',i));
 }
 for(const j of [0,1]){
  const y=frames.map(f=>f.feet[j][1]);
  assert(Math.max(...y)-Math.min(...y)>.32,'Keep driving both legs through '+action);
 }
 assert(frames.slice(14,24).every(f=>f.ball[1]>1&&length(f.left,f.ball)<.30&&length(f.right,f.ball)<.30),
  'Cover the ball with both hands during '+action);
}
rig.poseStates.clear();
for(const style of ['bullet','touch','lob']){
 const qb={...actor(5,'QB'),throwStyle:style};
 const frames=[];
 for(let i=0;i<=60;i++){
  qb.throwT=i/60;
  qb.hasBall=qb.throwT<QB_THROW_RELEASE;
  frames.push(sample(qb,qb.hasBall?'pass':'flight',i));
 }
 const release=frames[Math.round(QB_THROW_RELEASE*60)];
 assert(release.feet[0][2]-frames[0].feet[0][2]>.21,'Lead foot steps into the throw');
 assert(release.feet[0][1]<.14&&release.feet[1][1]<.13,'Weight transfer occurs on a planted base');
 assert(release.right[1]>release.chest[1]+.28,'Passing hand clears the shoulder');
 assert(length(release.ball,release.right)<.02,'Ball follows the throwing hand');
 assert(frames[48].feet[1][2]>release.feet[1][2]+.25,'Back foot must come through');
 for(let i=1;i<=25;i++)assert(length(frames[i].ball,frames[i-1].ball)<.19,'No throw grip jumps');

}
for(const variation of ['wrap','low-wrap','drag-down','dive','big-hit','gang','shoulder-hit'])
for(const side of [-1,1])for(const role of ['carrier','tackler']){
 const p={...actor(side===1?6:7,role==='carrier'?'RB':'LB'),hasBall:role==='carrier',
  fallen:true,action:'wrap',actionSide:side,contactRole:role,contactVariant:variation,actionT:1};
 let prior=sample(p,'dead',0),jump=0;
 Object.assign(p,{action:'get-up',recoveryRole:role,contactRole:null});
 for(let i=0;i<=72;i++){
  p.actionT=i/72;
  const frame=sample(p,'dead',i+1);
  if(i===0)assert(length(frame.chest,prior.chest)<.08,'Get-up starts in the actual landing pose');
  if(i===24){
   assert(frame.chest[1]<.75);
   assert(Math.min(frame.left[1],frame.right[1])<.17,'Brace with the free palm');
  }
  if(i===72)assert(frame.chest[1]>1.25);
  if(p.hasBall){
   const grip=rig.ballAnchor(p,'dead');
   assert(frame.ball[1]>.2&&Math.min(grip.a[1],grip.b[1])>.115,'Ball must stay off the turf during '+variation);
  }
  jump=Math.max(jump,length(frame.ball,prior.ball));
  prior=frame;
 }
 if(p.hasBall)assert(jump<.10,'Ball snaps during recovery');
}
for(const index of [6,7])for(const type of ['handoff','pass','wheel']){
 const p=actor(index,'RB');
 let jump=0,last;
 for(let i=0;i<40;i++){
  p.vz=7;p.z+=p.vz/60;
  p.hasBall=i>0;
  p.receiving=i===0&&type==='pass';
  p.action=i===0&&type==='handoff'?'receive-handoff':null;
  p.actionT=i===0?1:0;
  p.ballTarget=i===0?[p.x+(index===6?.22:-.22),1.30,p.z+.22]:null;
  p.catchT=type==='handoff'?0:Math.max(0,.45-i/60);
  const grip=Math.max(0,1-i/17);
  p.highPoint=type==='wheel'&&grip?{side:1,reach:grip,turn:grip,securing:i>0}:null;
  const f=sample(p,i?'run':type==='handoff'?'handoff':'flight',i);
  const gap=last?length(last,f.ball):0;
  if(i===0&&type==='wheel')assert(f.ball[1]>1.85);
  jump=Math.max(jump,gap);
  last=i||type==='wheel'?f.ball:p.ballTarget;
 }
 assert(jump<.19,type+' grip jump on #'+index+': '+jump);
 assert.equal(p.motion.gather,0);
}
const qb={...actor(5,'QB'),vz:-3.6};
const peaks=[0,0];
for(let i=0;i<60;i++){
 qb.z-=.06;qb.distance+=.06;
 const {feet,left,right}=sample(qb,'pass',i);
 assert(length(left,right)<.30,'QB must protect the ball during the drop');
 for(let j=0;j<2;j++)peaks[j]=Math.max(peaks[j],feet[j][1]);
}
assert(peaks.every(h=>h>.16),'Both cleats should lift during a drop');
console.log('PASS helmeted rig, cadence, broken tackles, dropback, three release styles, both catching arms, tuck and braced recoveries');
