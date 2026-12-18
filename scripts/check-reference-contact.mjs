import {scoringRun,advanceScorer} from '../public/play-moment-3d/scoring-run.js';
import {blockLeverage,wrapTargets} from '../public/play-moment-3d/contact-motion.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {parseGLB} from '../public/play-moment-3d/meshy-athlete.js';import {MeshyAthletes} from '../public/play-moment-3d/reference-athlete.js';import {mul,point} from '../public/play-moment-3d/renderer.js';
const f=readFileSync('public/play-moment-3d/assets/reference-helmeted-athlete-v1.glb'),{json,accessor}=parseGLB(f.buffer.slice(f.byteOffset,f.byteOffset+f.byteLength));const rig=Object.create(MeshyAthletes.prototype);rig.parents=new Int16Array(json.nodes.length).fill(-1);json.nodes.forEach((n,i)=>(n.children||[]).forEach(c=>rig.parents[c]=i));rig.namedNodes=Object.fromEntries(json.nodes.map((n,i)=>[n.name,i]));rig.base=json.nodes.map(n=>({t:n.translation||[0,0,0],r:n.rotation||[0,0,0,1],s:n.scale||[1,1,1]}));const skin=json.skins[0];rig.joints=skin.joints;rig.inverseBind=accessor(skin.inverseBindMatrices);for(const k of ['poseStates','handTransforms','supports','frameModels'])rig[k]=new Map();rig.renderer={shadowAvailable:false};rig.ready=true;rig.clips=json.animations.map(a=>{let duration=0;const channels=a.channels.map(c=>{const s=a.samplers[c.sampler],times=accessor(s.input);duration=Math.max(duration,times.at(-1));return{node:c.target.node,path:c.target.path,times,values:accessor(s.output),size:c.target.path==='rotation'?4:3}});return {duration,channels}});

const report=[];
for(const variant of ['wrap','drag-down','low-wrap','shoulder-hit','dive','gang','big-hit']){
 for(const side of [-1,1]){
 const p={index:6,team:0,role:'RB',x:0,z:0,heading:0,fallHeading:0,contactStartHeading:0,fallen:true,action:variant==='dive'?'dive':variant==='big-hit'?'big-hit':'wrap',actionT:0,contactRole:'carrier',contactVariant:variant,actionSide:side,hasBall:true};
 for(let frame=0;frame<=60;frame++){p.actionT=frame/60;rig.queueShadows([p],'dead',frame/60);assert([...rig.frameBones.get(6)].every(Number.isFinite));}
 const h=rig.handTransforms.get(6),m=rig.modelFor(p),world=k=>[...mul(m,h[k])].slice(12,15),chest=world('chest'),head=world('head');
 assert(chest[1]<.53,variant+' must reach the turf: '+chest[1]);
 if(['wrap','drag-down','dive'].includes(variant))assert(head[1]<.45,variant+' must not be lifted by a buried elbow: '+head[1]);
 for(const k of ['left','right'])assert(world(k)[1]>=.025,'Carrying hand below turf');
 const anchor=rig.ballAnchor(p,'dead');assert(anchor.center.every(Number.isFinite));assert(Math.hypot(...anchor.center.map((v,i)=>v-chest[i]))<.5,'Ball must stay at the ribs');
 assert(Math.min(anchor.a[1],anchor.b[1])-.105>.02,'Carried ball must stay above the turf');
 const tackler={...p,index:16,team:1,role:'LB',hasBall:false,x:.60*side,z:-.12,contactRole:'tackler',contactWith:6,contactTarget:[0,.3,0],actionSide:-side};rig.queueShadows([p,tackler],'dead',1.1);
 const th=rig.handTransforms.get(16),tm=rig.modelFor(tackler),wrapGap=Math.max(...['left','right'].map(k=>{const hand=[...mul(tm,th[k])].slice(12,15);return Math.min(...tackler.contactHands.map(target=>Math.hypot(...target.map((v,i)=>v-hand[i]))));}));
 assert(wrapGap<.42,'Wrap must remain within reach of the ribs: '+variant+' '+wrapGap);
 report.push({variant,side,chest:chest[1],head:head[1],wrapGap});
 }
}

