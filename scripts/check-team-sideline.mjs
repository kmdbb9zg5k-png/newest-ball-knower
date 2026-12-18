// Exercise the regulation markers and team materials without a GL context.
import assert from 'node:assert/strict';
import {miniMatchup} from '../public/play-moment-3d/mini-teams.js';
import {arrangeBench,downCrew,followPlay,teamSheet} from '../public/play-moment-3d/team-sideline.js';
import {installSceneMaterials} from '../public/play-moment-3d/scene-materials.js';

const matchup=miniMatchup('MIL','SLC'),draw=downCrew();
const calls=[];
const r={eye:[5,2,31],add(shape,m,color,texture,unlit){
 assert.equal(shape,'cube');assert.equal(texture,'');assert(unlit);
 assert(m.every(Number.isFinite));assert(m[12]>26.67);
 calls.push([...m]);
}};
const sample=(ball,toGo,down)=>{
 calls.length=0;
 draw(r,{ball,toGo,down});
 return calls.slice();
};
const opening=sample(25,10,1);
assert.equal(opening[0][14],35);
assert.equal(opening.at(-5)[14],45);
for(const [down,count] of [[1,2],[2,5],[3,5],[4,4]]){
 const pieces=sample(94,10,down);
 assert.equal(pieces.length,9+count);
 assert.equal(pieces.at(-5)[14],110);
}
assert.deepEqual(sample(25,10,1),opening,'A replay seek must restore the original spot');
assert.equal(sample(10,10,0).length,0);
r.eye[0]=29;
assert.equal(sample(10,10,2).length,0,'Foreground markers cannot obscure a replay');

const bench=[];
for(const side of [-1,1]){
 for(let i=0;i<14;i++)bench.push({x:side*28,z:34+i*.95,cell:i%7===0?13:side<0?0:8});
}
arrangeBench(bench);
for(const side of [-1,1]){
 const row=bench.filter(p=>Math.sign(p.x)===side);
 const cells=row.filter(p=>!p.coach).map(p=>p.teamCell);
 assert.deepEqual(cells.slice(0,6),side<0?[0,1,2,3,4,5]:[6,7,8,9,10,11]);
 for(const p of row){
  assert.equal(followPlay(p,25,30,false),0);
  assert(Math.abs(p.x)>27.6);
  assert(followPlay(p,side*25,p.z-5,true)<0);
  assert(followPlay(p,side*25,p.z+5,true)>0);
 }
}

const numbers=[],source={width:1024,height:1024},noop=()=>{};
const data=new Uint8ClampedArray(1024*768*4);
const shirt=4*(1024*87+128);
data.set([33,41,61,255],shirt);
const ctx={save:noop,restore:noop,scale:noop,translate:noop,drawImage:noop,
 getImageData:()=>({data}),putImageData:noop,fillText:n=>numbers.push(Number(n))};
globalThis.document={createElement:()=>({getContext:()=>ctx})};
assert.equal(teamSheet(source,null),source);
assert.notEqual(teamSheet(source,matchup),source);
assert.deepEqual([...data.slice(shirt,shirt+4)],[22,78,99,255]);
assert.deepEqual(numbers,[...matchup.home.lineup.slice(11,17),...matchup.away.lineup.slice(0,6)].map(p=>p.number));
globalThis.location={search:''};
globalThis.Image=class{set src(url){Object.assign(this,source);this.onload()}};
ctx.getImageData=()=>{throw Error('Canvas readback unavailable')};
const names=[];
const art=installSceneMaterials({texture:name=>names.push(name)},matchup);
await art.ready;
assert(art.sideline&&!art.kits);
assert.deepEqual(names,['turf-detail','crowd-atlas','sideline-atlas']);
console.log('PASS team sideline kits, fallback, following the runner and down box through replay');
