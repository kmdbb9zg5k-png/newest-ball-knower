// Reconstruct the last play from the simulation's own poses. No re-simulation,
// gameplay inputs, network traffic or video buffer. Limit storage on phones.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const vector=(a,b,t)=>a.map((n,i)=>mix(n,b[i],t));
const smooth=v=>{const t=clamp(v);return t*t*(3-2*t)};
const capacity=241; // twelve seconds at 20 Hz
function snapshot(p){
 // Ratings, palette, roster and equipment are immutable for the snap.
 // Motion, IK goals and contact positions may change on the next tick.
 const out={...p,motion:p.motion&&{...p.motion},highPoint:p.highPoint&&{...p.highPoint}};
 for(const key of ['ballTarget','lookTarget','contactTarget','breakupTarget','recoveryOffset']){
  const v=p[key];
  if(v)out[key]=Array.isArray(v)?[...v]:{...v};
 }
 return out;
}

export function createPlayFilm(){
 const ring=new Array(capacity);
 let meta=null,size=0,head=0,recording=false,elapsed=0;
 const get=i=>ring[(head+i)%capacity];
 const duration=()=>size>1?get(size-1).time-get(0).time:0;
 const cast=[];
 return {
  get ready(){return !recording&&!!meta&&duration()>.12},
  get meta(){return meta},
  get elapsed(){return elapsed},
  get duration(){return duration()},
  get count(){return size},
  reset(){
   ring.fill(null);cast.length=0;head=size=elapsed=0;recording=false;meta=null;
  },
  begin(info){
   this.reset();recording=true;meta={...info};
  },
  capture(time,phase,actors,carrier,exchange,flight,contactFx,turfFx){
   if(!recording||!carrier||phase==='pre'||phase==='cpu')return;
   const last=size&&get(size-1);
   if(last&&last.phase===phase&&time-last.time<.05-1e-6)return;
   const prev=get((size-1+capacity)%capacity);
   if(size===capacity){meta.truncated=true;head=(head+1)%capacity;size--}
   const frame={
    time,phase,carrier:carrier.index,actors:actors.map(snapshot),
    exchange:exchange?{kind:exchange.kind,ball:[...exchange.ball]}:null,
    flight:flight?{...flight,from:[...flight.from],to:[...flight.to]}:null,
    contactFx,turfFx:turfFx?.slice()||[],
   };
   if(phase==='dead'&&prev?.phase!=='dead')meta.hit=time;
   ring[(head+size++)%capacity]=frame;
  },
  seal(gain,reason){
   if(!recording)return;
   recording=false;
   if(!this.ready){this.reset();return}
   const p=get(size-1);
   meta.gain=gain;meta.reason=reason;
   meta.side=p.actors[p.carrier].x>0?-1:1;
   meta.hit=(meta.hit??p.time)-get(0).time;
   meta.start=get(0).time;
   for(let i=0;i<size;i++){
    const frame=get(i);
    if(frame.flight)meta.release??=frame.time-meta.start;
    if(i&&get(i-1).flight&&frame.phase==='run')meta.caught=frame.time-meta.start;
   }
  },
  seek(seconds){elapsed=clamp(seconds,0,duration())},
  advance(dt,rate){
   // Director speed eases through a catch and the final collision.
   const nearHit=smooth((elapsed-meta.hit+.48)/.35)*(1-smooth((elapsed-meta.hit-.45)/.34));
   const catchTime=elapsed-meta.caught;
   const grab=meta.caught==null?0:smooth((catchTime+.32)/.24)*(1-smooth((catchTime-.17)/.29));
   this.seek(elapsed+dt*(rate||1-Math.max(.54*nearHit,.62*grab)));
   return elapsed>=duration();
  },
  camera(clip,angle,fall){
   // Cache one smoothed track per angle on demand. A short symmetric
   // shutter keeps fast passes centered and lets seeks hit the same mark.
   const {index,t}=clip;
   // Use one composition for the entire smoothing window. Never average
   // the two camera positions across a hard cut.
   const key=angle==='broadcast'?shotAt(meta,clip.time):angle;
   const track=i=>{
    const f=get(i);
    f.shots??={};
    if(!f.shots[key]){
     const carrier=f.actors[f.carrier];
     f.shots[key]=angle==='broadcast'
      ?broadcastCamera({...f,carrier},meta,key,fall(carrier))
      :filmCamera({...f,carrier},meta,angle,fall(carrier));
    }
    return f.shots[key];
   };
   const shot={eye:[0,0,0],target:[0,0,0],fov:0};
   // Triangular weights preserve linear travel. Smooth the boom over a
   // longer interval than the aim so obstructions don't jolt the lens.
   for(let i=-4;i<=5;i++){
    const key=track(clamp(index+i,0,size-1)),dist=Math.abs(i-t);
    const aim=Math.max(0,2-dist)/4,boom=Math.max(0,5-dist)/25;
    for(let j=0;j<3;j++){
     shot.target[j]+=key.target[j]*aim;
     shot.eye[j]+=key.target[j]*aim+(key.eye[j]-key.target[j])*boom;
    }
    shot.fov+=key.fov*boom;
   }
   return shot;
  },
  frame(interpolate){
   if(!this.ready)return null;
   const time=get(0).time+elapsed;
   let lo=0,hi=size;
   while(lo+1<hi){const m=(lo+hi)>>1;if(get(m).time<=time)lo=m;else hi=m}
   const a=get(lo),b=get(Math.min(lo+1,size-1));
   const t=a===b?0:clamp((time-a.time)/(b.time-a.time));
   for(let i=0;i<a.actors.length;i++){
    const p=a.actors[i],q=b.actors[i],out=cast[i]??={};
    // Preserve the recorded ownership flags until the exact handoff tick.
    interpolate(q,p,1-t,out);
    if(p.highPoint&&q.highPoint){
     out.highPoint={...p.highPoint,reach:mix(p.highPoint.reach,q.highPoint.reach,t),turn:mix(p.highPoint.turn,q.highPoint.turn,t)};
    }
    for(const k of ['ballTarget','lookTarget'])if(Array.isArray(p[k])&&Array.isArray(q[k]))out[k]=vector(p[k],q[k],t);
   }
   const exchange=a.exchange&&{...a.exchange};
   if(exchange&&exchange.kind===b.exchange?.kind)exchange.ball=vector(exchange.ball,b.exchange.ball,t);
   const flight=a.flight&&{...a.flight,t:mix(a.flight.t,b.flight?.t??1,t)};
   return {time,index:lo,t,phase:a.phase,actors:cast,carrier:cast[a.carrier],exchange,flight,contactFx:a.contactFx,turfFx:a.turfFx};
  }
 };
}

