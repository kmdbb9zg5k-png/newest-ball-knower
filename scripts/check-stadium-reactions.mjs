import assert from 'node:assert/strict';
import {makeStadium,spectatorLift,benchStep} from '../public/play-moment-3d/stadium.js';
import {fieldSamples} from '../public/play-moment-3d/field-audio.js';

// A renderer spy captures the same instance parameters sent to WebGL, including
// the cached matrices. Keep projection and artwork loading out of this test.
const noop=()=>{};
const gradient=()=>({addColorStop:noop});
const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{
 get(target,key){return target[key]??noop}
});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
globalThis.location={search:''};
globalThis.Image=class{set src(url){this.onload()}};
let uploads=0,people,crowd,cameras;
const r={eye:[0,1,65],target:[0,1,76],textures:new Map(),texture(){uploads++},glow:noop,
 add(shape,m,tint,texture,unlit,cell){
  if(texture==='crowd-atlas')crowd.push([m[13],cell]);
  if(texture==='sideline-atlas'){
   people.push([m[12],m[13],m[14]]);
   assert(Math.abs(m[12])>26.67||m[14]>120||m[14]<0);
  }
  if(shape==='cube'&&Math.abs(m[5]-.35)<1e-5&&Math.abs(m[13]-1.34)<1e-5){
   cameras.push([m[12],m[14],m[8],m[10]]);
   assert(m[14]<-.5||m[14]>120.5);
  }
 }};
const stadium=makeStadium(r),initialUploads=uploads;
function sample(...args){
 people=[];crowd=[];cameras=[];
 stadium.draw(...args);
 assert.equal(uploads,initialUploads);
 assert.equal(cameras.length,8);
 assert(people.length>60&&crowd.length>1000);
 return {people,crowd,cameras};
}
const idle=sample(),rush=sample(25,55,'run'),td=sample(12,114,'dead',.54);
assert.notDeepEqual(rush.people,idle.people);
assert.deepEqual(sample(25,55,'dead').people,rush.people);
assert.notDeepEqual(td.cameras,rush.cameras);
assert.notDeepEqual(td.people,idle.people);
assert(td.crowd.some(([y,cell],i)=>y>idle.crowd[i][0]+.1&&cell===idle.crowd[i][1]+12));
assert.deepEqual(sample(),idle,'Rewinding cannot leave a raised seat or displaced coach');
assert.deepEqual(sample(12,114,'dead',.54),td);
r.reducedCrowdMotion=true;
assert.deepEqual(sample(12,114,'dead',.54),idle);
assert.deepEqual(sample(25,55,'run'),idle);
assert.equal(benchStep(28,55,25,55,false,null,0),0);
assert.equal(spectatorLift(1),0);

for(const kind of ['snap','throw','hit']){
 const pcm=fieldSamples(kind,24000);
 const tail=pcm.subarray(Math.floor(pcm.length*.61));
 assert(tail.some(v=>Math.abs(v)>.001));
 assert(Math.abs(tail.at(-1))<.0001);
 assert.deepEqual(fieldSamples(kind,24000),pcm);
}
console.log('PASS end-line cameras, fan wave, bench reactions, replay, reduced motion and cached stadium sound');
