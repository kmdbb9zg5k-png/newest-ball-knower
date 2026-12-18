import {interceptPoint} from './field-awareness.js?v=contact-camera-11';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

/** Close on the catch point during flight, then take distinct pursuit lanes.
 * Nearby defenders retain direct access to contact; spacing never repels them
 * from the runner or changes their ratings-derived speed.
 */
export function pursuitLane(defender,runner,defenders,speed,landing=null){
 if(landing)return{x:landing[0],z:landing[2]};
 const aim=interceptPoint(defender,runner,speed),gap=Math.hypot(runner.x-defender.x,runner.z-defender.z);
 if(gap<2.2)return aim;
 const vx=runner.vx||0,vz=runner.vz||0,length=Math.hypot(vx,vz)||1,rx=vz/length,rz=-vx/length;
 let spread=0;
 for(const other of defenders){
  if(other===defender||other.fallen||other.engaged)continue;
  const dx=defender.x-other.x,dz=defender.z-other.z,d=Math.hypot(dx,dz);
  if(d>0&&d<2.5)spread+=(dx*rx+dz*rz>=0?1:-1)*(2.5-d)*.55;
 }
 const side=(defender.x-runner.x)*rx+(defender.z-runner.z)*rz;
 const contain=clamp(side*.14,-1.1,1.1)*clamp((gap-3)/7,0,1);
 return{x:clamp(aim.x+rx*(contain+clamp(spread,-1.1,1.1)),-26,26),z:clamp(aim.z+rz*(contain+clamp(spread,-1.1,1.1)),0,110)};
}

// The next cut is unknown. Close on the runner's current path, truncate it at
// the sideline, and keep support inside the field instead of running out of it.
export function forceAim(defender,runner,aim,role){
 const vx=runner.vx||0,vz=runner.vz||0;
 const width=Math.abs(runner.x),room=Math.max(0,25.7-width);
 if(width<14||runner.x*vx<=0||Math.abs(vx)<1.2)return aim;
 const gap=Math.hypot(runner.x-defender.x,runner.z-defender.z);
 const collapse=clamp((gap-2.5)/4,0,1);
 const boundary=runner.z+vz*room/Math.abs(vx);
 const z=vz>0?Math.min(aim.z,boundary):vz<0?Math.max(aim.z,boundary):aim.z;
 const inside=role==='support' ? 1.6 : role==='contain' ? .45 : 0;
 const limit=25.7-inside*collapse;
 return {x:clamp(aim.x,-limit,limit),z:clamp(z,0,110)};
}

// Read nearby traffic in a narrow corridor. Attack the free shoulder instead
// of charging the middle of a blocker and relying on overlap correction.
export function slipBlock(defender,runner,actors,x,z){
 const gap=Math.hypot(runner.x-defender.x,runner.z-defender.z);
 if(gap<2.1)return 0;
 let steer=0;
 for(const blocker of actors){
  if(blocker===runner||blocker.team===defender.team||blocker.fallen||blocker.hasBall)continue;
  const dx=blocker.x-defender.x,dz=blocker.z-defender.z;
  const depth=dx*x+dz*z,side=dx*z-dz*x;
  if(depth<=.05||depth>3.15||depth>gap-.3||Math.abs(side)>1.12)continue;
  const inside=(runner.x-blocker.x)*z-(runner.z-blocker.z)*x;
  const pick=Math.abs(side)>.2?-Math.sign(side):Math.sign(inside)||(defender.index%2?1:-1);
  const strength=clamp((3.15-depth)/1.8,0,1)*(1-Math.abs(side)/1.12);
  if(strength>Math.abs(steer))steer=pick*strength;
 }
 const agility=clamp(((defender.ratings?.agility??76)-55)/45,0,1);
 return steer*(.45+.35*agility)*clamp((gap-2.1)/2,0,1);
}
