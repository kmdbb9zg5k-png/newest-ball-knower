// Distances are in skeleton space. The gameplay clock still owns possession,
// the release frame and all player positions.
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>{t=clamp(t);return t*t*(3-2*t)};
const step=(t,a,b)=>ease((t-a)/(b-a));

export function passingBase(t){
 // Plant the left foot just before the release at .42, then let the
 // throwing-side foot pivot and step through underneath the right shoulder.
 const stride=step(t,.035,.37),trail=step(t,.44,.92);
 const coil=step(t,0,.22)*(1-step(t,.22,.44)),drive=step(t,.21,.53)*(1-step(t,.65,1));
 return {
  coil,drive,
  drop:.105+.075*coil-.035*drive,
  hips:-.21-.31*coil+.50*drive,
  left:[.20,.075+.092*Math.sin(Math.PI*stride),.09+.22*stride],
  right:[-.21,.075+.115*Math.sin(Math.PI*trail),-.20+.34*trail],
 };
}

// When a defender releases the wrap, roll off the pads, post the free
// hand, bring the opposite knee underneath, then drive through the heel.
export function recoveryBase(t,side){
 const brace=step(t,0,.42),plant=step(t,.09,.50),stand=step(t,.52,.98);
 const support=step(t,.025,.29)*(1-step(t,.47,.75));
 return {brace,plant,stand,support,
  foot(sign,back){
   const lead=side===sign;
   const kneel=lead?.32:-.54;
   return [sign*(.27-.085*stand),
    .075+(lead?.10:0)*Math.sin(plant*Math.PI)+(!lead?.07:0)*Math.sin(stand*Math.PI),
    -back*(1-plant)+kneel*plant*(1-stand)+sign*.10*stand];
  }
 };
}

// A quarterback shuffles back with the pads open to the field. Walk clips
// driven by wall time used to push both feet forward as the QB moved back.
export function dropbackBase(p){
 const speed=Math.hypot(p.vx||0,p.vz||0);
 const drive=ease(speed/2.6),stride=(p.distance||0)/1.64;
 const h=p.heading||0;
 const x=((p.vx||0)*Math.cos(h)-(p.vz||0)*Math.sin(h))/Math.max(.1,speed);
 const z=((p.vx||0)*Math.sin(h)+(p.vz||0)*Math.cos(h))/Math.max(.1,speed);
 function foot(sign){
  const u=(stride+(sign<0?.5:0))%1;
  const swing=step(u,.50,1);
  const travel=.34*drive*(u<.50?1-4*u:2*swing-1);
  return [sign*.215+x*travel,.075+.10*drive*Math.sin(Math.PI*swing),
   (sign>0?.09:-.20)+z*travel];
 }
 return {left:foot(1),right:foot(-1),hips:-.21-.24*Math.sin(h)*drive,
  drop:.105+.035*drive,coil:0,drive:0};
}