// Two sideline lenses and an overhead tactical view. The camera changes
// side only when the viewer asks. Never mirror the team's direction of play.
export function filmCamera(clip,meta,angle,fall){
 const {carrier:p,actors,flight,exchange,phase}=clip;
 const q=actors[5],back=actors[6],side=angle==='reverse'?-meta.side:meta.side;
 let x=p.x,z=p.z,h=1.1-fall*.62;
 if(exchange){
  const u=phase==='snap'?0:smooth(((back.actionT||0)-.12)/.83);
  x=mix(q.x,back.x,u);z=mix(q.z,back.z,u);
 }else if(flight){
  const t=clamp(flight.t),ball=vector(flight.from,flight.to,t);
  x=ball[0];z=ball[2];h=ball[1]+Math.sin(Math.PI*t)*flight.arc;
 }
 const target=[x,h,z];
 if(angle==='overhead'){
  const y=16+Math.max(0,h-2);
  return {eye:[x,y,z-9],target:[x,h,z+2],fov:62};
 }
 const live=clip.time-meta.start,hit=live-meta.hit;
 const wide=exchange?1:phase==='pass'||flight?1:1-smooth((p.distance||0)/8);
 const tilt=smooth((hit+.48)/1.36);
 const lead=.22+.31*tilt;
 const distance=5.6+3.5*wide-.95*tilt;
 const eye=[x+side*distance*Math.cos(lead),2.05+2.45*wide-.85*fall,z+distance*Math.sin(lead)];
 // Swing toward the end zone if a rail limits the lateral view.
 eye[0]=clamp(eye[0],-27.8,27.8);
 const dx=eye[0]-x;
 if(Math.abs(dx)<3.8)eye[2]=z+Math.sqrt(Math.max(0,distance*distance-dx*dx));
 const dz=eye[2]-z,d2=dx*dx+dz*dz;
 let obstruction=0;
 for(const a of actors){
  if(a===p||a.fallen)continue;
  const ax=a.x-x,az=a.z-z,s=(ax*dx+az*dz)/d2;
  if(s<=0||s>=1.25)continue;
  const gap=Math.hypot(ax-s*dx,az-s*dz);
  obstruction=Math.max(obstruction,smooth(s/.32)*smooth((1.06-gap)/.95)*smooth((1.25-s)/.38));
 }
 eye[1]=Math.max(h+.9,eye[1]+obstruction*2.1);
 return {eye,target,fov:46+6*wide};
}

