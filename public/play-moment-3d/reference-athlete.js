import {quarterbackThrowPose} from './quarterback.js?v=football-finish-21';
import {passingBase,recoveryBase,dropbackBase} from './football-poses.js';
import {runnerCut,supportStep} from './field-motion.js';
import {uploadRunnerPrototype} from './runner-prototype.js?v=2';
import {gameAthleteScale} from './game-athlete.js';
import {sanitizeGameGear,gearColor} from './game-gear.js';
import {playerPresence,lineStance} from './player-presence.js?v=field-cadence-1';
// Full-game reference body with skinned team materials and distance-matched motion.
import {contactFallProgress,contactFacing,contactBodyPose,contactFinishPose,contactFootTarget,blockLeverage,wrapTargets,contactFollowThrough} from './contact-motion.js?v=pad-landing-1';
import {polishPaintedShell,refineAthleteSurface,shapeReferenceFootballPlayer} from './athlete-surface.js?v=painted-shell-1';
import {referenceGarmentRegions,referenceRunPhase,referenceGearRegions,referenceBodySmoothing,shapeReferenceRoster,formationBuild,footballBuildOffsets} from './reference-appearance.js?v=field-builds-2';
import {jerseyIdentityKey} from './jersey-identity.js?v=teams-1';
import{identity,mul,translate,scale,rx,ry,rz}from'./renderer.js?v=football-foundation-44';

// Helmeted reference body: saved Sentinel equipment shares the original head bone.
const bodySupports=[['LeftFoot',.07],['RightFoot',.07],['LeftLeg',.10],['RightLeg',.10],['Hips',.16],['Spine2',.18],['Head',.17]];
const landingSupports=[...bodySupports,['LeftForeArm',.07],['RightForeArm',.07]];
const ASSET='/play-moment-3d/assets/reference-helmeted-athlete-v1.glb';
const MAX_BONES=32;
const COMPONENTS={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
const CTORS={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
const BYTES={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};

// Meshy exports generic UUIDs for custom motions. Their stable export order is
// kept here beside the asset so gameplay states remain explicit and reviewable.
const FIELD_STRIDES=new Set(['break-tackle','stumble','receive-handoff','carry-stiff-arm','carry-spin','carry-truck','catch-rac','catch-aggressive','catch-secure','carry-run','carry-sprint','carry-cut','carry-juke','route-release','route-stem','route-cut','qb-scramble']);
export const MESHY_CLIPS=Object.freeze({
 run:0,walk:1,sprint:2,tackle:3,block:4,idle:5,idleAlt:6,throw:7,catch:8,celebrate:9,rest:10,
});

// The source GLB contains eleven full-body clips. These recipes turn that
// compact mobile asset into a football motion graph by layering low-weight
// secondary clips over the most appropriate base clip. Gameplay coordinates
// still own movement; these layers only change the rendered skeleton.
const motion=(base,overlay=null,overlayWeight=0,rate=1)=>Object.freeze({base,overlay,overlayWeight,rate});
// First motion-authenticity pilot. These states intentionally receive a
// football-authored lower/upper-body pass below instead of relying on a
// differently timed copy of the generic full-body source motion.
export const AUTHENTICITY_PILOT_STATES=Object.freeze(['pass-set','drive-block','edge-rush','carry-cut','wrap-tackle']);
export const FOOTBALL_MOTION_FAMILIES=Object.freeze({
 quarterback:Object.freeze(['qb-pocket','qb-drop','qb-climb','qb-rollout','qb-scramble','throw-bullet','throw-touch','throw-lob','throw-away']),
 ballCarrier:Object.freeze(['carry-run','carry-sprint','carry-cut','carry-juke','carry-spin','carry-truck','carry-stiff-arm','carry-hurdle','qb-slide']),
 receiver:Object.freeze(['route-release','route-stem','route-cut','catch-rac','catch-secure','catch-aggressive']),
 trenches:Object.freeze(['pass-set','pass-anchor','drive-block','reach-block','climb-block','stalk-block','rush-engaged','bull-rush','rush-rip','rush-swim','shed']),
 contact:Object.freeze(['wrap-tackle','gang-tackle','dive-tackle','big-hit','break-tackle','miss','stumble']),
});
export const FOOTBALL_MOTION_RECIPES=Object.freeze({
 'qb-pocket':motion(MESHY_CLIPS.rest),
 'qb-drop':motion(MESHY_CLIPS.walk,MESHY_CLIPS.throw,.10,.68),
 'qb-climb':motion(MESHY_CLIPS.run,MESHY_CLIPS.throw,.12,.78),
 'qb-rollout':motion(MESHY_CLIPS.run,MESHY_CLIPS.throw,.14,.94),
 'qb-scramble':motion(MESHY_CLIPS.run,MESHY_CLIPS.throw,.08,1.02),
 'throw-bullet':motion(MESHY_CLIPS.throw,MESHY_CLIPS.run,.04,1.20),
 'throw-touch':motion(MESHY_CLIPS.throw,MESHY_CLIPS.idleAlt,.08,.96),
 'throw-lob':motion(MESHY_CLIPS.throw,MESHY_CLIPS.catch,.10,.82),
 'throw-away':motion(MESHY_CLIPS.throw,MESHY_CLIPS.sprint,.08,1.08),
 handoff:motion(MESHY_CLIPS.rest,MESHY_CLIPS.catch,.10,.92),
 'receive-handoff':motion(MESHY_CLIPS.run,MESHY_CLIPS.catch,.18,.78),
 'route-release':motion(MESHY_CLIPS.run,null,0,1.05),
 'route-stem':motion(MESHY_CLIPS.run,MESHY_CLIPS.sprint,.10,1.02),
 'route-cut':motion(MESHY_CLIPS.run,MESHY_CLIPS.block,.08,.92),
 'carry-run':motion(MESHY_CLIPS.run,MESHY_CLIPS.block,.12,1.02),
 // The generated three-second "sprint" source is not a clean locomotion loop.
 // Build a stable football sprint from the verified run cycle instead, then
 // author the sprint posture below so boosting remains visually distinct.
 'carry-sprint':motion(MESHY_CLIPS.run,null,0,1.36),
 'carry-cut':motion(MESHY_CLIPS.run,MESHY_CLIPS.block,.18,.86),
 'carry-juke':motion(MESHY_CLIPS.run,MESHY_CLIPS.block,.22,.76),
 'carry-spin':motion(MESHY_CLIPS.run),
 'carry-truck':motion(MESHY_CLIPS.run),
 'carry-stiff-arm':motion(MESHY_CLIPS.run,MESHY_CLIPS.block,.16,.98),
 'carry-hurdle':motion(MESHY_CLIPS.rest),
 'qb-slide':motion(MESHY_CLIPS.tackle,MESHY_CLIPS.run,.12,.72),
 'pass-set':motion(MESHY_CLIPS.block,MESHY_CLIPS.walk,.12,.90),
 'pass-anchor':motion(MESHY_CLIPS.block,MESHY_CLIPS.idle,.16,.82),
 'drive-block':motion(MESHY_CLIPS.block,MESHY_CLIPS.run,.18,1.08),
 'reach-block':motion(MESHY_CLIPS.block,MESHY_CLIPS.run,.22,.96),
 'climb-block':motion(MESHY_CLIPS.run,MESHY_CLIPS.block,.24,.92),
 'stalk-block':motion(MESHY_CLIPS.block,MESHY_CLIPS.walk,.18,.80),
 'rush-engaged':motion(MESHY_CLIPS.block,MESHY_CLIPS.tackle,.13,1.04),
 shed:motion(MESHY_CLIPS.block,MESHY_CLIPS.tackle,.18,1.08),
 'bull-rush':motion(MESHY_CLIPS.block,MESHY_CLIPS.sprint,.14,1.06),
 'edge-rush':motion(MESHY_CLIPS.run,null,0,1.16),
 'rush-rip':motion(MESHY_CLIPS.run,MESHY_CLIPS.block,.08,1.12),
 'rush-swim':motion(MESHY_CLIPS.run,MESHY_CLIPS.block,.08,1.08),
 rush:motion(MESHY_CLIPS.run,null,0,1.12),
 coverage:motion(MESHY_CLIPS.walk,MESHY_CLIPS.idleAlt,.16,.82),
 'coverage-run':motion(MESHY_CLIPS.run,null,0,1),
 'coverage-pedal':motion(MESHY_CLIPS.walk,MESHY_CLIPS.block,.10,.70),
 'coverage-break':motion(MESHY_CLIPS.run,null,0,.94),
 stumble:motion(MESHY_CLIPS.walk,MESHY_CLIPS.tackle,.16,.68),
});
export function motionRecipeForState(state){return FOOTBALL_MOTION_RECIPES[state]||null}

// The source clips are shared, but each position gets its own cadence and root
// restraint. This avoids eleven players marching through the same leg cycle
// while keeping the single mobile-friendly rig and texture set.
export const ROLE_MOTION_PROFILES=Object.freeze({
 QB:Object.freeze({cadence:.96,root:.34,lean:.035,arm:.045}),
 RB:Object.freeze({cadence:1.06,root:.72,lean:.105,arm:.080}),
 WR:Object.freeze({cadence:1.09,root:.80,lean:.12,arm:.095}),
 TE:Object.freeze({cadence:.99,root:.58,lean:.10,arm:.065}),
 OL:Object.freeze({cadence:.90,root:.20,lean:.16,arm:.035}),
 DL:Object.freeze({cadence:.95,root:.26,lean:.18,arm:.050}),
 LB:Object.freeze({cadence:1.01,root:.52,lean:.13,arm:.070}),
 DB:Object.freeze({cadence:1.08,root:.74,lean:.115,arm:.088}),
});

// Ready stances are authored from the neutral bind pose. Generated idle
// clips contain leg lifts and raised-arm gestures even near their first frame.
export const PRE_SNAP_ROLE_POSES=Object.freeze(Object.fromEntries(
 ['QB','RB','WR','TE','OL','DL','LB','DB'].map(role=>[role,Object.freeze({clip:MESHY_CLIPS.rest,time:0})])
));
// Role-specific crouch, stagger and torso lean precede planted-foot IK.
export const ROLE_STANCE_PROFILES=Object.freeze({
 QB:Object.freeze({crouch:.168,lean:.16,knees:.26,elbows:.14,stagger:.063}),
 RB:Object.freeze({crouch:.115,lean:.11,knees:.17,elbows:.22,stagger:.04}),
 WR:Object.freeze({crouch:.075,lean:.12,knees:.12,elbows:.13,stagger:.09}),
 TE:Object.freeze({crouch:.095,lean:.13,knees:.14,elbows:.17,stagger:.06}),
 OL:Object.freeze({crouch:.205,lean:.24,knees:.25,elbows:.31,stagger:.02}),
 DL:Object.freeze({crouch:.225,lean:.30,knees:.27,elbows:.34,stagger:.12}),
 LB:Object.freeze({crouch:.13,lean:.15,knees:.18,elbows:.18,stagger:.07}),
 DB:Object.freeze({crouch:.10,lean:.13,knees:.15,elbows:.12,stagger:.10}),
});
export function preSnapPoseForRole(role,index=0){const pose=PRE_SNAP_ROLE_POSES[role]||PRE_SNAP_ROLE_POSES.LB;return{clip:pose.clip,time:pose.time}}
export function meshyPlaybackSeed(index=0,team=0){return{rate:.91+((index*5+(team ? 3 : 0))%7)*.027,offset:(index*.437+(team ? .271 : 0))%1}}
export function meshyAnimationState(p,phase){
 const offense=p.team===(p.offenseTeam??0);
 if(p.action==='snap'||p.action==='receive-snap')return p.action;
 if(p.action==='celebrate')return'celebrate';
 if(p.action==='handoff'||p.action==='handoff-finish')return'handoff';
 if(p.action==='receive-handoff')return'receive-handoff';
 if(p.action==='get-up')return'get-up';
 if(p.action==='cut')return'carry-cut';
 if(p.action==='juke')return'carry-juke';
 if(p.action==='spin')return'carry-spin';
 if(p.action==='truck')return'carry-truck';
 if(p.action==='stiff-arm')return'carry-stiff-arm';
 if(p.action==='hurdle')return'carry-hurdle';
 if(p.action==='slide')return'qb-slide';
 if(p.action==='dive')return'dive-tackle';
 if(p.action==='big-hit')return'big-hit';
 if(p.action==='gang')return'gang-tackle';
 if(p.action==='wrap')return'wrap-tackle';
 if(p.action==='tackle')return'tackle';
 if(p.action==='break-tackle')return'break-tackle';
 if(p.action==='miss')return'miss';
 if(p.action==='stumble')return'stumble';
 if(p.action==='breakup')return'coverage-break';
 if(p.action==='interception')return'catch-secure';
 if(p.action==='pancake')return'pancake';
 if(p.throwT>0&&p.role==='QB')return'throw-'+(p.throwStyle||'bullet');
 if(p.catchT>0)return'catch-'+(p.catchStyle||'rac');
 if(p.engaged){
  const runPhase=phase==='handoff'||phase==='run';
  if(!runPhase)return !offense?(p.blockStyle==='rush-rip'?'rush-rip':p.blockStyle==='rush-swim'?'rush-swim':p.blockStyle==='bull-rush'?'bull-rush':'rush-engaged'):(p.blockStyle==='pass-anchor'?'pass-anchor':'pass-set');
  if(!offense)return'shed';
  if(p.blockStyle==='stalk')return'stalk-block';
  if(p.blockStyle==='reach')return'reach-block';
  if(p.blockStyle==='climb')return'climb-block';
  return'drive-block';
 }
 if(phase==='pre')return'pre';
 const speed=Math.hypot(p.vx||0,p.vz||0);
 if(phase==='pass'&&p.role==='QB'){
  if(speed<=.2)return'qb-pocket';
  if((p.vz||0)>Math.abs(p.vx||0)*.72)return'qb-climb';
  if(Math.abs(p.x||0)>5.5||Math.abs(p.vx||0)>Math.abs(p.vz||0)*.72)return'qb-rollout';
  return'qb-drop';
 }
 if((phase==='pass'||phase==='flight')&&offense&&['WR','TE','RB'].includes(p.role)&&speed>.2)return p.routeStyle==='release'?'route-release':p.routeStyle==='cut'||Math.abs(p.motion?.turn||0)>1.05?'route-cut':'route-stem';
 if((phase==='pass'||phase==='flight')&&!offense&&['LB','DB'].includes(p.role)&&speed>.2&&speed<7.7)return p.coverageStyle==='pedal'?'coverage-pedal':p.coverageStyle==='break'?'coverage-break':speed>2.4?'coverage-run':'coverage';
 if((phase==='pass'||phase==='flight')&&!offense&&p.role==='DL'&&speed>.2)return Math.abs(p.x||0)>4?'edge-rush':'rush';
 if(phase==='run'&&p.hasBall&&p.role==='QB'&&speed>.2)return'qb-scramble';
 if(phase==='run'&&p.hasBall&&Math.abs(p.motion?.turn||0)>1.12)return'carry-cut';
 if(phase==='run'&&p.hasBall&&p.sprinting)return'carry-sprint';
 if(phase==='run'&&p.hasBall&&speed>.2)return'carry-run';
 if(speed>7.7)return'sprint';if(speed>2.4)return'run';if(speed>.2)return'walk';return'idle';
}

export function meshyTransitionRate(fromState,toState){
 if(!fromState||fromState===toState)return 15;
 if(/tackle|hit|miss|break|slide|dive/.test(toState))return 30;
 if(/juke|spin|truck|stiff|hurdle/.test(toState))return 27;
 if(/catch|throw|handoff/.test(toState))return 23;
 if(/block|set|shed|rush/.test(toState))return 17;
 return 11;
}

export function authenticityPilotPhase(state,p,time){
 const seed=meshyPlaybackSeed(p.index,p.team),gait=Number.isFinite(p.motion?.gait)?p.motion.gait:time*5.4;
 if(state==='wrap-tackle')return clamp(p.actionT||0,0,1);
 if(state==='carry-cut')return clamp(Math.abs(p.motion?.turn||0)/4,0,1);
 if(state==='pass-set')return((time*(2.75+seed.rate*.28)+seed.offset*Math.PI*2)%(Math.PI*2)+Math.PI*2)%(Math.PI*2);
 if(state==='drive-block')return((time*(5.9+seed.rate*.55)+seed.offset*Math.PI*2)%(Math.PI*2)+Math.PI*2)%(Math.PI*2);
 if(state==='edge-rush')return((gait+seed.offset*Math.PI*2)%(Math.PI*2)+Math.PI*2)%(Math.PI*2);
 return 0;
}

function compile(gl,type,source){const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){const message=gl.getShaderInfoLog(shader);gl.deleteShader(shader);throw new Error(message)}return shader}
function makeProgram(gl,vs,fs){const program=gl.createProgram(),vert=compile(gl,gl.VERTEX_SHADER,vs),frag=compile(gl,gl.FRAGMENT_SHADER,fs);gl.attachShader(program,vert);gl.attachShader(program,frag);gl.linkProgram(program);gl.deleteShader(vert);gl.deleteShader(frag);if(!gl.getProgramParameter(program,gl.LINK_STATUS)){const message=gl.getProgramInfoLog(program);gl.deleteProgram(program);throw new Error(message)}return program}

function quatMatrix(q){
 const[x,y,z,w]=q,x2=x+x,y2=y+y,z2=z+z,xx=x*x2,xy=x*y2,xz=x*z2,yy=y*y2,yz=y*z2,zz=z*z2,wx=w*x2,wy=w*y2,wz=w*z2;
 return new Float32Array([1-(yy+zz),xy+wz,xz-wy,0,xy-wz,1-(xx+zz),yz+wx,0,xz+wy,yz-wx,1-(xx+yy),0,0,0,0,1]);
}
function quatMul(a,b){return[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]]}
function axisQuat(x,y,z,angle){const h=angle*.5,s=Math.sin(h);return[x*s,y*s,z*s,Math.cos(h)]}
function compose(t,q,s){const m=quatMatrix(q);m[0]*=s[0];m[1]*=s[0];m[2]*=s[0];m[4]*=s[1];m[5]*=s[1];m[6]*=s[1];m[8]*=s[2];m[9]*=s[2];m[10]*=s[2];m[12]=t[0];m[13]=t[1];m[14]=t[2];return m}
function slerp(a,b,t){let cos=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3],bb=b;if(cos<0){cos=-cos;bb=b.map(v=>-v)}if(cos>.9995){const out=a.map((v,i)=>v+(bb[i]-v)*t),l=Math.hypot(...out)||1;return out.map(v=>v/l)}const angle=Math.acos(clamp(cos,-1,1)),sin=Math.sin(angle),u=Math.sin((1-t)*angle)/sin,v=Math.sin(t*angle)/sin;return a.map((n,i)=>n*u+bb[i]*v)}
function lerpArray(a,b,t){return a.map((v,i)=>v+(b[i]-v)*t)}
function pointFromMatrix(matrix,point=[0,0,0]){const[x,y,z]=point;return[matrix[0]*x+matrix[4]*y+matrix[8]*z+matrix[12],matrix[1]*x+matrix[5]*y+matrix[9]*z+matrix[13],matrix[2]*x+matrix[6]*y+matrix[10]*z+matrix[14]]}

