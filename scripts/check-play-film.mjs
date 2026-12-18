import assert from 'node:assert/strict';
import {createPlayFilm,installFilmControls} from '../public/play-moment-3d/play-film.js';
import {interpolatePresentation,runConceptDirection,locomotionStep} from '../public/play-moment-3d/game.js';
import {contactFallProgress,handoffDuration} from '../public/play-moment-3d/contact-motion.js';
import {crossBackTrack,crossBackStride,driveStep,stickPace,exchangePocket} from '../public/play-moment-3d/field-motion.js';
import {RUNS,formationForPlay} from '../public/play-moment-3d/playbook.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
for(const radius of [0,.02,.1])assert.equal(stickPace(radius),0);
assert.ok(stickPace(.22)<stickPace(.5)&&stickPace(.5)<stickPace(.78));
assert.equal(stickPace(1),1);
for(const action of ['truck','stiff-arm','hurdle']){
 const move={action,vx:1,vz:7,fx:0,fz:1};
 const distances=[];
 for(const hz of [30,60,120]){
  const seconds=action==='hurdle'?.62:.48;
  let vx=1,vz=7,z=0;
  for(let frame=1;frame<=hz*seconds;frame++){
   const next=locomotionStep(vx,vz,0,1,8,1/hz);
   ({vx,vz}=driveStep(move,frame/(hz*seconds),next.vx,next.vz,8));
   assert.ok(Math.hypot(vx,vz)<=8.00001&&vz>0);
   z+=vz/hz;
  }
  distances.push(z);
  assert.ok(vz>7.9);
 }
 assert.ok(Math.max(...distances)-Math.min(...distances)<.25);
}
for(const side of [-1,1]){
 const back=[side*3,-5];
 for(const gap of [0,.04,.54,.68,.71,.76,.79,1.3]){
  const spot=[back[0]-side*gap,back[1]];
  const [x,z]=exchangePocket(...spot,back,side);
  assert.equal(z,back[1]);
  const distance=(back[0]-x)*side;
  if(gap>=.79)close(distance,gap);
  else assert.ok(distance>=.76-1e-6&&distance<=.79+1e-6);
 }
}
let runs=0,peak=0;
for(const [i,play] of RUNS.entries()){
 if(play.pitch||play.option||play.direct)continue;
 for(const dir of [-1,1]){
  const start=formationForPlay(play).positions[1],target=[play.mesh[0]*dir,play.mesh[1]];
  const duration=handoffDuration(play),guide=runConceptDirection(i,0,...target,0,dir);
  const track=crossBackTrack(start,target,.37,duration,guide);
  if(!track)continue;
  runs++;
  for(const hz of [30,60,120]){
   let prev=start;
   for(let j=1;j<=Math.ceil((.37+duration)*hz);j++){
    const time=j/hz,p=crossBackStride(track,time);
    const speed=Math.hypot(p[0]-prev[0],p[1]-prev[1])*hz;
    peak=Math.max(peak,speed);
    assert.ok(speed<9.2,play.name+' reaches '+speed);
    const t=Math.min(1,Math.max(0,(time-.37)/duration)),ease=t*t*(3-2*t);
    const gap=Math.hypot(p[0]-(target[0]-.76)*ease,p[1]+5-(target[1]+4.88)*ease);
    if(t<.66)assert.ok(gap>.85,play.name+' crowds QB at '+time);
    prev=p;
   }
   const point=crossBackStride(track,track.pickup);
   point.forEach((v,j)=>close(v,target[j]));
  }
 }
}
assert.equal(runs,2);
console.log('PASS power steps, stick response, '+runs+' far-side handoffs up to '+peak.toFixed(2)+' yd/s');