let maxHandGap=0;
const players=Array.from({length:22},(_,index)=>({index,team:index<11?0:1,role:index<11?'OL':'DL',x:(index%11)*2,z:index<11?35:36,heading:index<11?0:Math.PI,vx:0,vz:.25,distance:0}));
for(const i of [0,11])Object.assign(players[i],{engaged:true,engagedWith:i===0?11:0,blockStyle:i===0?'pass-anchor':'bull-rush'});
for(let frame=0;frame<30;frame++){
 for(const i of [0,11]){players[i].z+=.005;players[i].distance+=.005;}
 rig.queueShadows(players,'pass',2+frame/60);
 for(const i of [0,11]){const p=players[i],m=rig.modelFor(p),hands=rig.handTransforms.get(i);for(const name of ['left','right']){const hand=[...mul(m,hands[name])].slice(12,15),gap=Math.min(...p.blockHands.map(t=>Math.hypot(...t.map((v,k)=>v-hand[k]))));maxHandGap=Math.max(maxHandGap,gap);}}
}
assert(maxHandGap<.3,'Block hands must stay on opposing pads: '+maxHandGap);
console.log(JSON.stringify({status:'PASS',asset:'reference-helmeted-athlete-v1.glb',cases:report,maxBlockHandGap:maxHandGap},null,2));

// Carry grip stays outside the forearm with the forward tip covered by the hand.
let carrySamples=0,minClearance=Infinity;
for(const index of [6,7])for(const phase of ['run','dead'])for(const heading of [0,1.7,3.1]){
 const p={index,team:0,role:'RB',hasBall:true,x:0,z:35,heading,vx:0,vz:7,distance:0};
 for(let frame=0;frame<30;frame++){p.distance+=7/60;rig.queueShadows([p],phase,frame/60+10);const anchor=rig.ballAnchor(p,phase),h=rig.handTransforms.get(index),m=rig.modelFor(p),right=(index%2)===1,hand=[...mul(m,right?h.right:h.left)].slice(12,15),elbow=[...mul(m,right?h.rightForearm:h.leftForearm)].slice(12,15),axis=hand.map((v,i)=>v-elbow[i]),length=Math.hypot(...axis),v=anchor.center.map((v,i)=>v-elbow[i]),dot=v.reduce((n,x,i)=>n+x*axis[i]/length,0),gap=Math.hypot(...v.map((x,i)=>x-dot*axis[i]/length));minClearance=Math.min(minClearance,gap);assert(gap>.14,'Ball center must be outside the forearm surface');assert(Math.hypot(...anchor.b.map((v,i)=>v-hand[i]))<.17,'Palm must cover forward tip');carrySamples++;}
}
console.log(JSON.stringify({carrySamples,minClearance}));

// Verify the visible skinned hand, not only the wrist bone: source hand rotations
// can leave the fingers below a numerically correct ball anchor.
const primitive=json.meshes[0].primitives[0],positions=accessor(primitive.attributes.POSITION),jointIndices=accessor(primitive.attributes.JOINTS_0),weightAccessor=json.accessors[primitive.attributes.WEIGHTS_0],rawWeights=accessor(primitive.attributes.WEIGHTS_0),weights=Float32Array.from(rawWeights,v=>weightAccessor.normalized?v/({5121:255,5123:65535}[weightAccessor.componentType]||1):v);
let maxGripGap=0;
for(const index of [6,7])for(const heading of [0,1.7,3.1]){
 const p={index,team:0,role:'RB',hasBall:true,x:0,z:35,heading,vx:0,vz:7,distance:3};rig.queueShadows([p],'run',30);const m=rig.modelFor(p),bones=rig.frameBones.get(index),handJoint=rig.joints.indexOf(rig.namedNodes['mixamorig:'+(index%2?'Right':'Left')+'Hand']),points=[];
 for(let i=0;i<positions.length/3;i++){
  if(![0,1,2,3].some(k=>jointIndices[i*4+k]===handJoint&&weights[i*4+k]>.5))continue;
  const v=[0,0,0];for(let k=0;k<4;k++){const offset=jointIndices[i*4+k]*16,w=weights[i*4+k];for(let c=0;c<3;c++)v[c]+=w*(bones[offset+c]*positions[i*3]+bones[offset+c+4]*positions[i*3+1]+bones[offset+c+8]*positions[i*3+2]+bones[offset+c+12]);}
  points.push([0,1,2].map(c=>m[c]*v[0]+m[c+4]*v[1]+m[c+8]*v[2]+m[c+12]));
 }
 assert(points.length>100,'Inspect the actual hand mesh');const center=[0,1,2].map(c=>points.reduce((n,p)=>n+p[c],0)/points.length),tip=rig.ballAnchor(p,'run').b,gap=Math.hypot(...tip.map((v,i)=>v-center[i]));maxGripGap=Math.max(maxGripGap,gap);assert(gap<.18,'Visible fingers must reach the ball tip: '+gap);
}
console.log(JSON.stringify({skinGripCases:6,maxGripGap}));

