import assert from 'node:assert/strict';
import {fieldLevelFrame,installFieldView} from '../public/play-moment-3d/field-camera.js';
import {scoringRun,advanceScorer,FINISH_SECONDS} from '../public/play-moment-3d/scoring-run.js';
import {contactFallProgress} from '../public/play-moment-3d/contact-motion.js';
import {PASSES,matchingPlays} from '../public/play-moment-3d/playbook.js';
import {routePoint} from '../public/play-moment-3d/football-flow.js';
import {Renderer} from '../public/play-moment-3d/renderer.js';

// Only ordinary solo sessions offer this switch. Explicit preference wins on reload.
const choices=new Map();
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
 getItem:key=>choices.get(key),setItem:(key,value)=>choices.set(key,value),
}});
globalThis.document={body:{classList:{toggle(){}}}};
const button={hidden:true,setAttribute(){}};
assert.equal(installFieldView(button,false,false).active,false);
assert.equal(button.hidden,true);
assert.equal(installFieldView(button,true,false).active,true);
const view=installFieldView(button,true,true);
assert.equal(view.active,false);
button.onclick();
assert.equal(view.active,true);
assert.equal(installFieldView(button,true,true).active,true);
button.onclick();
assert.equal(installFieldView(button,true,false).active,false);

const actors=Array.from({length:11},(_,i)=>({index:i,x:i*2,z:104,vx:0,vz:0}));
const qb=actors[5],back=actors[6];
Object.assign(qb,{x:0,z:99});
Object.assign(back,{x:-3,z:98});
const standard=fieldLevelFrame({phase:'pre',actors});
assert(standard.eye[1]<2.5&&standard.eye[2]<qb.z);
qb.x=20;back.x=0;
const wild=fieldLevelFrame({phase:'pre',actors,snapReceiver:6});
assert(Math.abs(wild.target[0]-back.x)<1);
assert(wild.eye[2]<back.z);
qb.x=0;
for(const side of [-1,1]){
 back.actionT=.98;back.x=side*5.4;
 const ball=[back.x,1.4,99];
 const pitch=fieldLevelFrame({phase:'handoff',actors,carrier:back,exchange:{ball}});
 assert(Math.abs(pitch.target[0]-ball[0])<.4);
}
for(const [width,height] of [[667,375],[844,390],[932,430],[1366,768]]){
 const r=Object.assign(Object.create(Renderer.prototype),{width,height});
 for(const x of [-23,0,23]){
  Object.assign(back,{x,z:85,vz:8});
  const shot=fieldLevelFrame({phase:'run',actors,carrier:back});
  r.fov=shot.fov;r.camera(shot.eye,shot.target);
  const head=r.project([x,2.1,85]),feet=r.project([x,0,85]);
  assert(head.visible&&feet.visible&&head.y>59&&feet.y<height-45);
 }
}
for(const hz of [30,60,120]){
 const runner={index:6,x:0,z:110,vx:0,vz:8,heading:0,distance:30,hasBall:true};
 const finish=scoringRun(runner);
 assert(finish.dive);
 let peak=0,lastZ=runner.z;
 for(let i=0;i<Math.ceil(FINISH_SECONDS*hz);i++){
  advanceScorer(runner,finish,1/hz);
  const fall=contactFallProgress(runner);
  const v=fieldLevelFrame({phase:'dead',actors,carrier:runner,finish,fall});
  assert([...v.eye,...v.target].every(Number.isFinite));
  assert(runner.z>=lastZ&&runner.z<=118&&runner.hasBall);
  if(i/hz>1.15)assert.equal(runner.vz,0);
  lastZ=runner.z;peak=Math.max(peak,fall);
 }
 assert.equal(peak,1);
 assert.equal(runner.fallen,false);
 assert.equal(runner.action,'celebrate');
 assert(Math.abs(runner.z-114.48)<1e-6);
}
for(const runner of [{x:0,vx:0,vz:1},{x:25,vx:4,vz:8},{x:-25,vx:-4,vz:8}]){
 Object.assign(runner,{z:110,index:6,heading:0});
 const finish=scoringRun(runner);
 assert(!finish.dive);
 advanceScorer(runner,finish,.5);
 assert.equal(runner.z,110);
 assert.equal(runner.action,'celebrate');
}
// The back first runs out to the flat, then turns upfield. Track both sides
// through the end zone without pinning the camera to the goal line.
const wheel=matchingPlays('shotgun','pass').find(e=>e.play.id==='hb-wheel');
assert.equal(wheel.play,PASSES[15]);
const path=wheel.play.routes[4];
assert(routePoint(path,5)[0]<-4.5);
assert(routePoint(path,18)[1]>12);
for(const sign of [-1,1]){
 const flight={target:6,from:[0,1.75,99],to:[sign*12,2.07,111.2],duration:.83,arc:4.65,wheel:true};
 for(let i=0;i<=60;i++){
  flight.t=i/60;
  Object.assign(back,{x:sign*12,z:105.2+i/10,vx:0,vz:7.3});
  const shot=fieldLevelFrame({phase:'flight',actors,carrier:qb,flight});
  assert([...shot.eye,...shot.target,shot.fov].every(Number.isFinite));
  if(i===60){assert(shot.target[2]>110);assert(sign*(shot.eye[0]-back.x)>3);}
 }
 back.highPoint={side:-sign,turn:1,reach:1};back.hasBall=true;back.distance=16;
 const finish=scoringRun(back,true);
 assert.equal(finish.side,sign);assert(finish.dive);
 advanceScorer(back,finish,1/60);
 assert(back.highPoint.reach>.9);
 for(let t=1;t<155;t++)advanceScorer(back,finish,1/60);
 assert.equal(back.highPoint,null);
 assert(back.hasBall&&!back.fallen&&back.z<118);
}
console.log('PASS HB wheel route, mirrored lob, high catch, tuck and landing');
console.log('PASS field camera preferences, snap and pitch tracking, four viewport sizes, goal-line momentum and recovery');

for(const side of [-1,1]){
 const back={x:side*12,z:111,vx:0,vz:7,index:6,heading:0,distance:16,hasBall:true};
 const finish=scoringRun(back,true);
 assert(finish.stride&&!finish.dive);
 for(let i=0;i<150;i++){
  advanceScorer(back,finish,1/60);
  assert(!back.fallen&&back.z>=111&&back.z<=118);
 }
 assert(back.z>114&&!back.moving&&back.action==='celebrate');
 assert(!scoringRun({...back,x:25*side,vx:5*side,vz:7},true).stride);
}
console.log('PASS routine wheel touchdowns stay upright and respect the sideline');
