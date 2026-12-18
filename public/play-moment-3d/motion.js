/* Fixed-step, presentation-only poses. Never changes gameplay coordinates. */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const damp=(a,b,k,dt)=>lerp(a,b,1-Math.exp(-k*dt));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const TAU=Math.PI*2;
export const bodyTypes={
 OL:{height:1.045,width:1.19,leg:.145,arm:.108},
 DL:{height:1.035,width:1.15,leg:.14,arm:.109},
 QB:{height:1.035,width:.97,leg:.112,arm:.087},
 RB:{height:.955,width:1.035,leg:.127,arm:.096},
 WR:{height:1.01,width:.925,leg:.107,arm:.081},
 TE:{height:1.065,width:1.06,leg:.13,arm:.095},
 LB:{height:1.02,width:1.09,leg:.135,arm:.104},
 DB:{height:.99,width:.95,leg:.111,arm:.086}
};
/* Root-local stance targets. The same targets are mirrored by the player's
   heading, so both teams face the play without changing engine coordinates. */
export const readyStances={
 OL:{pelvis:.57,lean:1.18}, DL:{pelvis:.59,lean:1.25},
 QB:{pelvis:.95,lean:.16}, RB:{pelvis:.82,lean:.53},
 WR:{pelvis:.82,lean:.60}, TE:{pelvis:.81,lean:.58},
 LB:{pelvis:.80,lean:.49}, DB:{pelvis:.84,lean:.44}
};
export function readyHandTarget(role,side){
 if(role==='OL'||role==='DL')return side===1?[.30,.085,.50]:[-.40,.55,.42];
 if(role==='QB')return [side*.16,1.27,.33];
 if(role==='WR')return side===1?[.29,.70,.37]:[-.31,.83,.12];
 if(role==='RB'||role==='TE')return [side*.30,.79,.34];
 return [side*.36,.75,.38];
}
export function advanceMotion(p,dt,phase){
 dt=clamp(Number.isFinite(dt)?dt:0,0,.1);
 const ready=phase==='pre'&&p.action!=='pre-motion',heavy=p.role==='OL'||p.role==='DL';
 const m=p.motion||(p.motion={x:p.x,z:p.z,heading:p.heading||0,speed:0,run:0,
  ready:ready?1:0,block:0,turn:0,gait:p.index*.43,stridePhase:(p.index*.437+(p.team?.271:0))%1,fall:0,catch:0,throwTime:1,throwing:false});
 const distance=Math.hypot(p.x-m.x,p.z-m.z),delta=Math.atan2(Math.sin((p.heading||0)-m.heading),Math.cos((p.heading||0)-m.heading));
 const speed=dt>0?clamp(distance/dt,0,12):0;
 // Use simulation velocity, not overlap corrections, to drive body weight.
 const vx=Number.isFinite(p.vx)?p.vx:0,vz=Number.isFinite(p.vz)?p.vz:0,oldSpeed=Math.hypot(m.vx||0,m.vz||0);
 m.vx=damp(m.vx||0,vx,10,dt);m.vz=damp(m.vz||0,vz,10,dt);
 const forwardAcceleration=dt>0?clamp((Math.hypot(m.vx,m.vz)-oldSpeed)/dt,-24,24):0;
 m.acceleration=damp(m.acceleration||0,forwardAcceleration,9,dt);
 m.lean=damp(m.lean||0,clamp(m.acceleration*.006,-.10,.12),9,dt);
 // Centripetal lean grows with speed; stationary heading changes don't bank.
 m.bank=damp(m.bank||0,dt>0?clamp(-delta/dt*Math.min(speed,10)*.012,-.22,.22):0,10,dt);
 m.speed=damp(m.speed,speed,12,dt);
 m.run=damp(m.run,!ready&&!p.fallen?clamp(m.speed/4,0,1):0,14,dt);
 m.ready=damp(m.ready,ready?1:0,ready?18:10,dt);
 m.block=damp(m.block,!ready&&p.engaged?1:0,16,dt);
 m.turn=damp(m.turn,dt>0?clamp(delta/dt,-4,4):0,10,dt);
 // Gait advances only with distance, not wall-clock time or a CSS loop.
 m.gait+=distance*TAU/(heavy?2.25:2.75);
 // Integrate a shared phase, rather than dividing total distance by a changing
 // stride length (which jumps every time the player accelerates or sprints).
 const strideLength=1.65+1.25*smooth((m.speed-2)/3)+.65*smooth((m.speed-7)/3);
 if(!Number.isFinite(m.stridePhase))m.stridePhase=(p.index*.437+(p.team?.271:0))%1;
 m.stridePhase+=distance/strideLength;
 // Track the pitch or pass in body space. The high-point animation has
 // its own head turn. Blend the gaze away when the receiver gets possession.
 if(p.lookTarget||m.lookYaw||m.pitchAim){
  const look=p.highPoint?null:p.lookTarget;
  const x=look?look[0]-p.x:0,z=look?look[2]-p.z:0;
  const yaw=look?Math.atan2(x,z)-(p.heading||0):0;
  const angle=Math.atan2(Math.sin(yaw),Math.cos(yaw));
  const pitch=look?Math.atan2(look[1]-1.66,Math.max(.65,Math.hypot(x,z))):0;
  // Avoid switching shoulders if a trailing ball crosses directly behind.
  const target=Math.abs(angle)>2.67&&Math.abs(m.lookYaw||0)>.3?Math.sign(m.lookYaw)*1.32:clamp(angle,-1.32,1.32);
  m.lookYaw=damp(m.lookYaw||0,target,13,dt);
  m.pitchAim=damp(m.pitchAim||0,clamp(pitch,-.42,.45),12,dt);
  if(!look&&Math.abs(m.lookYaw)+Math.abs(m.pitchAim)<.001)m.lookYaw=m.pitchAim=0;
 }
 // Carry the receiving pocket through the ownership change. Run after
 // catch gathers quickly. A secure catch holds two hands for longer.
 if(phase==='run'&&p.hasBall&&!p.fallen){
  if(m.receiving&&!p.highPoint){
   m.gather=1;
   m.gatherTime=p.catchStyle==='secure'?.39:p.catchStyle==='rac'?.23:.29;
  }else if(m.gather)m.gather=Math.max(0,m.gather-dt/m.gatherTime);
 }else m.gather=0;
 m.receiving=p.action==='receive-handoff'||Boolean(p.receiving||p.highPoint?.securing);
 if(m.receiving){
  // Carry the last observed reception point forward in runner space. A
  // lob already reached chest height by the end of the high catch.
  m.pocket=null;
  if(p.ballTarget&&!p.highPoint){
   const x=p.ballTarget[0]-p.x,z=p.ballTarget[2]-p.z,s=Math.sin(p.heading),c=Math.cos(p.heading);
   m.pocket=[clamp(c*x-s*z,-.42,.42),clamp(p.ballTarget[1],1.02,1.84),clamp(s*x+c*z,.15,.56)];
  }
 }else if(!m.gather)m.pocket=null;
 m.fall=damp(m.fall,p.fallen?1:0,10,dt);
 m.catch=damp(m.catch,p.catchT>0?clamp(p.catchT/.20,0,1):0,18,dt);
 if(p.throwT>0&&!m.throwing)m.throwTime=0;
 m.throwing=p.throwT>0;
 m.throwTime=Math.min(1,m.throwTime+dt);
 m.x=p.x;m.z=p.z;m.heading=p.heading||0;
 return m;
}
export function samplePose(p){
 const m=p.motion||advanceMotion(p,0,'pre');
 const build=bodyTypes[p.role]||bodyTypes.WR;
 const sprint=p.sprinting?clamp((m.speed-4.8)/4.4,.35,1):0;
 const actionT=clamp(p.actionT||0,0,1),actionPulse=Math.sin(actionT*Math.PI);
 const spin=p.action==='spin'?1:0,hurdle=p.action==='hurdle'?actionPulse:0,power=p.action==='truck'?actionPulse:0,juke=p.action==='juke'?actionPulse:0;
 const stance=readyStances[p.role]||readyStances.WR;
 // Contact gets its own grounded brace instead of borrowing a reduced running stride.
 const brace=m.block*(1-m.ready);
 const squat=(1.02-stance.pelvis)*m.ready+.18*brace;
 const drive=m.run*(1-.90*brace)*(1-m.ready);
 const liveLean=lerp(.025,.22+sprint*.10+(m.lean||0),drive)+.38*brace+.24*power;
 const lean=lerp(liveLean,stance.lean,m.ready);
 const throwProgress=clamp(m.throwTime/.46,0,1),throwWeight=m.throwTime<.46?Math.sin(throwProgress*Math.PI):0;
 return {build,pelvis:1.02-squat,lean,turn:(m.bank||0)*drive+(p.actionSide||0)*juke*.34,
  twist:Math.sin(m.gait)*.055*drive-throwWeight*.20+(p.actionSide||0)*power*.14,
  ready:m.ready,block:m.block,brace,drive,sprint,gait:m.gait,fall:m.fall,
  catch:m.catch,throwProgress,throwWeight,power,skillYaw:spin*(p.actionSide||1)*actionT*TAU,skillLift:hurdle*.34,skillTuck:hurdle*.24};
}
export function footTarget(pose,side){
 const u=((pose.gait/TAU+(side===1?.5:0))%1+1)%1;
 const planted=u<.58,progress=planted?u/.58:(u-.58)/.42;
 const amplitude=.43+pose.sprint*.07;
 const z=planted?lerp(amplitude,-amplitude,progress):lerp(-amplitude,amplitude,smooth(progress));
 const lift=planted?0:Math.sin(progress*Math.PI)*(.23+.07*pose.sprint);
 const readyStagger=side===1?-.18:.16;
 const brace=pose.brace??pose.block??0;
 // Engaged linemen widen and stagger their base instead of shuffling in place.
 const braceStagger=(side===1?-.22:.22)*brace;
 return [side*(.14+.08*pose.ready+.10*brace),.085+lift*pose.drive+(pose.skillTuck||0),
  z*pose.drive+readyStagger*pose.ready+braceStagger];
}
/* Solves in local 3D coordinates. Both segments retain their physical length,
   and unreachable targets are clamped instead of stretching the limb. */
export function twoBone(start,end,l1,l2,pole=[0,0,1]){
 const raw=end.map((v,i)=>v-start[i]),length=Math.hypot(...raw)||1e-6;
 const dir=raw.map(v=>v/length),distance=clamp(length,Math.abs(l1-l2)+.001,l1+l2-.001);
 const dot=dir.reduce((s,v,i)=>s+v*pole[i],0);
 let perpendicular=pole.map((v,i)=>v-dir[i]*dot),plen=Math.hypot(...perpendicular);
 if(plen<1e-5){const fallback=Math.abs(dir[0])<.8?[1,0,0]:[0,1,0];const d=dir.reduce((s,v,i)=>s+v*fallback[i],0);perpendicular=fallback.map((v,i)=>v-dir[i]*d);plen=Math.hypot(...perpendicular)}
 const along=(l1*l1-l2*l2+distance*distance)/(2*distance),height=Math.sqrt(Math.max(0,l1*l1-along*along));
 return {joint:start.map((v,i)=>v+dir[i]*along+perpendicular[i]/plen*height),end:start.map((v,i)=>v+dir[i]*distance)};
}