// Drive-phase articulation must move the visible feet before the torso lands.
const driveReport=[];
for(const variant of ['wrap','drag-down','low-wrap'])for(const role of ['carrier','tackler']){
 const p={index:role==='carrier'?6:16,team:role==='carrier'?0:1,role:role==='carrier'?'RB':'LB',x:0,z:0,heading:0,fallen:true,action:'wrap',contactRole:role,contactVariant:variant,actionSide:1};
 const feet=[];
 for(const t of [.10,.22,.34,.46]){p.actionT=t;const locals=rig.base.map(n=>({t:[...n.t],r:[...n.r],s:[...n.s]}));rig.contactPose(locals,p);feet.push([...rig.worldPose(locals,rig.namedNodes['mixamorig:LeftFoot'])].slice(12,15));}
 const travel=Math.max(...feet.map(a=>Math.hypot(...a.map((v,i)=>v-feet[0][i]))));
 assert(travel>.10,variant+' '+role+' must articulate a contact step');driveReport.push({variant,role,travel});
}
console.log(JSON.stringify({driveReport}));

// Sample both planted feet on the shipped rig. Count travel on the field
// plane inside the two loaded parts of the stride, excluding heel/toe roll.
function testStride(enabled,turn){
 rig.fieldMotion=enabled;
 rig.poseStates.clear();rig.supports.clear();
 const p={index:6,role:'RB',team:0,hasBall:true,heading:0,x:0,z:0,vz:8,vx:0,moving:true,
  motion:{speed:8,turn,bank:.06*turn}};
 let previous,slide=0,samples=0;
 for(let i=0;i<=144;i++){
  p.motion.stridePhase=i/144;
  p.heading=i*turn/375;
  p.vx=8*Math.sin(p.heading);p.vz=8*Math.cos(p.heading);
  if(i){p.x+=p.vx*3.0685/(144*8);p.z+=p.vz*3.0685/(144*8)}
  rig.queueShadows([p],'run',i/375);
  const model=rig.modelFor(p);
  const feet=rig.supports.get(6).slice(0,2).map(s=>point(model,s.point));
  const foot=i>=49&&i<=69?0:i>=116&&i<=136?1:-1;
  if(foot>=0){
   const gap=Math.hypot(feet[foot][0]-previous[foot][0],feet[foot][2]-previous[foot][2]);
   assert(gap<.07,'Foot jumped between samples');slide+=gap;samples++;
  }
  previous=feet;
 }
 assert.equal(samples,42);return slide;
}
for(const turn of [0,-2,2]){
 const original=testStride(false,turn),planted=testStride(true,turn);
 console.log(JSON.stringify({turn,original,planted,reduction:1-planted/original}));
 assert(planted<original*(turn?.90:.60),'Support correction must reduce horizontal drift');
}

