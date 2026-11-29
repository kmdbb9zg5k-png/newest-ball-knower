import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {chromium,webkit} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const fixture=`import React from 'react';import{createRoot}from'react-dom/client';import Arena from '/CommunityFootballArena.tsx';import '/index.css';createRoot(document.getElementById('root')).render(React.createElement(Arena,{me:location.search.includes('guest')?'':'me',friends:[{userId:'friend',displayName:'Fourth Down Club'}],onOpenAuth:()=>{document.body.dataset.auth='requested'}}));`;
const port = Number(process.env.BK_QA_PORT || 3059);
const base = `http://127.0.0.1:${port}`;
const handoffOnly = process.env.BK_QA_HANDOFF_ONLY === '1';
const server=await createServer({cacheDir:`/tmp/bk-football-vite-${port}`,server:{host:'127.0.0.1',port,strictPort:true,watch:null,hmr:false},plugins:[{name:'football-fixture',enforce:'pre',transform(code,id){if(id.endsWith('/footballArena.ts')){const a=code.indexOf('export async function footballArenaAction'),b=code.indexOf('export const footballTotal');return code.slice(0,a)+`export async function footballArenaAction(action,args={}){const r=await fetch('/__arena-rpc',{method:'POST',body:JSON.stringify({action,args})});const data=await r.json();if(!r.ok)throw new Error(data.message);return data;}\n`+code.slice(b);}},configureServer(s){s.middlewares.use(async(req,res,next)=>{if(req.url?.startsWith('/football-qa.html')){res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml(req.url,'<html><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body style="margin:0;background:#06090d;color:white"><div id="root"></div><script type="module" src="/football-qa.tsx"></script></body></html>'));}else next();});},resolveId(id){if(id==='/football-qa.tsx')return '\0football-qa.tsx';},load(id){if(id==='\0football-qa.tsx')return fixture;}}]});
await server.listen();await mkdir('artifacts/football-arena',{recursive:true});
const chromiumModule = process.env.BK_CHROMIUM_MODULE ? (await import(process.env.BK_CHROMIUM_MODULE)).default : null;
let browser,currentPage,currentWidth,currentCalls,currentErrors;
const consoleErrors=[],networkFailures=[];
const widths=process.env.WIDTHS?JSON.parse(process.env.WIDTHS):[320,390,1280];
try{
 for(const width of widths){
  browser = process.env.BK_QA_BROWSER === 'webkit' ? await webkit.launch({executablePath:process.env.BROWSER_PATH}) : await chromium.launch({
    executablePath: chromiumModule ? await chromiumModule.executablePath() : process.env.BROWSER_PATH || undefined,
    args: chromiumModule ? chromiumModule.args : ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });

  const page=await browser.newPage({viewport:{width,height:844},hasTouch:width<768,isMobile:width<768});page.setDefaultTimeout(120000);const errors=[];page.on('pageerror',e=>errors.push(e.message));let matches=[],calls=[],fail=!handoffOnly,interruptAfterSubmit=false,loseScoreRefresh=false,opponentFinished=true,releaseQuickMatch;
  await page.addInitScript(()=>{
    if(window===window.top)Object.defineProperty(document,'hidden',{get:()=>window.bkQaBackgrounded===true});
  });
  currentPage=page;currentWidth=width;currentCalls=calls;currentErrors=errors;
  page.on('console',message=>{if(message.type()==='error')consoleErrors.push({width,text:message.text()});});
  page.on('requestfailed',request=>networkFailures.push({width,url:request.url(),failure:request.failure()}));
  // Passively observe the short kickoff presentation inside each newly loaded frame.
  // Software rendering can finish a return while automation makes cross-process calls.
  await page.addInitScript(()=>{
    if(window===window.top)return;
    const visible=element=>{
      if(!element||!element.getClientRects().length)return false;
      for(let node=element;node instanceof Element;node=node.parentElement){
        const style=getComputedStyle(node);
        if(node.hidden||style.display==='none'||style.visibility==='hidden'||style.visibility==='collapse'||Number(style.opacity)===0)return false;
      }
      return true;
    };
    const observations=[];
    Object.defineProperty(window,'bkObservedKickoffs',{value:observations});
    const observe=()=>{
      const status=document.querySelector('#unitStatus'),loading=document.querySelector('#loading'),unit=document.querySelector('#liveUnits');
      if(observations.length||!status?.textContent?.includes('KICK RETURN')||visible(loading)||!visible(unit))return;
      observations.push({text:status.textContent,at:performance.now(),loadingVisible:false,unitVisible:true});
    };
    new MutationObserver(observe).observe(document,{subtree:true,childList:true,attributes:true,characterData:true});
    document.addEventListener('DOMContentLoaded',observe);
  });
  await page.route('**/*.supabase.co/**',r=>r.abort());
  await page.route('**/__arena-rpc',async route=>{
    const {action,args}=route.request().postDataJSON();calls.push({action,args});let result={};const m=matches.find(m=>m.id===args.id);
    if(action==='home'&&loseScoreRefresh){
      loseScoreRefresh=false;
      return route.fulfill({status:503,json:{message:'Score saved. Refresh interrupted.'}});
    }
    if(action==='home')result={matches,standings:matches.some(m=>m.status==='completed')?[{user_id:'friend',name:'Fourth Down Club',games:1,wins:1,losses:0,ties:0,rating:3},{user_id:'me',name:'You',games:1,wins:0,losses:1,ties:0,rating:0}]:[]};
    if(action==='create')matches=[{id:'football-test',challenger_id:'me',opponent_id:'friend',challenger_team:args.team,opponent_team:'BRK',challenger_name:'My very long player display name',opponent_name:'Fourth Down Club',status:'active',winner_id:null,created_at:new Date().toISOString(),expires_at:new Date(Date.now()+86400000).toISOString(),drives:(opponentFinished?[1,2,3]:[]).map(ordinal=>({user_id:'friend',ordinal,points:3,yards:50,plays:6,finished_at:new Date().toISOString(),forfeited:false}))}];
    if(action==='quick_match'){
      matches=[{id:'late-search',challenger_id:'me',opponent_id:null,challenger_team:args.team,opponent_team:null,challenger_name:'You',opponent_name:'',status:'open',winner_id:null,created_at:new Date().toISOString(),expires_at:new Date(Date.now()+86400000).toISOString(),drives:[]}];
      await new Promise(resolve=>{releaseQuickMatch=resolve;});result={id:'late-search',status:'open'};
    }
    if(action==='cancel'){if(m)m.status='cancelled';result={cancelled:true};}
    if(action==='begin'){m.drives.push({user_id:'me',ordinal:args.drive,points:null,yards:null,plays:null,finished_at:null,deadline:new Date(Date.now()+720000).toISOString()});result={token:'drive-token-'+args.drive,drive:args.drive,deadline:new Date(Date.now()+720000).toISOString(),seed:42+args.drive,team:m.challenger_team,opponent:m.opponent_team};}
    if(action==='submit'||action==='forfeit'){
      if(action==='submit'&&fail){fail=false;await route.fulfill({status:503,json:{message:'Connection interrupted. Retry saving this result.'}});return;}
      const drive=m.drives.find(d=>d.user_id==='me'&&d.ordinal===args.drive);Object.assign(drive,action==='submit'?args.stats:{points:0,yards:0,plays:0},{finished_at:new Date().toISOString(),forfeited:action==='forfeit'});
      if(action==='submit'&&interruptAfterSubmit){interruptAfterSubmit=false;loseScoreRefresh=true;}
      if(m.drives.filter(d=>d.finished_at).length===6){m.status='completed';m.winner_id='friend';}result={saved:true,points:drive.points};
    }
    await route.fulfill({json:result});
  });
  await page.goto(base+'/football-qa.html?guest');
  await page.getByRole('button',{name:'Pick your team',exact:true}).waitFor();
  assert.match(await page.getByRole('region',{name:'Football H2H',exact:true}).innerText(),/AUTOMATED PRACTICE/,'Guests are told their quick match uses a CPU');
  await page.getByRole('button',{name:'Pick your team',exact:true}).click();
  const selection=page.getByRole('dialog');
  await selection.getByRole('heading',{name:'Pick your team.'}).waitFor();
  assert.equal(await selection.locator('.bk-h2h-select-stars article').count(),3);
  assert(await selection.evaluate(el=>el.scrollWidth<=el.clientWidth),'Team selection fits '+width);
  await selection.getByRole('button',{name:'Browse all 32 teams'}).click();
  assert.equal(await selection.locator('#h2h-all-teams button').count(),32,'Every team remains reachable');
  await selection.locator('#h2h-all-teams button').filter({hasText:'Milwaukee'}).click();
  await selection.getByRole('heading',{name:/Milwaukee/}).waitFor();
  await page.screenshot({path:`artifacts/football-arena/teams-${width}.png`});
  await selection.getByRole('button',{name:'‹ Back',exact:true}).click();
  assert.equal(calls.length,0,'Guest selection does not call online RPC');
  await page.getByRole('button',{name:'Keep records'}).click();assert.equal(await page.locator('body').getAttribute('data-auth'),'requested');
  await page.goto(base+'/football-qa.html');await page.getByLabel('Your team',{exact:true}).selectOption('MIL');await page.getByLabel('Opponent',{exact:true}).selectOption('friend');await page.getByRole('button',{name:'Challenge friend'}).click();await page.getByRole('button',{name:'Play drive 1 of 3'}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'No overflow '+width);
  await page.screenshot({path:`artifacts/football-arena/lobby-${width}.png`,fullPage:true});
  if(width===390||handoffOnly){
    if(!handoffOnly){
    let failBoot=true;
    await page.route('**/play-moment-3d/game.js?**',route=>{
      if(failBoot){failBoot=false;return route.abort('failed');}
      return route.continue();
    });
    await page.getByRole('button',{name:'Play drive 1 of 3'}).click();
    await page.getByRole('heading',{name:'Kickoff didn’t load'}).waitFor();
    await page.getByRole('button',{name:'Retry kickoff',exact:true}).click();
    await page.locator('.football-session-frame:not([inert])').waitFor();
    const firstFrame=await page.locator('.football-session-frame').elementHandle().then(e=>e.contentFrame());
    await firstFrame.locator('#rotate').waitFor({state:'visible'});
    const clockBeforeRotate=await firstFrame.locator('#clock').textContent();
    await page.waitForTimeout(1800);
    assert.equal(await firstFrame.locator('#clock').textContent(),clockBeforeRotate,'The return waits while the phone is upright');
    await page.setViewportSize({width:844,height:390});
    for(let n=1;n<=3;n++){
      console.log(`Playing automatically launched official drive ${n} through kickoff and normal spike controls`);
      const iframe=page.locator(`iframe[src*="drive=${n}"]`);await iframe.waitFor();
      const frame=await iframe.elementHandle().then(e=>e.contentFrame());
      await frame.locator('#loading').waitFor({state:'hidden',timeout:120000});
      assert.equal(await frame.evaluate(()=>typeof window.bk3dTest),'undefined','Official frames have no QA game controls');
      assert.equal(await frame.locator('#restart').isVisible(),false,'No rematch button');
      await frame.waitForFunction(()=>window.bkObservedKickoffs?.length>0,{},{timeout:30000});
      assert.deepEqual(await frame.evaluate(()=>window.bkObservedKickoffs.map(({loadingVisible,unitVisible})=>({loadingVisible,unitVisible}))),[{loadingVisible:false,unitVisible:true}],'Every drive visibly presents its kickoff after loading');
      assert.equal(await frame.locator('#unitTouchback').isVisible(),false,'Opening kickoff cannot be skipped');
      // Steer the returner with the shipped control. An idle return can take
      // much longer on a software renderer than on a phone.
      const huddle=frame.locator('#breakHuddle'),stick=frame.locator('#stick');
      await frame.locator('#breakHuddle:visible, #stick:visible').first().waitFor({timeout:120000});
      if(await stick.isVisible()&&!await huddle.isVisible()){
        await stick.focus();await page.keyboard.down('ArrowRight');
        try{await huddle.waitFor({timeout:120000});}finally{await page.keyboard.up('ArrowRight');}
      }
      await huddle.waitFor({timeout:120000});
      assert.match(await frame.locator('.club.away').getAttribute('aria-label'),/Brooklyn/);
      assert.doesNotMatch(await frame.locator('#hud').innerText(),/CPU|simulated/i);
      const before=calls.filter(c=>c.action==='submit').length;
      await page.evaluate(({drive})=>window.postMessage({type:'bk-arena-result',matchId:'football-test',token:'drive-token-'+drive,drive,stats:{points:8,yards:75,plays:1}},location.origin),{drive:n});
      await frame.evaluate(({drive})=>parent.postMessage({type:'bk-arena-result',matchId:'football-test',token:'wrong-token',drive,stats:{points:8,yards:75,plays:1}},location.origin),{drive:n});
      await frame.evaluate(({drive})=>parent.postMessage({type:'bk-arena-result',matchId:'football-test',token:'drive-token-'+drive,drive:drive+1,stats:{points:8,yards:75,plays:1}},location.origin),{drive:n});
      // A browser round trip lets queued message listeners run before checking RPC calls.
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert.equal(calls.filter(c=>c.action==='submit').length,before,'Wrong source, token and drive cannot save scores');
      for(let down=1;down<=4;down++){await frame.locator('#breakHuddle').click();await frame.locator('#miniSpike').click();}
      if(n===1){await page.getByRole('alert').filter({hasText:'Connection interrupted'}).waitFor();await page.getByRole('button',{name:'Retry saving result'}).click();}
      if(n<3)await page.locator(`iframe[src*="drive=${n+1}"]`).waitFor();
    }
    await page.getByRole('heading',{name:'You lose',exact:true}).waitFor();
    const statsTable=page.getByRole('table',{name:'Offensive stats'});await statsTable.waitFor();
    assert.match(await statsTable.innerText(),/Total yards/);
    assert.match(await statsTable.innerText(),/—/,'Old opponent drives without detailed stats are unavailable, not zero');
    await page.setViewportSize({width:390,height:844});
    assert(await page.getByRole('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth),'Final comparison fits mobile');
    await page.screenshot({path:'artifacts/football-arena/results.png',fullPage:true});
    await page.getByRole('button',{name:'Back to main screen',exact:true}).last().click();
    await page.getByRole('button',{name:'Match history',exact:true}).click();await page.getByText('OPPONENT WINS',{exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:/Play drive/}).count(),0);
    await page.getByRole('button',{name:'Standings',exact:true}).click();await page.getByText('1W · 0L · 0T',{exact:true}).waitFor();
    const submitted=calls.filter(c=>c.action==='submit');assert.equal(submitted.length,4,'Three results plus one failed-save retry');
    assert.deepEqual(submitted[0].args,submitted[1].args,'Failed save retries exact stats/token');
    assert(submitted.every(c=>c.args.stats.points===0&&c.args.stats.plays===4),'Real game bridge sent four-spike turnovers');
    assert.deepEqual(calls.filter(c=>c.action==='begin').map(c=>c.args.drive),[1,2,3],'All drives start once and advance automatically');
    }
    // A lightweight iframe isolates session orchestration from the separately tested engine.
    let frameFault='';
    await page.route('**/play-moment-3d-preview.html?**',route=>{
      const fault=frameFault;frameFault='';
      const startup=fault==='stall'?'':`<script type="module">import{reportArenaField}from'/football-arena-bridge.js';reportArenaField('${fault==='boot'?'failed':'ready'}')</script>`;
      return route.fulfill({contentType:'text/html',body:`<!doctype html><html><body><canvas id="game"></canvas><a href="/">Back to Ball Knower</a>${startup}</body></html>`});
    });
    const sendFrameMessage=async (n,type,stats)=>{
      const iframe=page.locator(`iframe[src*="drive=${n}"]`);await iframe.waitFor();
      const handle=await iframe.elementHandle(),frame=await handle.contentFrame();
      await frame.waitForLoadState('domcontentloaded');
      await frame.evaluate(({type,stats})=>{const p=new URLSearchParams(location.search);parent.postMessage({type,matchId:p.get('bkArena'),token:p.get('token'),drive:Number(p.get('drive')),stats},location.origin);},{type,stats});
    };
    const sendResult=(n,stats)=>sendFrameMessage(n,'bk-arena-result',stats);
    // Opponent totals must not become a fabricated victory before their drives arrive.
    opponentFinished=false;matches=[];
    await page.goto(base+'/football-qa.html');
    await page.getByLabel('Opponent',{exact:true}).selectOption('friend');await page.getByRole('button',{name:'Challenge friend'}).click();
    await page.getByRole('button',{name:'Play drive 1 of 3'}).click();
    interruptAfterSubmit=true;
    await sendResult(1,{points:3,yards:35,plays:6});
    await page.getByRole('alert').filter({hasText:'Refresh interrupted'}).waitFor();
    assert.equal(await page.locator('iframe').count(),0,'The finished 3D drive is released while saving or retrying');
    assert.equal(matches[0].drives.filter(d=>d.user_id==='me'&&d.finished_at).length,1);
    const savedRequest=calls.filter(c=>c.action==='submit').at(-1);
    await page.getByRole('button',{name:'Retry saving result'}).click();
    await page.getByRole('heading',{name:'Drive complete',exact:true}).waitFor();
    assert.deepEqual(calls.filter(c=>c.action==='submit').at(-1),savedRequest,'Retry uses the original drive token and stats');
    assert.equal(matches[0].drives.filter(d=>d.user_id==='me'&&d.finished_at).length,1);
    await page.getByRole('button',{name:'Exit',exact:true}).click();
    await page.getByRole('alertdialog',{name:'Leave match?'}).waitFor();
    await page.waitForTimeout(2100);
    assert.equal(await page.locator('iframe[src*="drive=2"]').count(),0,'Exit confirmation pauses the next kickoff');
    await page.getByRole('button',{name:'Keep playing',exact:true}).click();
    for(let n=2;n<=3;n++)await sendResult(n,{points:3,yards:35,plays:6});
    await page.getByRole('heading',{name:/Waiting for your opponent/i}).waitFor();
    assert.equal(await page.getByRole('heading',{name:/^You win!$|^You lose$|^Tie game$/}).count(),0,'Pending opponent has no declared result');
    await page.screenshot({path:'artifacts/football-arena/opponent-pending.png'});
    const pending=matches[0];pending.drives.push(...[1,2,3].map(ordinal=>({user_id:'friend',ordinal,points:7,yards:60,plays:7,finished_at:new Date().toISOString(),forfeited:false})));
    pending.status='completed';pending.winner_id='friend';
    await page.getByRole('heading',{name:'You lose',exact:true}).waitFor({timeout:30000});
    await page.getByRole('button',{name:'Back to main screen',exact:true}).last().click();
    // Another match exercises startup, backgrounding, reconnect and reopening a saved result.
    matches=[];await page.goto(base+'/football-qa.html');
    await page.getByLabel('Opponent',{exact:true}).selectOption('friend');await page.getByRole('button',{name:'Challenge friend'}).click();
    const beforeRecovery=calls.length;
    if(width===390)await page.clock.install();
    frameFault=width===390?'stall':'boot';await page.getByRole('button',{name:'Play drive 1 of 3'}).click();
    if(width===390){
      await page.locator('.football-session-frame').waitFor();
      await page.clock.fastForward(46000);
    }
    await page.getByRole('heading',{name:'Kickoff didn’t load'}).waitFor();
    const originalSrc=await page.locator('iframe').getAttribute('src');
    await page.getByRole('button',{name:'Retry kickoff'}).click();
    await page.locator('.football-session-frame:not([inert])').waitFor();
    assert.equal(await page.locator('iframe').getAttribute('src'),originalSrc,'Retry keeps the same issued attempt');
    assert.equal(calls.slice(beforeRecovery).filter(c=>c.action==='begin').length,1);
    await page.evaluate(()=>{window.bkQaBackgrounded=true;document.dispatchEvent(new Event('visibilitychange'));});
    fail=true;await sendResult(1,{points:7,yards:75,plays:8});
    await page.getByRole('button',{name:'Retry saving result'}).waitFor();
    const offlineSubmit=calls.filter(c=>c.action==='submit').at(-1);
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await page.getByRole('heading',{name:'Drive complete',exact:true}).waitFor();
    assert.deepEqual(calls.filter(c=>c.action==='submit').at(-1),offlineSubmit);
    await page.waitForTimeout(1500);
    assert.equal(await page.locator('iframe').count(),0,'No new field launches in the background');
    assert.equal(calls.slice(beforeRecovery).filter(c=>c.action==='begin').length,1);
    await page.evaluate(()=>{window.bkQaBackgrounded=false;document.dispatchEvent(new Event('visibilitychange'));});
    await page.locator('.football-session-frame:not([inert])[src*="drive=2"]').waitFor();
    const driveFrame=await page.locator('.football-session-frame').elementHandle().then(handle=>handle.contentFrame());
    await driveFrame.getByRole('link',{name:'Back to Ball Knower'}).click();
    await page.getByRole('button',{name:'Keep playing'}).click();
    assert.match(driveFrame.url(),/drive=2/,'Cancelling the exit preserves the running field');
    if(width===390){
      await page.route('**/field-navigation-fixture',route=>route.fulfill({contentType:'text/html',body:'<h1>Home</h1>'}));
      await driveFrame.goto(base+'/field-navigation-fixture');
    }else{
      await sendFrameMessage(2,'bk-arena-failed');
    }
    await page.getByRole('heading',{name:'The drive was interrupted'}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Retry kickoff'}).count(),0,'A live drive cannot restart');
    await page.getByRole('button',{name:'Record 0 and continue'}).click();
    await page.locator('.football-session-frame:not([inert])[src*="drive=3"]').waitFor();
    assert.equal(matches[0].drives.filter(d=>d.user_id==='me'&&d.forfeited).length,1);
    fail=true;await sendResult(3,{points:3,yards:52,plays:5});
    await page.getByRole('button',{name:'Retry saving result'}).waitFor();
    const reloadSubmit=calls.filter(c=>c.action==='submit').at(-1);
    await page.reload();
    await page.getByRole('button',{name:'Retry saved drive 3'}).click();
    await page.getByRole('heading',{name:'Waiting for your opponent'}).waitFor();
    assert.deepEqual(calls.filter(c=>c.action==='submit').at(-1),reloadSubmit);
    assert.deepEqual(calls.slice(beforeRecovery).filter(c=>c.action==='begin').map(c=>c.args.drive),[1,2,3]);
    assert.deepEqual(matches[0].drives.filter(d=>d.user_id==='me').map(d=>d.points),[7,0,3]);
    await page.getByRole('button',{name:'Back to main screen',exact:true}).last().click();
    await page.getByRole('button',{name:'View saved scorecard',exact:true}).waitFor();
    // Cancel before the quick-match response arrives: the late queue row must still close.
    matches=[];await page.goto(base+'/football-qa.html');
    await page.getByRole('button',{name:'Pick your team',exact:true}).click();
    const queued=page.waitForRequest(r=>r.url().endsWith('/__arena-rpc')&&r.postDataJSON().action==='quick_match');
    await page.getByRole('button',{name:'Find online player',exact:true}).click();await queued;
    await page.getByRole('button',{name:'Cancel search',exact:true}).click();
    const cancelled=page.waitForRequest(r=>r.url().endsWith('/__arena-rpc')&&r.postDataJSON().action==='cancel');
    assert.equal(typeof releaseQuickMatch,'function');releaseQuickMatch();await cancelled;
    await page.getByRole('heading',{name:'Pick your team.'}).waitFor();
    assert.equal(await page.locator('iframe').count(),0,'Late matchmaking response cannot launch a cancelled session');
    await page.getByRole('dialog').getByRole('button',{name:'‹ Back',exact:true}).click();
    // Guest matchmaking really lasts 30 seconds and then automatically starts all drives.
    await page.goto(base+'/football-qa.html?guest');
    const beforeGuest=calls.length;
    await page.getByRole('button',{name:'Pick your team',exact:true}).click();
    const started=Date.now();await page.getByRole('button',{name:'Start quick practice',exact:true}).click();
    assert.equal(await page.locator('iframe').count(),0,'Matchmaking is a separate screen');
    await page.locator('iframe[src*="drive=1"]').waitFor({timeout:40000});
    assert(Date.now()-started>=29000,'Guest matching does not skip the 30-second search');
    const opponentLabel=page.locator('.football-session-score small');await opponentLabel.waitFor();
    assert.match(await opponentLabel.innerText(),/CPU · automated practice/,'Simulated scores are never attributed to a human handle');
    assert.match(await page.getByRole('dialog').innerText(),/automated practice/i);
    for(let n=1;n<=3;n++)await sendResult(n,{points:8,yards:75,plays:1});
    await page.getByRole('heading',{name:/^You win!$|^Tie game$/}).waitFor();
    assert.equal(calls.length,beforeGuest,'Guest quick match uses no private online RPC');
    await page.screenshot({path:'artifacts/football-arena/guest-results.png'});
    await page.getByRole('button',{name:'Play automated rematch',exact:true}).click();
    await page.locator('iframe[src*="drive=1"]').waitFor();
    assert.match(await page.locator('.football-session-score').innerText(),/You 0/,'A practice rematch begins with a fresh scorecard');
    assert.equal(calls.length,beforeGuest,'Automated rematch never writes online standings');

  }
  assert.deepEqual(errors,[]);await browser.close();
 }
 console.log(JSON.stringify({status:'PASS',widths,officialDrives:!handoffOnly&&widths.includes(390)?3:0,coverage:handoffOnly?'Drive handoff, score refresh retry, exit and resume, guest practice and match results':widths.includes(390)?'Selection, all 32 teams, three automatic official kickoffs/drives, bridge source/token validation, save retry, comparison, history, standings, guest matchmaking and pending-result/cancel fixtures':'Team selection and lobby mobile layouts'}));
}catch(error){
 const prefix=`artifacts/football-arena/failure-${currentWidth||'startup'}`;
 if(currentPage&&!currentPage.isClosed()){
  await currentPage.screenshot({path:prefix+'.png',fullPage:true,timeout:10000}).catch(()=>{});
  const frames=await Promise.all(currentPage.frames().map(async frame=>{
   try{return await frame.evaluate(()=>({url:location.href,title:document.title,text:document.body?.innerText,loading:document.querySelector('#loading')?.outerHTML,unitStatus:document.querySelector('#unitStatus')?.outerHTML,observedKickoffs:window.bkObservedKickoffs,visibleButtons:[...document.querySelectorAll('button')].filter(button=>button.getBoundingClientRect().width&&button.getBoundingClientRect().height).map(button=>({id:button.id,text:button.innerText,disabled:button.disabled})),diagnostics:typeof window.bk3dDiagnostics==='function'?window.bk3dDiagnostics():null}));}
   catch(reason){return {url:frame.url(),error:String(reason)};}
  }));
  await writeFile(prefix+'.json',JSON.stringify({failure:String(error.stack||error),width:currentWidth,calls:currentCalls,pageErrors:currentErrors,consoleErrors,networkFailures,frames},null,2)).catch(()=>{});
 }
 throw error;
}finally{await browser?.close();await server.close();}
