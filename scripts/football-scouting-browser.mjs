import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,readFile} from 'node:fs/promises';
import {extname,resolve} from 'node:path';
import {chromium} from 'playwright';

const publicDir=resolve('public');
const out=resolve(process.env.OUT||'artifacts/football-scouting');
await mkdir(out,{recursive:true});
const server=createServer(async (request,response)=>{
  try {
    const path=resolve(publicDir,'.'+new URL(request.url,'http://local').pathname);
    if(!path.startsWith(publicDir+'/')) throw new Error('Invalid path');
    const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.webp':'image/webp'};
    response.setHeader('Content-Type',mime[extname(path)]||'application/octet-stream');
    response.end(await readFile(path));
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({
  executablePath:process.env.BROWSER_PATH||undefined,
  args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader'],
});

try {
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const address='http://127.0.0.1:'+server.address().port;
  const state=()=>page.evaluate(()=>{
    const {drive,defense,phase,playbook,mini,unit,ended}=window.bk3dDiagnostics();
    return {drive,defense,phase,playbook,ended,possession:mini.possession,conversion:mini.conversion,
      unit:unit&&{kind:unit.kind,book:unit.book,stage:unit.stage,kicking:unit.kicking,timing:unit.timing}};
  });
  const step=seconds=>page.evaluate(value=>window.bk3dTest.step(value),seconds);
  const tap=id=>page.locator('#'+id).tap({timeout:45000});
  const report=page.locator('#playbookScout');
  await page.goto(address+'/play-moment-3d-preview.html?mode=five-minute&difficulty=all-pro&team=JCY&opponent=OKC&qa=1&manualFrames=1');
  await page.waitForFunction(()=>window.bk3dDiagnostics?.().athletes.ready);
  assert(!(await report.isVisible()));

  let possession=false,halftime=false;
  for(let actions=0;actions<120&&!(possession&&halftime);actions++){
    const current=await state();
    assert(!current.ended,'Final whistle reached before both scouting reports were seen');
    if(current.unit){
      const unit=current.unit;
      if(unit.kind==='defense'&&unit.book) await tap('unitSimBook');
      else if(unit.stage==='kick'&&unit.kicking==='home'){
        if(!unit.timing) {
          await tap('unitKickButton');
          await step(.75);
        }
        await tap('unitKickButton');
      } else if(unit.stage==='kick'&&await page.locator('#unitKickButton').isVisible()) await tap('unitKickButton');
      else await step(6);
    } else if(current.playbook.open){
      const feedback=await report.textContent();
      if(feedback.startsWith('New drive scouting')){
        assert.match(feedback,/INSIDE ZONE.*Switch concepts/);
        if(!possession) console.log('Verified new possession scouting',JSON.stringify(current.drive));
        possession=true;
      }
      if(feedback.startsWith('Halftime scouting')){
        assert(current.drive.clock<=150);
        assert.match(feedback,/INSIDE ZONE.*Switch concepts/);
        console.log('Verified halftime scouting',JSON.stringify(current.drive));
        halftime=true;
      }
      if(possession&&halftime) break;
      if(current.conversion==='home') await tap('breakHuddle');
      else {
        await tap('filterRun');
        await tap('call-run-0');
        await tap('breakHuddle');
        await tap('snap');
        await step(8);
      }
    } else if(current.phase==='cpu') await tap('fullNext');
    else await step(8);
  }
  assert(possession&&halftime,'Playthrough did not reach each scouting report');

  // A different current selection leaves both the scouting report and the prepared counter intact.
  const feedback=await report.textContent(), defensiveCall=(await state()).defense.id;
  await tap('filterPass');
  await tap('call-pass-0');
  assert.equal(await report.textContent(),feedback);
  await page.setViewportSize({width:667,height:375});
  const layout=await page.evaluate(()=>{
    const hint=document.querySelector('#playbookScout').getBoundingClientRect();
    const plays=document.querySelector('#playbookGrid').getBoundingClientRect();
    const button=document.querySelector('#breakHuddle').getBoundingClientRect();
    return hint.width>0&&hint.top>=0&&hint.bottom<=plays.top&&plays.height>=70&&plays.bottom<=button.top&&button.bottom<=innerHeight;
  });
  assert(layout,'Scout report overlaps the play cards or huddle controls');
  await page.screenshot({path:out+'/mobile-halftime-scouting.png'});
  await tap('breakHuddle');
  assert.equal((await state()).defense.id,defensiveCall);
  await tap('snap');
  await step(1);
  assert.equal((await state()).defense.id,defensiveCall);
  await tap('pause');
  await tap('restart');
  assert(!(await report.isVisible()));
  assert.equal((await state()).drive.clock,300);
  assert.deepEqual(errors,[]);
  console.log('PASS mobile halftime and possession scouting, hidden current selection, rematch reset.');
} finally {
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
