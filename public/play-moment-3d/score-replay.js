// A short sideline cut of the actual goal-line play. No physics, input or RNG
// are replayed. Keep 1.5 seconds before the score and the follow-through.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ease=v=>{const t=clamp(v,0,1);return t*t*(3-2*t)};
const snapshot=p=>({...p,motion:p.motion&&{...p.motion},highPoint:p.highPoint&&{...p.highPoint}});
export function createScoreReplay(){
 const frames=[],cast=[];
 let goal=null,cursor=null,index=0,side=1,scorer=0,lead=0;
 return {
  get playing(){return cursor!==null},
  get ready(){return goal!==null&&frames.length>1},
  reset(){frames.length=cast.length=0;goal=cursor=null;index=0},
  capture(time,phase,actors,carrier,flight,finish){
   if(!carrier)return;
   if(!finish){
    if(phase!=='run'&&phase!=='flight')return;
    if((flight?.to[2]??carrier.z)<90)return;
   }
   const last=frames.at(-1);
   if(finish&&goal===null){
    goal=time;scorer=carrier.index;
    // Shoot back toward the near sideline so the crowd fills the background.
    side=carrier.x<0?1:-1;
   }else if(last&&last.phase===phase&&time-last.time<1/30-1e-6)return;
   if(goal===null||time===goal){
    while(frames.length&&time-frames[0].time>1.5)frames.shift();
   }
   if(goal!==null&&time-goal>3.3)return;
   const pass=flight?{...flight,from:[...flight.from],to:[...flight.to]}:null;
   frames.push({time,phase,carrier:carrier.index,flight:pass,actors:actors.map(snapshot)});
  },
  start(){
   if(this.playing||!this.ready)return;
   // Select a clear lane once. Re-evaluating every frame would flip the view
   // when a defender briefly crosses between the lens and the receiver.
   ({side,lead}=chooseLane(frames,scorer,goal,side));
   cursor=frames[0].time;
  },
  advance(dt){
   // Ease down for the catch and impact, then return to game speed.
   const t=cursor-goal;
   cursor+=dt*(1-.52*ease((t+.72)/.48)*(1-ease((t-.8)/.62)));
   return cursor-goal>=3.15;
  },
  frame(interpolate,alpha=1){
   const time=clamp(cursor-(1-alpha)/60,frames[0].time,frames.at(-1).time);
   while(index+1<frames.length&&frames[index+1].time<=time)index++;
   const a=frames[index],b=frames[index+1]||a;
   const t=a===b?0:clamp((time-a.time)/(b.time-a.time),0,1);
   for(let i=0;i<a.actors.length;i++){
    // Keep possession and pose flags on the sampled side of each boundary.
    const p=a.actors[i],q=b.actors[i],out=cast[i]??={};
    interpolate(q,p,1-t,out);
    if(p.highPoint&&q.highPoint){
     out.highPoint={...p.highPoint};
     for(const k of ['turn','reach'])out.highPoint[k]+=t*(q.highPoint[k]-p.highPoint[k]);
    }
   }
   const flight=a.flight&&{...a.flight,t:a.flight.t+t*((b.flight?.t??1)-a.flight.t)};
   return {time,relative:time-goal,phase:a.phase,actors:cast,carrier:cast[a.carrier],flight,focus:cast[scorer],side,lead};
  }
 };
}

function chooseLane(frames,scorer,goal,inside){
 let best={cost:Infinity};
 for(const side of [inside,-inside])for(const lead of [.56,.12,.95]){
  let cost=side===inside?0:.2;
  for(const frame of frames){
   const relative=frame.time-goal;
   if(relative<-.65||relative>.42)continue;
   const focus=frame.actors[scorer];
   const {eye}=sidelineShot({focus,side,lead,relative},0);
   if(Math.abs(eye[0])>27.6){cost=Infinity;break}
   const dx=eye[0]-focus.x,dz=eye[2]-focus.z,len=Math.hypot(dx,dz);
   for(const p of frame.actors){
    if(p===focus||p.fallen)continue;
    const x=p.x-focus.x,z=p.z-focus.z,along=(x*dx+z*dz)/len;
    if(along<.1||along>len+.32)continue;
    const gap=Math.abs(x*dz-z*dx)/len;
    cost+=Math.max(0,.94-gap)*(1+along/len)*(Math.abs(relative)<.22?4:1);
   }
  }
  if(cost<best.cost)best={cost,side,lead};
 }
 return best.side?best:{side:inside,lead:.56};
}

// A long lens moves alongside the receiver, then sinks to the turf and
// arcs in front of the player. Keep space above the helmet for both hands.
export function sidelineShot({focus:p,side,relative:t,lead=.56},fall){
 const open=1-ease((t+1.2)/1.5),turn=ease((t+.5)/2.95);
 const distance=3.78+1.72*open-.35*fall;
 const angle=lead+(.76-lead)*turn;
 const z=p.z+.28+.18*open;
 const eye=[p.x+side*Math.cos(angle)*distance,1.53+.44*open-.66*fall,Math.min(119.85,z+Math.sin(angle)*distance)];
 // Leave headroom below the score strip for a high pass on small phones.
 const reach=ease((t+.81)/.61)*(1-ease((t-.04)/.45));
 return {eye,target:[p.x,1.07+.26*open+.18*reach-.62*fall,z],fov:47+6*open+3*reach-3*fall};
}
