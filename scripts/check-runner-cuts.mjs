import assert from 'node:assert/strict';
import {runnerCut,supportStep} from '../public/play-moment-3d/field-motion.js';
import {advanceMotion} from '../public/play-moment-3d/motion.js';

const near=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} differs from ${b}`);
for(const side of [-1,1]){
 const p={index:6,team:0,role:'RB',heading:0,x:0,z:30,vx:0,vz:7};
 advanceMotion(p,0,'run');
 for(let i=0;i<60;i++){p.z+=7/60;advanceMotion(p,1/60,'run')}
 near(runnerCut(p).load,0);
 // The route changed, but the hips have not yet turned.
 p.vx=side*6;p.vz=3;
 const first=runnerCut(p);
 assert(first.look*side>.24&&first.bank*side<0);
 const last=p.motion.stridePhase;
 p.heading=side*.15;p.z+=.05;p.x+=p.vx/60;
 advanceMotion(p,1/60,'run');
 assert(p.motion.stridePhase>last);
 // Once the head and shoulders are through the cut, ease back into the lane.
 p.heading=side*Math.PI/2;p.vz=0;
 for(let i=0;i<60;i++){p.x+=p.vx/60;advanceMotion(p,1/60,'run')}
 assert(runnerCut(p).load<.001);
 p.action='juke';p.actionSide=side;p.actionT=.25;
 const juke=runnerCut(p);
 assert(juke.look*side<0&&juke.bank*side>0&&juke.load>.99);
 p.actionT=1;assert(runnerCut(p).load<.001);

 p.action=null;p.heading=0;p.motion.turn=side*3;
 p.motion.stridePhase=side>0?.84:.375;
 const plant=supportStep(p,1);
 assert(plant.compression>.99&&plant.weight===1);
 assert((plant.x-p.x)*side<-.20,'Plant on the outside of the turn');
 p.x+=.04*side;p.z+=.06;p.motion.stridePhase+=.12;
 const drive=supportStep(p,1.05,plant);
 near(drive.x,plant.x);near(drive.z,plant.z);
 assert(drive.compression<.5,'Extend into toe-off');
 p.vx=p.vz=0;near(runnerCut(p).load,0);
}
console.log('PASS mirrored cuts, helmet lead, juke release, outside cleat load and push-off');
