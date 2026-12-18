import assert from 'node:assert/strict';
import {createScoreReplay,sidelineShot} from '../public/play-moment-3d/score-replay.js';
import {interpolatePresentation} from '../public/play-moment-3d/game.js';
import {scoringRun,advanceScorer} from '../public/play-moment-3d/scoring-run.js';
import {contactFallProgress} from '../public/play-moment-3d/contact-motion.js';
import {Renderer} from '../public/play-moment-3d/renderer.js';

for(const side of [-1,1])for(const wheel of [false,true]){
 const replay=createScoreReplay();
 const qb={index:0,x:0,z:98,heading:0};
 const back={index:1,x:12*side,z:110,vx:0,vz:7,distance:20,heading:0,motion:{speed:7}};
 const defender={index:2,x:back.x-side*1.1,z:110.6,heading:0};
 const team=[qb,back,defender];
 const pass={from:[0,2,98],to:[back.x,2,110],target:1,duration:1,arc:3,wheel:true};
 replay.start();assert(!replay.playing);
 for(let i=-120;i<0;i++){
  back.z=110+7*i/60;
  pass.t=1+i/60;
  const air=wheel&&i>=-60;
  replay.capture(i/60,air?'flight':'run',team,air?qb:back,air?pass:null,null);
 }
 back.z=110;back.hasBall=true;
 if(wheel)back.highPoint={turn:1,reach:1,side:-side};
 const finish=scoringRun(back,wheel);
 replay.capture(0,'dead',team,back,null,finish);
 assert(replay.ready);
 // Test the earliest possible replay request with live follow-through
 // still being recorded. The playback cursor must never overtake it.
 replay.start();
 let prev=-2,caught=false,landed=false,done=false;
 const screen=Object.assign(Object.create(Renderer.prototype),{width:667,height:375});
 for(let i=1;i<=480;i++){
  if(i<=207){advanceScorer(back,finish,1/60);replay.capture(i/60,'dead',team,back,null,finish)}
  if(replay.advance(1/60)){done=true;break}
  const clip=replay.frame(interpolatePresentation);
  assert(clip.time>prev&&clip.time>=-1.5&&clip.time<i/60);
  prev=clip.time;
  if(clip.relative>=0){
   assert(clip.carrier.hasBall&&!clip.flight);caught=true;
  }else if(wheel&&clip.time>-.96)assert(Math.abs(clip.flight.t-(1+clip.relative))<.001);
  const fall=contactFallProgress(clip.focus);
  if(fall>.98)landed=true;
  const {eye,target,fov}=sidelineShot(clip,fall);
  screen.fov=fov;screen.camera(eye,target);
  const p=clip.focus;
  assert(screen.project([p.x,1.35-.85*fall,p.z]).visible);
  assert(eye[2]<120&&Math.abs(eye[0])<28);
  if(Math.abs(clip.relative)<.05){
   const hands=screen.project([p.x,2.23,p.z]);
   assert(hands.visible&&hands.y>60,'Score strip must leave room for the catch');
  }
  if(Math.abs(clip.relative)<.05)assert.equal(clip.side,side,'Keep the closing defender out of frame center');
  // The renderer can alter the presentation copy, never a saved or live pose.
  clip.focus.motion.speed=-1;
  assert.equal(back.motion.speed,7);
 }
 assert(done&&caught&&landed);
 replay.reset();assert(!replay.ready&&!replay.playing);
}
console.log('PASS sideline replay, clear catch angle, possession, timing, mirrored runs and isolation');