// Compose each replay from the recorded play clock. A seek or rate change
// must always land on the same side of the same cut.
function shotAt(meta,time){
 const t=time-meta.start;
 if(meta.release!=null){
  if(t<meta.release+.055)return 'pocket';
  if(t<(meta.caught??Infinity)+.74)return 'reception';
 }
 if(meta.hit>3&&t>meta.hit-1.55)return 'finish';
 return 'track';
}
function broadcastCamera(f,meta,shot,fall){
 const p=f.carrier,side=meta.side,t=f.time-meta.start;
 const up=Math.max(0,Math.min(1,fall||0));
 let x=p.x,z=p.z,h=1.09-.62*up;
 let across=4.45,ahead=1.6,height=1.47-.66*up,fov=40;
 if(shot==='pocket'){
  // Track the throwing shoulder until the release. Include the line on the snap.
  const q=f.actors[5],set=smooth(t/Math.max(.4,meta.release));
  x=q.x;z=q.z;h=1.22;
  across=4.1-1.15*set;ahead=-2.55+2*set;height=1.94-.59*set;fov=47-4*set;
 }else if(shot==='reception'){
  const flight=f.flight;
  if(flight){
   const a=clamp(flight.t),point=vector(flight.from,flight.to,a);
   const r=f.actors[flight.target],pan=smooth((a-.6)/.4);
   const group=r?pan*.42:0;
   x=mix(point[0],r?.x??point[0],group);z=mix(point[2],r?.z??point[2],group);
   h=mix(point[1]+Math.sin(Math.PI*a)*flight.arc,1.24,pan*.8);
   across=4.05+4.3*(1-pan);ahead=.68+2.65*(1-pan);
   height=1.46+(1-pan)*(h+.7);fov=42+10*(1-pan);
  }else{
   const turn=smooth((t-(meta.caught??meta.hit))/.74);
   across=4.05;h=1.19-.15*turn;ahead=.68+1.1*turn;height=1.46-.23*turn;fov=42;
  }
 }else if(shot==='finish'){
  // A low lens just beyond the carrier leaves the chasing defender in frame.
  const arrive=smooth((t-meta.hit+1.55)/1.95);
  across=2.45+1.58*arrive;ahead=4.09-3.33*arrive;
  height=1.26-.51*up;fov=39+4*arrive;h=1.02-.55*up;
 }else{
  // Longer boom for the mesh, follow the runner from the trailing sideline.
  const wide=f.exchange?1:1-smooth((p.distance||0)/7);
  if(f.exchange){x=f.exchange.ball[0];z=f.exchange.ball[2];h=1.23}
  const lead=smooth((t-(meta.caught||0)-1.3)/3);
  across=4.9+2.6*wide; ahead=-3.3+3.05*lead;
  height=1.78+1.72*wide-.79*up;fov=39+10*wide;
 }
 const eye=[clamp(x+side*across,-27.75,27.75),height,Math.min(z+ahead,119.7)];
 // Bank the camera up when the planned track crosses another player's pads.
 const dx=eye[0]-x,dz=eye[2]-z,dist=Math.hypot(dx,dz);
 if(dist<3.16)eye[2]=z+(ahead<0?-1:1)*Math.sqrt(3.16**2-dx*dx);
 const vz=eye[2]-z,d2=dx*dx+vz*vz;
 let obstruction=0;
 for(const a of f.actors){
  if(a===p||a.fallen||a.index===f.flight?.target)continue;
  const ax=a.x-x,az=a.z-z,s=(ax*dx+az*vz)/d2;
  if(s<=0||s>=1.17)continue;
  const gap=Math.hypot(ax-s*dx,az-s*vz);
  obstruction=Math.max(obstruction,smooth(s/.34)*smooth((1.04-gap)/.84)*smooth((1.17-s)/.26));
 }
 eye[1]+=1.94*obstruction;
 return {eye,target:[x,h,z],fov};
}

