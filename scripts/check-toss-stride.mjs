import assert from 'node:assert/strict';
import {tossTrack,tossStride,tossBall} from '../public/play-moment-3d/field-motion.js';
import {handoffDuration} from '../public/play-moment-3d/contact-motion.js';
import {snapExchange} from '../public/play-moment-3d/snap-motion.js';
import {fieldLevelFrame} from '../public/play-moment-3d/field-camera.js';
import {referenceCameraTravel} from '../public/play-moment-3d/reference-camera.js';
import {Renderer} from '../public/play-moment-3d/renderer.js';
import {RUNS,formationForPlay} from '../public/play-moment-3d/playbook.js';

const pitches=RUNS.filter(p=>p.pitch);
assert.deepEqual(pitches.map(p=>p.id).sort(),['i-toss','toss']);
const line=35;
let peak=0;
for(const play of pitches){
 const [[qx,qz],[rx,rz]]=formationForPlay(play).positions;
 const snap=snapExchange({x:0,z:line},{x:qx,z:line+qz},0).duration;
 const duration=handoffDuration(play);
 for(const side of [-1,1]){
  const track=tossTrack([rx,line+rz],line,side,snap,duration);
  const at=time=>tossStride(track,time);
  assert.deepEqual(at(0),track.start);
  assert.ok((at(snap)[0]-rx)*side>.1,'Back starts moving during the snap');
  assert.ok(at(snap+.88*duration).every((v,i)=>Math.abs(v-track.target[i])<1e-9));
  assert.ok(track.target[0]*side>0);
  for(const hz of [30,60,120]){
   const r=Object.assign(Object.create(Renderer.prototype),{width:667,height:375});
   const actors=[];
   const qb=actors[5]={x:qx,z:line+qz};
   const rb=actors[6]={x:rx,z:line+rz};
   let camera=fieldLevelFrame({phase:'pre',actors,pitchSide:side});
   let prev=at(0);
   for(let i=1;i<=Math.ceil((snap+duration)*hz);i++){
    const time=i/hz,next=at(time);
    const speed=Math.hypot(next[0]-prev[0],next[1]-prev[1])*hz;
    assert.ok(speed<8.6,play.name+' unnatural speed '+speed+' at '+time);
    assert.ok((next[0]-prev[0])*side>0,'No reversal at pickup');
    const t=Math.max(0,Math.min(1,(time-snap)/duration)),s=t*t*(3-2*t);
    Object.assign(qb,{x:-.38*side*s,z:line+qz+(-4.22-qz)*s});
    Object.assign(rb,{x:next[0],z:next[1],actionT:t});
    const gap=Math.hypot(rb.x-qb.x,rb.z-qb.z);
    assert.ok(gap>1.15,'Back clears QB');
    const view=fieldLevelFrame({phase:time<snap?'snap':'handoff',actors,pitchSide:side,exchange:{toss:track}});
    camera=referenceCameraTravel(camera.eye,camera.target,view.eye,view.target,1/hz);
    r.fov=view.fov;
    r.camera(camera.eye,camera.target);
    const visible=point=>{
     const p=r.project(point);
     return p.visible&&p.x>10&&p.x<r.width-10&&p.y>10&&p.y<r.height-10;
    };
    assert.ok(visible([rb.x,1.4,rb.z]),play.name+' runner out of frame at '+time);
    if(t<=.46)assert.ok(visible([qb.x,1.4,qb.z]),'QB visible at release');
    else if(t<=.88)assert.ok(visible(tossBall([0,1.38,line-4.9],track,t)),'Pitch stays in frame');
    peak=Math.max(peak,speed);
    prev=next;
   }
  }
  for(const dt of [-.00001,.00001]){
   const step=at(track.pickup+dt);
   for(let i=0;i<2;i++)assert.ok(Math.abs((step[i]-track.target[i])/dt-track.velocity[i])<.001,'Continuous pickup velocity');
  }
  const release=[0,1.38,line-4.9];
  const ball=t=>tossBall(release,track,t);
  assert.deepEqual(ball(.46),release);
  assert.ok(ball(.67)[1]>release[1]);
  let z=release[2];
  for(let i=1;i<=42;i++){
   const p=ball(.46+i/100);
   assert.ok(p[2]<z,'No forward pitch');
   z=p[2];
  }
  const [x,y,endZ]=ball(.88);
  assert.ok(Math.hypot(x-track.target[0],endZ-track.target[1])<.31&&y===1.38,'Catch within reach');
  assert.ok((track.target[0]-x)*side>0,'Inside shoulder');
 }
}
console.log('PASS shotgun and I-formation tosses both directions at 30/60/120 Hz, peak '+peak.toFixed(2)+' yd/s');