// At the whistle, ease into the brace instead of changing the ball's hand
// position in a single frame. Exercise both carry arms and celebration sides.
rig.fieldMotion=true;
for(const side of [-1,1]){
 const p={index:side>0?6:7,team:0,role:'RB',heading:0,x:0,z:0,vx:0,vz:7,
  hasBall:true,action:null,moving:true,distance:4,motion:{speed:7,stridePhase:.37,turn:0}};
 const sample=(t,phase='dead')=>{
  rig.queueShadows([p],phase,t);
  const b=rig.ballAnchor(p,phase);
  assert(b.center.every(Number.isFinite));
  assert(Math.min(b.a[1],b.b[1])>.115,'Ball buried during contact');
  return b.center;
 };
 const jump=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
 const run=sample(0,'run');
 Object.assign(p,{contactRole:'carrier',contactVariant:'dive',fallen:true,action:'dive',
  actionSide:side,actionT:0,contactStartHeading:0,fallHeading:0,vz:0,moving:false});
 const hit=sample(1/60);
 let prior=hit,peak=0;
 for(let i=1;i<=54;i++){
  p.actionT=i/54;
  const next=sample((i+1)/60);
  peak=Math.max(peak,jump(next,prior));prior=next;
 }
 Object.assign(p,{scoreDive:true,scoreRecovering:true,actionT:0,contactRole:'carrier'});
 for(let i=0;i<12;i++)prior=sample(1+i/60);
 Object.assign(p,{fallen:false,action:'celebrate',scoreSalute:true,contactRole:null,
  contactVariant:null,scoreDive:false,scoreRecovering:false});
 const raised=sample(1.2);
 console.log(JSON.stringify({side,hit:jump(run,hit),peak,raise:jump(prior,raised)}));
 assert(jump(run,hit)<.14&&peak<.23&&jump(prior,raised)<.14,'Grip must follow the motion through each transition');
}

// Play the full catch and stand-up on the shipped skeleton, on each sideline.
for(const side of [-1,1]){
 const p={index:6,team:0,role:'RB',heading:0,x:12*side,z:111,vx:0,vz:7,
  highPoint:{side:-side,reach:1,turn:1},hasBall:true,moving:true,distance:4};
 const finish=scoringRun(p,true);
 rig.poseStates.clear();
 let prior,peak=0;
 for(let i=1;i<=185;i++){
  advanceScorer(p,finish,1/60);
  rig.queueShadows([p],'dead',i/60);
  const b=rig.ballAnchor(p,'dead');
  const hands=rig.handTransforms.get(p.index),m=rig.modelFor(p);
  const pos=k=>[...mul(m,hands[k])].slice(12,15);
  const jump=prior?Math.hypot(...b.center.map((v,k)=>v-prior[k])):0;
  prior=b.center;
  if(i>60)peak=Math.max(peak,jump);
  assert(Math.min(b.a[1],b.b[1])>.115);
  if(i===80){
   assert(pos(side>0?'right':'left')[1]<.15,'Free hand should post on the turf');
   assert(b.center[1]>.48,'Ball must stay in the opposite arm');
  }
  if(i===100)assert(pos('chest')[1]>.65&&pos('chest')[1]<1,'Pause on one knee before standing');
  if(i===140)assert(pos('chest')[1]>1.15);
 }
 assert(peak<.085,'Catch recovery should not jerk the football');
}
console.log('PASS both scoring shoulders, hand support, knee and continuous grip');

