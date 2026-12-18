import {hex,pose} from './renderer.js?v=football-foundation-44';

// The shipped 4 x 4 sheet has eight dark kits, four whites and four staff.
// Repack it once at load to give each sideline six distinct, numbered kits.
// Every jersey has its own chest center. Flip poses before applying numbers.
const centers=[157,128,113,108,150,134,117,112,151,133,115,111,155,134,118,110];
const sourceCells=[0,1,2,4,5,6,8,9,10,11,8,10];
const limit=t=>Math.max(0,Math.min(1,t));

export function teamSheet(source,matchup){
 if(!matchup||source.width!==1024||source.height!==1024)return source;
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=1024;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 if(!ctx?.getImageData)return source;
 for(let n=0;n<16;n++){
  const i=sourceCells[n]??n;
  ctx.save();
  ctx.translate((n%4)*256+128,(n>>2)*256);
  if(n===10||n===11)ctx.scale(-1,1);
  // A narrow gutter prevents adjacent shoes bleeding onto the helmet in mips.
  ctx.drawImage(source,(i%4)*256+centers[i]-78,(i>>2)*256+4,156,248,-78,4,156,248);
  ctx.restore();
 }
 const frame=ctx.getImageData(0,0,1024,768),data=frame.data;
 for(let n=0;n<12;n++){
  const away=n>=6,team=away?matchup.away:matchup.home;
  const color=hex(team.primary),trim=hex(team.secondary);
  const pants=away?color.map(v=>.75*v+.23):[.64,.67,.71];
  const start=(n>>2)*256*1024+n%4*256+128;
  // Preserve textile shadows, hands, skin and specular highlights. Restrict
  // the helmet mask to the original painted shell, clear of the face mask.
  for(let y=4;y<181;y++)for(let x=-78;x<78;x++){
   const j=4*(start+y*1024+x);
   if(!data[j+3])continue;
   // The source cutouts reach the cell boundaries. Skip isolated boot
   // fragments above the head without removing shoulder padding below.
   if(y<18&&Math.abs(x)>32){data[j+3]=0;continue}
   const r=data[j],g=data[j+1],b=data[j+2],shell=y<45;
   if(y>121&&Math.abs(x)<30){
    const light=away?g/222:g/36;
    for(let c=0;c<3;c++)data[j+c]=pants[c]*255*light;
    continue;
   }
   if(shell){
    if(away? r<1.45*g||r<1.35*b : r<b*1.1||g<b*1.05||g<60)continue;
    if(y>25&&Math.abs(x)<12)continue;
   }else if(away){
    // Match the stock red compression sleeve to the visiting team.
    if(y<68||Math.abs(x)<27||r<g*2.7||r<b*1.8)continue;
   }else if(b<r+7||b<g+5)continue;
   const luminance=away?r/(shell?139:104):g/(shell?152:41);
   const stripe=(!shell&&Math.abs(x)>29&&y>60&&y<65);
   for(let c=0;c<3;c++)
    data[j+c]=(stripe?trim:color)[c]*255*luminance+Math.max(0,luminance-1)*63;
  }
 }
 ctx.putImageData(frame,0,0);
 ctx.globalCompositeOperation='source-atop';
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='900 39px Arial, sans-serif';
 for(let n=0;n<12;n++){
  const away=n>=6,team=away?matchup.away:matchup.home;
  const player=team.lineup?.[(away?0:11)+n%6];
  if(player?.number==null)continue;
  const x=(n%4)*256+128,y=(n>>2)*256+86;
  ctx.fillStyle=away?team.primary:'#fbf5e4';
  ctx.fillText(String(player.number),x,y,42);
 }
 return canvas;
}

// Keep one row of substitutes in clusters at the team box. Leave a lane for
// staff between the groups and the chalk. Stay behind the down-box operator.
export function arrangeBench(bench){
 for(const side of [-1,1]){
  const group=bench.filter(p=>Math.sign(p.x)===side&&p.z>0&&p.z<120).sort((a,b)=>a.z-b.z);
  let player=0;
  for(let i=0;i<group.length;i++){
   const p=group[i],coach=p.cell>=12;
   // Vary the gaps without changing the position of equipment or obstacles.
   p.z=Math.max(i?group[i-1].z+1.18:24,p.z+.55*Math.sin(i*1.97+.5*side));
   p.x=side*(coach?27.89:28.03+.31*Math.sin(i*2.26)**2);
   p.coach=coach;
   if(!coach)p.teamCell=(side<0?0:6)+player++%6;
  }
 }
}

// This offset uses recorded world position, never frame deltas. Staff take
// a pair of short steps as the ball passes their section, with a slight lift
// on each footfall. A score moves the bench forward via the existing cue.
export function followPlay(p,ballX,ballZ,active){
 if(!active||p.coach===undefined)return 0;
 const proximity=limit((32-Math.abs(ballX-p.x))/17);
 const d=(ballZ-p.z)/8;
 const reach=d/(1+d*d);
 return (p.coach?1.46:.54)*reach*proximity;
}

// Secondary down box across the field from the existing chain crew. All parts
// share the existing unlit cube batch. Pick out the digit from seven bars.
const bars=[[0,.17,.20,.047],[.10,.085,.045,.17],[.10,-.085,.045,.17],
 [0,-.17,.20,.047],[-.10,-.085,.045,.17],[-.10,.085,.045,.17],[0,0,.20,.047]];
const digits=['','12','01643','01623','5612'];
const orange=hex('#ff651d'),ink=hex('#151922'),yellow=hex('#ffd15a');
export function downCrew(){
 const parts=[];
 const box=(dy,w,h,d,tint,offset=0,front=0)=>{
  const m=pose(0,dy,0,w,h,d);
  parts.push({m,w,d,tint,offset,front});
 };
 box(1,.06,2,.06,orange);
 box(.28,.095,.5,.095,ink);
 box(1.99,.54,.66,.12,orange);
 box(1.99,.46,.57,.02,ink,0,.07);
 const firstBar=parts.length;
 for(const [x,y,w,h]of bars)box(1.99+y,w,h,.02,orange,x,.09);
 const firstTarget=parts.length;
 box(1,.067,2,.067,orange);
 box(.31,.088,.56,.088,ink);
 box(2,.45,.45,.09,yellow);
 box(2,.32,.32,.025,ink,0,.052);
 box(2,.15,.15,.025,orange,0,.073);
 return (r,drive)=>{
  if(!drive||!digits[drive.down]||!Number.isFinite(drive.ball+drive.toGo))return;
  for(let group=0;group<2;group++){
   const z=10+Math.min(100,drive.ball+(group?drive.toGo:0)),x=27.53;
   if(r.inView&&!r.inView(x,1.17,z,1.34))continue;
   // Do not put the board between the field and a sideline replay camera.
   if(r.eye[0]>26.65)continue;
   const dx=r.eye[0]-x,dz=r.eye[2]-z,len=Math.hypot(dx,dz)||1;
   const s=dx/len,c=dz/len;
   for(let i=group?firstTarget:0;i<(group?parts.length:firstTarget);i++){
    if(i>=firstBar&&i<firstTarget&&!digits[drive.down].includes(i-firstBar))continue;
    const {m,w,d,tint,offset,front}=parts[i];
    m[0]=w*c;m[2]=-w*s;m[8]=d*s;m[10]=d*c;
    const shift=drive.down===1&&i>=firstBar&&i<firstTarget?0:offset;
    m[12]=x+shift*c+front*s;m[14]=z-shift*s+front*c;
    r.add('cube',m,tint,'',true);
   }
  }
 };
}
