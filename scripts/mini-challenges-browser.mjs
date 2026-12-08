import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
const fixture=`import React from 'react';import{createRoot}from'react-dom/client';import MiniGames from '/CommunityMiniGames.tsx';import '/index.css';createRoot(document.getElementById('root')).render(React.createElement(MiniGames,{me:location.search.includes('guest')?'':'me',friends:[{userId:'friend',displayName:'Fourth Down Club'}],onOpenAuth:()=>{document.body.dataset.auth='requested'}}));`;
const adapter=`export const miniChallengeAction=async(action,args={})=>{const r=await fetch('/__mini-rpc',{method:'POST',body:JSON.stringify({action,args})});const d=await r.json();if(!r.ok)throw new Error(d.message);return d};export const subscribeCommunity=()=>()=>{};`;
const server=await createServer({cacheDir:'/tmp/bk-mini-vite-cache',server:{host:'127.0.0.1',port:3058,strictPort:true,watch:null,hmr:false},plugins:[{name:'mini-fixture',enforce:'pre',transform(code,id){if(id.endsWith('/CommunityMiniGames.tsx'))return code.replaceAll("'./communityCloud'","'/__mini-adapter.js'");},configureServer(s){s.middlewares.use(async(req,res,next)=>{if(req.url?.startsWith('/mini-qa.html')){res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml(req.url,'<html><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body style="margin:0;background:#06090d;color:white"><div id="root"></div><script type="module" src="/mini-qa.tsx"></script></body></html>'));}else next();});},resolveId(id,importer){if(id==='/mini-qa.tsx')return '\0mini-qa.tsx';if(id==='/__mini-adapter.js')return '\0mini-adapter.ts';},load(id){if(id==='\0mini-qa.tsx')return fixture;if(id==='\0mini-adapter.ts')return adapter;}}]});
await server.listen();await mkdir('artifacts/mini-challenges',{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const base='http://127.0.0.1:3058';
try{
 for(const width of [320,390,1280]){
  const context=await browser.newContext({viewport:{width,height:844},hasTouch:width<768,isMobile:width<768});const page=await context.newPage();const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log('PAGE ERROR',e.message);});page.on('requestfailed',r=>console.log('FAILED',r.url(),r.failure()?.errorText));page.on('console',m=>{if(m.type()==='error')console.log('CONSOLE',m.text());});let rows=[],calls=[],failSubmit=true;
  await page.route('**/*.supabase.co/**',r=>r.abort());
  await page.route('**/__mini-rpc',async route=>{
   const {action,args}=route.request().postDataJSON();calls.push({action,args});let result={};
   if(action==='list')result=rows;
   if(action==='create'){rows=[{id:'test-match',game:args.game,challenger_id:'me',opponent_id:'friend',challenger_name:'Eli with a very long display name',opponent_name:'Fourth Down Club',status:'active',seed:3456,expires_at:new Date(Date.now()+86400000).toISOString(),challenger_stats:null,opponent_stats:{time:4.8,split10:1.8,split20:3},winner_id:null,created_at:new Date().toISOString()}];}
   if(action==='begin')result={token:'test-token'};
   if(action==='submit'){if(failSubmit){failSubmit=false;await route.fulfill({status:503,json:{message:'Connection interrupted. Retry your result.'}});return;}rows[0]={...rows[0],challenger_stats:args.stats,status:'completed',winner_id:'me'};result={saved:true};}
   await route.fulfill({json:result});
  });
  await page.goto(base+'/mini-qa.html?guest');await page.getByRole('button',{name:'Sign in to challenge'}).click();assert.equal(await page.locator('body').getAttribute('data-auth'),'requested');assert.equal(calls.length,0,'Guests never call private RPC');assert.equal(await page.getByRole('link',{name:/Practice 40-Yard Dash/}).getAttribute('href'),'/combine.html?drill=dash');
  assert.equal(await page.locator('.bk-mini-game-list').getByRole('button',{pressed:true}).count(),1);
  await page.goto(base+'/combine.html?drill=dash&create=1');await page.getByRole('region',{name:'Mini game athlete builder'}).waitFor();assert.equal(await page.getByRole('button',{name:'Start dash',exact:true}).count(),0,'The drill cannot start before athlete setup');assert.equal(await page.locator('[data-athlete-live-preview=true]').count(),1,'The creator always has a full-body live preview');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'No setup overflow at '+width);await page.screenshot({path:`artifacts/mini-challenges/athlete-setup-${width}.png`,fullPage:true});
  if(width===390){await page.getByRole('tab',{name:'Player',exact:true}).click();await page.getByLabel('Mini game player name').fill('Combine Creator');await page.getByRole('tab',{name:'Build',exact:true}).click();await page.locator('.bk-studio-presets summary').click();await page.getByRole('button',{name:/^MUSCULAR/}).click();await page.getByLabel('HEIGHT').fill('74');await page.getByLabel('ARMS').fill('81');assert.equal(await page.locator('[data-athlete-live-preview=true]').getAttribute('data-arm-size'),'81');await page.getByRole('tab',{name:'Face',exact:true}).click();await page.getByRole('button',{name:'Fair',exact:true}).click();await page.getByRole('tab',{name:'Hair',exact:true}).click();await page.getByRole('button',{name:'Braids',exact:true}).click();await page.getByRole('button',{name:'Auburn',exact:true}).click();await page.getByRole('tab',{name:'Tattoos',exact:true}).click();await page.getByRole('button',{name:'Full Sleeve',exact:true}).click();await page.getByRole('button',{name:'Both Arms',exact:true}).click();await page.getByRole('button',{name:'Geometric',exact:true}).click();const preview=page.locator('[data-athlete-live-preview=true]');assert.equal(await preview.getAttribute('data-skin-tone'),'fair');assert.equal(await preview.getAttribute('data-hair-style'),'braids');assert.equal(await preview.getAttribute('data-tattoo-coverage'),'full-sleeve');await page.getByRole('button',{name:'Save My Player',exact:true}).click();await page.locator('.combine-action').waitFor({timeout:60000});const savedAthlete=await page.evaluate(()=>JSON.parse(localStorage.getItem('ballknower_solo_my_player_v2')));assert.equal(savedAthlete.name,'Combine Creator');assert.equal(savedAthlete.bodyPresetId,'custom');assert.equal(savedAthlete.heightInches,74);assert.equal(savedAthlete.armSize,81);assert.equal(savedAthlete.skinTone,'fair');assert.equal(savedAthlete.hairStyle,'braids');assert.equal(savedAthlete.hairColor,'auburn');assert.equal(savedAthlete.tattooCoverage,'full-sleeve');assert.equal(savedAthlete.tattooArms,'both');assert.equal(savedAthlete.tattooStyle,'geometric');}
  await page.goto(base+'/mini-qa.html');await page.getByLabel('Choose your opponent').selectOption('friend');await page.getByRole('button',{name:'Create challenge',exact:true}).click();await page.getByRole('button',{name:'Play your turn'}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'No horizontal overflow at '+width);
  await page.screenshot({path:`artifacts/mini-challenges/lobby-${width}.png`,fullPage:true});
  if(width===390){
   await page.getByRole('button',{name:'Play your turn'}).click();const iframe=page.frameLocator('iframe');await iframe.locator('.combine-action').waitFor({timeout:60000});
   await page.evaluate(()=>window.postMessage({type:'bk-mini-result',challengeId:'test-match',token:'test-token',stats:{time:1}},location.origin));await page.waitForTimeout(150);assert(!calls.some(c=>c.action==='submit'),'Ignore same-page spoofed result');
   const gameFrame=page.frames().find(f=>f.url().includes('/combine.html'));await gameFrame.waitForFunction(()=>!document.querySelector('.combine-action')?.disabled,{},{timeout:60000});
   assert.equal(await gameFrame.locator('.combine-athlete-stats').innerText(),'SPEED 85');
   // The discard warning protects the in-memory result only when recovery storage
   // is unavailable. A retained result can safely leave and reopen the challenge.
   const resultKey='bk-mini-result:v1:me:challenge:test-match';
   await page.evaluate(key=>{const setItem=Storage.prototype.setItem;Storage.prototype.setItem=function(name,value){if(this===sessionStorage&&name===key)throw new DOMException('Storage disabled for this result','QuotaExceededError');return setItem.call(this,name,value);};window.__restoreMiniResultStorage=()=>{Storage.prototype.setItem=setItem;delete window.__restoreMiniResultStorage;};},resultKey);
   const readDashStart = () => gameFrame.evaluate(() => ({
    phase: document.querySelector('.combine-game')?.dataset.phase ?? null,
    paused: Boolean(document.querySelector('[aria-label="Dash paused"]')),
    focused: document.hasFocus(),
    visibility: document.visibilityState,
    startDisabled: document.querySelector('.combine-action')?.disabled ?? null,
   }));
   let afterTap;
   try {
    await gameFrame.locator('.combine-hud:not([inert])').getByRole('button',{name:'Start dash',exact:true}).tap();
    afterTap = await readDashStart();
    await gameFrame.locator('.combine-game[data-phase="running"]').waitFor({timeout:30000});
   } catch (error) {
    const atFailure = await readDashStart().catch(() => null);
    console.error('Embedded dash did not start', { afterTap, atFailure });
    await page.screenshot({path:'artifacts/mini-challenges/dash-start-timeout.png'}).catch(() => {});
    throw error;
   }
   await gameFrame.evaluate(()=>{let last=-1;function step(){if(document.querySelector('.combine-game')?.dataset.phase!=='running')return;const t=parseFloat(document.querySelector('.combine-timer').textContent);if(t-last>=.24){document.querySelector('.combine-stride[data-next="true"]')?.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,pointerId:77}));last=t;}requestAnimationFrame(step);}requestAnimationFrame(step);});
   try {
    await page.getByRole('button',{name:'Retry saving result'}).waitFor({timeout:45000});
   } catch (error) {
    console.error('Embedded dash did not reach save retry', {
     dash: await readDashStart().catch(() => null),
     actions: calls.map(call => call.action),
    });
    throw error;
   }
   assert(calls.find(c=>c.action==='submit').args.stats.time>3,'Real game reports completed time');
   const cancelledExit=page.waitForEvent('dialog');const exitClick=page.getByRole('button',{name:'Leave mini game challenge'}).click();const discardWarning=await cancelledExit;assert.match(discardWarning.message(),/storage is unavailable/);await discardWarning.dismiss();await exitClick;assert(await page.getByRole('button',{name:'Retry saving result'}).isVisible(),'Cancelled exit preserves the unsaved result');
   assert.equal(await page.evaluate(key=>sessionStorage.getItem(key),resultKey),null,'A failed storage write never claims result recovery');
   await page.evaluate(()=>window.__restoreMiniResultStorage());failSubmit=true;await page.getByRole('button',{name:'Retry saving result'}).click();await page.getByText('Your result is retained on this device. Reopen this challenge to retry without playing again.',{exact:true}).waitFor();await page.getByRole('button',{name:'Retry saving result'}).waitFor();
   const pendingResult=await page.evaluate(key=>JSON.parse(sessionStorage.getItem(key)),resultKey);assert.equal(pendingResult.token,'test-token');assert.deepEqual(pendingResult.stats,calls.find(c=>c.action==='submit').args.stats,'Recovery retains the exact completed result');
   const resultDialog=page.getByRole('dialog',{name:'40-Yard Dash head to head'}),resultLabel=await resultDialog.locator('.bk-mini-post-result > strong').innerText(),begins=calls.filter(c=>c.action==='begin').length;
   await page.getByRole('button',{name:'Leave mini game challenge'}).click();await resultDialog.waitFor({state:'hidden'});await page.getByRole('button',{name:'Retry result save',exact:true}).click();await page.getByRole('button',{name:'Retry saving result'}).waitFor();assert.equal(calls.filter(c=>c.action==='begin').length,begins,'Recovering the result does not begin another game');assert.equal(await resultDialog.locator('iframe').count(),0,'Recovering the result does not replay the drill');assert.equal(await resultDialog.locator('.bk-mini-post-result > strong').innerText(),resultLabel,'Reopening preserves the completed result');
   await page.getByRole('button',{name:'Retry saving result'}).click();await page.getByRole('heading',{name:'RESULT LOCKED'}).waitFor();assert(await page.getByRole('complementary',{name:'Scouting report'}).isVisible());const download=page.waitForEvent('download');await page.getByRole('button',{name:'Download result card'}).click();assert.equal((await download).suggestedFilename(),'ball-knower-dash-result.png');await page.screenshot({path:'artifacts/mini-challenges/locked-result.png'});
   assert.equal(await page.evaluate(key=>sessionStorage.getItem(key),resultKey),null,'A locked result clears its recovery receipt');
   await page.setViewportSize({width:844,height:320});assert.equal(await page.locator('.bk-mini-post-result').evaluate(el=>getComputedStyle(el).overflowY),'auto','Landscape recap scrolls to every action');
   await page.getByRole('button',{name:'Back to challenges'}).click();await page.setViewportSize({width,height:844});await page.getByText('You win',{exact:true}).waitFor();await page.getByText('Compare all stats').click();assert(await page.getByRole('table').isVisible());assert(await page.getByRole('region',{name:'Rivalry records'}).isVisible());await page.getByRole('button',{name:'Challenge to rematch'}).click();await page.getByRole('button',{name:'Play your turn'}).waitFor();assert.deepEqual(calls.filter(c=>c.action==='create').at(-1).args,{game:'dash',opponent:'friend'});
   const submissions=calls.filter(c=>c.action==='submit');assert.equal(submissions.length,3,'Two failed saves and the final successful retry');for(const submission of submissions.slice(1))assert.deepEqual(submission.args,submissions[0].args,'Retry preserves same stats and token');
  }
  assert.deepEqual(errors,[]);await context.close();
 }
 console.log('PASS: full-body athlete creator at 320/390/1280, live body/skin/hair/tattoo edits → saved 3D practice dash, guest auth gate, friend challenge, real 3D dash → iframe bridge → unavailable-storage exit cancellation → retained result reopening → immutable save retry → locked result → comparison; spoofed parent message rejected.');
}finally{await browser.close();await server.close();}
