import {arrangeBench,followPlay,downCrew} from './team-sideline.js';
import{stadiumCorners,stadiumDetails}from'./stadium-architecture.js?v=stadium-finish-36';
import{installSceneMaterials}from'./scene-materials.js?v=bench-1';
import{pose,segment,hex}from'./renderer.js?v=football-foundation-44';
import{installNightStadium}from'./night-stadium.js';
const C=hex;
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]}
let seed=31;function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
function paintField(ctx, width, height, px, py) {
 const grass = ctx.createLinearGradient(0, 0, width, 0);
 grass.addColorStop(0, '#244927');
 grass.addColorStop(.18, '#335e31');
 grass.addColorStop(.5, '#3b6a36');
 grass.addColorStop(.82, '#335e31');
 grass.addColorStop(1, '#244927');
 ctx.fillStyle = grass;
 ctx.fillRect(0, 0, width, height);
 for (let yard = 10; yard < 110; yard += 5) {
  ctx.fillStyle = yard % 10 === 0 ? 'rgba(7,31,16,.15)' : 'rgba(138,166,102,.08)';
  ctx.fillRect(0, py(yard), width, py(5));
 }

 // Keep the field visible before the optional grass atlas finishes loading.
 for (let i = 0; i < 30000; i++) {
  const bright = random() > .46;
  const shade = Math.floor(random() * 24 + 38);
  ctx.fillStyle = bright ? `rgba(${shade},${shade + 38},${shade - 4},.16)` : 'rgba(9,28,12,.11)';
  ctx.fillRect(random() * width, random() * height, .6 + random() * 1.4, 1 + random() * 2.1);
 }

 for (const [yard, reverse, name] of [[5, false, 'KNOWERS'], [115, true, 'BALL KNOWER']]) {
  ctx.save();
  ctx.translate(width / 2, py(yard));
  ctx.rotate(reverse ? Math.PI : 0);
  const endHeight = py(10);
  const paint = ctx.createLinearGradient(-width / 2, 0, width / 2, 0);
  paint.addColorStop(0, '#111e2b');
  paint.addColorStop(.5, '#22394c');
  paint.addColorStop(1, '#111e2b');
  ctx.fillStyle = paint;
  ctx.fillRect(-width / 2, -endHeight / 2, width, endHeight);
  ctx.strokeStyle = '#ad9360';
  ctx.lineWidth = 2;
  ctx.strokeRect(-width / 2 + 14, -endHeight / 2 + 13, width - 28, endHeight - 26);
  for (const sign of [-1, 1]) {
   for (let offset = 0; offset < 3; offset++) {
    const x = sign * (400 + offset * 25);
    ctx.fillStyle = offset === 0 ? '#b89b60' : '#6f634b';
    ctx.beginPath();
    ctx.moveTo(x, -44);
    ctx.lineTo(x + 12 * sign, -44);
    ctx.lineTo(x + 37 * sign, 44);
    ctx.lineTo(x + 25 * sign, 44);
    ctx.closePath();
    ctx.fill();
   }
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 900 91px Arial';
  ctx.strokeStyle = '#101b25';
  ctx.lineWidth = 9;
  ctx.strokeText(name, 0, 5, 735);
  ctx.fillStyle = '#e6cc8a';
  ctx.fillText(name, 0, 5, 735);
  ctx.restore();
 }

 ctx.strokeStyle = '#f2edde';
 ctx.lineCap = 'butt';
 ctx.lineWidth = 5;
 ctx.strokeRect(3, 3, width - 6, height - 6);
 for (let yard = 10; yard <= 110; yard += 5) {
  ctx.lineWidth = yard === 10 || yard === 110 ? 5 : yard === 60 ? 4 : 3;
  ctx.beginPath();
  ctx.moveTo(3, py(yard));
  ctx.lineTo(width - 3, py(yard));
  ctx.stroke();
 }
 ctx.lineWidth = 2;
 ctx.beginPath();
 for (let yard = 11; yard < 110; yard++) {
  if (yard % 5 === 0) continue;
  for (const x of [-25.6, -3.1, 3.1, 25.6]) {
   ctx.moveTo(px(x) - 6, py(yard));
   ctx.lineTo(px(x) + 6, py(yard));
  }
 }
 ctx.stroke();

 ctx.font = '900 42px Arial';
 ctx.textAlign = 'center';
 ctx.textBaseline = 'middle';
 ctx.fillStyle = '#eee9d8';
 for (let yard = 20; yard <= 100; yard += 10) {
  const number = Math.min(yard - 10, 110 - yard);
  for (const x of [-21.2, 21.2]) {
   const center = px(x);
   const y = py(yard);
   ctx.save();
   ctx.translate(center, y);
   ctx.rotate(x < 0 ? -Math.PI / 2 : Math.PI / 2);
   // Leave the yard line visible between the two digits.
   ctx.fillText(String(number)[0], -15, 2);
   ctx.fillText(String(number)[1], 15, 2);
   ctx.restore();
   if (yard !== 60) {
    const dir = yard < 60 ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(center - 8, y + 33 * dir);
    ctx.lineTo(center + 8, y + 33 * dir);
    ctx.lineTo(center, y + 47 * dir);
    ctx.closePath();
    ctx.fill();
   }
  }
 }

 ctx.save();
 ctx.translate(width / 2, py(60));
 ctx.rotate(Math.PI / 2);
 ctx.beginPath();
 ctx.moveTo(-91, -77);
 ctx.lineTo(73, -77);
 ctx.lineTo(116, 0);
 ctx.lineTo(73, 77);
 ctx.lineTo(-91, 77);
 ctx.lineTo(-116, 0);
 ctx.closePath();
 ctx.fillStyle = '#142938';
 ctx.fill();
 ctx.strokeStyle = '#c7aa68';
 ctx.lineWidth = 7;
 ctx.stroke();
 ctx.font = 'italic 900 106px Arial';
 ctx.fillStyle = '#eee5d1';
 ctx.fillText('BK', -3, 6);
 ctx.restore();
}

// The closest sections jump first. Use absolute play time so replay, pause
// and slow motion reproduce the same wave without updating hidden spectators.
export function spectatorLift(seconds){
 if(seconds<=0||seconds>=.92)return 0;
 const first=seconds<.46,u=first?seconds/.46:(seconds-.46)/.46;
 return (first ? .18 : .105)*4*u*(1-u);
}

// All motion is measured from a fixed mark, never from the previous frame.
// The sideline retreats from an approaching runner and steps forward to cheer.
export function benchStep(x,z,ballX,ballZ,running,scoreTime,delay){
 if(scoreTime!=null){
  const u=Math.min(1,Math.max(0,(scoreTime-delay)/.49));
  return -.43*u*u*(3-2*u);
 }
 if(!running)return 0;
 const near=Math.max(0,1-Math.abs(x-ballX)/10)*Math.max(0,1-Math.abs(z-ballZ)/9);
 return .81*near*near;
}

// Low end-line TV cameras use the same two instanced shapes as the rails.
// Rotate the head and lens together, leaving the tripod feet planted.
function endLineCamera(x,z,add){
 const mast=[x,1.10,z],dark=C('#202935'),metal=C('#667080');
 for(const dx of [-.36,.36,0]){
  add('cylinder',segment([x+dx,.04,z+(dx ? .23 : -.38)],mast,.031),metal);
 }
 add('cube',pose(x,1.10,z,.26,.14,.28),dark);
 const head=pose(x,1.34,z),lens=pose(x,1.34,z),light=pose(x,1.56,z),glass=C('#35536b'),red=C('#e45336');
 function aim(m,width,height,length,offset,s,c){
  m[0]=width*c;m[2]=-width*s;m[5]=height;m[8]=length*s;m[10]=length*c;
  m[12]=x+offset*s;m[14]=z+offset*c;
 }
 return (r,ballX,ballZ)=>{
  if(r.inView&&!r.inView(x,1.32,z,.86))return;
  const dx=ballX-x,dz=ballZ-z,d=Math.hypot(dx,dz)||1,s=dx/d,c=dz/d;
  aim(head,.43,.35,.72,0,s,c);
  aim(lens,.30,.26,.18,.41,s,c);
  aim(light,.095,.065,.084,.25,s,c);
  r.add('cube',head,dark);
  r.add('cube',lens,glass,'',false,.72);
  r.add('cube',light,red,'',true);
 };
}

// Local X is the viewer's right along the wall, local Z points down the
// panel. Put the image in front of the concrete, whichever side is visible.
export function panelMatrix(x,y,z,rightX,rightZ,w,h){
 return new Float32Array([rightX*w,0,rightZ*w,0,-rightZ,0,rightX,0,0,-h,0,0,x,y,z,1]);
}

// Paint the whole repeat once. The graphic and the chase light share the
// original 2048 × 128 ribbon allocation on all four sides of the stadium.
function ribbonArt(){
 const [art,c]=canvas(2048,128);
 const wash=c.createLinearGradient(0,0,0,128);
 wash.addColorStop(0,'#3888aa');wash.addColorStop(.32,'#115375');
 wash.addColorStop(1,'#0b2e47');c.fillStyle=wash;c.fillRect(0,0,2048,128);
 c.fillStyle='#85e0ff';c.fillRect(0,0,2048,4);c.fillRect(0,124,2048,4);
 c.font='italic 900 90px Arial';c.textAlign='center';c.textBaseline='middle';
 for(const x of [0,1024]){
  c.fillStyle='#f6f7e9';c.fillText('BALL KNOWER',x+497,68,652);
  for(const s of [-1,1])for(let k=0;k<3;k++){
   const start=x+512+s*(358+53*k);
   c.fillStyle=['#ffdb77','#f2ae4b','#60b5d2'][k];
   c.beginPath();c.moveTo(start,64);c.lineTo(start+s*32,7);
   c.lineTo(start+s*70,7);c.lineTo(start+s*38,64);
   c.lineTo(start+s*70,121);c.lineTo(start+s*32,121);c.closePath();c.fill();
  }
 }
 return art;
}

export function makeStadium(r,matchup=null){
 const art=installSceneMaterials(r,matchup),fans=[],staffSprites=[],staffFallback=[],crowdFallback=[],staticParts=[],goalParts=[],lamps=[];let crowdGeometry=false;const add=(...args)=>(crowdGeometry?crowdFallback:staticParts).push(args);
 seed=31;
 const turfScale=Math.min(2,(r.gl?.getParameter?.(r.gl.MAX_TEXTURE_SIZE)||4096)/2048);
 const [t,ctx]=canvas(1024*turfScale,2048*turfScale),W=1024,H=2048;ctx.scale(turfScale,turfScale);
 const px=x=>(x+26.6667)/53.3334*W,py=z=>z/120*H;
 paintField(ctx, W, H, px, py);
 r.texture('turf',t);
 const [b,bc]=canvas(1024,128);bc.fillStyle='#0c1925';bc.fillRect(0,0,1024,128);bc.fillStyle='#d9c284';bc.font='900 49px system-ui';bc.textAlign='center';bc.fillText('BALL KNOWER',512,70);bc.font='700 14px system-ui';bc.letterSpacing='4px';bc.fillStyle='#adbcca';bc.fillText('BUILD YOUR LEGACY',512,103);r.texture('banner',b);
 const [glow,gc]=canvas(128,128),halo=gc.createRadialGradient(64,64,0,64,64,64);
 halo.addColorStop(0,'rgba(247,250,255,.92)');halo.addColorStop(.10,'rgba(206,228,255,.54)');halo.addColorStop(.33,'rgba(147,191,247,.14)');halo.addColorStop(1,'rgba(100,160,255,0)');gc.fillStyle=halo;gc.fillRect(0,0,128,128);r.texture('lamp-glow',glow);
 const [sh,sc]=canvas(64,64),g=sc.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(0,0,0,.55)');g.addColorStop(.3,'rgba(0,0,0,.38)');g.addColorStop(1,'rgba(0,0,0,0)');sc.fillStyle=g;sc.fillRect(0,0,64,64);r.texture('shadow',sh);
 const [focus,fc]=canvas(128,128),focusGlow=fc.createRadialGradient(64,64,3,64,64,64);focusGlow.addColorStop(0,'rgba(255,223,129,.38)');focusGlow.addColorStop(.34,'rgba(225,188,91,.16)');focusGlow.addColorStop(1,'rgba(204,165,68,0)');fc.fillStyle=focusGlow;fc.fillRect(0,0,128,128);r.texture('player-glow',focus);
 const [dust,dc]=canvas(96,96),dustGlow=dc.createRadialGradient(48,48,2,48,48,46);dustGlow.addColorStop(0,'rgba(255,247,210,.82)');dustGlow.addColorStop(.26,'rgba(196,166,103,.48)');dustGlow.addColorStop(1,'rgba(124,96,54,0)');dc.fillStyle=dustGlow;dc.fillRect(0,0,96,96);for(let i=0;i<28;i++){dc.fillStyle=`rgba(255,239,190,${.12+random()*.28})`;dc.beginPath();dc.arc(18+random()*60,18+random()*60,.7+random()*2.2,0,Math.PI*2);dc.fill()}r.texture('turf-fx',dust);
 const [impact,ic]=canvas(128,128),impactGlow=ic.createRadialGradient(64,64,0,64,64,64);impactGlow.addColorStop(0,'rgba(255,244,187,.86)');impactGlow.addColorStop(.14,'rgba(255,199,78,.46)');impactGlow.addColorStop(.42,'rgba(243,132,40,.12)');impactGlow.addColorStop(1,'rgba(225,102,26,0)');ic.fillStyle=impactGlow;ic.fillRect(0,0,128,128);r.texture('impact-glow',impact);
 const [pool,pc]=canvas(128,128),poolGlow=pc.createRadialGradient(64,64,1,64,64,64);poolGlow.addColorStop(0,'rgba(224,238,242,.24)');poolGlow.addColorStop(.45,'rgba(176,207,220,.095)');poolGlow.addColorStop(1,'rgba(115,160,184,0)');pc.fillStyle=poolGlow;pc.fillRect(0,0,128,128);r.texture('stadium-pool',pool);
 r.texture('led-ribbon',ribbonArt());
 add('cube',pose(0,-.22,60,88,.4,148),C('#222e31'));
 add('plane',pose(0,.01,60,53.333,1,120),[1,1,1,1],'turf');
 // The turf receives the scene lights directly; no pale light-pool decals.
 // Concrete bowl and continuous seating tiers. Spectators are cheap instances.
 for(const side of[-1,1]){
  add('cube',pose(side*31,.85,60,2,1.7,130),C('#1b2935'));
  for(let row=0;row<13;row++){
   const x=side*(33+row*.95),y=1.5+row*.74;
   add('cube',pose(x,y-.27,60,1.25,.58,120),C(row%3===0?'#243442':'#182632'));
   for(let k=0;k<125;k++){
    if(k%18===8||k%18===9)continue;const z=k*.96+(row%2)*.43,v=random(),cl=v<.19?'#a6adb0':v<.60?'#18344a':v<.78?'#856d47':v<.91?'#543435':'#3a4651',body=.25+random()*.055;
    crowdGeometry=true;fans.push([x,y-.12,z,1.40+random()*.26,1.64+random()*.20,Math.floor(random()*16),.84+random()*.23]);add('crowd',pose(x,y+.27,z,body,.75+random()*.06,body*.92),C(cl));add('crowdHead',pose(x,y+.68,z,.12,.15,.12),C(random()<.45?'#b88a65':'#7c563c'));if(k%13===row%13){for(const sign of[-1,1])add('cylinder',segment([x,y+.42,z+sign*.21],[x-side*.12,y+.88,z+sign*.38],.048),C(cl));}crowdGeometry=false;
   }
  }
  add('cube',pose(side*46,12,60,2,2,140),C('#142330'));
  for(let z=6;z<120;z+=12)add('plane',panelMatrix(side*29.97,.86,z,0,side,11.8,1.44),[1,1,1,1],'banner',true);
  // Crisp sideline border and floodlight banks outside the regulation field.
  add('plane',pose(side*27.2,.014,60,.44,1,120),C('#d5d5ca'));
  for(const z of[10,30,50,70,90,110]){
   const x=side*43.80;
   add('cube',pose(x,16.5,z,.45,1.01,4.25),C('#202c34'));
   for(const sign of [-1,1])add('cylinder',segment([x,16.7,z+sign*1.7],[side*44.85,17.95,z+sign*1.7],.055),C('#667985'));
   for(let k=0;k<6;k++)for(const row of [-.2,.2])add('cube',pose(x-side*.26,16.5+row,z-1.65+k*.66,.045,.32,.51),C('#effbff'),'',true);
   lamps.push([x-side*.35,16.5,z]);
  }
  // Sideline benches and practice staff silhouettes, outside the playing field.
  if(matchup){
   // Set the benches between the equipment stations. A team-colored mat
   // marks the substitution lane behind the boundary stripe.
   const team=side<0?matchup.home:matchup.away;
   add('plane',pose(side*28.8,.002,60,2.28,1,70),C(team.primary));
   for(let z=36;z<90;z+=10){
    add('cube',pose(side*29.06,.55,z,.65,.18,4.6),C('#77858b'));
    add('cube',pose(side*29.42,.9,z,.2,.65,4.6),C(team.primary));
    add('cube',pose(side*29.42,1.23,z,.22,.08,4.6),C(team.secondary));
   }
  }else for(let z=34;z<90;z+=8){add('cube',pose(side*28.6,.55,z,.65,.18,3.3),C('#77858b'));add('cube',pose(side*29,.9,z,.2,.65,3.3),C('#3c4b53'))}
  const staffStart=staticParts.length;
  for(let z=25;z<=97;z+=3){
   const x=side*(28.1+random()*.42),staff=Math.round(z/5)%3===0,jersey=staff?'#8b9498':side<0?'#18394e':'#a13d39',skin=random()<.5?'#aa7957':'#68452f';
   staffSprites.push([x,-.035,z,2.15+random()*.13,staff?12+Math.floor(random()*4):side<0?Math.floor(random()*8):8+Math.floor(random()*4)]);add('crowd',pose(x,1.21,z,.25,.59,.25),C(jersey),'',false,.02,2);
   add('sphere',pose(x,1.72,z,.13,.17,.14),C(skin),'',false,.02,3);
   if(!staff)add('sphere',pose(x,1.78,z,.155,.15,.16),C(side<0?'#d8dee1':'#8e3033'),'',false,.38,1);
   for(const sign of[-1,1]){
    const hip=[x,1.01,z+sign*.11],knee=[x-side*.035,.54,z+sign*.135],foot=[x-side*.075,.10,z+sign*.15];
    add('cylinder',segment(hip,knee,.092),C(staff?'#202e39':jersey),'',false,0,2);
    add('cylinder',segment(knee,foot,.065),C(staff?'#202e39':'#b7c0c3'),'',false,0,2);
    add('sphere',pose(foot[0]-side*.05,.07,foot[2],.15,.07,.082),C('#151f29'));
    const shoulder=[x,1.44,z+sign*.24],elbow=[x-side*.06,1.15,z+sign*.29],hand=[x-side*(staff?.28:.08),staff?1.2:.97,z+sign*.18];
    add('cylinder',segment(shoulder,elbow,.066),C(jersey),'',false,0,2);add('cylinder',segment(elbow,hand,.045),C(skin),'',false,0,3);add('sphere',pose(...hand,.05),C(skin));
   }
   if(staff){add('cube',pose(x-side*.27,1.18,z,.035,.23,.31),C('#c3b390'));add('cylinder',segment([x,1.84,z-.08],[x-side*.20,1.82,z-.08],.025),C('#162330'));}
  }
  staffFallback.push(...staticParts.splice(staffStart));
 }
 // Continuous end-zone stands: close the empty gap behind the goal posts.
 // Shared atlas instances keep the fuller bowl in one crowd draw call.
 for(const end of[-6,126]){
  const direction=end<0?-1:1;
  for(let row=0;row<14;row++){
   const y=1.5+row*.74,z=end+direction*row*.95;
   add('cube',pose(0,y-.27,z,54,.58,1.15),C(row%3===0?'#26333b':'#18242e'));
   for(let seat=0;seat<59;seat++){
    const x=-26.5+seat*.91+(row%2)*.20;
    if(Math.abs(x)<.7||Math.abs(Math.abs(x)-18.4)<.7||Math.abs(x)<4.1&&row<4)continue;
    const v=random(),shirt=v<.24?'#b4a178':v<.63?'#253c50':v<.81?'#b4b8b7':'#544047';
    crowdGeometry=true;
    fans.push([x,y+.12,z,1.32+random()*.14,1.65+random()*.17,Math.floor(random()*16),.87+random()*.23]);
    add('crowdEnd',pose(x,y+.70,z,.28,.78,.25),C(shirt));
    add('crowdHead',pose(x,y+1.10,z,.12,.15,.12),C(random()<.48?'#b88664':'#7d573f'));
    crowdGeometry=false;
   }
  }
  // A warm concourse and lit roof edge give the night scene a visible horizon.
  const rear=end+direction*15.4;
  add('cube',pose(0,13.6,rear,83,3.6,2),C('#122333'));
  add('cube',pose(0,15.7,rear,86,.42,5),C('#1c303c'));
  add('cube',pose(0,11.75,rear-direction*1.05,82,.24,.10),C('#d0b475'),'',true);
  for(let x=-38;x<=38;x+=4){
   add('cube',pose(x,13.5,rear-direction*1.06,2.9,1.65,.08),C('#645b47'),'',true);
   add('cube',pose(x,13.5,rear-direction*1.12,.08,1.75,.12),C('#1e2b35'));
  }
  for(const x of[-31,31])lamps.push([x,15.45,rear-direction*2.6]);
 }
 stadiumCorners(add,(x,y,z,row,seat)=>{
  const v=random(),shirt=v<.3?'#b5a67a':v<.72?'#243d53':'#aaaca5';
  fans.push([x,y,z,1.24+random()*.20,1.60+random()*.20,Math.floor(random()*16),.80+random()*.25]);
  crowdGeometry=true;add('crowdEnd',pose(x,y+.48,z,.26,.76,.24),C(shirt));add('crowdHead',pose(x,y+.88,z,.12,.15,.12),C('#9c775a'));crowdGeometry=false;
 });
 stadiumDetails(add);
 // Front-of-bowl safety pads sit ahead of the first row and behind the TV
 // crews. The end-zone tunnel stays open along the middle eight yards.
 for(const end of [-1,1]){
  const z=60+end*64.05;
  for(const side of [-1,1]){
   add('cube',pose(side*15.6,.88,z,23,1.73,.32),C('#102437'));
   add('plane',panelMatrix(side*15.6,.88,z-end*.18,-end,0,12,1.46),[1,1,1,1],'banner',true);
   add('cube',pose(side*15.6,1.73,z,23,.062,.35),C('#bba373'),'',true);
   for(const x of [5.5,7,8.5,22.7,24.2,25.7]){
    const sign=side*end;
    const stripe=panelMatrix(side*x,.87,z-end*.18,-end,0,.63,1.54);
    stripe[8]=sign*end*.57;
    add('plane',stripe,C(x===7||x===24.2?'#c29d56':'#335e76'),'',true);
   }
  }
 }
 // Aisle step lights and handrails separate the lower sections in side views.
 for(const side of [-1,1])for(let aisle=8.5;aisle<124;aisle+=18){
  const z=aisle*.96+.21;
  add('cylinder',segment([side*32.65,2.30,z],[side*44.6,11.64,z],.046),C('#94a8b0'));
  for(let row=0;row<13;row+=3){
   const x=side*(33+row*.95),y=1.5+row*.74;
   add('cube',pose(x-side*.598,y-.05,z,.045,.085,.88),C('#edc877'),'',true);
   add('cylinder',segment([x,y,z],[x,y+1.08,z],.035),C('#6a899a'));
  }
 }

 // Break up rows with small seat gaps and avoid repeating the same face nearby.
 // These groups also account for alternate atlas poses of the same spectator.
 const identities=[0,1,2,3,4,5,1,6,1,0,7,1,2,3,5,4],recent=[];
 for(let i=fans.length-1;i>=0;i--)if(random()<.016)fans.splice(i,1);
 for(const fan of fans){
  let cell=Math.floor(random()*16);for(let tries=0;tries<32&&recent.includes(identities[cell]);tries++)cell=Math.floor(random()*16);
  recent.push(identities[cell]);if(recent.length>4)recent.shift();
  fan[0]+=(random()-.5)*.22;fan[2]+=(random()-.5)*.22;fan[1]+=(random()-.5)*.08;
  fan[5]=cell+(random()>.5?.25:0);fan[6]*=.84+random()*.25;fan[3]*=1.08+random()*.21;
  fan[4]*=random()<.24?.83:.91+random()*.18;fan[7]=random();
 }
 // Stagger the spectators in the second rank so gaps don't repeat down an aisle.
 const seats=fans.length;
 for(let i=0;i<seats;i++){
  const [x,y,z,w,h,cell,shade,warm]=fans[i];
  if(i%5===0)continue;
  const end=z<0||z>120;
  fans.push([x+(end?.43:Math.sign(x)*.30),y+.24,z+(end?Math.sign(z-60)*.29:.52),
   w*.96,h*.98,(Math.floor(cell)+7)%16+.25,shade*.85,1-warm]);
 }
 // Upper deck above the concourse. The same atlas supplies all rows.
 for(const end of [-1,1]){
  for(let row=0;row<9;row++){
   const z=60+end*(84+row*.88),y=16.2+row*.74;
   add('cube',pose(0,y-.33,z,89,.72,1.06),C('#122733'));
   for(let seat=0;seat<110;seat++){
    if(seat%27===0||seat%27===1)continue;
    fans.push([-43+seat*.79+(row%2)*.32,y,z,1.62,1.83,Math.floor(random()*16),.78+random()*.45,random()]);
   }
  }
  // Camera crews and substitutes outside the end line keep the tunnel mouth clear.
  for(let i=-17;i<=17;i++){
   if(Math.abs(i)<4||random()<.14)continue;
   staffSprites.push([i*1.43+random()*.38,0,60+end*(62.3+random()*1.5),1.90+random()*.2,
     12+Math.floor(random()*4),.9,.9]);
  }
 }
 // A sideline has small groups of players and coaches, not one evenly spaced row.
 const previousStaff=new Map();
 for(let i=0;i<staffSprites.length;i++){
  const s=staffSprites[i],side=Math.sign(s[0]),staff=s[4]>=12,start=staff?12:side<0?0:8,count=staff||side>0?4:8,key=side+':'+staff;
  let cell=start+Math.floor(random()*count);if(cell===previousStaff.get(key))cell=start+(cell-start+1)%count;previousStaff.set(key,cell);
  s[0]+=side*((i%3)*.30+random()*.18);s[2]+=(random()-.5)*1.15;s[3]=1.92+random()*.23;
  s[4]=cell+(random()>.5?.25:0);s[5]=.91+random()*.15;s[6]=.90+random()*.17;
 }
 // Substitutes stand in pairs at the edge of each bench. Keep the narrow
 // team area and the space behind the goal line clear of the live ball.
 for(const side of [-1,1])for(let i=0;i<24;i++){
  if(i%6===3)continue;
  const z=26.5+3*i+(i%3-.9)*.14;
  const playerCell=side<0?(i*5)%8:8+i%4;
  staffSprites.push([side*(27.93+.25*(i%2)),0,z,1.94+.05*(i%4),playerCell,.98,.95]);
 }
 // Goal posts, with actual vertical scale.
 for(const z of[3,117]){
  const start=staticParts.length;
  add('cylinder',segment([0,0,z],[0,3.2,z],.13),C('#d1b254'));add('cylinder',segment([-3.1,3.2,z],[3.1,3.2,z],.09),C('#ead57a'));
  for(const x of[-3.1,3.1])add('cylinder',segment([x,3.2,z],[x,10,z],.07),C('#ead57a'));
  goalParts.push({z,parts:staticParts.splice(start)});
 }
 // Floodlight pylons and white lamp banks.
 for(const x of[-35,35])for(const z of[6,111]){
  add('cylinder',segment([x,0,z],[x,23,z],.17),C('#546572'));
  add('cube',pose(x,23,z,5,1.8,.32),C('#3d515f'));lamps.push([x,23,z-.28]);
  for(let j=0;j<6;j++)add('cube',pose(x-2+j*.8,23,z-.2,.54,1.1,.08),C('#f6f3dd'),'',true);
 }
 // A continuous light ribbon, with illuminated boxes and steel mullions.
 for(const side of[-1,1]){
  for(let i=0;i<6;i++){
   add('plane',panelMatrix(side*43.9,12.79,10+i*20,0,side,20,1.30),[1,1,1,1],'led-ribbon',true);
  }
  add('cube',pose(side*44.1,12.79,60,.30,1.59,120),C('#071828'));
  for(let i=0;i<24;i++){
   const z=2.5+i*5;
   add('cube',pose(side*45.80,15.2,z,.08,2.94,4.76),C(i%5===2?'#5f655f':i%3===0?'#173345':'#214453'),'',true);
   add('cube',pose(side*45.71,16.34,z,.08,.10,4.74),C(i%5===2?'#ffedc5':'#9bbaca'),'',true);
   for(const offset of [-1.18,1.18])add('cube',pose(side*45.66,15.2,z+offset,.10,2.96,.055),C('#162330'));
  }
  // Under-canopy light strip on brackets above the suites.
  add('cube',pose(side*44.4,17.52,60,.41,.15,120),C('#c9eaff'),'',true);
  add('cube',pose(side*44.4,17.15,60,.25,.10,120),C('#334b5b'));
  add('cylinder',segment([side*30,1.9,-3],[side*30,1.9,123],.045),C('#86929b'));
  for(let z=0;z<=120;z+=4)add('cylinder',segment([side*30,.8,z],[side*30,1.9,z],.035),C('#68747e'));
  // Leave the center video board unobstructed.
  for(const sign of [-1,1]){
   const z=60+side*78;
   add('cube',pose(sign*27,12.77,z,26.8,1.58,.28),C('#0c1925'));
   add('plane',panelMatrix(sign*27,12.77,z-side*.17,-side,0,26.8,1.32),[1,1,1,1],'led-ribbon',true);
  }
 }
 for(const end of[-11,131]){
  const face=end<0?1:-1;
  add('cube',pose(0,7.3,end,70,.6,1),C('#101e2b'));
  add('cube',pose(0,7.63,end+face*.56,70,.045,.025),C('#d3b874'),'',true);
  for(const x of[-23,23]){
   add('cylinder',segment([x,5,end],[x,17,end],.11),C('#344454'));
   add('cube',pose(x,17,end,5.5,1.3,.6),C('#203141'));
   for(let k=0;k<8;k++)add('cube',pose(x-2.4+k*.68,17,end+face*.34,.46,.93,.045),C('#e8faff'),'',true);
   lamps.push([x,17,end+face*.4]);
  }
 }
 for(const x of[-26.4,26.4])for(const z of[10,110])add('cube',pose(x,.25,z,.20,.50,.20),C('#ef7943'));
 installNightStadium(r,(...part)=>{const goal=part[0]==='cylinder'&&part[1][12]===0&&goalParts.find(g=>g.z===part[1][14]);if(goal)goal.parts.push(part);else add(...part);});
 // Keep the operators behind the end line and well clear of the tunnel.
 const cameras=[];
 for(const z of [-1.55,121.55])for(const x of [-19,-8,8,19])cameras.push(endLineCamera(x,z,add));
 // Reuse conservative bounds for static railings, boxes and floodlights.
 // Instance buffers only receive objects on the visible side of the bowl.
 const radii=staticParts.map(([shape,m])=>{
  const x=Math.hypot(m[0],m[1],m[2]),y=Math.hypot(m[4],m[5],m[6]),z=Math.hypot(m[8],m[9],m[10]);
  return shape==='cylinder'?Math.hypot(Math.max(x,z),y*.5):(x+y+z)*.5;
 });
 const bench=staffSprites.map(([x,y,z,h,cell,width,shade],i)=>({
  x,y,z,cell,delay:.08+(i%7)*.051,person:pose(x,y,z,h*width,h,1),shadow:pose(x,.016,z,.7,1,.55),
  tint:[shade,shade,shade,1]
 }));
 if(matchup)arrangeBench(bench);
 const drawMarkers=matchup?downCrew():null;
 const shadowTint=[1,1,1,.42];
 // Cache the seat transforms and tints. A packed bowl used to refill the
 // instance buffer with spectators behind the lens every frame.
 const audience=fans.map(([x,y,z,w,h,cell,shade,warm])=>({
  transform:pose(x,y,z,w,h,1),cell,y,
  delay:Math.abs(110-z)*.008+y*.023+warm*.24,
  tint:[shade*(.92+warm*.13),shade*(.96+warm*.04),shade*(1.06-warm*.14),1]
 }));
 return{draw(ballX=0,ballZ=60,phase='pre',scoreTime,drive){
  if(r.reducedCrowdMotion){ballX=0;ballZ=60;scoreTime=undefined}
  // Keep staff clear until the play resets, including while the runner is down.
  const running=(phase==='run'||phase==='dead')&&!r.reducedCrowdMotion;
  for(const camera of cameras)camera(r,ballX,ballZ);
  drawMarkers?.(r,drive);
  for(const {z,parts}of goalParts){const foreground=z===3?r.eye[2]<z&&r.target[2]>z:r.eye[2]>z&&r.target[2]<z;if(!foreground)for(const p of parts)r.add(...p);}
  for(let i=0;i<staticParts.length;i++){
   const part=staticParts[i],m=part[1];
   if(!r.inView||r.inView(m[12],m[13],m[14],radii[i]))r.add(...part);
  }
  if(!art.crowd)for(const p of crowdFallback)r.add(...p);
  else if(crowdFallback.length){
   // Loading can fail independently for the stands and sideline. Keep the
   // sideline bodies (material 2) until their own artwork is available.
   r.releaseUnusedBatches?.(b=>b.material===0&&['crowd','crowdEnd','crowdHead'].includes(b.shape));
   crowdFallback.length=0;
  }
  if(art.sideline&&staffFallback.length)staffFallback.length=0;
  if(art.crowd)for(const {transform:m,cell,tint,y,delay}of audience){
   if(r.inView&&!r.inView(m[12],y+.95,m[14],1.95))continue;
   const age=scoreTime==null?-1:scoreTime-delay;
   m[13]=age>0?y+spectatorLift(age):y;
   // Atlas cells 2 and 14 are the same blue-capped fan clapping and raising a fist.
   const cheering=age>0&&cell>=2&&cell<3;
   r.add('crowdSprite',m,tint,'crowd-atlas',false,cheering?cell+12:cell,6);
  }
  if(art.sideline)for(const p of bench){
   const {x,y,z,cell,delay,person,shadow,tint}=p;
   if(r.inView&&!r.inView(x,1,z,2.2))continue;
   const step=benchStep(x,z,ballX,ballZ,running,scoreTime,delay);
   const end=z<0||z>120;
   person[12]=shadow[12]=x+(end?0:Math.sign(x)*step);
   const follow=followPlay(p,ballX,ballZ,running&&scoreTime==null);
   person[14]=shadow[14]=z+(end?Math.sign(z-60)*step:follow);
   person[13]=y+.06*Math.sin(Math.PI*Math.min(1,Math.abs(step)/.43))+.039*Math.abs(Math.sin(follow*7.5));
   r.add('crowdSprite',person,tint,'sideline-atlas',false,art.kits?(p.teamCell??cell):cell,6);
   r.add('plane',shadow,shadowTint,'shadow',true);
  }else for(const p of staffFallback)r.add(...p);
  for(const pos of lamps){
   if(r.inView&&!r.inView(...pos,12))continue;
   r.glow(pos,21,[.52,.77,1,.34]);
   r.glow(pos,9,[.70,.86,1,.55],.33);
   r.glow(pos,14,[.72,.90,1,.38],.046);
  }},parts:staticParts.length};
}
