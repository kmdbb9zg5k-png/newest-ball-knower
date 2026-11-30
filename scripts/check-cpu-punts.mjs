import assert from 'node:assert/strict';
import {cpuRead,cpuFourthDown} from '../public/play-moment-3d/cpu-offense.js';
import {fullSession,fullInitialDrive,fullPuntResult,fullContinue,fullCpuKickChoice} from '../public/play-moment-3d/five-minute.js';
const choose=overrides=>cpuFourthDown({ball:25,down:4,toGo:10,clock:180,deficit:0,...overrides});
assert.equal(choose({}),'punt');assert.equal(choose({ball:47,toGo:1}),'go');assert.equal(choose({ball:70,toGo:8}),'field-goal');assert.equal(choose({ball:53,toGo:10}),'punt');assert.equal(choose({ball:55,toGo:3}),'go');assert.equal(choose({ball:75,clock:30,deficit:7}),'go');assert.equal(choose({ball:75,clock:30,deficit:2}),'field-goal');assert.equal(choose({ball:25,clock:25,deficit:7}),'go');assert.equal(choose({ball:25,clock:25,deficit:-7}),'punt');assert.equal(choose({ball:45,toGo:1,clock:60,deficit:-3,opponentTimeouts:0}),'go');assert.equal(choose({ball:80,down:2,clock:5,deficit:0}),'field-goal');assert.equal(choose({ball:75,overtime:1,otPossessions:1,deficit:7}),'go');assert.equal(choose({ball:75,overtime:1,otPossessions:1,deficit:0}),'field-goal');
assert.equal(choose({ball:61,toGo:8,kicker:70}),'punt');assert.equal(choose({ball:61,toGo:8,kicker:99}),'field-goal');
const actors=Array.from({length:22},(_,i)=>({index:i,x:i<11?i*3:25,z:i<11?40:85,vx:0,vz:0,ratings:{awareness:85},fallen:false,engaged:false}));actors[5]={...actors[5],x:0,z:35};actors[6]={...actors[6],x:8,z:38};
let options={snapZ:40,elapsed:.8,toGo:10};assert.equal(cpuRead(actors,options).action,'read');actors[11]={...actors[11],x:0,z:38,vz:-7};let read=cpuRead(actors,options);assert.equal(read.action,'throw');assert(read.quick);assert.equal(read.target,6);assert.equal(cpuRead(actors,{...options,elapsed:.1}).action,'escape','No instantaneous throw before reaction');actors[11].fallen=true;assert.equal(cpuRead(actors,options).action,'read');
for(const side of ['home','away']){const s=fullSession('five-minute',true),d=fullInitialDrive();s.possession=side;assert(fullPuntResult(s,d,{kicking:side,ball:17,seconds:6,reason:'PUNT · FAIR CATCH'}));assert.equal(s.nextBall,17);assert.equal(d.clock,294);assert(!fullPuntResult(s,d,{kicking:side,ball:50}));fullContinue(s,d);assert.equal(side==='home'?s.cpu.ball:d.ball,17);}
const s=fullSession('five-minute',true),d=fullInitialDrive();s.possession='away';assert(fullPuntResult(s,d,{kicking:'away',touchdown:true,seconds:12,reason:'PUNT RETURN TOUCHDOWN'}));assert.equal(d.score,6);assert.equal(s.conversion,'home');assert.equal(s.pending,null);assert.equal(d.clock,288);
const ot=fullSession();ot.overtime=1;assert(!fullPuntResult(ot,fullInitialDrive(),{kicking:'home'}));
const cpu=fullSession();cpu.cpu={ball:53,down:4,toGo:10};assert.equal(fullCpuKickChoice(cpu,fullInitialDrive()),'punt');
for(const event of [{safety:true},{interception:true}]){const s=fullSession('five-minute',true),d=fullInitialDrive();fullPuntResult(s,d,{kicking:'home',ball:30,...event});assert.equal(s.pending,'home');assert.equal(s.nextBall,event.safety?35:70);assert.equal(d.score,event.safety?2:0);}
const actor=(index,x,z,vx=0,vz=0)=>({index,x,z,vx,vz,ratings:{awareness:85},fallen:false,engaged:false});
const pressureActors=Array.from({length:22},(_,index)=>actor(index,26,110));
for(const [index,x,z] of [[5,0,35],[6,8,38],[7,0,48],[8,24,55],[9,-24,51],[10,-5,50],
                         [11,-3,35],[13,8,42],[14,24,55],[15,-24,51],[16,-5,50]]){
 pressureActors[index]=actor(index,x,z);
}
const pocket={snapZ:40,elapsed:1.1,toGo:7};
const baseline=overrides=>cpuRead(pressureActors,{...pocket,...overrides});
const projected=overrides=>cpuRead(pressureActors,{...pocket,projectPressureReads:true,...overrides});

pressureActors[12]=actor(12,3.7,49,-5,-1);
assert.equal(baseline().target,7);
assert.deepEqual(projected(),{action:'throw',target:6,pressure:true,quick:true},'A defender closing the catch point forces the checkdown');
pressureActors[12]=actor(12,3,43,-8);
assert.equal(baseline().target,7);
assert.equal(projected().target,6,'A defender crossing the lane during flight forces the checkdown');
pressureActors[12]=actor(12,3.7,49,5,1);
assert.deepEqual(projected(),baseline(),'A moving defender clearing the window does not force the checkdown');
assert.deepEqual(projected({elapsed:.1}),baseline({elapsed:.1}),'Projection does not accelerate QB reaction');
pressureActors[11].fallen=true;
assert.deepEqual(projected({elapsed:1.6}),baseline({elapsed:1.6}),'A clean pocket uses the established read');
pressureActors[11].fallen=false;
pressureActors[12]=actor(12,3.7,49,-5,-1);
pressureActors[13]=actor(13,8,38);
assert.equal(projected().action,'escape','A closed primary and covered checkdown keep the existing escape');

console.log('PASS fourth-down choices, pressure reaction, projected passing lanes and catch points, punt possession, clock, duplicate guard and return TD.');
