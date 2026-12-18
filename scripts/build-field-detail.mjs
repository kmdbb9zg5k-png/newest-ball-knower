// Rebuild the optional distance index buffer with --write. No vertex, skin,
// uniform, texture, or animation is copied into this file.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {MeshoptSimplifier} from 'meshoptimizer';
import {parseGLB} from '../public/play-moment-3d/meshy-athlete.js';

const folder=new URL('../public/play-moment-3d/assets/',import.meta.url);
const source=readFileSync(new URL('reference-helmeted-athlete-v1.glb',folder));
const {json,accessor}=parseGLB(source.buffer.slice(source.byteOffset,source.byteOffset+source.byteLength));
const primitive=json.meshes[0].primitives[0],read=name=>accessor(primitive.attributes[name]);
const pos=read('POSITION'),uv=read('TEXCOORD_0'),norm=read('NORMAL'),indices=accessor(primitive.indices);
const count=pos.length/3,meta=json.extras.referenceEquipment;
assert.ok(count<65535);
await MeshoptSimplifier.ready;
const features=new Float32Array(count*5);
for(let i=0;i<count;i++){
 for(let k=0;k<3;k++)features[5*i+k]=norm[3*i+k]/32767;
 for(let k=0;k<2;k++)features[5*i+k+3]=uv[2*i+k]/65535;
}
// Treat the shell and cage separately so their narrow edges cannot be
// welded into the skin. Retain the original per-joint weights and UV seams.
const first=indices.length-meta.helmetTriangles*3;
function reduce(input,target,helmet){
 const [ids,error]=MeshoptSimplifier.simplifyWithAttributes(
  input,pos,3,features,5,[.012,.012,.012,.025,.025],null,target*3,.012,
  ['Permissive','RegularizeLight','Sparse']);
 assert.ok(ids.every(i=>i<count && (i>=meta.bodyVertices)===helmet));
 assert.ok(ids.length>=target*2.95&&ids.length<=target*3.6, 'indices '+ids.length);
 console.log(helmet?'Helmet':'Body',input.length/3,'to',ids.length/3,'triangles, max error',error.toFixed(5));
 return ids;
}
const body=reduce(indices.slice(0,first),7000,false),helmet=reduce(indices.slice(first),2000,true);
const file=new URL('field-detail-v1.bin',folder);
const bytes=Buffer.from(Uint16Array.from([...body,...helmet]).buffer);
if(process.argv.includes('--write'))writeFileSync(file,bytes);
assert.ok(bytes.equals(readFileSync(file)));
console.log('Checked',bytes.length,'bytes, using the shipped helmeted rig');