function parseGLB(buffer){
 const view=new DataView(buffer);if(view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2)throw new Error('Unsupported Meshy GLB');
 let offset=12,json=null,bin=null;
 while(offset<buffer.byteLength){const length=view.getUint32(offset,true),type=view.getUint32(offset+4,true),start=offset+8;if(type===0x4e4f534a)json=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,start,length)).replace(/\0+$/,''));if(type===0x004e4942)bin=buffer.slice(start,start+length);offset=start+length}
 if(!json||!bin)throw new Error('Meshy GLB is missing JSON or binary data');
 const accessor=index=>{
  const a=json.accessors[index],v=json.bufferViews[a.bufferView],Ctor=CTORS[a.componentType],components=COMPONENTS[a.type],elementBytes=components*BYTES[a.componentType],stride=v.byteStride||elementBytes,start=(v.byteOffset||0)+(a.byteOffset||0);
  if(!Ctor||!components)throw new Error('Unsupported GLB accessor');
  if(stride===elementBytes&&start%BYTES[a.componentType]===0)return new Ctor(bin,start,a.count*components);
  const out=new Ctor(a.count*components),data=new DataView(bin),read={5120:'getInt8',5121:'getUint8',5122:'getInt16',5123:'getUint16',5125:'getUint32',5126:'getFloat32'}[a.componentType];
  for(let i=0;i<a.count;i++)for(let c=0;c<components;c++)out[i*components+c]=data[read](start+i*stride+c*BYTES[a.componentType],true);return out;
 };
 return{json,bin,accessor};
}

async function bitmapFor(model,textureIndex){const texture=model.json.textures[textureIndex],image=model.json.images[texture.source],view=model.json.bufferViews[image.bufferView],bytes=new Uint8Array(model.bin,view.byteOffset||0,view.byteLength),blob=new Blob([bytes],{type:image.mimeType||'image/jpeg'});return createImageBitmap(blob)}
function uploadTexture(gl,image,srgb=false){const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,srgb?gl.SRGB8_ALPHA8:gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);gl.generateMipmap(gl.TEXTURE_2D);return texture}

// Apply the same pose-space silhouette to the player and its shadow.
const elbowVolume=`
layout(location=10)in vec3 buildOffset;
uniform float buildMass;
vec3 restoreElbowRadius(mat3 skinBasis,vec3 radial){
 float radiusSquared=dot(radial,radial);
 if(radiusSquared<1e-8)return vec3(0.);
 vec3 bent=skinBasis*radial;
 float stretch=sqrt(radiusSquared/max(dot(bent,bent),1e-8));
 return bent*clamp(stretch-1.,0.,.72);
}
`;

const vertex=`#version 300 es
precision highp float;precision highp int;
layout(location=0)in vec3 position;layout(location=1)in vec3 normalIn;layout(location=2)in vec2 uvIn;
layout(location=3)in uvec4 joints;layout(location=4)in vec4 weights;layout(location=5)in vec4 tangentIn;layout(location=6)in vec4 materialRegions;layout(location=7)in vec4 gearRegions;layout(location=8)in float shoeRegion;layout(location=9)in vec3 elbowRadial;
uniform mat4 vp;uniform mat4 model;uniform mat4 bones[${MAX_BONES}];
out vec3 world;out vec3 normal;out vec3 tangent;out float handedness;out vec2 uv;out vec3 bindPosition;out vec3 bindNormal;out vec4 garment;out vec4 gearSkin;out float shoe;
${elbowVolume}
void main(){mat4 skin=weights.x*bones[joints.x]+weights.y*bones[joints.y]+weights.z*bones[joints.z]+weights.w*bones[joints.w];mat3 skinBasis=mat3(skin);vec4 local=skin*vec4(position+buildOffset*buildMass,1.);local.xyz+=restoreElbowRadius(skinBasis,elbowRadial);vec4 w=model*local;mat3 basis=mat3(model)*skinBasis;world=w.xyz;normal=normalize(transpose(inverse(basis))*normalIn);tangent=normalize(basis*tangentIn.xyz);handedness=tangentIn.w;uv=uvIn;bindPosition=position;bindNormal=normalIn;garment=materialRegions;gearSkin=gearRegions;shoe=shoeRegion;gl_Position=vp*w;}`;
const fragment=`#version 300 es
precision highp float;
in vec3 world;in vec3 normal;in vec3 tangent;in float handedness;in vec2 uv;in vec3 bindPosition;in vec3 bindNormal;in vec4 garment;in vec4 gearSkin;in float shoe;
uniform vec3 eye;uniform sampler2D baseMap;uniform sampler2D normalMap;uniform sampler2D ormMap;uniform sampler2D numberMap;uniform float hasNumber;uniform float rival;uniform float controlled;uniform float playerSeed;uniform float customKit;uniform vec3 kitColor;uniform vec3 kitTrim;uniform vec3 kitPrimary;
uniform bool enhancedUniformMaterials;
uniform bool authoredRunner;
uniform bool softenRoster;
uniform mat4 bankVP;
uniform highp sampler2D bankDepth;
uniform float bankSize;
// Filter the primary bank across four neighboring depth comparisons. The
// secondary lamps stay lit under the helmet brim and between two blockers.
float bankOcclusion(float key){
 if(bankSize<1. || key<=.01)return 0.;
 vec3 q=(bankVP*vec4(world,1.)).xyz*.5+.5;
 if(any(lessThan(q,vec3(1./bankSize)))||any(greaterThan(q,vec3(1.-1./bankSize))))return 0.;
 vec2 sampleAt=q.xy*bankSize-.5;
 ivec2 at=ivec2(floor(sampleAt));
 vec2 blend=fract(sampleAt);
 vec4 depth=vec4(texelFetch(bankDepth,at,0).r,texelFetch(bankDepth,at+ivec2(1,0),0).r,
                 texelFetch(bankDepth,at+ivec2(0,1),0).r,texelFetch(bankDepth,at+ivec2(1),0).r);
 float bias=(.019+.54*66./bankSize*(1.-key))/140.;
 vec4 occluded=step(depth,vec4(q.z-bias));
 vec2 rows=mix(occluded.xz,occluded.yw,blend.x);
 return mix(rows.x,rows.y,blend.y);
}
uniform vec4 gearGloves;uniform vec4 gearLeftSleeve;uniform vec4 gearRightSleeve;uniform vec4 gearLeftWrist;uniform vec4 gearRightWrist;uniform vec4 gearCleats;uniform vec4 gearFacemask;
out vec4 color;
vec3 film(vec3 v){return clamp((v*(2.51*v+.03))/(v*(2.43*v+.59)+.14),0.,1.);}
// Distance-filtered fabric and lower-frequency folds follow the athlete's
// bind pose. The same surface stays matte under each stadium light.
float runnerTextile(vec3 p, vec3 n){
 vec3 detail=p*vec3(335.,385.,340.);
 vec3 footprint=fwidth(detail);
 float aa=1.-smoothstep(.38,1.15,max(footprint.x,max(footprint.y,footprint.z)));
 vec3 axis=abs(n);
 return dot(axis, vec3(sin(detail.y)*sin(detail.z),sin(detail.x)*sin(detail.z),sin(detail.x)*sin(detail.y)))*aa;
}
vec3 runnerMaterialNormal(vec3 n,float wrinkle,vec3 surface){
 vec3 dx=dFdx(surface),dy=dFdy(surface);
 vec3 slopeX=cross(dy,n),slopeY=cross(n,dx);
 float magnitude=dot(dx,slopeX);
 if(abs(magnitude)<.00000001)return n;
 vec3 slope=dFdx(wrinkle)*slopeX+dFdy(wrinkle)*slopeY;
 return normalize(n-sign(magnitude)*slope/max(abs(magnitude),.00000001));
}
void main(){vec4 sampleColor=authoredRunner?vec4(.22,.22,.22,1.):texture(baseMap,uv);if(sampleColor.a<.04)discard;vec3 albedo=pow(sampleColor.rgb,vec3(2.2));
 // Complete garment regions avoid the fragmented hue mask that left dark
 // seams and baked lettering scattered over away uniforms and player skin.
 float jersey=garment.x,pants=garment.y,cloth=garment.z,equipment=authoredRunner?0.:garment.w;
 if(enhancedUniformMaterials&&!authoredRunner){
  // Resolve the seam on the fragment, independent of triangle density on
  // the sleeve. A broad blend here used to leave the belt half transparent.
  float shoulder=smoothstep(.17,.214,abs(bindPosition.x))*smoothstep(1.12,1.21,bindPosition.y);
  float cuff=smoothstep(1.229,1.241,bindPosition.y)*(1.-smoothstep(1.437,1.47,bindPosition.y));
  jersey=mix(jersey,cuff,shoulder*(1.-equipment));
  // The hip weights taper before the torso starts. Close the gap with a
  // single fabric boundary, leaving the wrists passing beside it untouched.
  float hip=smoothstep(.81,.87,bindPosition.y)*(1.-smoothstep(.998,1.055,bindPosition.y));
  hip*=1.-smoothstep(.03,.38,max(gearSkin.x,gearSkin.y));
  float tuck=smoothstep(.951,.963,bindPosition.y);
  pants=mix(pants,1.-tuck,hip);
  jersey=mix(jersey,tuck,hip);
  cloth=max(jersey,pants);
 }
 vec3 jerseyColor=mix(mix(vec3(.065,.105,.18),vec3(.88,.90,.89),rival),kitColor,customKit);
 vec3 pantsColor=mix(jerseyColor*.8,vec3(.73,.77,.78),rival);
 vec3 sockColor=mix(jerseyColor*.71,vec3(.90),rival);
 if(enhancedUniformMaterials){
  // One pant color and one hem height for every body on the team.
  pantsColor=mix(vec3(.64,.67,.71),mix(jerseyColor*.25,kitPrimary,.75),rival);
  pantsColor=mix(sockColor,pantsColor,smoothstep(.418,.433,bindPosition.y));
 }
 vec3 trim=mix(mix(vec3(.68,.53,.28),vec3(.48,.075,.055),rival),kitTrim,customKit);
 // Suppress the donor jersey's painted digits beneath the live number.
 float fabric=enhancedUniformMaterials?1.:clamp(dot(sampleColor.rgb,vec3(.2126,.7152,.0722))/.22,.97,1.025);
 albedo=mix(albedo,pow(jerseyColor*fabric,vec3(2.2)),jersey);
 albedo=mix(albedo,pow(pantsColor*fabric,vec3(2.2)),pants);
 float sockBand=(1.-smoothstep(.008,.016,abs(bindPosition.y-.264)))*pants;
 albedo=mix(albedo,pow(trim,vec3(2.2)),sockBand*.82);
 float sidePanel=smoothstep(.13,.21,abs(bindPosition.x))*(1.-smoothstep(1.25,1.35,bindPosition.y))*jersey;
 albedo*=1.-sidePanel*.09;
 if(enhancedUniformMaterials){
  float side=abs(bindPosition.x);
  // Follow the outseam from belt to kneepad. Using the signed side keeps
  // the trim off the inside of the leg, even in a full sprint.
  float outer=smoothstep(.10,.153,side)*smoothstep(.10,.56,bindNormal.x*sign(bindPosition.x));
  float stripeMask=outer*pants*smoothstep(.422,.44,bindPosition.y);
  float line=abs(bindPosition.z+.012);
  float aa=clamp(fwidth(line)*.46,.001,.016);
  vec3 teamLine=mix(jerseyColor*.62,kitPrimary*.65,customKit);
  albedo=mix(albedo,pow(teamLine,vec3(2.2)),stripeMask*(1.-smoothstep(.028,.033+aa,line)));
  albedo=mix(albedo,pow(trim,vec3(2.2)),stripeMask*(1.-smoothstep(.008,.012+aa,line)));
  float knee=abs(bindPosition.y-.485);
  albedo*=1.-.16*pants*(1.-smoothstep(.007,.024,abs(knee-.052)))*smoothstep(.12,.8,bindNormal.z);
 }else{
  float pantStripe=(1.-smoothstep(.012,.021,abs(bindPosition.z+.012)))*smoothstep(.5,.8,abs(bindNormal.x))*pants;
  float sleeveStripe=(1.-smoothstep(.008,.016,abs(bindPosition.y-1.30)))*smoothstep(.19,.27,abs(bindPosition.x))*jersey;
  albedo=mix(albedo,pow(trim,vec3(2.2)),max(pantStripe,sleeveStripe));
 }

 // Fine knit and stitched neck/sleeve edges use bind space, so they follow
 // the rig without swimming. Derivative filtering removes distant shimmer.
 vec2 knitUV=bindPosition.xy*vec2(310.,360.);
 float knitAA=1.-smoothstep(.35,1.1,max(fwidth(knitUV.x),fwidth(knitUV.y)));
 float knit=sin(knitUV.x*6.283)*sin(knitUV.y*6.283);
 albedo*=1.+knit*.035*knitAA*cloth;
 float neck=enhancedUniformMaterials?1.421-.068*smoothstep(.023,.086,bindPosition.z)*(1.-smoothstep(0.,.10,abs(bindPosition.x))):1.415;
 float collar=(1.-smoothstep(.006,.014,abs(bindPosition.y-neck)))*(1.-smoothstep(.075,.115,abs(bindPosition.x)))*jersey;
 albedo=mix(albedo,pow(trim*.65,vec3(2.2)),collar*.8);
 float foldHeight=0.;
 if(enhancedUniformMaterials){
  // Follow the shoulder cap over the pads. Keep the pigment on fabric and
  // feather both edges as the secondary piping recedes below one pixel.
  float width=abs(bindPosition.x);
  float cap=width+.35*(1.422-bindPosition.y)+.30*abs(bindPosition.z);
  float panel=jersey*smoothstep(.155,.195,width)*smoothstep(1.19,1.29,bindPosition.y);
  float aa=clamp(fwidth(cap)*.45,.001,.021);
  float band=1.-smoothstep(.009,.013+aa,abs(cap-.264));
  float piping=(1.-smoothstep(.003,.005+aa,abs(cap-.291)))*(1.-smoothstep(.006,.018,aa));
  float digits=hasNumber*smoothstep(.205,.245,width)*(1.-smoothstep(.047,.078,abs(bindPosition.z)))*
    (1.-smoothstep(.039,.063,abs(bindPosition.y-1.332)));
  panel*=1.-digits;
  vec3 thread=pow(trim,vec3(2.2));
  albedo=mix(albedo,thread,band*panel*.96);
  albedo=mix(albedo,mix(vec3(.81),thread,.28),piping*panel*.88);
  // A fitted waist with a narrow ribbed belt and contrasting keeper loops.
  float waist=abs(bindPosition.y-(authoredRunner?.955:.957));
  float belt=(1.-smoothstep(.013,.018,waist))*cloth;
  float keeper=1.-smoothstep(.008,.015,abs(width-.092));
  vec3 webbing=mix(vec3(.009,.011,.017),thread,.018);
  albedo=mix(albedo,mix(webbing,pow(pantsColor,vec3(2.2))*.71,keeper),belt);
  albedo*=1.-.26*cloth*(1.-smoothstep(.022,.064,waist));
  if(!authoredRunner){
   // A raised back yoke meets the sleeve piping above the printed digits.
   // Its seam and the fitted cuff are cut in bind space so they deform with
   // the pads. Suppress thread detail as it falls below one screen pixel.
   float y=bindPosition.y;
   float slope=fwidth(y),visible=1.-smoothstep(.009,.026,slope);
   float edge=clamp(slope*.5,.001,.009);
   float shoulder=y-1.326-.29*max(width-.109,0.);
   float yoke=jersey*(1.-smoothstep(.178,.211,width))*smoothstep(.038,.09,abs(bindPosition.z));
   float panelEdge=1.-smoothstep(.002,.004+edge,abs(shoulder));
   float highlight=1.-smoothstep(.001,.004+edge,abs(shoulder-.007));
   albedo*=1.+yoke*(.10*smoothstep(-edge,edge,shoulder)+visible*(.17*highlight-.33*panelEdge));
   float sleeveEdge=jersey*smoothstep(.195,.224,width)*(1.-smoothstep(.012,.017+edge,abs(y-1.258)));
   albedo=mix(albedo,mix(pow(jerseyColor,vec3(2.2))*.33,thread,.78),sleeveEdge*.91);
   // Folds bunch where cloth enters the belt and radiate from the ribs.
   // Vary their angle with panel position rather than darkening the numbers.
   float lower=(1.-smoothstep(.99,1.115,y))*smoothstep(.967,.998,y);
   float sidePull=smoothstep(.085,.158,width)*(1.-smoothstep(.176,.218,width))*
      smoothstep(1.025,1.13,y)*(1.-smoothstep(1.16,1.28,y));
   float tension=(lower+sidePull*.76)*jersey*visible;
   float line=y+.19*width+.022*sin(20.*bindPosition.x+bindPosition.z*14.);
   float ridge=.5+.5*sin(93.*line+3.*playerSeed);
   float crease=ridge*ridge;
   foldHeight=tension*.0019*crease+yoke*visible*.00065*highlight;
   albedo*=1.-.24*tension*crease;
  }
 }
 // Ink is shaded on the jersey's own triangles before skeletal deformation.
 // It shares the exact torso surface and cannot float or cut through it.
 float face=bindNormal.z>=0.?1.:-1.;
 vec2 numberUV=vec2(bindPosition.x*face/.31+.5,(1.245-bindPosition.y)/.42+.5);
 // Give the surname room between the helmet and the top of the numbers.
 // Use the same atlas lookup and never project a name onto a sleeve.
 if(enhancedUniformMaterials&&!authoredRunner&&face<0.){
  float name=smoothstep(1.307,1.348,bindPosition.y);
  numberUV=vec2(-bindPosition.x/mix(.316,.364,name)+.5,(1.219-bindPosition.y)/.433+.5);
 }
 float faceWeight=smoothstep(.35,.70,abs(bindNormal.z));
 // Put the same live digits on the outward-facing shoulder cap, with no
 // extra draw or texture lookup. Reserve the surname for the back.
 bool sleeve=enhancedUniformMaterials&&abs(bindPosition.x)>.199;
 if(sleeve){
  numberUV=vec2(.5-bindPosition.z*sign(bindPosition.x)/.143,.57+(1.332-bindPosition.y)/.139);
  faceWeight=smoothstep(.21,.60,bindNormal.x*sign(bindPosition.x));
 }
 float printMask=step(0.,numberUV.x)*step(numberUV.x,1.)*step(0.,numberUV.y)*step(numberUV.y,1.)*faceWeight*jersey*hasNumber;
 vec4 ink=texture(numberMap,clamp(numberUV,0.,1.));
 // Only the back of the uniform gets a nameplate.
 if((sleeve||face>0.)&&numberUV.y<.23)printMask=0.;
 albedo=mix(albedo,pow(ink.rgb,vec3(2.2)),ink.a*printMask);
 albedo*=mix(.98,1.02,playerSeed);
 // Compression material follows the existing skinned surface, including hands.
 float leftHand=smoothstep(.30,.75,gearSkin.z),rightHand=smoothstep(.30,.75,gearSkin.w);
 float leftArm=smoothstep(.35,.8,gearSkin.x)*(1.-leftHand)*(1.-cloth);
 float rightArm=smoothstep(.35,.8,gearSkin.y)*(1.-rightHand)*(1.-cloth);
 float leftTape=smoothstep(.02,.12,gearSkin.z)*(1.-smoothstep(.36,.62,gearSkin.z))*(1.-cloth);
 float rightTape=smoothstep(.02,.12,gearSkin.w)*(1.-smoothstep(.36,.62,gearSkin.w))*(1.-cloth);
 // Keep tattoos and arm shading from the atlas, with a consistent skin
 // undertone across the two arms. All equipped gear is applied afterwards.
 vec3 skinBase=mix(vec3(.30,.154,.095),vec3(.76,.524,.385),playerSeed);
 if(enhancedUniformMaterials&&!authoredRunner){
  float arm=max(leftArm,rightArm);
  float jaw=smoothstep(1.43,1.48,bindPosition.y)*(1.-equipment);
  albedo=mix(albedo,pow(skinBase,vec3(2.2)),.49*arm+.25*jaw);
  float cuff=1.-smoothstep(.007,.015,abs(bindPosition.y-.325));
  albedo=mix(albedo,pow(trim,vec3(2.2)),cuff*pants*.85);
  float sole=1.-smoothstep(.037,.055,bindPosition.y);
  albedo=mix(albedo,mix(vec3(.025,.029,.042),vec3(.48),sole),shoe*.62);
 }
 albedo=mix(albedo,pow(gearLeftSleeve.rgb,vec3(2.2)),leftArm*gearLeftSleeve.a);
 albedo=mix(albedo,pow(gearRightSleeve.rgb,vec3(2.2)),rightArm*gearRightSleeve.a);
 float gloveMask=max(leftHand,rightHand)*(1.-cloth);
 albedo=mix(albedo,vec3(.60,.65,.66),gloveMask*.70);
 albedo=mix(albedo,pow(gearGloves.rgb,vec3(2.2)),max(leftHand,rightHand)*gearGloves.a);
 albedo=mix(albedo,pow(gearLeftWrist.rgb,vec3(2.2)),leftTape*gearLeftWrist.a);
 albedo=mix(albedo,pow(gearRightWrist.rgb,vec3(2.2)),rightTape*gearRightWrist.a);
 albedo=mix(albedo,pow(gearCleats.rgb,vec3(2.2)),shoe*gearCleats.a);
 // Equipment occupies the right half of the compact material atlas. Paint
 // its shell independently from the skin/cloth and retain the open face cage.

 vec3 helmetBind=(bindPosition-vec3(0.,1.598,.01))/1.14+vec3(0.,1.585,-.01);
 float opening=smoothstep(.040,.079,helmetBind.z)*(1.-smoothstep(1.584,1.628,helmetBind.y));
 float shell=equipment*(1.-opening);
 float stripeAA=enhancedUniformMaterials?clamp(fwidth(helmetBind.x)*.42,.0002,.009):0.;
 float stripe=((1.-smoothstep(.011-stripeAA,.014+stripeAA,abs(helmetBind.x)))+
   (1.-smoothstep(.0018,.003+stripeAA,abs(abs(helmetBind.x)-.020)))*(1.-smoothstep(.001,.006,stripeAA)))*shell;
 vec3 shellColor=mix(mix(vec3(.67,.51,.255),vec3(.48,.025,.035),rival),kitPrimary,customKit);
 shellColor=mix(shellColor*.76,mix(vec3(.87,.91,.91),vec3(.78,.80,.91),rival),stripe);
 // A pair of metallic wing marks on the painted side of the helmet.
 vec2 badge=(helmetBind.zy-vec2(-.022,1.601))/.055;
 float wing=smoothstep(-.97,-.90,badge.x)*(1.-smoothstep(.50,.60,badge.x))*
  (1.-smoothstep(.13,.17,abs(abs(badge.y)-.26+.20*badge.x)))*smoothstep(.064,.103,abs(helmetBind.x));
 shellColor=mix(shellColor,vec3(.85,.9,.91),wing);
 albedo=mix(albedo,pow(shellColor,vec3(2.2)),shell);
 float cage=equipment*opening*smoothstep(.103,.120,helmetBind.z);
 albedo=mix(albedo,pow(mix(vec3(.32,.35,.38),gearFacemask.rgb,gearFacemask.a),vec3(2.2)),cage);
 int material=authoredRunner?int(round(garment.w)):-1;
 float runnerFold=0.;
 float skinArm=!softenRoster||authoredRunner?0.:smoothstep(.22,.78,max(gearSkin.x,gearSkin.y))*(1.-cloth);
 if(authoredRunner){
  shell=material==3?1.:0.;
  cage=material==4?1.:0.;
  if(material==0){
   float warm=.5+.5*sin(bindPosition.y*33.+abs(bindPosition.x)*21.+bindPosition.z*14.);
   vec3 baseSkin=mix(vec3(.31,.166,.104),vec3(.70,.47,.33),playerSeed);
   vec3 skinTone=enhancedUniformMaterials?skinBase*(.96+warm*.09):baseSkin*(1.+warm*.19);
   albedo=pow(skinTone,vec3(2.2));
  }
  if(material==3){
   float width=abs(bindPosition.x);
   float edge=fwidth(width);
   float centerStripe=1.-smoothstep(.010-edge,.014+edge,width);
   vec3 paint=mix(kitPrimary,rival>.5?jerseyColor:trim,centerStripe*.92);
   albedo=pow(paint,vec3(2.2));
  }
  if(material==4)albedo=pow(mix(vec3(.34,.37,.42),gearFacemask.rgb,gearFacemask.a),vec3(2.2));
  if(material==5)albedo=pow(mix(mix(vec3(.19,.21,.24),trim,.32),gearGloves.rgb,gearGloves.a),vec3(2.2));
  if(material==6)albedo=pow(mix(vec3(.135,.15,.17),gearCleats.rgb,gearCleats.a),vec3(2.2));
  if(material==7)albedo=pow(trim,vec3(2.2));
  if(material==8)albedo=vec3(.009,.013,.02);
  if(material==9){
   vec3 socks=mix(kitPrimary,vec3(.77,.80,.83),.42);
   if(enhancedUniformMaterials){
    float cuffs=1.-smoothstep(.007,.015,min(abs(bindPosition.y-.325),abs(bindPosition.y-.264)));
    socks=mix(mix(sockColor,trim,.85*cuffs),pantsColor,smoothstep(.418,.433,bindPosition.y));
   }
   albedo=pow(socks,vec3(2.2));
  }
  if(material==10)albedo=pow(jerseyColor*.76,vec3(2.2));
  if(material==11)albedo=pow(mix(vec3(.54,.56,.58),kitTrim,.24),vec3(2.2));
  float width=abs(bindPosition.x);
  float edge=smoothstep(.095,.20,width)*jersey;
  float sideStripe=(1.-smoothstep(.015,.031,abs(bindPosition.z+.012)))*smoothstep(.53,.76,abs(bindNormal.x))*pants;
  if(!enhancedUniformMaterials)albedo=mix(albedo,pow(trim,vec3(2.2)),sideStripe*.52);
  float folds=sin(bindPosition.y*94.+width*34.+sin(bindPosition.z*29.)*.90);
  float fabricSeam=pow(max(folds,0.),5.);
  float sideFold=(edge*.78+(1.-smoothstep(.96,1.17,bindPosition.y))*.25*jersey)*.8;
  float kneeFold=pants*(1.-smoothstep(.09,.15,abs(bindPosition.y-.48)));
  // Two facing stitch lines follow the cut of the back yoke and outer leg.
  // The screen-space filter removes shimmer once the thread is subpixel.
  float yokeHeight=1.375-.17*width;
  float yoke=abs(bindPosition.y-yokeHeight);
  float yokeAA=max(.0008,fwidth(yoke));
  float shoulderPanel=(1.-smoothstep(.002,.003+yokeAA,abs(yoke-.003)))*jersey;
  shoulderPanel*=smoothstep(.055,.085,width)*(1.-smoothstep(.208,.252,width));
  float sideseam=abs(abs(bindPosition.z+.016)-.018);
  float legStitch=(1.-smoothstep(.0015,.0027+fwidth(sideseam),sideseam))*pants*smoothstep(.68,.84,abs(bindNormal.x));
  float thread=max(shoulderPanel,legStitch);
  float threadMask=1.-smoothstep(.004,.017,max(fwidth(bindPosition.y),fwidth(bindPosition.x)));
  runnerFold=.0014*(sideFold+kneeFold*.36)*fabricSeam+thread*.0007*threadMask;
  albedo*=1.-.17*thread*threadMask;
  albedo*=1.+runnerTextile(bindPosition,bindNormal)*(.055*cloth+.018*float(material==0));
  albedo*=1.-fabricSeam*(sideFold*.12+kneeFold*.04)*(1.-ink.a*printMask);
 }
 vec3 N=normalize(normal);
 if(authoredRunner)N=runnerMaterialNormal(N,runnerFold,world);
 else{
  vec3 T=normalize(tangent-N*dot(N,tangent)),B=normalize(cross(N,T))*handedness;
  vec3 mapped=texture(normalMap,uv).xyz*2.-1.;
  mapped.xy*=mix(mix(mix(.55,.16,skinArm),softenRoster?.18:.22,cloth),enhancedUniformMaterials?.035:.18,equipment);
  N=normalize(mat3(T,B,N)*mapped);
  if(enhancedUniformMaterials){
   vec3 folded=runnerMaterialNormal(N,foldHeight,world);
   N=normalize(mix(N,folded,.73*jersey*(1.-ink.a*printMask)));
  }
 }
 vec3 V=normalize(eye-world),L0=normalize(vec3(-.48,.82,-.31)),L1=normalize(vec3(.62,.69,.38)),L2=normalize(vec3(-.20,.72,.65));float d0=max(dot(N,L0),0.),d1=max(dot(N,L1),0.),d2=max(dot(N,L2),0.);float occ=bankOcclusion(d0);
 d0*=1.-occ*.55;
 vec3 ambient=mix(vec3(.075,.09,.105),vec3(.20,.25,.34),N.y*.5+.5);vec3 lit=ambient+vec3(1.52,1.43,1.24)*d0+vec3(.38,.50,.72)*d1+vec3(.20,.24,.33)*d2;
 vec3 orm=authoredRunner?vec3(1.,material==0?.66:.72,cage*.35):texture(ormMap,uv).rgb;float rough=clamp(mix(orm.g,.70,skinArm*.82),.18,.96),metal=mix(orm.b,0.,cloth);metal=mix(metal,.08,equipment);rough=mix(rough,.86,cloth);rough=mix(rough,.25,shell);rough=mix(rough,authoredRunner?.46:.38,cage);vec3 H=normalize(L0+V),F0=mix(vec3(.028),albedo,metal),fresnel=F0+(1.-F0)*pow(1.-max(dot(N,V),0.),5.);float spec=pow(max(dot(N,H),0.),mix(90.,10.,rough)),rim=pow(1.-max(dot(N,V),0.),2.6);vec3 rimColor=mix(vec3(.22,.31,.42),vec3(.42,.18,.14),rival);vec3 rgb=albedo*lit+fresnel*spec*(1.-.60*occ)*(.35+1.35*(1.-rough))+rimColor*rim*(.105+controlled*.11);// Dielectric helmet clearcoat reflects the stadium banks. Fabric stays matte.
 vec3 reflection=reflect(-V,N);
 float bankReflection=pow(max(dot(reflection,L0),0.),100.)+pow(max(dot(reflection,L1),0.),80.)*.65;
 float coatFresnel=.045+.22*pow(1.-max(dot(N,V),0.),5.);
 rgb+=vec3(.87,.94,1.)*bankReflection*coatFresnel*shell;
 rgb+=pow(jerseyColor,vec3(2.2))*.055*pow(1.-max(dot(N,V),0.),3.)*cloth;
 if(enhancedUniformMaterials){
  // A broad reflection reads as a painted shell even at gameplay distance.
  // Keep the existing narrow light-bank glints over this softer highlight.
  float reflectedSky=smoothstep(-.08,.70,reflection.y);
  float reflectedBank=smoothstep(.30,.82,max(dot(reflection,L0),dot(reflection,L1)));
  rgb+=vec3(.52,.62,.80)*shell*(.054*reflectedSky+.083*reflectedBank)*(.55+rim);
  rgb+=vec3(.31,.36,.42)*cage*rim*.19;
  // The upper bowl and turf reflect on opposite sides of the clear coat.
  // Long soft boxes along the sideline move with the viewer and helmet turn.
  float flood=1.-smoothstep(.04,.14,abs(reflection.y-.60));
  float bank=smoothstep(.34,.79,abs(reflection.x));
  rgb+=vec3(.77,.87,1.)*shell*flood*bank*(.23+.27*rim);
  rgb+=vec3(.024,.052,.033)*shell*(1.-smoothstep(-.70,-.18,reflection.y));
  // Give the cloth folds depth without tinting jersey numbers or custom gear.
  float foldOcclusion=mix(.78,1.,orm.r);
  rgb*=mix(1.,foldOcclusion,cloth*(1.-ink.a*printMask));
  rgb+=albedo*cloth*d2*.13;
  float underPad=smoothstep(.125,.21,abs(bindPosition.x))*
    (1.-smoothstep(.012,.115,abs(bindPosition.y-1.265)));
  rgb*=1.-underPad*(1.-max(N.y,0.))*.19*jersey;
  float neckShadow=(1.-smoothstep(.055,.167,abs(bindPosition.x)))*smoothstep(1.32,1.445,bindPosition.y);
  rgb*=1.-neckShadow*jersey*.32;
  float boot=1.-smoothstep(.022,.115,world.y);
  rgb*=1.-boot*.24;
  // Broad back light separates a dark jersey from the shaded seating bowl.
  rgb+=vec3(.086,.112,.146)*rim*cloth*smoothstep(-.12,.64,N.y);
 }
 if(authoredRunner){
  // Coated equipment picks up the floodlights. Cloth and skin retain a
  // diffuse response with contact darkening under the sleeves and helmet.
  float shoulderShade=jersey*smoothstep(.12,.23,abs(bindPosition.x))*(1.-smoothstep(1.26,1.35,bindPosition.y))*.31;
  float neckShade=float(material==0)*smoothstep(1.40,1.53,bindPosition.y)*.30;
  float below=1.-smoothstep(-.76,.19,N.y);
  rgb*=1.-max(shoulderShade,neckShade)*(.48+.52*below);
  float broadSpec=pow(max(dot(normalize(L1+V),N),0.),34.);
  rgb+=vec3(.46,.57,.68)*broadSpec*(shell*.17+cage*.10);
  // Only the low-detail alternate mesh has an unpainted eye opening.
  // Confine the smoke tint to that opening, behind the existing face bars.
  if(enhancedUniformMaterials&&material==0&&bindPosition.y>1.51){
   float visor=smoothstep(.038,.073,bindPosition.z)*smoothstep(1.519,1.529,bindPosition.y)*
     (1.-smoothstep(1.582,1.592,bindPosition.y));
   float glow=1.-smoothstep(.04,.22,abs(reflection.y-.34));
   vec3 lens=vec3(.005,.010,.021)+vec3(.036,.055,.081)*(glow+rim);
   rgb=mix(rgb,lens,visor);
  }
 }
 // Soft stadium fill, cool painted reflections and a dark contact edge.
 float bankHeight=abs(reflection.y-.38);
 float bulbs=1.-smoothstep(.033,.11,bankHeight);
 float spacing=smoothstep(.26,.6,cos(14.*reflection.x+4.*reflection.z));
 rgb+=vec3(.72,.84,.98)*shell*(.06+.26*spacing)*bulbs;
 rgb*=1.-.36*(1.-smoothstep(.03,.58,world.y));
 // Scatter horizontal rows of stadium lights across the clear coat.
 float lowGlow=smoothstep(.0,.68,reflection.y);
 rgb+=vec3(.47,.65,.93)*shell*lowGlow*.08;
 float heroRim=pow(1.-max(dot(N,V),0.),4.2)*controlled;rgb+=vec3(.22,.26,.32)*heroRim;float fog=smoothstep(15.,87.,distance(eye,world));rgb=mix(rgb,vec3(.016,.026,.046),fog*.68);color=vec4(pow(film(rgb*1.08),vec3(1./2.2)),1.);}`;

