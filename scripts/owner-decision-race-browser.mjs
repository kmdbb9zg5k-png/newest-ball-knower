import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {createServer} from 'node:http';
import {build} from 'esbuild';
import {chromium} from 'playwright';

const fixtures = {
  './CloudSyncProvider': "export const OWNER_CLOUD_SYNC_EVENT='owner-saved',OWNER_CLOUD_CONFLICT_EVENT='owner-conflict';",
  './cloudSyncCoordinator': "export const flushAllCloudState=async()=>{},markCloudStateCommitted=()=>window.commits++;",
  './supabase': `export const supabase={rpc:async()=>({data:[],error:null}),auth:{onAuthStateChange(callback){
    window.switchOwner=id=>{window.owner=id;callback('SIGNED_IN',{user:{id}});};
    window.switchOwner('first-account');return {data:{subscription:{unsubscribe(){}}}};
  },getSession:async()=>{window.tokenReads=(window.tokenReads||0)+1;const owner=window.tokenOwner||window.owner;return {data:{session:{access_token:owner,user:{id:owner}}}};}}};
  export const ensureOnlineSession=async()=>({id:window.owner});`,
};
const entry=`import React from 'react';import{createRoot}from'react-dom/client';import{OwnerBusinessMode}from'./OwnerBusinessMode';import{SOLO_UNIVERSE_VERSION}from'./soloUniverse';
localStorage.setItem('ballknower_cloud_owner_v1','first-account');
const staff={id:'cap',name:'Fixture GM',role:'GM',football:78,culture:70,costM:7.5};
localStorage.setItem('ballknower_owner_career_v3',JSON.stringify({universeVersion:SOLO_UNIVERSE_VERSION,ownerName:'Owner A',cashM:350,gm:staff,coach:{...staff,id:'coach'}}));
window.commits=0;createRoot(document.getElementById('root')).render(<OwnerBusinessMode onBack={()=>{}}/>);`;
const bundle=await build({stdin:{contents:entry,resolveDir:process.cwd(),loader:'tsx'},bundle:true,format:'iife',resolveExtensions:['.ts','.tsx','.js','.jsx','.json'],platform:'browser',write:false,jsx:'automatic',loader:{'.css':'empty'},define:{'process.env.NODE_ENV':'"production"','import.meta.env':'{}'},plugins:[{name:'isolated-account',setup(api){
  api.onResolve({filter:/^\.\/(OwnerArtwork|ownerArtwork|MyPlayerArtwork|myPlayerArtwork)$/},args=>({
    path:resolve(args.resolveDir,args.path+(/[A-Z]/.test(args.path[2])?'.tsx':'.ts'))
  }));
  api.onResolve({filter:/^\.\/(CloudSyncProvider|cloudSyncCoordinator|supabase)$/},args=>({path:args.path,namespace:'fixture'}));
  api.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:fixtures[args.path]}));
}}]});
const server=createServer((req,res)=>{
  if(req.url==='/fixture.js'){res.setHeader('content-type','application/javascript');res.end(bundle.outputFiles[0].text);}
  else if(req.url==='/')res.end('<html><meta name="viewport" content="width=device-width"><div id="root"></div><script src="/fixture.js"></script></html>');
  else {res.statusCode=404;res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,headless:true,args:['--no-sandbox']});
try {
  for(const scenario of ['same-account','newer-save','switched-account','switched-before-send']){
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    let pending,submitted;const received=new Promise(resolve=>{submitted=resolve});
    await page.route('**/api/mode-progression',route=>{pending=route;submitted();});
    await page.goto('http://127.0.0.1:'+server.address().port);
    if(scenario==='switched-before-send')await page.evaluate(()=>{window.tokenOwner='second-account';});
    await page.locator('[data-owner-decision] button.min-h-16').first().click();
    if(scenario==='switched-before-send'){
      await page.waitForFunction(()=>window.tokenReads>0 && !document.querySelector('fieldset').disabled);
      assert.equal(pending,undefined,'Never send first-account state with a newly acquired second-account token');
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ballknower_owner_career_v3')).cashM),350);
      assert.deepEqual(errors,[]);await page.close();continue;
    }
    await received;
    assert.equal(pending.request().headers().authorization,'Bearer first-account');
    const baseline=pending.request().postDataJSON().ownerState;
    const nav=page.getByRole('navigation',{name:'Owner career sections'});
    await nav.getByRole('button',{name:'franchise',exact:true}).click();
    assert.ok(await page.getByRole('button',{name:/INVEST \$25M/}).isDisabled());
    assert.ok(await page.getByLabel('Relocation market').isDisabled());
    await nav.getByRole('button',{name:'staff',exact:true}).click();
    assert.ok(await page.getByRole('button',{name:/FIRE \/ REPLACE GM/}).isDisabled());
    if(scenario!=='same-account')await page.evaluate(({scenario,baseline})=>{
      if(scenario==='switched-account'){
        window.switchOwner('second-account');
        localStorage.setItem('ballknower_cloud_owner_v1','second-account');
      }
      const updated={...baseline,ownerName:scenario==='switched-account'?'Owner B':'Owner A',cashM:222,
        relocationMarket:'Honolulu',gm:{...baseline.gm,name:'New GM'},updatedAt:baseline.updatedAt+1};
      localStorage.setItem('ballknower_owner_career_v3',JSON.stringify(updated));
    },{scenario,baseline});
    const outcome=pending.request().postDataJSON().ownerOutcomes.won;
    await pending.fulfill({json:{verified:true,won:true,ownerState:{...outcome,cloudRevision:baseline.cloudRevision+1}}});
    await page.waitForFunction(()=>!document.querySelector('fieldset').disabled);
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('ballknower_owner_career_v3')));
    if(scenario==='same-account'){
      assert.equal(saved.usedDecisionIds.length,1);
      await nav.getByRole('button',{name:'franchise',exact:true}).click();
      await page.getByRole('button',{name:/INVEST \$25M/}).click();
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('ballknower_owner_career_v3')).cashM),saved.cashM-25);
    }else{
      assert.equal(saved.cashM,222);assert.equal(saved.relocationMarket,'Honolulu');
      assert.equal(saved.gm.name,'New GM');assert.deepEqual(saved.usedDecisionIds,[]);
      assert.equal(saved.ownerName,scenario==='switched-account'?'Owner B':'Owner A');
    }
    assert.equal(await page.evaluate(()=>window.commits),scenario==='same-account'?1:0);
    assert.deepEqual(errors,[]);await page.close();
  }
  console.log('Owner decisions passed normal completion, same-account update, and account-switch recovery at 390px.');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
