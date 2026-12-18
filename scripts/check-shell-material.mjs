// Verify the painted shell treatment on the actual reference mesh.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseGLB} from '../public/play-moment-3d/meshy-athlete.js';
import {refineAthleteSurface,polishPaintedShell} from '../public/play-moment-3d/athlete-surface.js';

const file=readFileSync('public/play-moment-3d/assets/reference-helmeted-athlete-v1.glb');
const {json,accessor}=parseGLB(file.buffer.slice(file.byteOffset,file.byteOffset+file.length));
const mesh=json.meshes[0].primitives[0],start=json.extras.referenceEquipment.bodyVertices;
function vectors(name){
 const data=accessor(mesh.attributes[name]);
 const scale=data instanceof Int16Array?32767:data instanceof Int8Array?127:1;
 return Float32Array.from(data,x=>Math.max(-1,x/scale));
}
const surface=refineAthleteSurface(vectors('POSITION'),vectors('NORMAL'),vectors('TANGENT'),accessor(mesh.indices),{regularizeHelmet:false});
const {positions,normals,tangents}=surface;
const before=normals.slice(),original=positions.slice(),handed=tangents.slice();
polishPaintedShell(surface,start);
assert.deepEqual(positions,original);
assert.deepEqual(normals.subarray(0,start*3),before.subarray(0,start*3));
assert.deepEqual(tangents.subarray(0,start*4),handed.subarray(0,start*4));
let changed=0;
for(let i=start;i<positions.length/3;i++){
 const a=i*3,k=i*4;
 if(normals[a]===before[a]&&normals[a+1]===before[a+1]&&normals[a+2]===before[a+2])continue;
 changed++;
 const [x,y,z]=normals.subarray(a,a+3);
 assert(positions[a+1]>1.53&&!(positions[a+1]<=1.64&&positions[a+2]>=.086),'Preserve face opening');
 assert(Math.abs(Math.hypot(x,y,z)-1)<.0001);
 assert(Math.abs(x*tangents[k]+y*tangents[k+1]+z*tangents[k+2])<.0001);
 assert.equal(handed[k+3],tangents[k+3]);
}
assert(changed>1000);
console.log('PASS shell shading, protected face opening, preserved body and tangent frame',changed);
