import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
const out='artifacts/combine';await mkdir(out,{recursive:true});
// This fixture serves the real production components without the unrelated
// account/intro flow. It exists only inside the test server.
const fixture=`import React from 'react';import{createRoot}from'react-dom/client';import{FranchiseSeason}from'/FranchiseSeason.tsx';import{HomeMiniGamesFeature}from'/HomeMiniGamesFeature.tsx';import{SOLO_PLAYERS_DATABASE,SOLO_TEAM_THEMES}from'/soloUniverse.ts';import'/index.css';createRoot(document.getElementById('root')).render(React.createElement('div',null,React.createElement(HomeMiniGamesFeature),React.createElement(FranchiseSeason,{title:'Combine regression',userTeam:SOLO_TEAM_THEMES[0],roster:SOLO_PLAYERS_DATABASE.slice(0,53),saveKey:'bk-qa-combine',onBack:()=>{document.body.dataset.returned='yes'}})));`;
const server=await createServer({server:{host:'127.0.0.1',port:3057},plugins:[{name:'combine-fixture',configureServer(s){s.middlewares.use(async(req,res,next)=>{if(req.url==='/combine-qa.html'){res.setHeader('Content-Type','text/html');res.end(await s.transformIndexHtml(req.url,'<html><head><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body><div id="root"></div><script type="module" src="/combine-qa.js"></script></body></html>'));}else next();});},resolveId(id){if(id==='/combine-qa.js')return '\0combine-qa';},load(id){if(id==='\0combine-qa')return fixture;}}]});await server.listen();
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:Number(process.env.TEST_DPR||1)});page.setDefaultTimeout(45000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const action=page.locator('.combine-action'),meter=page.getByRole('meter',{name:'Sprint speed'});
 const launch=async()=>{await action.click();await page.waitForFunction(()=>document.querySelector('.combine-action')?.disabled);await page.waitForFunction(()=>document.querySelector('.combine-game').dataset.phase==='running').catch(async e=>{console.error(await page.locator('.combine-game').innerText());throw e;});assert(await page.getByLabel('Green light').isVisible());assert.equal(await page.getByRole('button',{name:'Go',exact:true}).count(),0);};
 // Follow only the requested side at a natural pace, not a timing target.
 const drive=async()=>page.evaluate(()=>{window.__combineDrive=true;let last=-1;function input(){if(!window.__combineDrive||document.querySelector('.combine-game')?.dataset.phase!=='running')return;const t=parseFloat(document.querySelector('.combine-timer').textContent);if(t-last>=.24){document.querySelector('.combine-stride[data-next="true"]').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,pointerId:77}));last=t;}requestAnimationFrame(input);}requestAnimationFrame(input);});
 const bounds=async selectors=>{for(const selector of selectors){const b=await page.locator(selector).boundingBox(),vp=page.viewportSize();assert(b&&b.x>=0&&b.y>=0&&b.x+b.width<=vp.width+1&&b.y+b.height<=vp.height+1,selector+' clipped');}};
 console.log('Loading standalone');await page.goto('http://127.0.0.1:3057/combine.html');await page.waitForFunction(()=>!document.querySelector('.combine-action')?.disabled);

 assert.equal(await page.locator('.combine-scene').getAttribute('data-character'),'native-athlete');
 assert.equal(await page.locator('.combine-start-note').count(),0);
 // Standalone drills load the user's single Locker athlete.
 assert.ok(await page.locator('.combine-athlete-info > b').innerText());
 assert.equal(await page.getByRole('button',{name:'Next athlete',exact:true}).count(),0);
 for(const size of [{width:320,height:568},{width:390,height:844},{width:844,height:390}]){
  await page.setViewportSize(size);await bounds(['.combine-action','.combine-athlete']);
  const a=await action.boundingBox(),c=await page.locator('.combine-athlete').boundingBox();assert(a.x>=c.x+c.width||a.y+a.height<=c.y||c.x>=a.x+a.width,'START overlaps player card');
  await page.screenshot({path:out+'/design-'+size.width+'.png'});
 }
 await page.setViewportSize({width:390,height:844});

 console.log('Starting run');await launch();console.log('Running');assert.equal(await page.evaluate(()=>document.activeElement.className),'combine-game');await page.keyboard.press('a');await drive();await bounds(['.combine-stride:first-child','.combine-stride:last-child','.combine-speed','.combine-athlete']);assert.equal(await page.locator('.combine-finish,.combine-rhythm').count(),0);
 console.log('Waiting for max speed');await page.waitForFunction(()=>Number(document.querySelector('[role="meter"]').getAttribute('aria-valuenow'))>=90);await page.evaluate(()=>window.__combineDrive=false);await page.screenshot({path:out+'/flow-max-portrait.png'});
 const high=Number(await meter.getAttribute('aria-valuenow'));await page.locator('.combine-stride[data-next="false"]').dispatchEvent('pointerdown',{button:0,pointerId:79});assert(Number(await meter.getAttribute('aria-valuenow'))<high-5);await page.screenshot({path:out+'/flow-speed-drop.png'});await drive();
 await page.getByRole('button',{name:'SECOND ATTEMPT'}).waitFor({timeout:120000});let records=await page.evaluate(()=>JSON.parse(localStorage.getItem('bk-combine-forty-v1')));assert.equal(records.length,1);assert.equal(records[0].ruleset,'flow-v3');assert(records[0].accuracy.flow>70);assert(await page.getByText('Simulated peers',{exact:true}).isVisible());assert.equal(await page.getByRole('button',{name:'Final effort'}).count(),0);await page.screenshot({path:out+'/flow-results.png'});
 await page.getByRole('button',{name:'SECOND ATTEMPT'}).click();await page.setViewportSize({width:844,height:390});await launch();await drive();await page.getByRole('button',{name:'Pause dash'}).click();const before=await page.locator('.combine-timer').innerText();await page.waitForTimeout(250);assert.equal(await page.locator('.combine-timer').innerText(),before);await page.getByRole('button',{name:'RESUME',exact:true}).click();await bounds(['.combine-stride:first-child','.combine-stride:last-child','.combine-speed','.combine-athlete']);await page.screenshot({path:out+'/flow-landscape.png'});
 await page.getByRole('button',{name:'NEW SESSION'}).waitFor({timeout:120000});await page.locator('.combine-comparison').waitFor();await page.getByRole('button',{name:'NEW SESSION'}).click();await launch();await page.getByRole('button',{name:'SECOND ATTEMPT'}).waitFor({timeout:120000});records=await page.evaluate(()=>JSON.parse(localStorage.getItem('bk-combine-forty-v1')));assert.equal(records.length,3);assert(records[2].splits[2]>records[0].splits[2]+.8);assert.equal(records[2].accuracy.flow,0);
 await page.reload();await page.waitForFunction(()=>!document.querySelector('.combine-action')?.disabled);assert((await page.locator('.combine-athlete').innerText()).includes('BEST'));
 await action.click();await page.keyboard.press('Escape');await page.getByRole('button',{name:'RESUME',exact:true}).click();assert.equal(await page.locator('.combine-game').getAttribute('data-phase'),'idle');
 await page.goto('http://127.0.0.1:3057/combine-qa.html');await page.getByRole('button',{name:'Scout prospects'}).waitFor();const season=await page.evaluate(()=>localStorage.getItem('bk-qa-combine:season'));await page.getByRole('button',{name:'Scout prospects'}).click();await page.waitForFunction(()=>document.querySelector('.combine-action')&&!document.querySelector('.combine-action').disabled);
 const originalName=await page.locator('.combine-athlete-name').innerText();
 await page.getByRole('button',{name:'Next athlete',exact:true}).click();assert.notEqual(await page.locator('.combine-athlete-name').innerText(),originalName);
 await page.getByRole('button',{name:'Previous athlete',exact:true}).click();assert.equal(await page.locator('.combine-athlete-name').innerText(),originalName);
 await launch();await drive();await bounds(['.combine-stride:first-child','.combine-stride:last-child','.combine-speed']);
 await page.getByRole('button',{name:'BACK TO FRANCHISE',exact:true}).waitFor({timeout:120000});await page.getByRole('button',{name:'BACK TO FRANCHISE',exact:true}).click();await page.getByRole('table',{name:'Your recorded bests · this Combine'}).waitFor();assert.equal(await page.evaluate(()=>localStorage.getItem('bk-qa-combine:season')),season);
 await page.getByRole('button',{name:'Test roster'}).click();await page.waitForFunction(()=>document.querySelector('.combine-action')&&!document.querySelector('.combine-action').disabled);await page.getByRole('button',{name:'Leave Combine'}).click();assert(await page.getByRole('button',{name:'Scout prospects'}).isVisible());assert.deepEqual(errors,[]);
 // A failed detailed-asset request must offer an exit, not silently show the old runner.
 await page.route('**/combine-native-athlete-v1.glb*',route=>route.abort());
 await page.goto('http://127.0.0.1:3057/combine.html');await page.getByRole('heading',{name:'COMBINE UNAVAILABLE'}).waitFor();assert.equal(await page.locator('.combine-scene canvas').count(),0);assert(await page.getByRole('button',{name:'BACK',exact:true}).isVisible());

 console.log('PASS one-tap automatic green launch, natural alternation reaches green, wrong-side input drops actual meter, automatic finish, simplified results, keyboard, pause/resume, portrait/landscape, comparison, persistence, both Franchise launchers and season integrity.');
}catch(error){console.error(error);for(const p of browser.contexts().flatMap(c=>c.pages()))console.error(await p.locator('body').innerText().catch(()=>'<unavailable>'));throw error;}finally{await browser.close();await server.close();}
