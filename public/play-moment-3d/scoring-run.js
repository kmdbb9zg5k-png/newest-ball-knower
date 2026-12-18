// Presentation begins only once the live runner has crossed the goal line.
// The drive, clock, score and player stats stay with the normal whistle code.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
export const FINISH_SECONDS=3.45;

export function scoringRun(p,wheel=false){
 const speed=Math.hypot(p.vx,p.vz),heading=speed>.5?Math.atan2(p.vx,p.vz):p.heading;
 const distance=Math.min(4.6,speed*.56,Math.max(0,118-p.z)/Math.max(.01,Math.cos(heading)));
 const dive=p.vz>4.25&&distance>2.1&&Math.abs(p.x+Math.sin(heading)*distance)<25.6;
 return {wheel,highPoint:p.highPoint,time:0,x:p.x,z:p.z,heading,distance,dive,side:wheel?(p.x<0?-1:1):p.x>2?-1:p.x<-2?1:(p.index%2?-1:1)};
}

export function advanceScorer(p,finish,dt){
 const t=finish.time+=dt;
 if(finish.highPoint){
  const grip=1-ease(t/.27);
  p.highPoint=grip>0?{side:finish.highPoint.side,reach:grip,turn:grip}:null;
 }
 if(!finish.dive){
  p.action='celebrate';p.actionT=clamp(t/FINISH_SECONDS,0,1);
  p.vx=p.vz=0;p.moving=false;
  return;
 }
 // Momentum carries the player in, then turf friction stops the slide.
 const u=clamp(t/1.12,0,1),travel=finish.distance*u*(2-u);
 const x=finish.x+Math.sin(finish.heading)*travel,z=finish.z+Math.cos(finish.heading)*travel;
 p.distance+=Math.hypot(x-p.x,z-p.z);
 p.vx=(x-p.x)/dt;p.vz=(z-p.z)/dt;p.moving=u<1;
 p.x=x;p.z=z;p.heading=finish.heading;
 // Turn toward the sideline only once the knee clears the turf.
 p.heading+=finish.side*.83*ease((t-2.2)/.68);
 if(t<.12)return;
 const rise=ease((t-1.25)/1.13);
 Object.assign(p,{action:'dive',actionT:clamp((t-.12)/.75,0,1)*(1-rise),
  actionSide:finish.side,contactRole:'carrier',contactVariant:'dive',fallHeading:finish.heading,
  fallen:true,scoreDive:true,scoreRecovering:rise>0});
 if(t>=2.38){
  p.fallen=false;p.contactRole=null;p.contactVariant=null;p.scoreDive=false;p.scoreRecovering=false;
  p.action='celebrate';p.actionT=clamp((t-2.38)/.8,0,1);p.scoreSalute=true;
 }
}
