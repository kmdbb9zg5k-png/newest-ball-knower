// The camera can move around a play. The line of scrimmage remains the input
// reference so a held stick cannot steer the carrier when the lens moves.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};

export function installFieldView(button,enabled,reduceMotion){
 if(!enabled)return {active:false};
 const key='bk-offense-camera-v1';
 let active=!reduceMotion;
 try{
  const saved=localStorage.getItem(key);
  if(saved==='field'||saved==='classic')active=saved==='field';
 }catch{/* Private storage may be disabled. */}
 function update(){
  button.hidden=false;
  button.textContent=active?'CAMERA · FIELD LEVEL':'CAMERA · CLASSIC';
  button.setAttribute('aria-pressed',String(active));
  button.setAttribute('aria-label','Field-level offense camera. Current view is '+(active?'field level':'classic')+'. Tap to switch.');
  document.body.classList.toggle('field-view',active);
 }
 button.onclick=()=>{
  active=!active;update();
  try{localStorage.setItem(key,active?'field':'classic')}catch{/* Keep this session's choice. */}
 };
 update();
 return {get active(){return active}};
}

// Raise the sightline when a nearby player would fill the lens. Use the
// projected segment, not a distance from the ball, so open lanes stay low.
function clearSight(eye,aim,actors,ignore){
 const dx=aim[0]-eye[0],dz=aim[2]-eye[2],d2=dx*dx+dz*dz;
 let obstruction=0;
 for(const p of actors){
  if(p===ignore||p.fallen)continue;
  const x=p.x-eye[0],z=p.z-eye[2],t=(x*dx+z*dz)/d2;
  if(t<-.15||t>.87)continue;
  const gap=Math.hypot(x-dx*t,z-dz*t);
  obstruction=Math.max(obstruction,ease((1.05-gap)/.78)*ease((.87-t)/.25));
 }
 eye[1]+=obstruction*1.56;
}

