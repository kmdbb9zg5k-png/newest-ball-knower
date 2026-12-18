// All lengths are in field units. Scoring, catch odds and the whistle are
// resolved separately by the game controller.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const ease=t=>{const u=clamp(t);return u*u*(3-2*u)};
const mix=(a,b,t)=>a+(b-a)*t;
const arc=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));

// Redirect the current stride over a full plant and push-off. This operates on
// velocity only, so the runner never hops through a gap between physics ticks.
export function skillVelocity(move,t,vx,vz,limit){
 const spin=move.spin;
 const push=ease(t/(spin?.27:.24)),release=ease((t-(spin?.42:.51))/(spin?.40:.35));
 const side=spin?3.8:6.9,forward=spin?5.3:2.6;
 const x=mix(move.vx,move.dx*side+move.fx*forward,push);
 const z=mix(move.vz,move.dz*side+move.fz*forward,push);
 const speed=Math.hypot(x,z),scale=speed>limit?limit/speed:1;
 return {vx:mix(x*scale,vx,release),vz:mix(z*scale,vz,release)};
}

// The incoming momentum carries the pair through the first part of the hit.
// Keep the existing endpoints. A polar wrap prevents a defender sliding
// straight through the runner as the pair turns onto the turf.
export function contactTravel(c,raw,fall){
 const u=clamp(raw),lost=1-u;
 const impulse=clamp(c.incoming*c.duration/Math.max(.1,c.carrierDrive),0,4.8);
 const travel=ease(u)+impulse*u*lost**4;
 const twist=ease((u-.12)/.86);
 const x=c.carrierStart[0]+c.dirX*c.carrierDrive*travel+c.rightX*c.side*(c.lateral||0)*twist;
 const z=c.carrierStart[1]+c.dirZ*c.carrierDrive*travel+c.rightZ*c.side*(c.lateral||0)*twist;
 const ox=c.tacklerStart[0]-c.carrierStart[0],oz=c.tacklerStart[1]-c.carrierStart[1];
 const endX=-c.dirX*.12+c.rightX*c.side*.60,endZ=-c.dirZ*.12+c.rightZ*c.side*.60;
 const angle=Math.atan2(ox,oz),theta=angle+arc(angle,Math.atan2(endX,endZ))*fall;
 const pad=mix(.67,Math.hypot(endX,endZ),fall);
 const radius=mix(Math.hypot(ox,oz),pad,1-(1-clamp(u/.27))**2);
 return {x,z,tx:x+Math.sin(theta)*radius,tz:z+Math.cos(theta)*radius};
}

// A route breaks before the hips finish turning. Let the helmet lead into
// the new path while the pads follow the damped turn. All angles are local.
export function runnerCut(p){
 const speed=Math.hypot(p.vx||0,p.vz||0);
 const drive=ease((speed-1.5)/3);
 const yaw=(p.heading||0);
 const lateral=(p.vx||0)*Math.cos(yaw)-(p.vz||0)*Math.sin(yaw);
 const lead=clamp(lateral/Math.max(speed,1),-1,1);
 const turn=clamp((p.motion?.turn||0)/3,-1,1);
 const t=p.actionT||0;
 const juke=p.action==='juke'?ease(t/.19)*(1-ease((t-.43)/.50)):0;
 // Screen right in the field camera is negative field X.
 const push=mix(turn,-(p.actionSide||0),juke);
 const load=drive*Math.max(Math.abs(push),Math.abs(lead));
 return {look:drive*(.35*lead+.14*push),bank:-drive*(.22*push+.08*lead),load};
}

// Calibrated on the two support intervals of the helmeted runner's run clip.
// Place a world-space cleat marker once per stride, release for toe-off, and
// discard it on seeks, cuts between shots or a new player occupying the slot.
export function supportStep(p,time,previous){
 const m=p.motion,phase=m?.stridePhase;
 if(!Number.isFinite(phase)||m.speed<2.4||p.fallen||p.engaged||p.liveContact||
    ['hurdle','spin','truck','slide','dive','miss','stumble'].includes(p.action))return null;
 const right=(phase+.34)%1<.50;
 const u=phase-(right?.785:.32),step=Math.floor(u+.14),local=u-step;
 if(local<-.085||local>.30)return null;
 const weight=ease((local+.085)/.10)*(1-ease((local-.17)/.13))*ease((m.speed-2.4)/2.1);
 const f=Math.sin(p.heading),g=Math.cos(p.heading);
 const reuse=previous&&previous.right===right&&previous.step===step&&time>=previous.time&&time-previous.time<.16
  &&Math.hypot(previous.x-p.x,previous.z-p.z)<1.1;
 // Predict the midpoint between heel strike and toe-off for a late first sample.
 const stride=1.65+1.25*ease((m.speed-2)/3)+.65*ease((m.speed-7)/3);
 // The outside cleat takes the lateral load. Keep it fixed once planted.
 const turn=clamp((m.turn||0)/3,-1,1),sign=right?-1:1;
 const forward=.31-stride*local,width=sign*(.128+.085*Math.max(0,-sign*turn));
 const x=reuse?previous.x:p.x+f*forward+g*width;
 const z=reuse?previous.z:p.z+g*forward-f*width;
 return {x,z,weight,step,right,time,compression:ease((local+.07)/.13)*(1-ease((local-.06)/.17))};
}

