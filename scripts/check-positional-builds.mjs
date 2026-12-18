// Keep the body morph local to padding and muscle. Preserve every contact point.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseGLB} from '../public/play-moment-3d/meshy-athlete.js';
import {formationBuild,footballBuildOffsets} from '../public/play-moment-3d/reference-appearance.js';

const f=readFileSync('public/play-moment-3d/assets/reference-helmeted-athlete-v1.glb');
const {json,accessor}=parseGLB(f.buffer.slice(f.byteOffset,f.byteOffset+f.length));
const positions=accessor(json.meshes[0].primitives[0].attributes.POSITION);
const n=json.extras.referenceEquipment.bodyVertices,source=positions.slice();
const delta=footballBuildOffsets(positions,n);
assert.deepEqual(positions,source);
assert.equal(delta.length,positions.length);
let peak=0,core=0,legs=0;
for(let i=0;i<positions.length;i+=3){
 const y=positions[i+1],width=Math.abs(positions[i]);
 const size=Math.hypot(delta[i],delta[i+1],delta[i+2]);
 assert(Number.isFinite(size));
 if(i>=n*3||y>=1.45||y<=.48||(width>.255&&y<1.15))assert.equal(size,0);
 peak=Math.max(peak,size);
 if(size>.01&&y>1)core++;
 if(size>.006&&y<.75)legs++;
}
assert(peak<.065&&core>100&&legs>100);
const builds=['OL','DL','LB','TE','RB','QB','DB','WR'].map(role=>formationBuild({role}));
assert.deepEqual(builds,[...builds].sort((a,b)=>b-a));
assert.equal(formationBuild({role:'OL',gameAthlete:{}}),0);
assert.equal(formationBuild({role:'P'}),0);
console.log('PASS positional builds, original positions, protected hands/feet/helmet and custom profiles',{peak,core,legs});