export function fieldLevelFrame({phase,actors,carrier,snapReceiver=5,designedRun=false,pitchSide=0,exchange,flight,finish,fall=0}){
 const qb=actors[snapReceiver],rb=actors[6];
 if(pitchSide&&(phase==='pre'||phase==='snap'||phase==='handoff')){
  // Frame both ends of the pitch. Keep the lens behind the deepest back,
  // including the I-formation fullback who passes beside the QB at the snap.
  const startX=exchange?.toss?.start[0]??rb.x;
  const follow=phase==='handoff'?ease((rb.actionT-.32)/.62):0;
  const x=mix(qb.x,rb.x,.36+.64*follow);
  const z=rb.z+mix(.9+clamp((qb.z-rb.z)*.3,0,1.3),.24,follow);
  const shoulder=Math.abs(startX)<.1?-pitchSide*3.1:startX-.75;
  const eye=[mix(shoulder,rb.x-.86-pitchSide*.82,follow),1.79+.27*follow,rb.z-3.68-.12*follow];
  return {eye,target:[x,1.00+.08*follow,z],fov:52};
 }
 // Frame the motion of both backs from the same shoulder. A fixed QB
 // camera sits directly in the fullback's path in the I formation.
 if(designedRun&&snapReceiver!==6&&(phase==='pre'||phase==='snap'||phase==='handoff')){
  const start=exchange?.rbStart?.[0]??rb.x;
  const side=start>.1?1:-1;
  const t=phase==='handoff'?ease((rb.actionT-.2)/.78):0;
  const depth=clamp((qb.z-rb.z)*.32,0,1);
  const x=mix(qb.x,rb.x,.36+.64*t);
  const z=mix(rb.z+1+depth*.86,rb.z+.28,t);
  const shoulder=side*mix(2.9,1.05,t);
  const eye=[x+shoulder,1.93+.36*depth,rb.z-3.34-.46*t];
  const target=[x,1.12,z];
  clearSight(eye,target,actors,rb);
  return {eye,target,fov:54-2*t};
 }
 if(phase==='pre'||phase==='snap'){
  // Keep the weak shoulder open to see the snap and the first step.
  const side=rb.x>qb.x?1:-1;
  return {eye:[qb.x+side*1.32,1.68,qb.z-2.16],
   target:[qb.x+side*.42,1.31,qb.z+.72],fov:53};
 }
 if(phase==='pass'){
  // Open up as the QB drops so the pressure and receiver markers stay legible.
  // Hold the throwing shoulder through the drop. Ease in on the plant,
  // leaving the routes visible until the player commits to a throw.
  const windup=ease((qb.throwT||0)/.54);
  const eye=[qb.x-1.45-.4*windup,2.58-.73*windup,qb.z-3.94+.83*windup];
  const target=[qb.x-.24,1.12+.18*windup,qb.z+1.29-.55*windup];
  clearSight(eye,target,actors,qb);
  return {eye,target,fov:57-6*windup};
 }
 if(phase==='flight'&&flight){
  // Lead the arc slightly to compensate for the follow spring's travel time.
  const t=clamp(flight.t,0,1),lead=t+Math.min(1-t,.072/Math.max(.4,flight.duration||1));
  const x=mix(flight.from[0],flight.to[0],lead),z=mix(flight.from[2],flight.to[2],lead);
  const rise=Math.sin(t*Math.PI)*(flight.arc||0);
  if(flight.wheel){
   // Follow the throw into an angle from outside the receiver's route.
   const receiver=actors[flight.target],side=flight.to[0]<0?-1:1;
   const turn=ease((lead-.04)/.61),track=ease((lead-.52)/.46);
   const tx=mix(x,receiver.x,track),tz=mix(z,receiver.z+.60,track);
   const target=[tx,1.29+rise*(.74-.52*track),tz];
   const eye=[tx+mix(-.88,side*(4.08+rise*.5),turn),3.0-1.18*turn+rise*(.54-.34*track),tz-4.65+turn*3.72];
   clearSight(eye,target,actors,receiver);
   return {eye,target,fov:58+rise*2-7*track};
  }
  if(flight.deep&&actors[flight.target]){
   // Track from the passing side, with the ball and the receiver in
   // the frame together. Leave the runner an upfield sightline.
   const wr=actors[flight.target],side=Math.sign(flight.from[0]-flight.to[0])||1;
   const pan=ease((t-.22)/.62),lock=ease((t-.72)/.28);
   const tx=mix(x,wr.x,lock*.66),tz=mix(z,wr.z,lock*.66);
   const eye=[tx+mix(-.88,side*2.42,pan),3+rise*.60-pan*1.28,tz-4.5+1.34*pan];
   const target=[tx,1.26+rise*.85,tz+.3];
   clearSight(eye,target,actors,wr);
   return {eye,target,fov:57-10*pan};
  }
  return {eye:[x-.88,3.0+rise*.65,z-4.5],target:[x,1.19+rise*.88,z+.5],fov:57};
 }
 if(phase==='handoff'&&exchange){
  const t=ease((rb.actionT-.16)/.78),ball=exchange.ball;
  // Start with both hands on the QB. Follow the actual airborne pitch,
  // not the back's starting spot or a cut to his destination.
  const x=mix(qb.x,ball[0],t),z=mix(qb.z,ball[2],t);
  const eye=[x-2.15,2.16,z-3.51],target=[x-.25,1.10,z+.2];
  clearSight(eye,target,actors,carrier);
  return {eye,target,fov:53};
 }
 const p=carrier||qb;
 if(finish){
  // Move around the scorer after control is released. Leave a clear
  // line across the dive even if a trailing defender runs through it.
  const side=finish.side,angle=finish.wheel?1.35+.96*ease(finish.time/1.28)
   :1.66*ease((finish.time+.23)/.79)+.76*ease((finish.time-.63)/1.61);
  const x=p.x+Math.sin(finish.heading)*fall*.12,z=p.z+Math.cos(finish.heading)*fall*.12;
  const distance=3.94-.83*fall+.54*ease((finish.time-1.85)/1.25);
  const eye=[x+side*Math.sin(angle)*distance,1.75-fall*.64,z-Math.cos(angle)*distance];
  const target=[x,1.12-.67*fall,z+.17];
  clearSight(eye,target,actors,p);
  return {eye,target,fov:46};
 }
 // Get beside a wrapped runner after the whistle. Follow the midpoint
 // instead of letting the near defender cover the tackle from behind.
 const tackler=actors[p.contactWith];
 if(phase==='dead'&&p.fallen&&p.contactRole==='carrier'&&tackler){
  const a=ease((p.actionT||0)/.64);
  const side=Math.sign(p.actionSide||1),x=mix(p.x,tackler.x,.36),z=mix(p.z,tackler.z,.36);
  const eye=[x+side*(1.2+2.08*a),1.96-1.08*fall,z-3.55+2.2*a];
  const target=[x,.98-.56*fall,z+.18];
  clearSight(eye,target,actors,p);
  return {eye,target,fov:48-4*fall};
 }
 // A low tracking shot opens up during a full sprint. Look through the
 // runner's outside shoulder on a bend, keeping control axes field-relative.
 const run=phase==='run',vx=p.vx||0,vz=p.vz||0;
 const opening=run?ease((Math.hypot(vx,vz)-4.2)/5.4):0;
 // Move outside the runner's shoulder on a sweep so a broken tackle
 // remains legible. Keep the sightline pointing upfield through a cut.
 const lateral=clamp(vx*.177,-1.34,1.34);
 const contact=run&&['break-tackle','stumble','truck'].includes(p.action)
  ?Math.sin(Math.PI*clamp(p.actionT||0,0,1)):0;
 const lead=run?.078:0,x=p.x+clamp(vx*lead,-.76,.76),z=p.z+clamp(vz*lead,-.7,.76);
 const eye=[x-.84-lateral,1.97-.57*opening-.68*fall-.18*contact,z-3.69+.26*opening+.22*contact];
 const target=[x+.22*lateral,1.035+.08*opening-.60*fall-.06*contact,z+.24];
 if(run||phase==='dead')clearSight(eye,target,actors,p);
 return {eye,target,fov:phase==='dead'?49:50+4*opening-2*contact};
}