export function installFilmControls(film,canOpen,restore,document,directed=false){
 const $=id=>document.getElementById(id);
 const open=$('lastPlay'),panel=$('filmPanel'),bar=$('filmSeek'),toggle=$('filmPause');
 const rates=[0,.5,1,.25],angles=['sideline','reverse','overhead','broadcast'];
 let speed=0,angle=0,active=false,playing=false,dirty=false,opener=open;
 const scoring=$('scoreFilm');
 function position(){
  const t=film.elapsed;
  bar.value=String(Math.round(1000*t));
  bar.style.setProperty('--progress',(100*t/film.duration).toFixed(1)+'%');
  $('filmTime').textContent=t.toFixed(1)+' / '+film.duration.toFixed(1)+'s';
 }
 function controls(){
  toggle.textContent=playing?'PAUSE':film.elapsed>=film.duration?'RESTART':'PLAY';
  $('filmRate').textContent=speed===0?'AUTO':rates[speed]+'×';
  $('filmAngle').textContent=angles[angle].toUpperCase();
  position();
 }
 function close(){
  if(!active)return;
  active=playing=false;
  document.body.classList.remove('watching-film');panel.hidden=true;
  restore();opener.focus({preventScroll:true});
 }
 function show(source){
  if(active||!film.ready||!canOpen())return;
  opener=source;active=playing=dirty=true;speed=0;
  angle=directed?angles.indexOf('broadcast'):0;
  film.seek(0);bar.max=String(Math.round(film.duration*1000));
  const {gain,reason,name}=film.meta;
  $('filmTitle').textContent=name+'  /  '+(reason==='INCOMPLETE'?reason:(gain>0?'+':'')+gain+' YD'+(Math.abs(gain)===1?'':'S'));
  const back=$('filmClose').firstChild;
  if(back)back.nodeValue=source===scoring?'BACK TO FIELD ':'BACK TO PLAYS ';
  panel.hidden=false;document.body.classList.add('watching-film');
  controls();toggle.focus({preventScroll:true});
 };
 open.onclick=()=>show(open);
 if(scoring)scoring.onclick=()=>show(scoring);
 $('filmClose').onclick=close;
 $('filmAngle').onclick=()=>{angle=(angle+1)%angles.length;dirty=true;controls()};
 $('filmRate').onclick=()=>{speed=(speed+1)%rates.length;controls()};
 toggle.onclick=()=>{
  if(film.elapsed>=film.duration)film.seek(0);
  playing=!playing;dirty=true;controls();
 };
 bar.oninput=()=>{playing=false;film.seek(Number(bar.value)/1000);dirty=true;controls()};
 return {
  get active(){return active},get angle(){return angles[angle]},
  get redraw(){return playing||dirty},drawn(){dirty=false},
  close,
  refresh(){
   open.hidden=!film.ready||!canOpen();
   if(scoring&&film.ready){
    const label=film.meta.truncated?'LAST '+Math.round(film.duration)+' S':'FULL PLAY';
    if(scoring.textContent!==label)scoring.textContent=label;
   }
  },
  step(dt){
   if(playing&&film.advance(dt,rates[speed])){playing=false;dirty=true;controls()}
  },
  update(){position()},
  invalidate(){dirty=true}
 };
}
