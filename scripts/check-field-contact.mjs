import assert from 'node:assert/strict';
import {canWrap,padDrive,retainedProgress,tackleApproach} from '../public/play-moment-3d/field-contact.js';
import {forceAim,slipBlock} from '../public/play-moment-3d/pursuit-lanes.js';
import {contactOutcome,playerRatings,pursuitSteering} from '../public/play-moment-3d/game.js';

const back={index:6,team:0,x:0,z:30,vx:0,vz:8,ratings:playerRatings('RB',6,0)};
const lb={index:16,team:1,x:0,z:28.85,vx:0,vz:8,ratings:playerRatings('LB',16,1)};
assert(canWrap(lb,back,1.22),'Matched speed rear reach');
assert(!canWrap({...lb,vz:3},back,1.22),'No grab after being beaten');
assert(!canWrap({...lb,z:30,x:1.15},back,1.22),'No parallel arm-length grab');
assert(canWrap({...lb,z:30,x:1},back,1.22),'Direct pad contact');
assert(!canWrap(lb,back,0),'Play grace must still apply');
assert(!canWrap({...lb,z:27.9,vz:10},back,1.22),'Closing speed cannot create extra reach');

const square=tackleApproach({...lb,z:31,vz:-7},back);
const brush=tackleApproach({...lb,x:1,z:30,vz:0},back);
const rear=tackleApproach(lb,back);
assert(square.drive>brush.drive&&brush.glance>square.glance);
assert.equal(retainedProgress(back,lb,rear),8);
assert(retainedProgress(back,lb,square)<retainedProgress(back,lb,brush));
assert(retainedProgress(back,lb,square,1)<retainedProgress(back,lb,square));
function escapes(approach,tackle){
 let missed=0;
 for(let i=0;i<1000;i++){
  const {type}=contactOutcome(back.ratings,{...lb.ratings,tackle},{angle:.5,momentum:.8,approach,roll:i/1000});
  if(type==='miss'||type==='broken')missed++;
 }
 return missed;
}
assert(escapes(square,82)<escapes(brush,82));
assert(escapes(square,70)>escapes(square,92),'Tackle rating advantage must survive impact calculation');

function drive(hz,result,side,block=85,shed=85){
 const b={x:0,z:30,vx:0,vz:4,ratings:{strength:84,block}};
 const d={x:0,z:31.35,vx:0,vz:-4,ratings:{strength:84,blockShed:shed}};
 for(let frame=0;frame<hz;frame++){
  const next=padDrive(b,d,result,side,frame/hz,1/hz);
  for(const [p,v] of [[b,next.blocker],[d,next.defender]]){
   assert(Math.hypot(v.x,v.z)*hz<3,'No pad teleport');
   p.x+=v.x;p.z+=v.z;p.vx=v.x*hz;p.vz=v.z*hz;
  }
 }
 assert(Math.abs(Math.hypot(d.x-b.x,d.z-b.z)-1.02)<.04,'Sustained contact');
 return d;
}
const seal=drive(60,'steer',1);
assert(seal.x>.2&&seal.z>31.35);
assert(drive(60,'shed',1).z<31.35);
assert(drive(60,'stalemate',1,97,68).z>drive(60,'stalemate',1,68,97).z);
for(const hz of [30,60,120])for(const side of [-1,1]){
 const d=drive(hz,'steer',side);
 assert(Math.abs(d.x-side*seal.x)<.02&&Math.abs(d.z-seal.z)<.02);
 const runner={...back,x:side*24,vx:side*6};
 const defender={...lb,x:side*15,z:37};
 const aim=forceAim(defender,runner,{x:side*26,z:48},'support');
 assert(Math.abs(aim.x)<24.5&&aim.z<=33,'Support should stop at the reachable boundary');
 const blocker={team:0,x:side*.4,z:24},pursuer={...lb,z:22};
 const roster=[back,pursuer,blocker];
 assert(slipBlock(pursuer,back,roster,0,1)*side<0);
 const steering=pursuitSteering(pursuer,back,roster,8,false,1,true);
 assert(steering.x*side<0&&Math.abs(Math.hypot(steering.x,steering.z)-1)<1e-8);
 blocker.fallen=true;
 assert.equal(slipBlock(pursuer,back,roster,0,1),0);
}
console.log('PASS contact reach, tackling angles, forward progress, mirrored pad drives at 30/60/120 Hz, blocker avoidance and sideline pursuit');