const film=createPlayFilm();
const team=Array.from({length:22},(_,i)=>({index:i,x:i-9,z:28,heading:0,distance:0,vx:0,vz:0,actionT:0,motion:{run:.45}}));
const exchange={kind:'snap',ball:[0,.42,30]};
const carrier=team[6],qb=team[5];
function record(seconds){
 film.begin({name:'HB TOSS',line:35,chains:45});
 for(let i=0;i<=seconds*60;i++){
  const t=i/60,before=t<1,dead=t>=seconds-.8;
  const phase=dead?'dead':t<.4?'snap':before?'handoff':'run';
  carrier.z=28+Math.max(0,t-1)*4;carrier.distance=carrier.z-28;carrier.actionT=Math.min(1,t);
  carrier.hasBall=!before;qb.hasBall=t>=.4&&before;
  exchange.ball[1]=.42+Math.min(1,t);
  film.capture(t,phase,team,before?qb:carrier,before?exchange:null,null,null,[]);
 }
 film.seal(7,'TACKLED');
}
record(5);
assert.ok(film.ready&&film.count<=241);
exchange.ball[1]=99;carrier.motion.run=0;
const first=film.frame(interpolatePresentation);
assert.equal(first.exchange.ball[1],.42);assert.equal(first.actors[6].motion.run,.45);
assert.equal(first.carrier.index,5);
film.seek(2.27);
const before=film.frame(interpolatePresentation);
const z=before.carrier.z;
assert.equal(before.carrier.index,6);assert.ok(before.carrier.hasBall);
assert.ok(Math.abs(z-33.08)<.01);
for(const angle of ['sideline','reverse','overhead']){
 const shot=film.camera(before,angle,contactFallProgress);
 assert.ok([...shot.eye,...shot.target,shot.fov].every(Number.isFinite));
 if(angle==='overhead')assert.ok(shot.eye[1]>12);
}
const live=JSON.stringify(team);
for(let i=0;i<500;i++)film.advance(1/60,0);
assert.equal(film.elapsed,film.duration);
film.seek(2.27);
close(film.frame(interpolatePresentation).carrier.z,z);
assert.equal(JSON.stringify(team),live);
record(21);
assert.equal(film.count,241);assert.ok(film.duration<=12.01);
film.seek(-2);assert.equal(film.elapsed,0);
let restores=0;
const nodes=new Map();
const get=id=>{
 if(!nodes.has(id))nodes.set(id,{hidden:true,style:{setProperty(){}},focus(){}});
 return nodes.get(id);
};
const control=installFilmControls(film,()=>true,()=>restores++,{getElementById:get,body:{classList:{add(){},remove(){}}}});
control.refresh();
assert.equal(get('lastPlay').hidden,false);
assert.equal(get('scoreFilm').textContent,'LAST 12 S');
get('lastPlay').onclick();assert.ok(control.active);
control.step(.32);assert.ok(film.elapsed>0);
get('filmPause').onclick();const paused=film.elapsed;control.step(1);assert.equal(film.elapsed,paused);
get('filmSeek').value='2400';get('filmSeek').oninput();close(film.elapsed,2.4);
get('filmRate').onclick();get('filmAngle').onclick();assert.equal(control.angle,'reverse');
get('filmPause').onclick();control.step(.2);close(film.elapsed,2.5);
control.close();assert.equal(restores,1);assert.ok(!control.active);
film.reset();assert.ok(!film.ready);control.refresh();assert.equal(get('lastPlay').hidden,true);
console.log('PASS bounded last-play capture, clock, angles, ownership, rewind, pause, speed, seek and exit');

function pass(complete){
 film.begin({name:'DEEP CROSS',line:35,chains:45});
 for(let i=0;i<=300;i++){
  const t=i/60;
  const flight=t>=1.2&&t<1.85?{from:[0,1.8,28],to:[12,1.6,43],duration:.65,t:(t-1.2)/.65,target:6,arc:2}:null;
  const caught=complete&&t>=1.85;
  Object.assign(carrier,{x:12,z:43+8*(t-1.85),hasBall:caught});
  qb.hasBall=t<1.2;
  film.capture(t+50,caught?'run':flight?'flight':t<1.2?'pass':'dead',team,caught?carrier:qb,null,flight,null,[]);
 }
 film.seal(complete?75:0,complete?'TOUCHDOWN':'INCOMPLETE');
}
function broadcast(t){
 film.seek(t);
 const view=film.camera(film.frame(interpolatePresentation),'broadcast',contactFallProgress);
 assert.ok([...view.eye,...view.target,view.fov].every(Number.isFinite),'invalid replay at '+t);
 return view;
}
pass(false);
for(const t of [1.3,1.71,1.85,2.4])broadcast(t);
pass(true);
const cut=broadcast(1.32);
for(const t of [0,.7,1.21,1.7,1.85,2.0,3.1,4.9])broadcast(t);
assert.deepEqual(broadcast(1.32),cut);
film.seek(1.85);film.advance(.1,0);close(film.elapsed,1.888);
film.seek(1.85);film.advance(.1,1);close(film.elapsed,1.95);
const director=installFilmControls(film,()=>true,()=>restores++,{getElementById:get,body:{classList:{add(){},remove(){}}}},true);
director.refresh();assert.equal(get('scoreFilm').textContent,'FULL PLAY');
get('scoreFilm').onclick();assert.ok(director.active);assert.equal(director.angle,'broadcast');
get('filmAngle').onclick();assert.equal(director.angle,'sideline');
get('filmClose').onclick();assert.equal(restores,2);assert.ok(!director.active);
console.log('PASS broadcast cuts, missed and caught passes, auto slow motion, score replay and clipped return labels');
