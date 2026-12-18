// Solo field play. Positions are yards, velocities are yards per second.
// Keep these decisions deterministic so changing frame rate never rerolls contact.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const rating=(p,key)=>p.ratings?.[key]??78;

export function tackleApproach(defender,runner){
 const dx=runner.x-defender.x,dz=runner.z-defender.z,gap=Math.hypot(dx,dz);
 const nx=dx/(gap||1),nz=dz/(gap||1);
 const vx=(defender.vx||0)-(runner.vx||0),vz=(defender.vz||0)-(runner.vz||0);
 const closing=nx*vx+nz*vz,across=Math.abs(nz*vx-nx*vz);
 const speed=Math.hypot(runner.vx||0,runner.vz||0);
 const rear=speed>.5&&((runner.vx||0)*nx+(runner.vz||0)*nz)/speed>.65;
 // An oblique reach can grab a jersey, but it shouldn't deliver the same
 // impulse as a square, head-on collision at the same running speed.
 const drive=clamp(closing/12,0,1),glance=clamp((across-Math.max(0,closing)*.7)/9,0,1);
 return {gap,closing,rear,drive,glance};
}

export function canWrap(defender,runner,radius){
 const dx=runner.x-defender.x,dz=runner.z-defender.z;
 if(!(radius>0)||dx*dx+dz*dz>=radius*radius)return false;
 const {gap,closing,rear}=tackleApproach(defender,runner);
 // Shoulder contact still counts. At arm's length a runner pulling away
 // must be able to escape, even when the defender was once behind him.
 return gap<=.91 || (gap<=1.05&&closing>=-.9) || closing>.35 || (rear&&closing>=-.35);
}

// Redirect the shared pad drive along the line joining the two athletes.
// Resolving the normal speed together keeps a defender from being shoved
// straight upfield by a blocker who is actually approaching from the side.
export function padDrive(blocker,defender,result,runSide,age,dt){
 const dx=defender.x-blocker.x,dz=defender.z-blocker.z,gap=Math.hypot(dx,dz);
 const nx=gap>1e-5?dx/gap:0,nz=gap>1e-5?dz/gap:1;
 const power=clamp((rating(blocker,'strength')-rating(defender,'strength'))*.011+
  (rating(blocker,'block')-rating(defender,'blockShed'))*.009,-.42,.42);
 const edge=result==='shed' ? -.56 : result==='steer' ? .36 : result==='pancake' ? .63 : 0;
 const push=.17+edge+power;
 const along=p=>(p.vx||0)*nx+(p.vz||0)*nz;
 const incoming=clamp((along(blocker)+along(defender))*.5,-1.5,1.5);
 const drive=push+(incoming-push)*Math.exp(-dt*10);
 const compress=clamp((gap-1.02)*10,-1.9,2.3);
 // Good outside leverage seals the edge. A shed peels toward the runner.
 const lateral=runSide*(result==='steer' ? .40 : result==='shed' ? -.36 : .12)*
  clamp(age/.24,0,1)*clamp(nz,0,1);
 const step=(speed,slide)=>({x:(nx*speed+nz*slide)*dt,z:(nz*speed-nx*slide)*dt});
 return {blocker:step(drive+.5*compress,-lateral*.25),defender:step(drive-.5*compress,lateral)};
}

// Combine the runner's residual push and defender's opposing impulse. A rear
// wrap costs less yardage than a square hit, but never gives an extra boost.
export function retainedProgress(runner,defender,approach,helpers=0){
 const resistance=clamp((rating(defender,'strength')-rating(runner,'strength'))*.004,-.12,.12);
 const drag=approach.drive*(.62+resistance)*(1-approach.glance*.35)+Math.min(2,helpers)*.075;
 return Math.max(0,runner.vz||0)*clamp(1-drag,.18,1);
}