const depthVertex=`#version 300 es
precision highp float;precision highp int;
layout(location=0)in vec3 position;layout(location=3)in uvec4 joints;layout(location=4)in vec4 weights;layout(location=9)in vec3 elbowRadial;
uniform mat4 lightVP;uniform mat4 model;uniform mat4 bones[${MAX_BONES}];
${elbowVolume}
void main(){mat4 skin=weights.x*bones[joints.x]+weights.y*bones[joints.y]+weights.z*bones[joints.z]+weights.w*bones[joints.w];vec4 local=skin*vec4(position+buildOffset*buildMass,1.);local.xyz+=restoreElbowRadius(mat3(skin),elbowRadial);gl_Position=lightVP*model*local;}`;
const depthFragment=`#version 300 es
precision highp float;void main(){}`;

export class MeshyAthletes{
 constructor(renderer,{enhancedUniformMaterials=false,runnerPrototype=false,skillPlayerPrototype=false,softenRoster=false,rosterJointPolish=softenRoster}={}){this.renderer=renderer;this.enhancedUniformMaterials=enhancedUniformMaterials;this.runnerPrototype=runnerPrototype;this.skillPlayerPrototype=skillPlayerPrototype;this.softenRoster=softenRoster;this.rosterJointPolish=rosterJointPolish;this.gl=renderer.gl;this.ready=false;this.error='';this.triangles=0;this.clipNames=[];this.lastStates=[];this.poseStates=new Map();this.handTransforms=new Map();this.supports=new Map();this.frameBones=null;this.frameModels=new Map();this.loadPromise=this.load()}
 async load(){
  try{
   const url=globalThis.BK_MESHY_GLTF_URL||ASSET;
   // This is an optional set of indices into the existing rig. Slow or missing
   // delivery must never stall the starting lineup or replace an athlete.
   if(url===ASSET&&this.enhancedUniformMaterials){
    fetch('/play-moment-3d/assets/field-detail-v1.bin',{cache:'force-cache'})
     .then(r=>r.ok?r.arrayBuffer():null).then(buffer=>{
      if(buffer?.byteLength===55926){
       const ids=new Uint16Array(buffer);
       if(ids.every(i=>i<41708))this.distanceIndices=ids;
      }
     }).catch(()=>{});
   }
   const response=await fetch(url,{cache:'force-cache'});if(!response.ok)throw new Error('Detailed player '+response.status);
   const jsonAsset=response.headers.get('content-type')?.includes('application/json')?await response.json():null,assetBuffer=jsonAsset?.encoding==='base64'?Uint8Array.from(atob(jsonAsset.content.replace(/\\s/g,'')),character=>character.charCodeAt(0)).buffer:await response.arrayBuffer(),parsed=parseGLB(assetBuffer),{json,accessor}=parsed,gl=this.gl,primitive=json.meshes[0].primitives[0];this.parsed=parsed;
   this.program=makeProgram(gl,vertex,fragment);this.depthProgram=makeProgram(gl,depthVertex,depthFragment);this.uniforms=Object.fromEntries(['vp','model','bones','buildMass','bankVP','bankDepth','bankSize','eye','baseMap','normalMap','ormMap','numberMap','hasNumber','rival','controlled','playerSeed','customKit','kitColor','kitTrim','kitPrimary','enhancedUniformMaterials','authoredRunner','softenRoster','gearGloves','gearLeftSleeve','gearRightSleeve','gearLeftWrist','gearRightWrist','gearCleats','gearFacemask'].map(name=>[name,gl.getUniformLocation(this.program,name==='bones'?'bones[0]':name)]));this.depthUniforms=Object.fromEntries(['lightVP','model','bones','buildMass'].map(name=>[name,gl.getUniformLocation(this.depthProgram,name==='bones'?'bones[0]':name)]));
   const decoded=name=>{const a=json.accessors[primitive.attributes[name]],data=accessor(primitive.attributes[name]);if(!a.normalized)return new Float32Array(data);const max={5120:127,5121:255,5122:32767,5123:65535}[a.componentType];return Float32Array.from(data,n=>Math.max(-1,n/max))};
   const sourcePositions=decoded('POSITION'),weights=decoded('WEIGHTS_0'),joints=accessor(primitive.attributes.JOINTS_0);
   const skin=json.skins[json.nodes.find(node=>Number.isInteger(node.skin)).skin];
   const skinNames=skin.joints.map(i=>json.nodes[i].name),bodyVertices=json.extras.referenceEquipment.bodyVertices;
   this.joints=skin.joints;this.inverseBind=accessor(skin.inverseBindMatrices);if(this.joints.length>MAX_BONES)throw new Error('Meshy rig exceeds GPU bone budget');
   const regions=referenceGarmentRegions(sourcePositions,joints,weights,skinNames,bodyVertices);
   const positions=this.enhancedUniformMaterials?shapeReferenceFootballPlayer(sourcePositions,regions,bodyVertices):sourcePositions;
   if(this.enhancedUniformMaterials){
    // Taper the pad at the deltoid to avoid raised corners when the arm flexes.
    for(let i=0;i<bodyVertices;i++){
     const k=i*3,t=1-smooth((sourcePositions[k+1]-1.14)/.21)*.96;
     for(let j=k;j<k+3;j++)positions[j]=sourcePositions[j]+t*(positions[j]-sourcePositions[j]);
    }
   }
   const gearRegions=referenceGearRegions(sourcePositions,joints,weights,skinNames,bodyVertices);
   const softBody=this.softenRoster?referenceBodySmoothing(sourcePositions,regions,gearRegions.arms,bodyVertices):null;
   const roster=this.rosterJointPolish?shapeReferenceRoster(positions,sourcePositions,regions,gearRegions.arms,bodyVertices,this.inverseBind,skinNames):null;
   const surface=refineAthleteSurface(roster?.positions||positions,decoded('NORMAL'),decoded('TANGENT'),accessor(primitive.indices),{regularizeHelmet:false,softBody});
   if(this.enhancedUniformMaterials)polishPaintedShell(surface,bodyVertices);
   const refined={POSITION:surface.positions,NORMAL:surface.normals,TANGENT:surface.tangents};
   this.vao=gl.createVertexArray();gl.bindVertexArray(this.vao);
   const attribute=(location,name,size,integer=false)=>{const index=primitive.attributes[name],a=json.accessors[index],data=refined[name]||accessor(index),buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);gl.enableVertexAttribArray(location);if(integer)gl.vertexAttribIPointer(location,size,a.componentType,0,0);else gl.vertexAttribPointer(location,size,refined[name]?gl.FLOAT:a.componentType,refined[name]?false:Boolean(a.normalized),0,0)};
   attribute(0,'POSITION',3);attribute(1,'NORMAL',3);attribute(2,'TEXCOORD_0',2);attribute(3,'JOINTS_0',4,true);attribute(4,'WEIGHTS_0',4);attribute(5,'TANGENT',4);
   const regionBuffer=gl.createBuffer();
   this.garmentRegions=regions;gl.bindBuffer(gl.ARRAY_BUFFER,regionBuffer);gl.bufferData(gl.ARRAY_BUFFER,regions,gl.STATIC_DRAW);gl.enableVertexAttribArray(6);gl.vertexAttribPointer(6,4,gl.FLOAT,false,0,0);
   for(const [location,data,size] of [[7,gearRegions.arms,4],[8,gearRegions.feet,1]]){const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,size,gl.FLOAT,false,0,0);}
   if(roster){
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,roster.elbowRadials,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(9);gl.vertexAttribPointer(9,3,gl.FLOAT,false,0,0);
    // Linear morph deltas shared with the shadow pass. No new rig or pose data.
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,footballBuildOffsets(surface.positions,bodyVertices),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(10);gl.vertexAttribPointer(10,3,gl.FLOAT,false,0,0);
   }
   const indexAccessor=json.accessors[primitive.indices],indices=accessor(primitive.indices);this.indexType=indexAccessor.componentType;this.indexCount=indexAccessor.count;this.triangles=this.indexCount/3;this.indexBuffer=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.indexBuffer);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);gl.bindVertexArray(null);
   const material=json.materials[primitive.material].pbrMetallicRoughness,normalIndex=json.materials[primitive.material].normalTexture.index,[baseImage,normalImage,ormImage]=await Promise.all([bitmapFor(parsed,material.baseColorTexture.index),bitmapFor(parsed,normalIndex),bitmapFor(parsed,material.metallicRoughnessTexture.index)]);this.textures=[uploadTexture(gl,baseImage),uploadTexture(gl,normalImage),uploadTexture(gl,ormImage)];for(const image of[baseImage,normalImage,ormImage])image.close?.();
   this.parents=new Int16Array(json.nodes.length).fill(-1);json.nodes.forEach((node,index)=>(node.children||[]).forEach(child=>{this.parents[child]=index}));this.namedNodes=Object.fromEntries(json.nodes.map((node,index)=>[node.name,index]));
   this.base=json.nodes.map(node=>({t:[...(node.translation||[0,0,0])],r:[...(node.rotation||[0,0,0,1])],s:[...(node.scale||[1,1,1])]}));
   this.clips=json.animations.map(animation=>{let duration=0;const channels=animation.channels.map(channel=>{const sampler=animation.samplers[channel.sampler],times=accessor(sampler.input),values=accessor(sampler.output);duration=Math.max(duration,times[times.length-1]||0);return{node:channel.target.node,path:channel.target.path,times,values,size:channel.target.path==='rotation'?4:3}});return{name:animation.name,duration,channels}});this.clipNames=this.clips.map(clip=>clip.name);
   if(this.runnerPrototype||this.skillPlayerPrototype){
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),4000);
    try{
     const model=await fetch('/play-moment-3d/assets/running-back-prototype-v1.glb?v=5',{cache:'force-cache',signal:controller.signal});
     if(!model.ok)throw Error('Authored athlete mesh '+model.status);
     this.runnerMesh=uploadRunnerPrototype(gl,parseGLB(await model.arrayBuffer()),this.joints.map(i=>json.nodes[i].name));
    }catch(error){this.runnerError=String(error?.message||error);console.warn('Authored athlete mesh unavailable; using the reference mesh.',this.runnerError)}
    finally{clearTimeout(timeout)}
   }
   this.ready=true;
  }catch(error){this.error=String(error?.message||error);console.warn('Detailed athletes unavailable; using built-in players.',this.error)}
 }
 sampleChannel(channel,time){const{times,values,size}=channel;if(times.length===1)return Array.from(values.subarray(0,size));let low=0,high=times.length-1;while(low+1<high){const mid=(low+high)>>1;if(times[mid]<=time)low=mid;else high=mid}const a=low,b=Math.min(times.length-1,low+1),span=times[b]-times[a],t=span?clamp((time-times[a])/span,0,1):0,left=Array.from(values.subarray(a*size,a*size+size)),right=Array.from(values.subarray(b*size,b*size+size));return channel.path==='rotation'?slerp(left,right,t):lerpArray(left,right,t)}
 choose(p,phase,time){
  const state=meshyAnimationState(p,phase),seed=meshyPlaybackSeed(p.index,p.team),profile=ROLE_MOTION_PROFILES[p.role]||ROLE_MOTION_PROFILES.LB,roleRate=profile.cadence,phaseTime=(clip,rate=1)=>clip===MESHY_CLIPS.run?referenceRunPhase(p)*this.clips[clip].duration:(time*seed.rate*roleRate*rate+seed.offset*this.clips[clip].duration)%this.clips[clip].duration;
  const result=(base,baseTime,overlay=null,overlayWeight=0,overlayTime=0)=>({state,base,baseTime,overlay,overlayWeight,overlayTime});
  const actionTime=clamp(p.actionT||0,0,1),tackleTime=actionTime*this.clips[MESHY_CLIPS.tackle].duration;
  if(state==='handoff')return Math.hypot(p.vx||0,p.vz||0)>.4?result(MESHY_CLIPS.walk,phaseTime(MESHY_CLIPS.walk,.8)):result(MESHY_CLIPS.rest,0);
  if(state==='receive-handoff')return result(MESHY_CLIPS.run,phaseTime(MESHY_CLIPS.run));
  if(phase==='pre'||p.engaged||p.fallen||state==='idle'||state==='qb-pocket'||['kick','hold-kick','snap','receive-snap'].includes(p.action))return result(MESHY_CLIPS.rest,0);
  if(state==='tackle')return result(MESHY_CLIPS.tackle,tackleTime);
  if(state==='wrap-tackle')return result(MESHY_CLIPS.tackle,tackleTime,MESHY_CLIPS.block,.10,actionTime*this.clips[MESHY_CLIPS.block].duration);
  if(state==='gang-tackle')return result(MESHY_CLIPS.tackle,tackleTime,MESHY_CLIPS.block,.26,phaseTime(MESHY_CLIPS.block,1.16));
  if(state==='big-hit')return result(MESHY_CLIPS.tackle,tackleTime,MESHY_CLIPS.sprint,.16,phaseTime(MESHY_CLIPS.sprint,1.25));
  if(state==='qb-slide')return result(MESHY_CLIPS.tackle,tackleTime*.58,MESHY_CLIPS.run,.12,phaseTime(MESHY_CLIPS.run,.72));
  if(state==='dive-tackle')return result(MESHY_CLIPS.tackle,tackleTime,MESHY_CLIPS.sprint,.14,phaseTime(MESHY_CLIPS.sprint,1.12));
  if(state==='celebrate')return result(MESHY_CLIPS.celebrate,phaseTime(MESHY_CLIPS.celebrate));
  if(state.startsWith('throw-')){const recipe=motionRecipeForState(state)||FOOTBALL_MOTION_RECIPES['throw-bullet'];return result(recipe.base,clamp(p.throwT,0,1)*this.clips[recipe.base].duration,recipe.overlay,recipe.overlayWeight,phaseTime(recipe.overlay,recipe.rate))}
  if(state.startsWith('catch-')){const style=state.slice(6),overlay=style==='secure'?MESHY_CLIPS.block:style==='aggressive'?MESHY_CLIPS.sprint:MESHY_CLIPS.run,weight=style==='secure'?.18:style==='aggressive'?.12:.08;return result(MESHY_CLIPS.catch,clamp(1-p.catchT/.45,0,1)*this.clips[MESHY_CLIPS.catch].duration,overlay,weight,phaseTime(overlay,.82))}
  // A broken tackle is still a live carry. Keep the approved run cycle
  // driven by travel instead of borrowing a planted lineman's legs.
  if(this.fieldMotion&&p.hasBall&&phase==='run'&&(state==='break-tackle'||state==='stumble'))
   return result(MESHY_CLIPS.run,phaseTime(MESHY_CLIPS.run));
  if(state==='break-tackle')return result(MESHY_CLIPS.block,phaseTime(MESHY_CLIPS.block,1.18),MESHY_CLIPS.run,.16,phaseTime(MESHY_CLIPS.run,.74));
  if(state==='miss')return result(MESHY_CLIPS.tackle,tackleTime*.72,MESHY_CLIPS.idleAlt,.10,phaseTime(MESHY_CLIPS.idleAlt));
  if(state==='stumble')return result(MESHY_CLIPS.walk,phaseTime(MESHY_CLIPS.walk,.62),MESHY_CLIPS.tackle,.18,tackleTime*.58);
  if(state==='pancake')return result(MESHY_CLIPS.tackle,tackleTime,MESHY_CLIPS.block,.12,phaseTime(MESHY_CLIPS.block,.72));
  if(state==='pre'){const pose=preSnapPoseForRole(p.role,p.index);return result(pose.clip,Math.min(pose.time,this.clips[pose.clip].duration-.001))}
  const recipe=motionRecipeForState(state);if(recipe){
   // Lock engaged pass/run bases to a reviewed contact frame. The procedural
   // pilot below owns the footwork, so the three-second generated flourish
   // cannot make every lineman kick in unison.
   const locked=state==='pass-set'||state==='drive-block';
   const baseTime=locked?Math.min(this.clips[recipe.base].duration-.001,state==='pass-set'?.16:.24):phaseTime(recipe.base,recipe.rate);
   return result(recipe.base,baseTime,recipe.overlay,locked?Math.min(recipe.overlayWeight,.06):recipe.overlayWeight,recipe.overlay===null?0:locked?Math.min(this.clips[recipe.overlay].duration-.001,.12):phaseTime(recipe.overlay,recipe.rate*.93));
  }
  if(state==='sprint')return result(MESHY_CLIPS.run,phaseTime(MESHY_CLIPS.run));if(state==='run')return result(MESHY_CLIPS.run,phaseTime(MESHY_CLIPS.run,1.05));if(state==='walk')return result(MESHY_CLIPS.walk,phaseTime(MESHY_CLIPS.walk,.55));const idle=p.index%2?MESHY_CLIPS.idle:MESHY_CLIPS.idleAlt;return result(idle,phaseTime(idle,.72));
 }
 poseLocals(clipIndex,clipTime){
  const clip=this.clips[clipIndex],locals=this.base.map(node=>({t:[...node.t],r:[...node.r],s:[...node.s]}));
  for(const channel of clip.channels){const value=this.sampleChannel(channel,clipTime);if(channel.path==='translation')locals[channel.node].t=value;else if(channel.path==='rotation')locals[channel.node].r=value;else locals[channel.node].s=value}return locals;
 }
 mixLocals(base,overlay,weight){return base.map((node,index)=>({t:lerpArray(node.t,overlay[index].t,weight),r:slerp(node.r,overlay[index].r,weight),s:lerpArray(node.s,overlay[index].s,weight)}))}
 rotate(locals,name,x,y,z,angle){const index=this.namedNodes[name];if(Number.isInteger(index))locals[index].r=quatMul(locals[index].r,axisQuat(x,y,z,angle))}
 worldPose(locals,index){const node=locals[index],parent=this.parents[index],m=compose(node.t,node.r,node.s);return parent<0?m:mul(this.worldPose(locals,parent),m)}
 worldRotation(locals,index){return index<0?[0,0,0,1]:quatMul(this.worldRotation(locals,this.parents[index]),locals[index].r)}
 aimJoint(locals,name,child,target){
  const i=this.namedNodes['mixamorig:'+name],j=this.namedNodes['mixamorig:'+child];if(!Number.isInteger(i)||!Number.isInteger(j))return;
  // Solve the ancestor chain once per IK joint, instead of recomputing it for
  // the joint, child, and parent rotation. No cross-frame cache can go stale.
  const chain=[];for(let k=this.parents[i];k>=0;k=this.parents[k])chain.push(k);
  let parentMatrix=identity(),parent=[0,0,0,1];
  for(let k=chain.length-1;k>=0;k--){const n=locals[chain[k]];parentMatrix=mul(parentMatrix,compose(n.t,n.r,n.s));parent=quatMul(parent,n.r);}
  const n=locals[i],joint=mul(parentMatrix,compose(n.t,n.r,n.s)),childNode=locals[j],childWorld=this.parents[j]===i?mul(joint,compose(childNode.t,childNode.r,childNode.s)):this.worldPose(locals,j);
  const a=pointFromMatrix(joint),b=pointFromMatrix(childWorld),unit=v=>{const n=Math.hypot(...v)||1;return v.map(x=>x/n)},u=unit(b.map((v,k)=>v-a[k])),v=unit(target.map((v,k)=>v-a[k]));
  let q=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0],1+u.reduce((n,x,k)=>n+x*v[k],0)];const length=Math.hypot(...q);if(length<.00001)return;q=q.map(x=>x/length);
  const inverse=[-parent[0],-parent[1],-parent[2],parent[3]];locals[i].r=quatMul(quatMul(quatMul(inverse,q),parent),locals[i].r);
 }
 plantLegs(locals,p,time=0,feet=null){
  const wide=['OL','DL'].includes(p.role)?.28:p.role==='LB'?.25:p.role==='QB'?.247:.198,stagger=ROLE_STANCE_PROFILES[p.role]?.stagger||0;
  for(const side of ['Left','Right']){
   const sign=side==='Left'?1:-1,beat=(p.engaged?(p.distance||0)*7+time*2.2:time*4.8)+p.index*1.7+(sign<0?Math.PI:0),step=p.engaged?Math.max(0,Math.sin(beat)):0,hipName=side+'UpLeg',kneeName=side+'Leg',footName=side+'Foot',hip=pointFromMatrix(this.worldPose(locals,this.namedNodes['mixamorig:'+hipName])),target=feet?.[side]||[sign*wide,.075+step*.035,sign*stagger+(p.engaged?Math.cos(beat)*.065:0)],l1=Math.hypot(...locals[this.namedNodes['mixamorig:'+kneeName]].t),l2=Math.hypot(...locals[this.namedNodes['mixamorig:'+footName]].t),delta=target.map((v,i)=>v-hip[i]),distance=Math.hypot(...delta),axis=delta.map(v=>v/distance),d=clamp(distance,.05,l1+l2-.001),along=(l1*l1-l2*l2+d*d)/(2*d),height=Math.sqrt(Math.max(0,l1*l1-along*along)),pole=[0,0,1],dot=axis[2],bend=pole.map((v,i)=>v-axis[i]*dot),bl=Math.hypot(...bend)||1,knee=hip.map((v,i)=>v+axis[i]*along+bend[i]/bl*height);
   this.aimJoint(locals,hipName,kneeName,knee);this.aimJoint(locals,kneeName,footName,target);
   const foot=pointFromMatrix(this.worldPose(locals,this.namedNodes['mixamorig:'+footName]));this.aimJoint(locals,footName,side+'ToeBase',[foot[0],foot[1]-.047,foot[2]+.16]);
  }
 }
 passingPose(locals,p,time){
  const t=p.throwT||0,base=t?passingBase(t):dropbackBase(p),hips=this.joints[0];
  // Keep the pocket stagger even as the drop comes to rest. Rotate the
  // pelvis inside the skeleton so the front cleat stays planted.
  locals[hips].t[1]=this.base[hips].t[1]-base.drop;
  locals[hips].r=quatMul(axisQuat(0,1,0,base.hips),this.base[hips].r);
  this.rotate(locals,'mixamorig:Spine',1,0,0,.105*base.drive-.08*base.coil);
  this.rotate(locals,'mixamorig:Head',0,1,0,-base.hips+.16*base.coil-.12*base.drive-(t?0:clamp(p.heading||0,-.82,.82)));
  this.plantLegs(locals,p,time,{Left:base.left,Right:base.right});
 }
 supportFoot(locals,p,time,cut){
  // Solve in the same root space that bonesFor uses for final skinning.
  const hips=this.joints[0];
  locals[hips].t[0]=this.base[hips].t[0];
  locals[hips].t[2]=this.base[hips].t[2];
  this.plants??=new WeakMap();
  const marker=supportStep(p,time,this.plants.get(p));
  if(!marker){this.plants.delete(p);return}
  this.plants.set(p,marker);
  if(!marker.weight)return;
  const side=marker.right?'Right':'Left',thigh=side+'UpLeg',shin=side+'Leg',shoe=side+'Foot';
  const index=name=>this.namedNodes['mixamorig:'+name];
  const position=name=>pointFromMatrix(this.worldPose(locals,index(name)));
  const hip=position(thigh),foot=position(shoe),model=this.modelFor(p);
  const point=this.actorPoint(p,[marker.x,pointFromMatrix(model,foot)[1],marker.z]);
  // Reuse the swinging leg and its authored phase. Correct only the stance
  // foot and bound the correction when the route changes during support.
  const gap=Math.hypot(point[0]-foot[0],point[2]-foot[2]);
  const w=marker.weight*Math.min(1,.24/Math.max(gap,.001));
  const target=foot.map((v,i)=>v+(point[i]-v)*w);
  // The support solver keeps the lowest cleat on the turf. Flex the
  // supporting leg under load, then extend it before releasing the toes.
  if(cut)target[1]+=.078*marker.weight*marker.compression*cut.load;
  const a=Math.hypot(...locals[index(shin)].t),b=Math.hypot(...locals[index(shoe)].t);
  const delta=target.map((v,i)=>v-hip[i]),length=Math.hypot(...delta)||1;
  const axis=delta.map(v=>v/length),d=clamp(length,.06,a+b-.001);
  const along=(a*a-b*b+d*d)/(2*d),height=Math.sqrt(Math.max(0,a*a-along*along));
  const knee=position(shin),bend=knee.map((v,i)=>v-hip[i]);
  const projection=bend.reduce((n,v,i)=>n+v*axis[i],0);
  const pole=bend.map((v,i)=>v-projection*axis[i]);
  const norm=Math.hypot(...pole);
  if(norm<.0001)return;
  this.aimJoint(locals,thigh,shin,hip.map((v,i)=>v+axis[i]*along+height*pole[i]/norm));
  this.aimJoint(locals,shin,shoe,target);
  const fixed=position(shoe),toe=position(side+'ToeBase');
  this.aimJoint(locals,shoe,side+'ToeBase',lerpArray(toe,[fixed[0],fixed[1]-.025,fixed[2]+.16],marker.weight));
 }
 contactPose(locals,p){
  const recover=p.action==='get-up'?recoveryBase(p.actionT||0,p.hasBall?((p.index+p.team)%2?-1:1):p.actionSide||1):null;
  if(recover)p={...p,action:p.contactVariant||'wrap',actionT:1,contactRole:p.recoveryRole};
  const t=p.actionT||0,fall=contactFallProgress(p),load=smooth(t/.22),tackler=p.contactRole==='tackler',side=p.actionSide||1;
  const finish=contactFinishPose(p),hips=this.joints[0];
  // This authored contact pose owns the skeleton; do not stack a second generic tackle bend.
  for(const i of this.joints){locals[i]={t:[...this.base[i].t],r:[...this.base[i].r],s:[...this.base[i].s]};}
  // Lower and rotate the pelvis inside the skeleton. Feet and knees have
  // their own targets, so contact cannot tip a rigid standing pose over.
  locals[hips].t[1]=this.base[hips].t[1]-finish.load*load-finish.drop*fall;
  locals[hips].r=quatMul(axisQuat(0,0,1,finish.roll*fall),quatMul(axisQuat(1,0,0,finish.pitch*fall),this.base[hips].r));
  // Keep the defender's pads driving through the wrap before the hips turn down.
  const drive=load*(1-fall),variant=p.contactVariant||p.action;
  this.rotate(locals,'mixamorig:Spine',1,0,0,(tackler?(variant==='low-wrap'?.43:.30):.16)*drive);
  this.rotate(locals,'mixamorig:Spine2',0,1,0,side*(variant==='drag-down'?.24:.10)*drive);
  this.rotate(locals,'mixamorig:Spine2',0,0,1,side*.12*Math.sin(t*Math.PI));
  this.rotate(locals,'mixamorig:Head',1,0,0,-.12*fall);
  const rise=p.scoreRise||0;
  const impact=this.fieldMotion&&!p.scoreDive&&contactFollowThrough(p,fall,recover?.brace);
  if(this.fieldMotion){
   // The defender drives through one shoulder while the ball carrier folds
   // away. Load the outside leg, then release it as the hip reaches the grass.
   const squeeze=Math.sin(Math.PI*clamp((t-(tackler?.01:.08))/.37,0,1))*(1-fall);
   if(recover){
    const {brace,stand}=recover;
    const drop=finish.load+finish.drop;
    locals[hips].t[1]=this.base[hips].t[1]-(drop+(.68-drop)*brace)*(1-stand)-.035*stand;
    locals[hips].r=quatMul(axisQuat(0,0,1,finish.roll*(1-brace)),
     quatMul(axisQuat(1,0,0,(finish.pitch+(.64-finish.pitch)*brace)*(1-stand)),this.base[hips].r));
    this.rotate(locals,'mixamorig:Spine',1,0,0,.43*brace*(1-stand));
    this.rotate(locals,'mixamorig:Head',1,0,0,.12*stand);
   }else if(!p.scoreDive){
    locals[hips].t[1]-=squeeze*(tackler?.047:.067);
    this.rotate(locals,'mixamorig:Spine',1,0,0,squeeze*(tackler?.085:.19));
    this.rotate(locals,'mixamorig:Spine2',0,1,0,side*squeeze*(tackler?.14:-.19));
    this.rotate(locals,'mixamorig:Head',1,0,0,-.12*squeeze);
   }else if(rise){
    // Unroll onto the supporting hand before shifting weight onto the feet.
    const stand=smooth((rise-.48)/.52),brace=smooth(rise/.42);
    locals[hips].t[1]=this.base[hips].t[1]-(finish.load+finish.drop-.31*brace)*(1-stand);
    locals[hips].r=quatMul(axisQuat(0,0,1,finish.roll*(1-smooth(rise/.29))),
     quatMul(axisQuat(1,0,0,(finish.pitch-.99*brace)*(1-stand)),this.base[hips].r));
    this.rotate(locals,'mixamorig:Spine',1,0,0,.42*Math.sin(Math.PI*rise));
    this.rotate(locals,'mixamorig:Spine2',0,1,0,-side*.22*Math.sin(Math.PI*rise));
   }
  }
  if(impact){
   this.rotate(locals,'mixamorig:Spine',1,0,0,impact.pitch);
   this.rotate(locals,'mixamorig:Spine',0,0,1,impact.roll);
  }
  for(const name of ['Left','Right']){
   const sign=name==='Left'?1:-1,hipName=name+'UpLeg',kneeName=name+'Leg',footName=name+'Foot';
   const hip=pointFromMatrix(this.worldPose(locals,this.namedNodes['mixamorig:'+hipName]));
   const target=recover?recover.foot(sign,finish.footBack+.35):contactFootTarget(p,sign);
   if(impact&&sign!==side){
    target[1]+=impact.trail;
    target[2]+=.34*impact.trail;
   }
   if(p.scoreDive){
    // Trail the toes during flight. On recovery the lead knee comes under
    // the chest first so the player can push up instead of reversing the dive.
    const air=p.scoreRecovering?0:Math.sin(Math.PI*clamp((t-.13)/.7,0,1));
    target[1]+=air*(sign===side?.21:.09);
    if(rise){
     const plant=smooth((rise-.045)/.36),stand=smooth((rise-.48)/.52);
     const planted=sign===side;
     target[2]=planted?-.83+1.17*plant-.18*stand:-.83+.18*plant+.49*stand;
     target[1]=.075+(planted?.04*(1-plant)+.1*Math.sin(Math.PI*plant):0);
     target[0]=sign*(.27-.08*stand);
    }
   }
   const l1=Math.hypot(...locals[this.namedNodes['mixamorig:'+kneeName]].t),l2=Math.hypot(...locals[this.namedNodes['mixamorig:'+footName]].t),delta=target.map((v,i)=>v-hip[i]),length=Math.hypot(...delta)||1,axis=delta.map(v=>v/length),d=clamp(length,.05,l1+l2-.001),along=(l1*l1-l2*l2+d*d)/(2*d),height=Math.sqrt(Math.max(0,l1*l1-along*along));
   const pole=[sign*.15,0,1],dot=pole.reduce((n,v,i)=>n+v*axis[i],0),bend=pole.map((v,i)=>v-axis[i]*dot),bl=Math.hypot(...bend)||1,knee=hip.map((v,i)=>v+axis[i]*along+bend[i]/bl*height);
   this.aimJoint(locals,hipName,kneeName,knee);this.aimJoint(locals,kneeName,footName,target);
   const foot=pointFromMatrix(this.worldPose(locals,this.namedNodes['mixamorig:'+footName]));
   this.aimJoint(locals,footName,name+'ToeBase',[foot[0],foot[1]-.025,foot[2]+.16-.28*fall*(1-(recover?.brace||0))]);
  }
 }
 readyArms(locals,p,contact=false){
  const blocking=p.engaged,wrap=contact&&p.contactRole==='tackler',qb=p.role==='QB'&&!contact;
  for(const side of ['Left','Right']){const sign=side==='Left'?1:-1,origin=pointFromMatrix(this.worldPose(locals,this.namedNodes['mixamorig:'+side+'Arm'])),elbow=origin.map((v,i)=>v+([sign*.045,wrap?-.14:blocking?-.12:qb?-.22:-.25,wrap?.21:blocking?.20:qb?.13:.025][i])),hand=origin.map((v,i)=>v+([wrap?-sign*.10:qb?-sign*.10:sign*.02,wrap?-.13:blocking?-.07:qb?-.22:-.36,wrap?.42:blocking?.43:qb?.37:.20][i]));
   this.aimJoint(locals,side+'Arm',side+'ForeArm',elbow);this.aimJoint(locals,side+'ForeArm',side+'Hand',hand);
  }
 }
 actorPoint(p,point){
  const m=this.modelFor(p),d=point.map((n,i)=>n-m[12+i]);
  // The model basis is an orthogonal rotation with independent body scales.
  return [0,4,8].map(k=>(m[k]*d[0]+m[k+1]*d[1]+m[k+2]*d[2])/(m[k]*m[k]+m[k+1]*m[k+1]+m[k+2]*m[k+2]));
 }
 reachArm(locals,side,target,grounded=false,carry=0){
  const arm=side+'Arm',forearm=side+'ForeArm',hand=side+'Hand',sign=side==='Left'?1:-1,ground=typeof grounded==='number'?clamp(grounded,0,1):grounded?1:0;
  const shoulder=pointFromMatrix(this.worldPose(locals,this.namedNodes['mixamorig:'+arm])),l1=Math.hypot(...locals[this.namedNodes['mixamorig:'+forearm]].t),l2=Math.hypot(...locals[this.namedNodes['mixamorig:'+hand]].t),delta=target.map((v,i)=>v-shoulder[i]),length=Math.hypot(...delta)||1,axis=delta.map(v=>v/length),d=clamp(length,.025,l1+l2-.001),along=(l1*l1-l2*l2+d*d)/(2*d),height=Math.sqrt(Math.max(0,l1*l1-along*along)),pole=grounded==='carry'?[sign*.12,-1,-.6]:[sign*(.65+.25*ground-.53*carry),-1+1.25*ground,-.45*ground-.6*carry],dot=pole.reduce((n,v,i)=>n+v*axis[i],0),bend=pole.map((v,i)=>v-axis[i]*dot),bl=Math.hypot(...bend)||1,elbow=shoulder.map((v,i)=>v+axis[i]*along+bend[i]/bl*height);
  this.aimJoint(locals,arm,forearm,elbow);this.aimJoint(locals,forearm,hand,shoulder.map((v,i)=>v+axis[i]*d));
 }
 interactionArms(locals,p){
  if(p.contactRole==='tackler'&&p.contactHands){
   if(this.fieldMotion&&p.fallen){
    // A replay can seek directly from running to the landed pose. Convert
    // the runner's pad targets with this frame's support height. The elbows
    // only join the support set once the arms have their new positions.
    this.supports.set(p.index,bodySupports.map(([name,radius])=>({
     point:pointFromMatrix(this.worldPose(locals,this.namedNodes['mixamorig:'+name])),radius
    })));
    this.frameModels.delete(p.index);
   }
   const targets=p.contactHands.map(point=>this.actorPoint(p,point)).sort((a,b)=>b[0]-a[0]);
   const ground=smooth((contactFallProgress(p)-.35)/.50);
   this.reachArm(locals,'Left',targets[0],ground);this.reachArm(locals,'Right',targets[1],ground);
  }else if(p.contactRole==='tackler'&&p.contactTarget){
   const center=this.actorPoint(p,p.contactTarget);
   for(const side of ['Left','Right']){const sign=side==='Left'?1:-1;this.reachArm(locals,side,[center[0]+sign*.24,center[1],center[2]+.12]);}
  }else if(this.fieldMotion&&p.fallen&&p.action==='get-up'&&p.recoveryRole){
   const chest=pointFromMatrix(this.worldPose(locals,this.namedNodes['mixamorig:Spine2']));
   const hips=pointFromMatrix(this.worldPose(locals,this.joints[0]));
   const carry=(p.index+p.team)%2?-1:1;
   const {brace,stand,support}=recoveryBase(p.actionT||0,carry);
   for(const arm of ['Left','Right']){
    const sign=arm==='Left'?1:-1,holding=p.hasBall&&sign===carry;
    const start=lerpArray(chest,hips,.35);
    const down=[start[0]+sign*(holding?.07:.01),start[1]+(holding?.025:.05),start[2]+(holding?.01:.025)];
    const up=holding?[chest[0]+sign*.22,chest[1]-.17,chest[2]+.32]
     :[sign*.29,chest[1]-.40,chest[2]+.11];
    const post=[sign*.30,.065,chest[2]+.075];
    const target=holding?lerpArray(down,up,brace):lerpArray(lerpArray(down,up,stand),post,support);
    // Keep the football over the upper arm as the shoulder rolls off grass.
    if(holding&&p.contactVariant==='dive')target[1]+=.085*Math.sin(Math.PI*brace);
    this.reachArm(locals,arm,target,1-(holding?brace:stand),holding?brace:0);
   }
  }else if(this.fieldMotion&&p.role==='QB'&&p.throwT>0&&!p.fallen){
   const pass=quarterbackThrowPose(p.throwT,p.throwStyle);
   const chest=pointFromMatrix(this.worldPose(locals,this.namedNodes['mixamorig:Spine2']));
   const target=offset=>chest.map((v,i)=>v+offset[i]);
   this.aimJoint(locals,'RightArm','RightForeArm',target(pass.elbow));
   this.aimJoint(locals,'RightForeArm','RightHand',target(pass.hand));
   this.reachArm(locals,'Left',target([.09+.22*pass.load,-.10-.16*pass.drive,.26+.13*pass.load-.28*pass.drive]));
  }else if(this.fieldMotion&&p.role==='QB'&&p.hasBall&&this.phase==='pass'&&!p.fallen){
   // Keep both hands at the sternum through the drop and pocket shuffle.
   const chest=pointFromMatrix(this.worldPose(locals,this.namedNodes['mixamorig:Spine2']));
   this.reachArm(locals,'Left',[chest[0]+.09,chest[1]-.10,chest[2]+.26]);
   this.reachArm(locals,'Right',[chest[0]-.09,chest[1]-.10,chest[2]+.26]);
  }else if(p.scoreSalute){
   const raise=smooth((p.actionT||0)/.72);
   const chest=pointFromMatrix(this.worldPose(locals,this.namedNodes['mixamorig:Spine2']));
   // Lift from the same two-handed grip used on the last recovery step.
   const lift=smooth((p.actionT||0)/.27);
   const lifted=p.actionSide>0?'Left':'Right';
   this.reachArm(locals,lifted,[chest[0]+p.actionSide*(.09+.12*lift+.12*raise),
    chest[1]+.045+.62*raise,chest[2]+.295+.045*lift-.25*raise]);
  }else if(p.highPoint?.reach>0){
   // Meet the lob above the inside shoulder and pull it to the chest.
   const {side,reach,deep,securing}=p.highPoint;
   const chest=pointFromMatrix(this.worldPose(locals,this.namedNodes['mixamorig:Spine2']));
   const center=deep?[chest[0]+side*.33*reach,chest[1]+.045+.235*reach,chest[2]+.31-.19*reach]
    :[chest[0]+side*.18*reach,chest[1]+.05+.63*reach,chest[2]+.31-.16*reach];
   for(const arm of ['Left','Right']){
    const sign=arm==='Left'?1:-1;
    const palm=[center[0]+sign*.091,center[1]+(deep?sign*side*.053:0),center[2]];
    if(deep&&!securing&&reach<.75){
     const free=pointFromMatrix(this.worldPose(locals,this.namedNodes['mixamorig:'+arm+'Hand']));
     this.reachArm(locals,arm,lerpArray(free,palm,smooth(reach/.75)));
    }else this.reachArm(locals,arm,palm);
   }
  }else if(p.scoreDive){
   // Secure the catch against the chest, roll onto the outside shoulder,
   // then post the free hand while coming up on the opposite knee.
   const t=p.actionT,side=p.actionSide||1;
   const rise=p.scoreRise||0,tuck=smooth((t-.10)/.57)*(1-smooth((rise-.60)/.40));
   const ribs=pointFromMatrix(this.worldPose(locals,this.namedNodes['mixamorig:Spine2']));
   const hips=pointFromMatrix(this.worldPose(locals,this.joints[0]));
   const chest=lerpArray(ribs,hips,.18*tuck);
   const center=[chest[0]+side*.237*tuck,chest[1]+.045+.099*tuck,chest[2]+.295-.15*tuck];
   for(const arm of ['Left','Right']){
    const sign=arm==='Left'?1:-1;
    const grip=[center[0]+sign*.09,center[1],center[2]];
    const support=[-side*.39,.065,ribs[2]+.045];
    const post=sign!==side?smooth((rise-.025)/.19)*(1-smooth((rise-.40)/.4)):0;
    this.reachArm(locals,arm,lerpArray(grip,support,post),tuck);
   }
  }else if(p.fallen&&p.contactRole==='carrier'){
   // Keep the ball tucked against the ribs during the hit and landing.
   const right=(p.index+p.team)%2===1;
   const ribs=pointFromMatrix(this.worldPose(locals,this.namedNodes['mixamorig:Spine2'])),hips=pointFromMatrix(this.worldPose(locals,this.joints[0])),chest=ribs.map((v,i)=>v*.65+hips[i]*.35);
   // Brace above the ribcage. A downward elbow pole intersects the turf and
   // the ground-support solver then lifts the entire fallen athlete into the air.
   const brace=this.fieldMotion&&p.action!=='get-up'?smooth((p.actionT||0)/.27):1;
   // Blend from the preceding running pose before clamping the elbows in.
   // By the time the runner falls both hands must already cover the ball.
   const cover=(side,target)=>{
    const arm=locals[this.namedNodes['mixamorig:'+side+'Arm']];
    const forearm=locals[this.namedNodes['mixamorig:'+side+'ForeArm']];
    const a=arm.r,b=forearm.r;
    this.reachArm(locals,side,target,true);
    if(brace<1){arm.r=slerp(a,arm.r,brace);forearm.r=slerp(b,forearm.r,brace)}
   };
   cover(right?'Right':'Left',[chest[0]+(right?-.07:.07),chest[1]+.025,chest[2]+.01]);
   cover(right?'Left':'Right',[chest[0]+(right?-.01:.01),chest[1]+.05,chest[2]+.025]);
  }else if(p.action==='handoff-finish'){
   const t=smooth(p.actionT||0);for(const side of ['Left','Right']){const sign=side==='Left'?1:-1;this.reachArm(locals,side,[sign*(.12+.14*t),1.18-.28*t,.34-.16*t]);}
  }else if(p.engaged&&p.blockHands){
   const targets=p.blockHands.map(point=>this.actorPoint(p,point)).sort((a,b)=>b[0]-a[0]);
   this.reachArm(locals,'Left',targets[0],Boolean(p.fallen));this.reachArm(locals,'Right',targets[1],Boolean(p.fallen));
  }else if(p.action==='snap'||this.phase==='pre'&&p.index===2&&p.team===(p.offenseTeam??0)){
   const target=this.actorPoint(p,p.ballTarget||[p.x,.42,p.z-.2]);
   this.reachArm(locals,'Right',target);this.reachArm(locals,'Left',[.30,.32,.26]);
  }else if(p.ballTarget&&(p.receiving||['handoff','receive-handoff','receive-snap','hold-kick'].includes(p.action))){
   const center=this.actorPoint(p,p.ballTarget);
   // Open the inside elbow higher for the mesh, then clamp the ball.
   const pocket=this.fieldMotion&&p.action==='receive-handoff';
   const high=(p.index+p.team)%2?-1:1;
   for(const side of ['Left','Right']){
    const sign=side==='Left'?1:-1;
    this.reachArm(locals,side,[center[0]+sign*(pocket?.06:.085),center[1]-.025+(pocket?sign*high*.082:0),center[2]]);
   }
  }else if(p.hasBall&&!p.fallen&&!(p.role==='QB'&&['pre','pass','handoff','snap'].includes(this.phase))){
   const right=(p.index+p.team)%2===1,chest=pointFromMatrix(this.worldPose(locals,this.namedNodes['mixamorig:Spine2']));
   const side=right?'Right':'Left',free=right?'Left':'Right',sign=right?-1:1;
   const gather=this.fieldMotion?smooth(p.motion?.gather||0):0;
   // High and tight. On contact pull the point across the ribs and use
   // the free hand to cover it, then resume the natural arm drive.
   const protect=this.fieldMotion&&(p.action==='break-tackle'||p.action==='stumble'||p.action==='truck')
    ?smooth((p.actionT||0)/.2)*(1-smooth(((p.actionT||0)-.44)/.48)):0;
   const grip=this.fieldMotion?[chest[0]+sign*(.201-.116*protect),chest[1]-.052+.035*protect,chest[2]+.248]
    :[chest[0]+sign*.22,chest[1]-.17,chest[2]+.32];
   let center;
   if(gather){
    const pocket=p.motion.pocket;
    if(pocket){
     const c=Math.cos(p.heading),s=Math.sin(p.heading);
     center=this.actorPoint(p,[p.x+c*pocket[0]+s*pocket[2],pocket[1],p.z-s*pocket[0]+c*pocket[2]]);
    }else center=[chest[0],chest[1]+.05,chest[2]+.31];
    center[0]+=sign*.085;
   }
   this.reachArm(locals,side,gather?lerpArray(grip,center,gather):grip,'carry');
   const strike=this.fieldMotion&&p.action==='stiff-arm'?Math.sin(Math.PI*(p.actionT||0)):0;
   if(protect&&!gather){
    const near=pointFromMatrix(this.worldPose(locals,this.namedNodes['mixamorig:'+free+'Hand']));
    this.reachArm(locals,free,lerpArray(near,[grip[0]-sign*.078,grip[1]+.054,grip[2]+.012],protect));
   }else if(gather||strike){
    const near=pointFromMatrix(this.worldPose(locals,this.namedNodes['mixamorig:'+free+'Hand']));
    const target=strike?[chest[0]-sign*.46,chest[1]+.04,chest[2]+.47]
     :[center[0]-sign*.18,center[1]-.035,center[2]];
    this.reachArm(locals,free,lerpArray(near,target,strike||smooth(gather*1.8)));
   }
   const hand=pointFromMatrix(this.worldPose(locals,this.namedNodes['mixamorig:'+side+'Hand']));this.aimJoint(locals,side+'Hand',side+'HandMiddle4',[hand[0],hand[1]+.12,hand[2]+.05]);
  }
 }
 applyFootballPose(locals,p,phase,time,state,cutPose){
  const pulse=Math.sin(clamp(p.actionT||0,0,1)*Math.PI),side=p.actionSide||0,mirror=(p.index+p.team)%2?1:-1,hips=this.joints[0],beat=cutPose?Math.sin(referenceRunPhase(p)*Math.PI*2):Math.sin(time*(6.4+(p.index%4)*.31)+p.index*.83),profile=ROLE_MOTION_PROFILES[p.role]||ROLE_MOTION_PROFILES.LB,speed=clamp(Math.hypot(p.vx||0,p.vz||0)/9,0,1),pilotPhase=authenticityPilotPhase(state,p,time);
  if(phase==='pre'||phase==='snap'){
   // Sink into bent knees before the snap. Unload continuously into the first step.
   const load=phase==='pre'?1:1-smooth(p.actionT||0);
   const line=p.role==='OL'||p.role==='DL';
   const amount=(line?.43:p.role==='QB'?.36:.245)*load;
   for(const side of ['Left','Right']){
    const lateral=side==='Left'?1:-1;
    this.rotate(locals,'mixamorig:'+side+'UpLeg',1,0,0,-amount);
    this.rotate(locals,'mixamorig:'+side+'Leg',1,0,0,amount*1.85);
    this.rotate(locals,'mixamorig:'+side+'Foot',1,0,0,-amount*.85);
    this.rotate(locals,'mixamorig:'+side+'UpLeg',0,0,1,lateral*amount*.29);
   }
   if(p.index!==2){
    this.rotate(locals,'mixamorig:Spine',1,0,0,amount*.82);
    this.rotate(locals,'mixamorig:Spine2',1,0,0,amount*.26);
    this.rotate(locals,'mixamorig:Head',1,0,0,-amount*.73);
   }
  }
  if(phase==='pre'){
   const profile=ROLE_STANCE_PROFILES[p.role]||ROLE_STANCE_PROFILES.LB;locals[hips].t[1]-=profile.crouch;
   this.rotate(locals,'mixamorig:Spine',1,0,0,profile.lean);
   this.rotate(locals,'mixamorig:LeftUpLeg',1,0,0,-profile.knees-profile.stagger*mirror);
   this.rotate(locals,'mixamorig:RightUpLeg',1,0,0,-profile.knees+profile.stagger*mirror);
   this.rotate(locals,'mixamorig:LeftLeg',1,0,0,profile.knees*.72);
   this.rotate(locals,'mixamorig:RightLeg',1,0,0,profile.knees*.72);
   this.rotate(locals,'mixamorig:LeftForeArm',1,0,0,-profile.elbows);
   this.rotate(locals,'mixamorig:RightForeArm',1,0,0,-profile.elbows);
   if(p.role==='OL'||p.role==='DL'){
    // Load the line over the front foot. The center has a separate snap pose.
    if(p.index!==2){
     this.rotate(locals,'mixamorig:Spine',1,0,0,.27);
     this.rotate(locals,'mixamorig:Head',1,0,0,-.17);
    }
    this.rotate(locals,'mixamorig:LeftArm',0,0,1,-.10);
    this.rotate(locals,'mixamorig:RightArm',0,0,1,.10);
   }
  }
  if(phase!=='pre'&&!p.engaged&&!/tackle|hit|miss|break|slide|stumble|dive/.test(state)){
   this.rotate(locals,'mixamorig:Spine',1,0,0,profile.lean*speed);
   if(cutPose){
    this.rotate(locals,'mixamorig:Spine2',0,0,1,cutPose.bank);
    this.rotate(locals,'mixamorig:Spine',1,0,0,.13*cutPose.load);
    this.rotate(locals,'mixamorig:Head',0,0,1,-.60*cutPose.bank);
    if(!p.lookTarget&&!p.highPoint)this.rotate(locals,'mixamorig:Head',0,1,0,cutPose.look);
   }else this.rotate(locals,'mixamorig:Spine2',0,0,1,clamp(-(p.motion?.turn||0)*.045,-.16,.16)*speed);
   this.rotate(locals,'mixamorig:LeftArm',1,0,0,-profile.arm*beat*speed);
   this.rotate(locals,'mixamorig:RightArm',1,0,0,profile.arm*beat*speed);
  }
  if(state==='snap'||phase==='pre'&&p.index===2&&p.team===(p.offenseTeam??0)){
   const rise=state==='snap'?smooth(((p.actionT||0)-.25)/.75):0;
   const stance=state==='snap'?ROLE_STANCE_PROFILES.OL:null;
   locals[hips].t[1]-=(.23+(stance?.crouch||0))*(1-rise);this.rotate(locals,'mixamorig:Spine',1,0,0,(.65+(stance?.lean||0))*(1-rise));
  }else if(state==='receive-snap'){
   locals[hips].t[1]-=.075;
   this.rotate(locals,'mixamorig:Spine',1,0,0,.08);
   this.readyArms(locals,p);
  }else if(state==='qb-pocket'||state==='qb-drop'||state==='qb-climb'||state==='qb-rollout'){
   const climb=state==='qb-climb',rollout=state==='qb-rollout',drop=state==='qb-drop';
   locals[hips].t[1]-=.035;this.rotate(locals,'mixamorig:Spine',1,0,0,.055);this.rotate(locals,'mixamorig:LeftArm',0,0,1,-.17);this.rotate(locals,'mixamorig:RightArm',0,0,1,.17);this.rotate(locals,'mixamorig:LeftForeArm',1,0,0,-.22);this.rotate(locals,'mixamorig:RightForeArm',1,0,0,-.22);
   if(climb){this.rotate(locals,'mixamorig:Spine',1,0,0,.08);this.rotate(locals,'mixamorig:LeftUpLeg',1,0,0,-.12);this.rotate(locals,'mixamorig:RightUpLeg',1,0,0,-.12)}
   if(rollout){this.rotate(locals,'mixamorig:Spine2',0,0,1,-Math.sign(p.vx||1)*.13);this.rotate(locals,'mixamorig:Head',0,1,0,Math.sign(p.vx||1)*.12)}
   if(drop)this.rotate(locals,'mixamorig:Spine',1,0,0,-.035);
  }else if(state==='qb-scramble'){
   this.rotate(locals,'mixamorig:Spine',1,0,0,.14);this.rotate(locals,'mixamorig:Head',1,0,0,-.08);this.rotate(locals,'mixamorig:RightArm',0,0,1,.18);this.rotate(locals,'mixamorig:RightForeArm',1,0,0,-.48);
  }else if(state==='handoff'||state==='receive-handoff'){
   const exchange=state==='handoff'?1:-1;this.rotate(locals,'mixamorig:Spine',1,0,0,.10*pulse);this.rotate(locals,'mixamorig:LeftArm',1,0,0,-.24*pulse);this.rotate(locals,'mixamorig:RightArm',1,0,0,-.24*pulse);this.rotate(locals,'mixamorig:LeftForeArm',0,1,0,.24*exchange*pulse);this.rotate(locals,'mixamorig:RightForeArm',0,1,0,-.24*exchange*pulse);
  }else if(state==='pass-set'||state==='pass-anchor'){
   const setBeat=state==='pass-set'?Math.sin(pilotPhase):beat,reset=Math.cos(pilotPhase),left=setBeat*mirror;
   locals[hips].t[1]-=.105+Math.abs(setBeat)*.018;this.rotate(locals,'mixamorig:Spine',1,0,0,.18);this.rotate(locals,'mixamorig:LeftUpLeg',1,0,0,-.15-left*.045);this.rotate(locals,'mixamorig:RightUpLeg',1,0,0,-.15+left*.045);this.rotate(locals,'mixamorig:LeftLeg',1,0,0,.13+left*.035);this.rotate(locals,'mixamorig:RightLeg',1,0,0,.13-left*.035);this.rotate(locals,'mixamorig:LeftUpLeg',0,0,1,-.115);this.rotate(locals,'mixamorig:RightUpLeg',0,0,1,.115);this.rotate(locals,'mixamorig:LeftArm',1,0,0,-.30-reset*.055);this.rotate(locals,'mixamorig:RightArm',1,0,0,-.30+reset*.055);this.rotate(locals,'mixamorig:LeftForeArm',1,0,0,-.18);this.rotate(locals,'mixamorig:RightForeArm',1,0,0,-.18);
   if(state==='pass-anchor'){locals[hips].t[1]-=.045;this.rotate(locals,'mixamorig:Spine2',1,0,0,.08);}
  }else if(state==='drive-block'||state==='reach-block'||state==='climb-block'||state==='stalk-block'){
   const driveBeat=state==='drive-block'?Math.sin(pilotPhase):beat,leg=driveBeat*mirror;
   locals[hips].t[1]-=.09+Math.abs(driveBeat)*.022;this.rotate(locals,'mixamorig:Spine',1,0,0,state==='drive-block'?.31:.24);this.rotate(locals,'mixamorig:Spine2',0,0,1,mirror*driveBeat*.045);this.rotate(locals,'mixamorig:LeftUpLeg',1,0,0,-.13-leg*.085);this.rotate(locals,'mixamorig:RightUpLeg',1,0,0,-.13+leg*.085);this.rotate(locals,'mixamorig:LeftLeg',1,0,0,.12+leg*.065);this.rotate(locals,'mixamorig:RightLeg',1,0,0,.12-leg*.065);this.rotate(locals,'mixamorig:LeftShoulder',1,0,0,-.24-driveBeat*.045);this.rotate(locals,'mixamorig:RightShoulder',1,0,0,-.24+driveBeat*.045);this.rotate(locals,'mixamorig:LeftForeArm',1,0,0,-.16);this.rotate(locals,'mixamorig:RightForeArm',1,0,0,-.16);
   if(state==='reach-block')this.rotate(locals,'mixamorig:Spine2',0,0,1,(side||mirror)*.17);
   if(state==='climb-block'){this.rotate(locals,'mixamorig:Spine',1,0,0,.10);this.rotate(locals,'mixamorig:LeftArm',0,1,0,.16);this.rotate(locals,'mixamorig:RightArm',0,1,0,-.16);}
   if(state==='stalk-block'){locals[hips].t[1]+=.035;this.rotate(locals,'mixamorig:Spine',1,0,0,-.09);}
  }else if(state==='rush-engaged'||state==='shed'||state==='bull-rush'||state==='rush-rip'||state==='rush-swim'){
   this.rotate(locals,'mixamorig:Spine',1,0,0,.20);this.rotate(locals,'mixamorig:Spine2',0,0,1,mirror*.12);this.rotate(locals,mirror>0?'mixamorig:RightArm':'mixamorig:LeftArm',0,1,0,mirror*.34);this.rotate(locals,mirror>0?'mixamorig:RightForeArm':'mixamorig:LeftForeArm',1,0,0,-.22);
   if(state==='bull-rush'){locals[hips].t[1]-=.06;this.rotate(locals,'mixamorig:LeftShoulder',1,0,0,-.18);this.rotate(locals,'mixamorig:RightShoulder',1,0,0,-.18);}
   if(state==='rush-rip'){this.rotate(locals,mirror>0?'mixamorig:RightArm':'mixamorig:LeftArm',1,0,0,-.58);this.rotate(locals,'mixamorig:Spine2',0,0,1,mirror*.20)}
   if(state==='rush-swim'){this.rotate(locals,mirror>0?'mixamorig:LeftArm':'mixamorig:RightArm',1,0,0,-.92);this.rotate(locals,mirror>0?'mixamorig:LeftForeArm':'mixamorig:RightForeArm',1,0,0,-.34);this.rotate(locals,'mixamorig:Spine2',0,1,0,mirror*.18)}
  }else if(state==='rush'||state==='edge-rush'){
   const stride=Math.sin(pilotPhase),rip=Math.max(0,Math.sin(pilotPhase+.55)),edgeSide=side||mirror;
   this.rotate(locals,'mixamorig:Spine',1,0,0,state==='edge-rush'?.245:.16);this.rotate(locals,'mixamorig:Spine2',0,1,0,mirror*.055);
   if(state==='edge-rush'){locals[hips].t[1]-=.035;this.rotate(locals,'mixamorig:Spine2',0,0,1,edgeSide*(.18+.055*stride));this.rotate(locals,edgeSide>0?'mixamorig:RightArm':'mixamorig:LeftArm',1,0,0,-.48*rip);this.rotate(locals,edgeSide>0?'mixamorig:RightForeArm':'mixamorig:LeftForeArm',1,0,0,-.34*rip);this.rotate(locals,'mixamorig:LeftUpLeg',1,0,0,-stride*.10);this.rotate(locals,'mixamorig:RightUpLeg',1,0,0,stride*.10);}
  }else if(state==='coverage'||state==='coverage-pedal'||state==='coverage-break'){
   locals[hips].t[1]-=.065;this.rotate(locals,'mixamorig:Spine',1,0,0,.10);this.rotate(locals,'mixamorig:LeftArm',0,0,1,-.11);this.rotate(locals,'mixamorig:RightArm',0,0,1,.11);
   if(state==='coverage-pedal'){this.rotate(locals,'mixamorig:Spine',1,0,0,-.08);this.rotate(locals,'mixamorig:LeftUpLeg',0,0,1,-.08);this.rotate(locals,'mixamorig:RightUpLeg',0,0,1,.08);}
   if(state==='coverage-break')this.rotate(locals,'mixamorig:Spine2',0,0,1,clamp(-(p.motion?.turn||0)*.10,-.22,.22));
  }else if(state==='carry-run'){
   locals[hips].t[1]-=.025;this.rotate(locals,'mixamorig:Spine',1,0,0,.105);this.rotate(locals,'mixamorig:Spine2',1,0,0,.035);this.rotate(locals,'mixamorig:Head',1,0,0,-.045);
  }else if(state==='carry-sprint'){
   locals[hips].t[1]-=.045;this.rotate(locals,'mixamorig:Spine',1,0,0,.245);this.rotate(locals,'mixamorig:Spine2',1,0,0,.075);this.rotate(locals,'mixamorig:Head',1,0,0,-.095);this.rotate(locals,mirror>0?'mixamorig:LeftArm':'mixamorig:RightArm',1,0,0,-beat*.18);
  }else if(!cutPose&&(state==='route-cut'||state==='carry-cut')){
   const cut=clamp(-(p.motion?.turn||0)*.12,-.34,.34),plant=cut>=0?1:-1,plantWeight=state==='carry-cut'?pilotPhase:1;locals[hips].t[1]-=.085*plantWeight;this.rotate(locals,'mixamorig:Spine2',0,0,1,cut);this.rotate(locals,plant>0?'mixamorig:RightUpLeg':'mixamorig:LeftUpLeg',1,0,0,-Math.abs(cut)*1.15);this.rotate(locals,plant>0?'mixamorig:RightLeg':'mixamorig:LeftLeg',1,0,0,Math.abs(cut)*.78);this.rotate(locals,plant>0?'mixamorig:RightUpLeg':'mixamorig:LeftUpLeg',0,0,1,-plant*Math.abs(cut)*.42);this.rotate(locals,'mixamorig:Spine',1,0,0,.12*plantWeight);
  }
  if(state==='carry-run'||state==='carry-sprint'||state.startsWith('carry-')){
   const right=mirror>0,arm=right?'mixamorig:RightArm':'mixamorig:LeftArm',forearm=right?'mixamorig:RightForeArm':'mixamorig:LeftForeArm';this.rotate(locals,arm,0,0,1,right?.29:-.29);this.rotate(locals,arm,1,0,0,-.10);this.rotate(locals,forearm,1,0,0,-.78);this.rotate(locals,forearm,0,1,0,right?-.22:.22);this.rotate(locals,right?'mixamorig:LeftArm':'mixamorig:RightArm',1,0,0,-beat*(state==='carry-sprint'?.13:.09));
  }
  if(p.engaged){
   this.rotate(locals,'mixamorig:Spine',1,0,0,.08);
   this.rotate(locals,'mixamorig:LeftArm',1,0,0,-.14);
   this.rotate(locals,'mixamorig:RightArm',1,0,0,-.14);
  }
  if(state.startsWith('throw-')){
   const release=clamp(p.throwT||0,0,1),coil=Math.sin(Math.min(1,release/.58)*Math.PI),follow=smooth(clamp((release-.48)/.52,0,1)),lob=state==='throw-lob',touch=state==='throw-touch',away=state==='throw-away';
   this.rotate(locals,'mixamorig:Spine2',0,1,0,-.22*coil+.18*follow);this.rotate(locals,'mixamorig:RightArm',1,0,0,-(.48+(lob?.28:touch?.12:0))*coil);this.rotate(locals,'mixamorig:RightForeArm',1,0,0,-.48*coil+.30*follow);this.rotate(locals,'mixamorig:LeftArm',0,0,1,-.16*coil);if(away){this.rotate(locals,'mixamorig:Spine2',0,0,1,(side||mirror)*.22*coil);this.rotate(locals,'mixamorig:RightArm',0,1,0,-.20*coil)}
  }else if(!cutPose&&p.action==='juke'){
   this.rotate(locals,'mixamorig:Spine',0,0,1,-side*.24*pulse);
   this.rotate(locals,side>0?'mixamorig:RightUpLeg':'mixamorig:LeftUpLeg',1,0,0,-.42*pulse);this.rotate(locals,side>0?'mixamorig:RightLeg':'mixamorig:LeftLeg',1,0,0,.34*pulse);locals[hips].t[1]-=.12*pulse;
  }else if(p.action==='spin'){
   this.rotate(locals,'mixamorig:Spine',1,0,0,.14*pulse);this.rotate(locals,'mixamorig:LeftArm',0,0,1,-.24*pulse);this.rotate(locals,'mixamorig:RightArm',0,0,1,.24*pulse);this.rotate(locals,'mixamorig:LeftForeArm',1,0,0,-.42*pulse);this.rotate(locals,'mixamorig:RightForeArm',1,0,0,-.42*pulse);
  }else if(p.action==='truck'){
   this.rotate(locals,'mixamorig:Spine2',1,0,0,.24*pulse);
   this.rotate(locals,side>0?'mixamorig:RightShoulder':'mixamorig:LeftShoulder',1,0,0,-.30*pulse);
  }else if(p.action==='stiff-arm'){
   this.rotate(locals,'mixamorig:Spine2',0,0,1,-side*.16*pulse);this.rotate(locals,side>0?'mixamorig:RightArm':'mixamorig:LeftArm',1,0,0,-.82*pulse);this.rotate(locals,side>0?'mixamorig:RightForeArm':'mixamorig:LeftForeArm',1,0,0,.32*pulse);this.rotate(locals,side>0?'mixamorig:RightShoulder':'mixamorig:LeftShoulder',0,1,0,side*.24*pulse);
  }else if(p.action==='hurdle'){
   this.rotate(locals,'mixamorig:LeftUpLeg',1,0,0,-.72*pulse);
   this.rotate(locals,'mixamorig:RightUpLeg',1,0,0,-.72*pulse);
   this.rotate(locals,'mixamorig:LeftLeg',1,0,0,1.02*pulse);
   this.rotate(locals,'mixamorig:RightLeg',1,0,0,1.02*pulse);
  }else if(p.action==='break-tackle'){
   if(this.fieldMotion&&p.hasBall){
    const load=smooth((p.actionT||0)/.19)*(1-smooth(((p.actionT||0)-.27)/.53));
    this.rotate(locals,'mixamorig:Spine',1,0,0,.23*load);
    this.rotate(locals,'mixamorig:Spine2',0,1,0,-(side||1)*.34*load);
    this.rotate(locals,'mixamorig:Head',0,1,0,(side||1)*.24*load);
    this.rotate(locals,'mixamorig:Head',1,0,0,-.18*load);
   }
   this.rotate(locals,'mixamorig:Spine2',0,0,1,(side||1)*.28*pulse);
   this.rotate(locals,'mixamorig:LeftShoulder',1,0,0,-.24*pulse);
   this.rotate(locals,'mixamorig:RightShoulder',1,0,0,-.24*pulse);
  }else if(p.action==='miss'){
   this.rotate(locals,'mixamorig:Spine',1,0,0,.34*pulse);
   this.rotate(locals,'mixamorig:Spine2',0,0,1,(side||1)*.30*pulse);
  }else if(p.action==='stumble'){
   locals[hips].t[1]-=.10*pulse;this.rotate(locals,'mixamorig:Spine',1,0,0,.30*pulse);this.rotate(locals,'mixamorig:Spine2',0,0,1,(side||1)*.18*pulse);
  }else if(p.action==='wrap'||p.action==='gang'){
   const contact=clamp(p.actionT||0,0,1),reach=smooth(clamp(contact/.42,0,1)),clasp=smooth(clamp((contact-.22)/.42,0,1)),finish=smooth(clamp((contact-.56)/.44,0,1)),low=p.action==='gang'?.16:.10;locals[hips].t[1]-=low*reach+.06*finish;this.rotate(locals,'mixamorig:Spine',1,0,0,.30*reach-.08*finish);this.rotate(locals,'mixamorig:LeftArm',0,1,0,.56*reach-.22*clasp);this.rotate(locals,'mixamorig:RightArm',0,1,0,-.56*reach+.22*clasp);this.rotate(locals,'mixamorig:LeftArm',1,0,0,-.34*reach);this.rotate(locals,'mixamorig:RightArm',1,0,0,-.34*reach);this.rotate(locals,'mixamorig:LeftForeArm',1,0,0,-.52*clasp);this.rotate(locals,'mixamorig:RightForeArm',1,0,0,-.52*clasp);this.rotate(locals,'mixamorig:LeftUpLeg',1,0,0,-.14*reach);this.rotate(locals,'mixamorig:RightUpLeg',1,0,0,-.14*reach);
  }else if(p.action==='dive'){
   const launch=smooth(clamp((p.actionT||0)/.48,0,1)),finish=smooth(clamp(((p.actionT||0)-.48)/.52,0,1));this.rotate(locals,'mixamorig:Spine',1,0,0,.42*launch-.18*finish);this.rotate(locals,'mixamorig:LeftArm',1,0,0,-.62*launch);this.rotate(locals,'mixamorig:RightArm',1,0,0,-.62*launch);this.rotate(locals,'mixamorig:LeftUpLeg',1,0,0,.24*launch);this.rotate(locals,'mixamorig:RightUpLeg',1,0,0,-.28*launch);locals[hips].t[1]+=.12*launch-.18*finish;
  }else if(p.action==='big-hit'){
   this.rotate(locals,'mixamorig:Spine',1,0,0,.34*pulse);this.rotate(locals,side>=0?'mixamorig:RightShoulder':'mixamorig:LeftShoulder',1,0,0,-.42*pulse);this.rotate(locals,'mixamorig:Head',1,0,0,-.10*pulse);
  }else if(p.action==='slide'){
   locals[hips].t[1]-=.28*pulse;this.rotate(locals,'mixamorig:Spine',1,0,0,-.20*pulse);this.rotate(locals,'mixamorig:LeftLeg',1,0,0,.34*pulse);this.rotate(locals,'mixamorig:RightLeg',1,0,0,.34*pulse);
  }
  if(p.fallen){
   locals[hips].t[1]-=contactBodyPose(p).kneel;
   if(p.contactRole==='tackler'){
    const settle=smooth(((p.actionT||0)-.30)/.60);
    locals[hips].t[1]-=.24*settle;
    this.rotate(locals,'mixamorig:LeftUpLeg',1,0,0,-.45*settle);this.rotate(locals,'mixamorig:RightUpLeg',1,0,0,-.30*settle);
    this.rotate(locals,'mixamorig:LeftLeg',1,0,0,.65*settle);this.rotate(locals,'mixamorig:RightLeg',1,0,0,.80*settle);
   }
   const fold=Math.sin(clamp(p.actionT||0,0,1)*Math.PI)*.48+.25;
   this.rotate(locals,'mixamorig:LeftLeg',1,0,0,fold);
   this.rotate(locals,'mixamorig:RightLeg',1,0,0,fold*.65);
  }
  if(p.action==='kick'){
   const t=clamp(p.actionT||0,0,1),swing=t<.45?-.65*Math.sin(t/.45*Math.PI):1.15*Math.sin((t-.45)/.55*Math.PI);
   this.rotate(locals,'mixamorig:RightUpLeg',1,0,0,-swing);
   this.rotate(locals,'mixamorig:RightLeg',1,0,0,Math.max(0,-swing)*.8);
   this.rotate(locals,'mixamorig:Spine2',0,1,0,swing*.12);
   this.readyArms(locals,p);
  }
  if(p.action==='hold-kick'){
   locals[hips].t[1]-=.48;
   this.rotate(locals,'mixamorig:LeftUpLeg',1,0,0,-1.15);
   this.rotate(locals,'mixamorig:LeftLeg',1,0,0,1.50);
   this.rotate(locals,'mixamorig:RightLeg',1,0,0,1.4);
   this.rotate(locals,'mixamorig:Spine',1,0,0,.28);
   this.readyArms(locals,{...p,engaged:true});
  }
  if(this.fieldMotion&&!p.highPoint&&!p.fallen&&(p.motion?.lookYaw||p.motion?.pitchAim)){
   const {lookYaw:yaw,pitchAim:pitch}=p.motion;
   this.rotate(locals,'mixamorig:Spine2',0,1,0,.36*yaw);
   this.rotate(locals,'mixamorig:Head',0,1,0,.64*yaw);
   this.rotate(locals,'mixamorig:Head',1,0,0,-pitch);
  }
  if(p.highPoint){
   const {turn,side,deep}=p.highPoint;
   this.rotate(locals,'mixamorig:Spine2',0,1,0,side*turn*(deep?.83:.61));
   this.rotate(locals,'mixamorig:Head',0,1,0,side*turn*.91);
   this.rotate(locals,'mixamorig:Head',1,0,0,-(deep?.17:.37)*turn);
  }
  if(p.catchT>0){
   const catchPulse=Math.sin(clamp(1-p.catchT/.45,0,1)*Math.PI),style=p.catchStyle||'rac';
   if(style==='aggressive'){
    this.rotate(locals,'mixamorig:LeftArm',1,0,0,-.78*catchPulse);this.rotate(locals,'mixamorig:RightArm',1,0,0,-.78*catchPulse);
    const hips=this.joints[0];locals[hips].t[1]+=.18*catchPulse;
   }else if(style==='secure'){
    this.rotate(locals,'mixamorig:LeftForeArm',0,1,0,.32*catchPulse);this.rotate(locals,'mixamorig:RightForeArm',0,1,0,-.32*catchPulse);
    this.rotate(locals,'mixamorig:Spine',1,0,0,.13*catchPulse);
   }else this.rotate(locals,'mixamorig:Spine2',1,0,0,-.12*catchPulse);
  }
  if(p.reactionT>0){
   const reaction=Math.sin(clamp(p.reactionT,0,1)*Math.PI);
   this.rotate(locals,'mixamorig:Spine2',0,0,1,(p.reactionSide||1)*.24*reaction);
   this.rotate(locals,'mixamorig:Head',0,1,0,-(p.reactionSide||1)*.15*reaction);
  }
 }
 blendLocals(p,locals,time,state){
  const previous=this.poseStates.get(p.index),fresh=!previous||previous.actor!==p||time<previous.time||time-previous.time>.3;
  if(fresh){this.poseStates.set(p.index,{actor:p,time,state,fromState:state,locals,fromLocals:locals,stateStarted:time,transitioning:false});return locals}
  let entry=previous;if(previous.state!==state)entry={actor:p,time,state,fromState:previous.state,locals:previous.locals,fromLocals:previous.locals,stateStarted:time,transitioning:true};
  if(!entry.transitioning){this.poseStates.set(p.index,{...entry,time,locals});return locals}
  const rate=meshyTransitionRate(entry.fromState,state),progress=smooth(clamp((time-entry.stateStarted)*rate/2.4,0,1)),blended=locals.map((node,index)=>({t:lerpArray(entry.fromLocals[index].t,node.t,progress),r:slerp(entry.fromLocals[index].r,node.r,progress),s:lerpArray(entry.fromLocals[index].s,node.s,progress)})),transitioning=progress<1;
  this.poseStates.set(p.index,{...entry,actor:p,time,state,locals:blended,transitioning});return blended;
 }
 poseFor(p,phase,time){
  const choice=this.choose(p,phase,time);
  const cut=this.fieldMotion&&FIELD_STRIDES.has(choice.state)&&!p.fallen&&!p.engaged?runnerCut(p):null;
  const receiving=cut&&choice.state.startsWith('catch-')&&p.hasBall;
  const throwing=this.fieldMotion&&choice.state.startsWith('throw-');
  const setting=throwing||this.fieldMotion&&(choice.state==='qb-pocket'||choice.state==='qb-drop');
  const stride=receiving?this.poseLocals(MESHY_CLIPS.run,referenceRunPhase(p)*this.clips[MESHY_CLIPS.run].duration)
   :setting?this.poseLocals(MESHY_CLIPS.rest,0):this.poseLocals(choice.base,choice.baseTime);
  let locals=setting||choice.overlay===null?stride:this.mixLocals(stride,this.poseLocals(choice.overlay,choice.overlayTime),choice.overlayWeight);
  if(cut){
   // The block overlay is for the pads. Keep its footwork out of the run.
   this.strideJoints??=['Hips','LeftUpLeg','RightUpLeg','LeftLeg','RightLeg','LeftFoot','RightFoot','LeftToeBase','RightToeBase'].map(name=>this.namedNodes['mixamorig:'+name]);
   for(const i of this.strideJoints)locals[i]=stride[i];
  }
  // Remove excessive source-root bob before adding intentional football
  // crouches, catches and skills. This keeps feet believable on mobile.
  const hips=this.joints[0],baseY=this.base[hips].t[1],profile=ROLE_MOTION_PROFILES[p.role]||ROLE_MOTION_PROFILES.LB;locals[hips].t[1]=baseY+clamp(locals[hips].t[1]-baseY,-.10,.14)*profile.root;
  this.applyFootballPose(locals,p,phase,time,choice.state,cut);
  const presence=playerPresence(p,phase,time+(this.cadence||0));
  this.rotate(locals,'mixamorig:Spine2',1,0,0,presence.breath);
  this.rotate(locals,'mixamorig:Head',0,1,0,presence.scan);
  this.rotate(locals,'mixamorig:Head',1,0,0,presence.nod);
  if(p.engaged){
   for(const i of this.joints)locals[i]={t:[...this.base[i].t],r:[...this.base[i].r],s:[...this.base[i].s]};
   locals[hips].t[1]-=p.team===(p.offenseTeam??0)?.19:.23;
   this.rotate(locals,'mixamorig:Spine',1,0,0,p.blockStyle==='pass-anchor'?.16:.26);
   if(this.fieldMotion&&Number.isInteger(p.engagedWith)){
    // Shift over the loaded knee and turn the pads into the defender.
    // The leg solve immediately below keeps the cleats under the hips.
    const {drive,turn}=blockLeverage(p,time);
    locals[hips].t[1]-=.042*Math.abs(drive);
    locals[hips].t[2]+=.073*drive;
    locals[hips].t[0]+=.16*turn;
    this.rotate(locals,'mixamorig:Spine',1,0,0,.11*drive);
    this.rotate(locals,'mixamorig:Spine2',0,1,0,turn);
    this.rotate(locals,'mixamorig:Spine2',0,0,1,-.55*turn);
    this.rotate(locals,'mixamorig:Head',1,0,0,-.08*drive);
    this.rotate(locals,'mixamorig:Head',0,1,0,-.55*turn);
   }else this.rotate(locals,'mixamorig:Spine2',0,1,0,Math.sin(time*4+p.index)*.055);
  }
  const atLine=this.fieldMotion&&phase==='pre'&&choice.state==='pre'&&p.index!==2&&!p.engaged&&!p.fallen;
  const ready=atLine?lineStance(p,this.cadence||0):null;
  if(ready){
   locals[hips].t[1]-=ready.drop;
   this.rotate(locals,'mixamorig:Spine',1,0,0,ready.lean);
   this.rotate(locals,'mixamorig:Head',1,0,0,-ready.lean*.84);
   this.rotate(locals,'mixamorig:Head',0,1,0,ready.scan);
   this.rotate(locals,'mixamorig:Spine2',0,1,0,ready.turn);
  }
  const recovering=this.fieldMotion&&p.fallen&&p.action==='get-up'&&p.recoveryRole;
  if(p.fallen&&(p.contactRole||recovering))this.contactPose(locals,p);
  else if(setting&&!p.fallen&&!p.engaged)this.passingPose(locals,p,time);
  else if(phase==='pre'||p.engaged||['snap','receive-snap'].includes(p.action))this.plantLegs(locals,p,time,ready?.feet);
  if((phase==='pre'||p.engaged||p.fallen||choice.state==='idle'||choice.state==='qb-pocket')&&!p.ballTarget&&!p.blockHands&&!recovering&&!(p.fallen&&p.contactRole))this.readyArms(locals,p,p.fallen);
  if(ready&&!p.ballTarget){
   this.reachArm(locals,'Left',ready.hands.Left);
   this.reachArm(locals,'Right',ready.hands.Right);
  }
  if(this.fieldMotion&&!p.fallen&&!p.engaged&&phase!=='pre'&&phase!=='snap'){
   const m=p.motion;
   if(m&&m.speed>1.5){
    const shift=cut?0:clamp(m.bank||0,-.2,.2),lean=clamp(m.lean||0,-.1,.12);
    this.rotate(locals,'mixamorig:Spine',0,0,1,shift*.6);
    this.rotate(locals,'mixamorig:Head',0,0,1,-shift*.55);
    this.rotate(locals,'mixamorig:Spine',1,0,0,lean*.75);
    this.rotate(locals,'mixamorig:Head',1,0,0,-lean*.42);
    locals[hips].t[1]-=.18*Math.abs(shift);
   }
  }
  locals=this.blendLocals(p,locals,time,choice.state);
  // Running states use the very same distance phase. Blending from the
  // previous frozen leg pose here would drag the cleats through every cut.
  if(cut&&FIELD_STRIDES.has(this.poseStates.get(p.index)?.fromState)){
   for(const i of this.strideJoints)locals[i]=stride[i];
  }
  if(this.fieldMotion&&['run','pass','flight','handoff'].includes(phase)&&
    (p.hasBall||p.receiving||p.role==='RB'||p.role==='WR'||p.role==='DB'||p.role==='LB')){
   if(!setting)this.supportFoot(locals,p,time,cut);
   else this.plants?.delete(p);
  }else this.plants?.delete(p);
  return locals;
 }
 bonesFor(p,phase,time,prepared=null){
  const locals=prepared||this.poseFor(p,phase,time),hips=this.joints[0];
  // Apply interaction targets after the transition blend so hands track the
  // ball/body this frame rather than trailing a cached generic animation.
  this.interactionArms(locals,p);
  // The source scan reads slightly mascot-like at gameplay distance. A subtle
  // head correction restores football proportions without changing the mesh.
  const proportionHead=this.namedNodes['mixamorig:Head'];if(Number.isInteger(proportionHead))locals[proportionHead].s=locals[proportionHead].s.map(value=>value*.92);
  // Strip locomotion from source clips. Engaged players instead start in
  // bind pose and must keep the weight shift used by the two pad targets.
  if(!(this.fieldMotion&&p.engaged&&Number.isInteger(p.engagedWith)&&!p.fallen)){
   locals[hips].t[0]=this.base[hips].t[0];locals[hips].t[2]=this.base[hips].t[2];
  }
  const world=new Array(locals.length),resolve=index=>world[index]||(world[index]=this.parents[index]<0?compose(locals[index].t,locals[index].r,locals[index].s):mul(resolve(this.parents[index]),compose(locals[index].t,locals[index].r,locals[index].s)));
  const left=this.namedNodes['mixamorig:LeftHand'],right=this.namedNodes['mixamorig:RightHand'],leftForearm=this.namedNodes['mixamorig:LeftForeArm'],rightForearm=this.namedNodes['mixamorig:RightForeArm'],chest=this.namedNodes['mixamorig:Spine2'],head=this.namedNodes['mixamorig:Head'];this.handTransforms.set(p.index,{hips:resolve(hips),head:Number.isInteger(head)?resolve(head):null,left:Number.isInteger(left)?resolve(left):null,right:Number.isInteger(right)?resolve(right):null,leftForearm:Number.isInteger(leftForearm)?resolve(leftForearm):null,rightForearm:Number.isInteger(rightForearm)?resolve(rightForearm):null,chest:Number.isInteger(chest)?resolve(chest):null});
  if(p.gameAthlete&&this.fieldCharacter){
   this.customPose={index:p.index,joint:name=>resolve(this.namedNodes['mixamorig:'+name])};
  }
  const supportNames=p.fallen?landingSupports:[['LeftFoot',.065],['RightFoot',.065],['LeftToeBase',.04],['RightToeBase',.04]];this.supports.set(p.index,supportNames.map(([name,radius])=>({point:pointFromMatrix(resolve(this.namedNodes['mixamorig:'+name])),radius})));
  this.frameModels.delete(p.index);
  const bones=new Float32Array(this.joints.length*16);this.joints.forEach((joint,i)=>bones.set(mul(resolve(joint),this.inverseBind.subarray(i*16,i*16+16)),i*16));return bones;
 }
 modelFor(p){
  const cached=this.frameModels.get(p.index);if(cached?.actor===p)return cached.model;
  const builds={OL:[1.14,1.025,1.09],DL:[1.12,1.035,1.10],QB:[1.015,.995,1.04],RB:[1.07,.976,1.06],WR:[.94,1.015,.94],TE:[1.07,1.045,1.05],LB:[1.075,1.025,1.06],DB:[.93,1,.94]},build=builds[p.role]||[1,1,1],variation=1+((p.index%5)-2)*.006;
  let lift=0,pitch=0,roll=0,yaw=0;if(p.action==='hurdle')lift=Math.sin((p.actionT||0)*Math.PI)*.68;if(p.action==='truck')pitch=.29*Math.sin((p.actionT||0)*Math.PI);if(!this.fieldMotion&&p.action==='juke')roll=-(p.actionSide||0)*.22*Math.sin((p.actionT||0)*Math.PI);if(p.action==='spin')yaw=(p.actionSide||1)*(this.fieldMotion?smooth(p.actionT||0):p.actionT||0)*Math.PI*2;
  if(p.highPoint&&!p.highPoint.deep&&!p.scoreDive){
   const load=p.highPoint.reach;
   lift+=.115*load*load;
  }
  if(p.scoreDive&&!p.scoreRecovering){
   // The reach is already airborne. Trace one arc to the shoulder impact.
   const launch=p.scoreLaunch||0;
   const air=launch?clamp(p.actionT/.82,0,1):clamp((p.actionT-.13)/.69,0,1);
   lift=(1-air)*(launch+(.29-launch*.5)*4*air);
  }
  if(p.action==='break-tackle')roll+=(p.actionSide||1)*.18*Math.sin((p.actionT||0)*Math.PI);if(p.action==='miss')pitch+=.34*Math.sin((p.actionT||0)*Math.PI);if(p.engaged)pitch+=.11;if(p.reactionT>0)roll+=(p.reactionSide||1)*.12*Math.sin(clamp(p.reactionT,0,1)*Math.PI);
  const body=contactBodyPose(p),articulated=p.fallen&&(p.contactRole||this.fieldMotion&&p.action==='get-up'&&p.recoveryRole),fall=articulated?0:body.pitch,fallRoll=articulated?0:body.roll;
  const heading=contactFacing(p);
  const basis=mul(ry(heading+yaw),mul(rx(fall+pitch),mul(rz(roll+fallRoll),scale(1.17*build[0]*variation,1.17*build[1]/variation,1.17*build[2]*variation))));
  const supports=this.supports.get(p.index),floor=supports?.length?Math.min(...supports.map(s=>pointFromMatrix(basis,s.point)[1]-s.radius)):0;
  const model=mul(translate(p.x,lift+(p.fallen?.025:.008)-floor,p.z),basis);this.frameModels.set(p.index,{actor:p,model});return model;

 }
 geometryFor(p){
  if(!this.runnerMesh||p.gameAthlete)return this;
  const homeRunner=this.runnerPrototype&&p.role==='RB'&&!p.team;
  const skillPlayer=this.skillPlayerPrototype&&!p.gameGear&&(p.role==='WR'||p.role==='DB');
  return homeRunner||skillPlayer?this.runnerMesh:this;
 }
 // Both levels share the exact vertex attributes, skinning matrices and
 // textures. Keep full detail on ball carriers and their point of contact.
 drawPlayerMesh(mesh,p,shadow=false){
  const gl=this.gl;
  gl.bindVertexArray(mesh.vao);
  if(mesh===this&&this.distanceBuffer){
   const eye=this.renderer.eye;
   const d2=(eye[0]-p.x)**2+(eye[2]-p.z)**2;
   if(this.fieldMotion&&!p.hasBall&&!p.contactRole&&!p.receiving&&d2>(shadow?25:81)){
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.distanceBuffer);
    gl.drawElements(gl.TRIANGLES,this.distanceCount,gl.UNSIGNED_SHORT,0);
    if(shadow)this.distantShadows++;else this.distantPlayers++;
    return;
   }
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.indexBuffer);
  }
  gl.drawElements(gl.TRIANGLES,mesh.indexCount,mesh.indexType,0);
 }
 soleOcclusion(actors){
  const r=this.renderer;
  for(const p of actors){
   if((p.x-r.eye[0])**2+(p.z-r.eye[2])**2>24*24)continue;
   const root=this.modelFor(p),contacts=this.supports.get(p.index)||[];
   const soft=(x,z,w,h,strength)=>{
    if(strength<.025)return;
    const shape=mul(translate(x,.031,z),mul(ry(p.heading),scale(w,1,h)));
    r.add('plane',shape,[.01,.017,.038,strength],'shadow',true);
   };
   // Multi-bank lights create a wider soft shadow around the contact core.
   soft(p.x+.26,p.z+.16,2.38,1.46,.18);
   soft(p.x-.25,p.z-.12,1.58,1.14,.12);
   for(let i=0;i<contacts.length;i++){
    const {point,radius}=contacts[i],v=pointFromMatrix(root,point),gap=Math.max(0,v[1]-radius-.025);
    if(gap>.38)continue;
    const t=1-smooth(gap/.38);
    soft(v[0],v[2],.38+gap,.49+gap,.64*t);
   }
  }
 }
 queueShadows(actors,phase,time){
  if(!this.ready)return false;this.phase=phase;this.frameBones=new Map();this.frameModels.clear();
  this.distantPlayers=this.distantShadows=0;
  if(this.fieldMotion&&this.distanceIndices){
   const gl=this.gl;
   this.distanceBuffer=gl.createBuffer();
   if(this.distanceBuffer){
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.distanceBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,this.distanceIndices,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.indexBuffer);gl.bindVertexArray(null);
    this.distanceCount=this.distanceIndices.length;
   }
   this.distanceIndices=null;
  }
  // Resolve both bodies before reaching: opposing hands must use this frame's
  // chest, independent of roster/render order. Reuse the prepared poses below.
  const prepared=new Map();
  for(const p of actors){if(!p.engaged)continue;const locals=this.poseFor(p,phase,time);prepared.set(p.index,locals);
   this.handTransforms.set(p.index,{chest:this.worldPose(locals,this.namedNodes['mixamorig:Spine2'])});
   this.supports.set(p.index,[['LeftFoot',.065],['RightFoot',.065],['LeftToeBase',.04],['RightToeBase',.04]].map(([name,radius])=>({point:pointFromMatrix(this.worldPose(locals,this.namedNodes['mixamorig:'+name])),radius})));
  }
  // Resolve the runner first, then wrap around his actual ribs in this frame.
  // A guessed point above the actor origin drifts away as the body turns down.
  for(const p of actors.filter(p=>p.contactRole!=='tackler')){
   const other=p.engaged&&actors[p.engagedWith],chest=other&&this.handTransforms.get(other.index)?.chest;
   if(chest){
    const pads=mul(this.modelFor(other),chest),phase=this.fieldMotion?blockLeverage(p,time).phase:time*(4.2+(p.index%3)*.19)+p.index*.83;
    p.blockHands=[-1,1].map(side=>{
     const reset=Math.max(0,Math.sin(phase+side*Math.PI/2))**3;
     const swim=p.blockStyle==='rush-swim'&&side===1,rip=p.blockStyle==='rush-rip'&&side===-1;
     // Clear the outside pad with one hand. The other keeps its purchase.
     const flare=this.fieldMotion&&(swim||rip)?.105*reset:0;
     return pointFromMatrix(pads,[side*(.19+flare),swim?.10+.20*reset:rip?-.22+.18*reset:-.10-.07*reset,.14+.06*reset]);
    });
   }else p.blockHands=null;
   this.frameBones.set(p.index,this.bonesFor(p,phase,time,prepared.get(p.index)));
  }
  for(const p of actors.filter(p=>p.contactRole==='tackler')){
   const runner=actors.find(a=>a.index===p.contactWith),chest=runner&&this.handTransforms.get(runner.index)?.chest;
   if(chest){const model=this.modelFor(runner),ribs=pointFromMatrix(mul(model,chest)),hips=pointFromMatrix(mul(model,this.handTransforms.get(runner.index).hips)),center=ribs.map((v,i)=>v*.7+hips[i]*.3),heading=runner.fallHeading??runner.heading??0;
    const clasp=smooth(((p.actionT||0)-.06)/.26),width=.34-.12*clasp;
    p.contactHands=this.fieldMotion?wrapTargets(p,runner,ribs,hips):[-1,1].map(side=>[center[0]+Math.cos(heading)*side*width,center[1]-(p.contactVariant==='low-wrap'?.20:0),center[2]-Math.sin(heading)*side*width]);
   }else p.contactHands=null;
   this.frameBones.set(p.index,this.bonesFor(p,phase,time,prepared.get(p.index)));
  }
  // Pose, ground support, ball and labels must use this frame even when the
  // mobile renderer has disabled shadow maps.
  if(!this.renderer.shadowAvailable)return false;
  this.renderer.queueShadowCaster(lightVP=>{const gl=this.gl;gl.useProgram(this.depthProgram);gl.bindVertexArray(this.vao);gl.uniformMatrix4fv(this.depthUniforms.lightVP,false,lightVP);for(const p of actors){gl.uniform1f(this.depthUniforms.buildMass,this.enhancedUniformMaterials?formationBuild(p):0);gl.uniformMatrix4fv(this.depthUniforms.model,false,this.modelFor(p));gl.uniformMatrix4fv(this.depthUniforms.bones,false,this.frameBones.get(p.index));this.drawPlayerMesh(this.geometryFor(p),p,true)}gl.bindVertexArray(null);return actors.length});return true;
 }
 draw(actors,phase,time){if(!this.ready)return false;this.phase=phase;const gl=this.gl;this.lastStates=actors.map(p=>meshyAnimationState(p,phase));gl.useProgram(this.program);gl.bindVertexArray(this.vao);gl.uniformMatrix4fv(this.uniforms.vp,false,this.renderer.vp);gl.uniform3fv(this.uniforms.eye,this.renderer.eye);for(let i=0;i<3;i++){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,this.textures[i])}gl.uniform1i(this.uniforms.baseMap,0);gl.uniform1i(this.uniforms.normalMap,1);gl.uniform1i(this.uniforms.ormMap,2);gl.uniform1i(this.uniforms.numberMap,3);gl.uniform1i(this.uniforms.enhancedUniformMaterials,this.enhancedUniformMaterials?1:0);gl.uniform1i(this.uniforms.softenRoster,this.softenRoster?1:0);gl.disable(gl.BLEND);gl.depthMask(true);
  // Reuse the field shadow atlas only when this tier rendered it.
  const bank=this.enhancedUniformMaterials&&this.renderer.shadowAvailable;
  gl.uniformMatrix4fv(this.uniforms.bankVP,false,this.renderer.lightVP);
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_2D,bank?this.renderer.shadowTexture:this.renderer.neutralShadow);
  gl.uniform1i(this.uniforms.bankDepth,4);
  gl.uniform1f(this.uniforms.bankSize,bank?this.renderer.shadowSize:0);
  const custom=this.fieldCharacter&&this.customPose;
  let chosen=null;this.runnerDraws=0;
  for(const p of actors){
   if(p.gameAthlete&&custom&&custom.index===p.index){chosen=p;continue;}
   // Pose and shadow data above remain available to contacts off camera.
   if(this.fieldMotion&&!p.hasBall&&this.renderer.inView&&!this.renderer.inView(p.x,1.08,p.z,p.fallen?2.6:2.15))continue;
   const gear=sanitizeGameGear(p.gameGear);for(const key of Object.keys(gear))gl.uniform4fv(this.uniforms['gear'+key[0].toUpperCase()+key.slice(1)],gearColor(gear[key],p.kitPrimary));const number=this.renderer.textures.get('meshy-number-'+jerseyIdentityKey(p));gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,number||this.textures[0]);gl.uniform1f(this.uniforms.hasNumber,number?1:0);const rgb=value=>[1,3,5].map(i=>parseInt((value||'#000000').slice(i,i+2),16)/255);gl.uniform1f(this.uniforms.customKit,p.kitJersey?1:0);gl.uniform3fv(this.uniforms.kitColor,rgb(p.kitJersey));gl.uniform3fv(this.uniforms.kitTrim,rgb(p.kitTrim));gl.uniform3fv(this.uniforms.kitPrimary,rgb(p.kitPrimary));const model=this.modelFor(p);
   gl.uniform1f(this.uniforms.buildMass,this.enhancedUniformMaterials?formationBuild(p):0);
   const dimensions=p.gameAthlete&&gameAthleteScale(p.gameAthlete);
   gl.uniformMatrix4fv(this.uniforms.model,false,dimensions?mul(model,scale(dimensions.width,dimensions.height,dimensions.width)):model);gl.uniformMatrix4fv(this.uniforms.bones,false,this.frameBones?.get(p.index)||this.bonesFor(p,phase,time)); gl.uniform1f(this.uniforms.rival,p.team?1:0);gl.uniform1f(this.uniforms.controlled,p.hasBall?1:0);gl.uniform1f(this.uniforms.playerSeed,((p.index*37+p.team*11)%17)/16);const mesh=this.geometryFor(p),authored=mesh===this.runnerMesh;gl.uniform1i(this.uniforms.authoredRunner,authored?1:0);this.drawPlayerMesh(mesh,p);if(authored)this.runnerDraws++;this.renderer.drawCalls++}
  this.frameBones=null;gl.bindVertexArray(null);
  this.fieldCharacterDraws=0;
  if(chosen)this.fieldCharacterDraws=this.fieldCharacter.draw(this.modelFor(chosen),custom.joint,!chosen.fallen&&chosen.action!=='hurdle');
  this.customPose=null;
  return true;
 }
 ballAnchor(p){
  const phase=arguments[1]||this.phase||'run';if(!this.ready||!p)return null;const hands=this.handTransforms.get(p.index);if(!hands)return null;
  const model=this.modelFor(p),worldPoint=(matrix,offset=[0,0,0])=>pointFromMatrix(mul(model,matrix),offset),between=(a,b,t)=>a.map((value,index)=>value+(b[index]-value)*t),normal=(a,b)=>{const v=b.map((value,index)=>value-a[index]),length=Math.hypot(...v)||1;return v.map(value=>value/length)};
  const left=hands.left&&worldPoint(hands.left),right=hands.right&&worldPoint(hands.right),chest=hands.chest&&worldPoint(hands.chest,[0,.055,-.015]);
  if(this.fieldMotion&&left&&right&&((p.role==='QB'&&p.throwT>0)||p.scoreSalute)){
   const salute=p.scoreSalute,hand=salute&&p.actionSide>0?left:right;
   const lift=salute?smooth((p.actionT||0)/.27):0;
   const center=salute?[hand[0]-p.actionSide*.09*(1-lift)*Math.cos(p.heading),hand[1]+.018+.062*lift,
    hand[2]+p.actionSide*.09*(1-lift)*Math.sin(p.heading)]:between(between(left,right,.5),hand,smooth(p.throwT/.22));
   const axis=salute?[0,1,0]:[Math.sin(p.heading),0,Math.cos(p.heading)];
   return {center,a:center.map((v,i)=>v-axis[i]*.16),b:center.map((v,i)=>v+axis[i]*.16),hand:hand===left?'left':'right'};
  }
  if(p.scoreDive&&left&&right&&!p.highPoint?.reach){
   const side=p.actionSide||1,inside=side>0?left:right,grip=between(left,right,.5);
   // While the free hand posts, the ball remains in the other arm.
   const roll=p.scoreRecovering?1:smooth((p.actionT-.29)/.45);
   // Follow the carrying hand all the way while the other palm is on the turf.
   const post=smooth(((p.scoreRise||0)-.025)/.19)*(1-smooth(((p.scoreRise||0)-.40)/.4));
   const center=between(grip,inside,.48*roll+.52*post);
   center[1]=Math.max(.165,center[1]+.018*roll);
   const across=[Math.cos(p.heading),0,-Math.sin(p.heading)];
   const axis=normal([0,0,0],between(normal(right,left),across,roll));
   const a=center.map((v,i)=>v-axis[i]*.155),b=center.map((v,i)=>v+axis[i]*.175);
   return {center,a,b,hand:roll>=.98?(side>0?'left':'right'):'both'};
  }
  if((p.highPoint?.reach>0||p.role==='QB'&&['pre','pass','handoff'].includes(phase))&&left&&right){const grip=between(left,right,.5),center=chest?between(grip,chest,p.highPoint?.reach>0?.04:.18):grip,axis=normal(left,right),a=center.map((value,index)=>value-axis[index]*.155),b=center.map((value,index)=>value+axis[index]*.175);return{center,a,b,hand:'both'}}
  const carryRight=(p.index+p.team)%2===1,handMatrix=(carryRight?hands.right:hands.left)||(carryRight?hands.left:hands.right),forearmMatrix=(carryRight?hands.rightForearm:hands.leftForearm)||(carryRight?hands.leftForearm:hands.rightForearm);if(!handMatrix)return null;
  const hand=worldPoint(handMatrix),elbow=forearmMatrix?worldPoint(forearmMatrix):null,axis=elbow?normal(elbow,hand):normal(worldPoint(handMatrix,[0,0,-.2]),worldPoint(handMatrix,[0,0,.2]));
  // The palm covers the front tip; the belly rests outside the forearm.
  // Project the outward rib-to-arm direction off the long axis so the ball
  // cannot intersect the bone even as the wrist rotates during a cut or hit.
  const brace=this.fieldMotion&&p.contactRole==='carrier'&&p.action!=='get-up'?smooth((p.actionT||0)/.27):1;
  const radial=p.fallen&&chest?between([0,1,0],hand.map((v,i)=>v-chest[i]),brace):[0,1,0],dot=radial.reduce((n,v,i)=>n+v*axis[i],0),outward=radial.map((v,i)=>v-dot*axis[i]);
  let length=Math.hypot(...outward);if(length<.001){const fallback=Math.abs(axis[1])<.9?[0,1,0]:[1,0,0],d=fallback.reduce((n,v,i)=>n+v*axis[i],0);for(let i=0;i<3;i++)outward[i]=fallback[i]-d*axis[i];length=Math.hypot(...outward);}
  const center=hand.map((v,i)=>v-axis[i]*.125+outward[i]/length*.145),a=center.map((v,i)=>v-axis[i]*.155),b=center.map((v,i)=>v+axis[i]*.175);
  if(!center.every(Number.isFinite)||!a.every(Number.isFinite)||!b.every(Number.isFinite))return null;
  if(this.fieldMotion&&p.motion?.gather&&!p.fallen&&left&&right){
   const gather=smooth(p.motion.gather),pocket=between(left,right,.5);
   const held=between(center,pocket,gather);
   // Keep the long axis on the same hemisphere during the wrist turn.
   let across=normal(right,left);
   if(across.reduce((s,x,i)=>s+x*axis[i],0)<0)across=across.map(x=>-x);
   const direction=normal([0,0,0],between(axis,across,gather));
   return {center:held,a:held.map((x,i)=>x-.155*direction[i]),b:held.map((x,i)=>x+.175*direction[i]),hand:'both'};
  }
  return{center,a,b,hand:carryRight?'right':'left'};
 }
 diagnostics(){return{ready:this.ready,error:this.error,distantPlayers:this.distantPlayers,distantShadows:this.distantShadows,triangles:this.triangles,clips:this.clipNames.length,motionRecipes:Object.keys(FOOTBALL_MOTION_RECIPES).length,motionFamilies:Object.fromEntries(Object.entries(FOOTBALL_MOTION_FAMILIES).map(([family,states])=>[family,states.length])),authenticityPilot:[...AUTHENTICITY_PILOT_STATES],states:[...this.lastStates],bones:this.joints?.length||0,softenRoster:this.softenRoster,rosterJointPolish:this.rosterJointPolish,runnerPrototype:{loaded:Boolean(this.runnerMesh),draws:this.runnerDraws||0,error:this.runnerError||null},asset:ASSET}}
}

export function createMeshyAthletes(renderer,options){return new MeshyAthletes(renderer,options)}
