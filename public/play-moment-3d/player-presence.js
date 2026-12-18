// Cosmetic upper-body motion only. Never moves roots, feet, ball or contacts.
export function playerPresence(player,phase,time){
 if(!Number.isFinite(time)||!['pre','dead'].includes(phase)||player.fallen||player.engaged||Math.hypot(player.vx||0,player.vz||0)>.2)return {breath:0,scan:0,nod:0};
 const seed=((player.index||0)*37+(player.team||0)*11)%29,offset=seed*.47;
 const breath=Math.sin(time*(1.45+seed*.007)+offset)*.012;
 const scan=Math.sin(time*.43+offset)*((player.role==='QB'||player.role==='LB')?.085:.04);
 return {breath,scan,nod:Math.sin(time*.71+offset)*.009};
}

// Local targets for the planted leg and arm solvers. Each role loads a
// different base, with opposite leads on opposite sides of the formation.
export function lineStance(p,t){
 const side=(p.x||0)>0?-1:1,role=p.role;
 const wave=Math.sin(2.26*t+1.73*p.index);
 const pulse=(center,span)=>Math.max(0,1-Math.abs(t%4.8-center)/span)**2;
 let width=.224,lead=.15,drop=.035,lean=.19,turn=.04*side,scan=0;
 let hands;
 if(role==='QB'){
  // Survey the safeties, signal for the snap and reopen both palms.
  const clap=pulse(.84,.24)+pulse(1.28,.24);
  width=.232;lead=.107;drop=-.024;lean=-.07;turn=.062*Math.sin(t*2.4);
  scan=.23*Math.sin(t*2.4+.45);
  const gap=.17-.125*clap;
  hands={Left:[gap,1.037+.025*clap,.44],Right:[-gap,1.037+.025*clap,.44]};
 }else if(role==='OL'||role==='DL'){
  const down=role==='DL'||p.index===1||p.index===3;
  width=.275;lead=down?.148:.102;drop=down?.261:.09;lean=down?.638:.196;
  turn=side*(down?.135:.045);
  hands={Left:[.33,.51,.43],Right:[-.33,.51,.43]};
  if(down)hands[side>0?'Right':'Left']=[-.262*side,.11,.57];
 }else if(role==='RB'||role==='TE'){
  width=.216;lead=.12;lean=.24;drop=.061;
  scan=.15*side+.063*Math.sin(t*2.1);
  hands={Left:[.242,.643,.375],Right:[-.247,.638,.365]};
 }else if(role==='WR'||role==='DB'){
  width=.15;lead=.244;turn=side*.138;lean=.21;scan=side*.22;
  const front=[-.237*side,.84,.38],back=[.31*side,.685,.00];
  hands=side>0?{Left:back,Right:front}:{Left:front,Right:back};
 }else if(role==='LB'){
  width=.28;lead=.077;drop=.065;scan=.13*Math.sin(2.17*t+p.index);
  hands={Left:[.335,.665,.35],Right:[-.335,.665,.35]};
 }else return null;
 const feet={Left:[width,.075,side*lead],Right:[-width,.075,-side*lead]};
 return {drop:drop+wave*.009,lean:lean+wave*.021,turn,scan,feet,hands};
}