// Sample the full-game pose on both sides of the line. Pushing into the pads
// must move both sets of hips together without either hand losing its mark.
for(const style of ['bull-rush','rush-swim','rush-rip']){
 const [offense,defense]=[players[0],players[11]];
 defense.blockStyle=style;
 const heights=[],travel=[];
 rig.poseStates.clear();
 for(let frame=0;frame<60;frame++){
  const time=frame/60;
  assert(Math.abs(blockLeverage(offense,time).drive+blockLeverage(defense,time).drive)<1e-6);
  rig.queueShadows(players,'pass',time);
  for(const p of [offense,defense]){
   const h=rig.handTransforms.get(p.index),model=rig.modelFor(p);
   const pos=k=>[...mul(model,h[k])].slice(12,15);
   for(const hand of ['left','right']){
    const xyz=pos(hand);
    assert(Math.min(...p.blockHands.map(target=>Math.hypot(...xyz.map((n,i)=>n-target[i]))))<.30,'Lost the opposing pad during '+style);
   }
   if(p===offense)travel.push(pos('hips')[2]);
   if(p===defense)heights.push(Math.max(pos('left')[1],pos('right')[1]));
  }
 }
 assert(Math.max(...travel)-Math.min(...travel)>.10,'Anchor should shift under pressure');
 if(style==='rush-swim')assert(Math.max(...heights)-Math.min(...heights)>.15,'Swim must clear the shoulder');
}
for(const side of [-1,1]){
 const runner={heading:0},ribs=[0,1.3,0],hips=[0,.9,0];
 const hands=(t,contactVariant)=>wrapTargets({x:side,z:0,actionT:t,actionSide:side,contactVariant},runner,ribs,hips);
 const reach=hands(.02,'wrap'),wrap=hands(.33,'wrap');
 assert(Math.abs(wrap[0][2]-wrap[1][2])<Math.abs(reach[0][2]-reach[1][2]),'Clasp around both sides of the incoming runner');
 assert(hands(.3,'low-wrap')[0][1]<hands(.3,'shoulder-hit')[0][1]-.20,'Low wrap should aim at the belt');
}
const headOn=x=>wrapTargets({x,z:1,actionT:.5,contactStartHeading:Math.PI},{heading:0},[0,1.3,0],[0,.9,0]);
assert(Math.hypot(...headOn(.001)[0].map((v,i)=>v-headOn(-.001)[0][i]))<.01,'No arm swap across head-on contact');
console.log('PASS paired block drives, moving pad contact and directional high/low wraps');

// The rib joint alone cannot tell whether the pads are floating. Skin the
// actual shoulder vertices in the landed pose on either side of the runner.
const pads=new Set(['LeftShoulder','RightShoulder','LeftArm','RightArm']
 .map(name=>rig.joints.indexOf(rig.namedNodes['mixamorig:'+name])));
const padVertices=[];
for(let i=0;i<positions.length/3;i++){
 if([0,1,2,3].some(k=>pads.has(jointIndices[4*i+k])&&weights[4*i+k]>.5))padVertices.push(i);
}
assert(padVertices.length>100);
function lowestPad(p){
 const m=rig.modelFor(p),bones=rig.frameBones.get(p.index);
 let low=Infinity;
 for(const i of padVertices){
  let y=m[13];
  for(let k=0;k<4;k++){
   const o=jointIndices[4*i+k]*16,w=weights[4*i+k];
   for(let a=0;a<3;a++)y+=m[1+4*a]*w*(bones[o+a]*positions[3*i]+bones[o+a+4]*positions[3*i+1]+bones[o+a+8]*positions[3*i+2]+bones[o+a+12]);
  }
  low=Math.min(low,y);
 }
 return low;
}
for(const variant of ['wrap','drag-down','low-wrap','shoulder-hit','dive','gang','big-hit'])for(const side of [-1,1]){
 const runner={index:side>0?6:7,role:'RB',team:0,x:0,z:0,heading:0,fallHeading:0,
  fallen:true,hasBall:true,action:'wrap',contactRole:'carrier',contactVariant:variant,actionT:1,actionSide:side};
 const defender={...runner,index:16,role:'LB',team:1,x:-.6*side,z:-.12,hasBall:false,
  contactRole:'tackler',contactWith:runner.index,contactTarget:[0,.33,.8],actionSide:-side};
 function landing(previousHeight){
  rig.poseStates.clear();
  rig.supports.set(16,[{point:[0,previousHeight,0],radius:.07}]);
  rig.queueShadows([defender,runner],'dead',1);
  const model=rig.modelFor(defender),h=rig.handTransforms.get(16);
  return ['left','right'].flatMap(k=>[...mul(model,h[k])].slice(12,15));
 }
 const fresh=landing(.07),seek=landing(.34);
 assert(fresh.every((x,i)=>Math.abs(x-seek[i])<.001),'Wrap changed when seeking to '+variant);
 const low=lowestPad(runner);
 assert(low>-.025&&low<.07,variant+' carrier pad height '+low);
 assert(lowestPad(defender)<.13,variant+' defender still upright at the whistle');
 const ball=rig.ballAnchor(runner,'dead');
 assert(Math.min(ball.a[1],ball.b[1])>.145,'Ball clips the field during '+variant);
}
console.log('PASS both pad landings and repeatable hand placement on direct replay seeks');