// Follow the reach for the last few inches of a catchable lob. A bad throw
// still misses. Never move the simulation destination or reroll the result.
export function meetLob(point,grip,remaining){
 if(!grip||remaining>.13)return point;
 const weight=ease(1-remaining/.13);
 const difference=grip.map((v,i)=>v-point[i]);
 const gap=Math.hypot(...difference);
 if(gap>2.4)return point;
 const follow=weight*Math.min(1,.62/Math.max(.001,gap));
 return point.map((v,i)=>v+difference[i]*follow);
}

// Start the sweep as the center releases the snap. The back runs behind
// the QB, meeting a backward pitch at a fixed spot rather than chasing it.
export function tossTrack(start,line,side,snapTime,handoffTime){
 const across=start[0]*side<0,deep=Math.abs(start[0])<.1;
 const target=[side*(deep?4.65:across?3.15:6.45),line-5.85];
 const velocity=[side*4.8,3.15],pickup=snapTime+.88*handoffTime;
 return {start,target,side,velocity,pickup,snapTime};
}

export function tossStride(track,time){
 const {start,target,velocity,pickup}=track;
 const u=clamp(time/pickup),s=ease(u);
 // Match the position and tangent on the first live running step.
 const follow=pickup*u*u*(u-1)+Math.max(0,time-pickup);
 return target.map((v,i)=>mix(start[i],v,s)+velocity[i]*follow);
}

export function tossBall(release,track,progress){
 const t=clamp((progress-.46)/.42);
 const [x,z]=track.target;
 // Inside shoulder. Keep the arc independent of last-instant stick changes.
 const end=[x-.24*track.side,1.38,z+.18];
 return [mix(release[0],end[0],t),mix(release[1],end[1],t)+.54*4*t*(1-t),mix(release[2],end[2],t)];
}

// Short thumb movements feather the pace through a gap. Full deflection and
// digital input get the same top speed. Reject center drift before normalizing.
export function stickPace(radius){
 if(radius<.12)return 0;
 return .32+.68*ease((radius-.12)/.76);
}

// A planted power step and an airborne stride have limited steering. Preserve
// the incoming travel direction until the runner pushes off, then return
// control progressively. A jump is never a free displacement past a tackler.
export function driveStep(move,t,vx,vz,limit){
 const air=move.action==='hurdle';
 const speed=Math.hypot(move.vx,move.vz);
 const unit=speed>.35?[move.vx/speed,move.vz/speed]:[move.fx,move.fz];
 const bend=air?.07:.32;
 const x=mix(unit[0],move.fx,bend),z=mix(unit[1],move.fz,bend);
 const load=ease(t/(air?.2:.28)),recover=ease((t-(air?.64:.48))/(air?.32:.45));
 const peak=Math.min(limit,Math.max(air?3.8:3.1,speed+(air?.55:1.04)));
 const scale=peak/Math.max(.01,Math.hypot(x,z));
 const outX=mix(mix(move.vx,x*scale,load),vx,recover);
 const outZ=mix(mix(move.vz,z*scale,load),vz,recover);
 const cap=Math.min(1,limit/Math.max(.01,Math.hypot(outX,outZ)));
 return {vx:outX*cap,vz:outZ*cap};
}

// Far-side handoffs share the snap clock with the toss but bend behind the
// quarterback. Fade the bend to zero velocity at both ends of the path.
export function crossBackTrack(start,target,snapTime,duration,guide){
 const dx=target[0]-start[0];
 if(start[0]*target[0]>=0||Math.abs(dx)<5)return null;
 return {start,target,snapTime,pickup:snapTime+.88*duration,
  velocity:[guide.x*4.6,guide.z*4.6]};
}

export function crossBackStride(track,time){
 const point=tossStride(track,time);
 const t=clamp(time/track.pickup);
 point[1]-=Math.sin(Math.PI*t)**2;
 return point;
}

// Keep the running lane intact. As the back crosses a tight mesh the
// quarterback opens a shoulder instead of letting the two torsos intersect.
export function exchangePocket(x,z,runner,side){
 const dx=x-runner[0],dz=z-runner[1],gap=Math.hypot(dx,dz);
 if(gap>=.79)return [x,z];
 const radius=.76+.03*ease((gap-.68)/.11);
 if(gap<.001)return [runner[0]-side*radius,runner[1]];
 return [runner[0]+dx*radius/gap,runner[1]+dz*radius/gap];
}
