import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
const origin = process.env.STORE_TEST_ORIGIN || 'http://127.0.0.1:4188';
const server = process.env.STORE_TEST_ORIGIN ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4188'], {stdio:'ignore'});
let browser;
let stage = 'starting';
const watchdog = setTimeout(() => { console.error('Store browser check stalled at: ' + stage); server?.kill('SIGKILL'); process.exit(1); }, 240000);
watchdog.unref();
const checkpoint = value => {
  stage = value;
  watchdog.refresh();
  console.log(value);
};
try {
  for(let i=0;i<60;i++){try{if((await fetch(origin)).ok)break;}catch{}await new Promise(r=>setTimeout(r,250));}
  await mkdir('artifacts/store-characters',{recursive:true});
  browser = await chromium.launch({executablePath:process.env.BROWSER_PATH || '/usr/bin/chromium', args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  for(const width of [320,390,1280]){
    checkpoint(`Viewport ${width}: opening context`);
    const context=await browser.newContext({viewport:{width,height:844},isMobile:width<768,hasTouch:width<768,serviceWorkers:'block'});
    const page=await context.newPage();page.setDefaultTimeout(60000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*.supabase.co/**',r=>r.abort());
    await page.route('**/api/**',r=>r.fulfill({json:{available:false,tracks:[]}}));
    await page.addInitScript(()=>{
      localStorage.setItem('ball-knower-team-setup-v2','complete');localStorage.setItem('ball-knower-intro-completed-v1','2');
      localStorage.setItem('ballknower_solo_my_player_v2',JSON.stringify({version:1,stage:'combine',name:'Preserve Me',position:'WR',number:21,combineId:'recovery-test',overall:68}));
    });
    await page.goto(origin);
    await page.getByRole('navigation',{name:width<768?'Primary navigation':'Desktop primary navigation',exact:true}).getByRole('button',{name:'Store',exact:true}).click();
    const store=page.getByRole('region',{name:'Store',exact:true});await store.waitFor();
    const heading=store.getByRole('heading',{name:/^BK\s+STORE$/i,level:2});
    await heading.waitFor();
    const departments=store.getByRole('group',{name:'Shop departments'});
    const headingBox=await heading.boundingBox();
    assert.ok(headingBox.y >= (width<768?58:110),'Store title clears fixed navigation');
    const featuredFits=store.locator('.bk-cinema-fit');
    await featuredFits.first().waitFor();
    assert.deepEqual(await featuredFits.locator('strong').allTextContents(),['Gold Standard','Gray Standard','Ivory Standard','Black Tie']);
    assert.deepEqual(await featuredFits.locator('img').evaluateAll(images=>images.map(img=>img.getAttribute('src'))),
      ['/store/gold-standard.webp','/store/tunnel-fit.webp','/store/ivory-standard.webp','/store/black-tie.webp']);
    assert.equal(await store.locator('.bk-cinema-character-art img').last().getAttribute('src'),'/store/bkf-outlaw.webp');
    const before=await page.evaluate(()=>localStorage.getItem('ballknower_solo_my_player_v2'));
    const roster=store.getByRole('group',{name:'Featured Ball Knower characters'});
    assert.equal(await roster.getByRole('button',{name:'BKF Dee',exact:true}).count(),0);
    await roster.getByRole('button',{name:'BKF Journey',exact:true}).click();
    const journey=page.getByRole('dialog',{name:'BKF Journey'});
    const journeyTabs=journey.getByRole('group',{name:'Product view'});
    assert.deepEqual(await journeyTabs.getByRole('button').allTextContents(),['Full poster','Realistic view']);
    const journeyArt=journey.locator('.bkf-drop-hero img');
    await journeyArt.evaluate(image=>image.decode());
    assert.equal(await journeyArt.getAttribute('src'),'/store/bkf-journey.webp');
    assert.equal(await journeyArt.evaluate(image=>getComputedStyle(image).objectFit),'contain');
    assert.deepEqual(await journey.getByRole('listitem').allTextContents(),['Pink varsity jacket','Cargo joggers','Pink high-tops','Pink helmet']);
    await journey.screenshot({path:`artifacts/store-characters/bkf-journey-${width}-poster.png`});
    await journey.getByRole('button',{name:'View portrait',exact:true}).click();
    await journeyArt.evaluate(image=>image.decode());
    assert.equal(await journeyArt.getAttribute('src'),'/store/bkf-journey-studio.webp');
    assert.deepEqual(await journeyArt.evaluate(image=>[image.naturalWidth,image.naturalHeight]),[1024,1536]);
    assert.equal(await journey.locator('.bkf-drop-hero').evaluate(art=>getComputedStyle(art).aspectRatio),'2 / 3');
    assert.equal(await journeyTabs.getByRole('button',{name:'Realistic view'}).getAttribute('aria-pressed'),'true');
    assert.equal(await journey.getByText('Coming Soon',{exact:true}).count(),1);
    assert.equal(await journey.getByRole('button',{name:/add to cart|buy|3D preview/i}).count(),0);
    assert.ok(await journey.evaluate(dialog=>dialog.scrollWidth<=dialog.clientWidth+1),'Journey dialog fits the viewport');
    await journey.getByRole('button',{name:'Close product',exact:true}).click();
    await store.getByRole('button',{name:/view all extras/i}).click();
    const categories=store.getByRole('group',{name:'Shop categories'});
    const collectionButtons = categories.getByRole('button');
    const allCollections = categories.getByRole('button', { name: 'All', exact: true });
    const catalogCount = await store.locator('[data-store-product]').count();
    const covers = categories.locator('img');
    assert.equal(await covers.count(), 8);
    for (const cover of await covers.all()) {
      await cover.scrollIntoViewIfNeeded();
      await cover.evaluate(image => image.decode());
      assert.ok(await cover.evaluate(image => image.naturalWidth > 0));
    }
    for (const button of await collectionButtons.all()) {
      const box = await button.boundingBox();
      assert.ok(box && box.width >= 44 && box.height >= 44 && box.x >= 0 && box.x + box.width <= width + 1);
      const image = button.locator('img');
      if (await image.count()) {
        await button.click();
        assert.equal(await button.getAttribute('aria-pressed'), 'true');
        const cover = await image.getAttribute('src');
        const productCovers = await store.locator('[data-store-product] img').evaluateAll(images => images.map(img => img.getAttribute('src')));
        assert.ok(productCovers.includes(cover), 'Category art comes from a product in that collection');
      }
    }
    await allCollections.click();
    assert.equal(await store.locator('[data-store-product]').count(), catalogCount);
    for (const [name, ids] of [
      ['Tunnel Fits',['tunnel-fit','gold-standard','black-tie','ivory-standard']],
      ['Characters',['bkf-journey','bk-femme','bkf-street-boss','bkf-youngboy','frostbite','bkf-iron-wolf','bkf-phantom','bkf-outlaw','bkf-kickflip','bkf-lowrider']],
      ['Player Customization',['ink-pack']],
      ['Celebrations',['end-zone-backflip']],
    ]) {
      await categories.getByRole('button',{name,exact:true}).click();
      assert.deepEqual(await store.locator('[data-store-product]').evaluateAll(cards=>cards.map(card=>card.dataset.storeProduct)),ids);
    }
    await departments.getByRole('button',{name:'Accessories',exact:true}).click();
    const accessories=page.getByRole('region',{name:'BK Accessories Collection',exact:true});
    assert.equal(await accessories.locator('.bk-a-detail-photo img').getAttribute('src'),'/store/bk-accessory-gold-standard.webp');
    await accessories.getByRole('button',{name:width<768?'Back to Store':'BK Store',exact:true}).click();
    await store.getByRole('button',{name:/view all tunnel fits/i}).click();
    assert.equal(await store.locator('[data-store-product="tunnel-fit"] img').getAttribute('src'),'/store/tunnel-fit.webp');
    assert.equal(await store.locator('[data-store-product="gold-standard"] img').getAttribute('src'),'/store/gold-standard.webp');
    const characters = process.env.STORE_TEST_CHARACTERS?.split(',') ?? [
      'bkf-outlaw','bkf-kickflip','bkf-lowrider','bkf-iron-wolf','black-tie','ivory-standard',
      ...(width === 390 ? ['bkf-phantom'] : []),
    ];
    for(const id of characters){
      checkpoint(`${width}px ${id}: opening product`);
      await departments.getByRole('button',{name:['black-tie','ivory-standard'].includes(id)?'Clothing':'Characters',exact:true}).click();
      const card=store.locator(`[data-store-product="${id}"]`);await card.scrollIntoViewIfNeeded();await card.locator('img').evaluate(i=>i.decode());await card.click();
      const dialog=page.locator(`[data-bkf-collection="${id}"]`);await dialog.waitFor();
      const tabs=dialog.getByRole('group',{name:'Product view'});assert.equal(await tabs.getByRole('button').count(),3);
      await dialog.locator('.bkf-drop-hero img').evaluate(i=>i.decode());
      assert.equal(await dialog.locator('.bkf-drop-hero img').evaluate(i=>getComputedStyle(i).objectFit),'contain');
      await dialog.screenshot({path:`artifacts/store-characters/${id}-${width}-poster.png`});
      await tabs.getByRole('button',{name:'Realistic view'}).click();await dialog.locator('.bkf-drop-hero img').evaluate(i=>i.decode());
      const look = await dialog.locator('.bkf-drop-hero img').getAttribute('src');
      if (id === 'bkf-phantom') {
        assert.equal(new URL(look, origin).pathname, '/files/b/0ab1f21d/aEW__qpU6k2Ik8P7TywbO_lUUJVFfQ.png');
      } else {
        assert.ok(look.includes(id + '-look'));
      }
      checkpoint(`${width}px ${id}: loading 3D`);
      await tabs.getByRole('button',{name:'3D preview'}).click();
      const preview=dialog.locator('[data-character-model]');await preview.locator('canvas').waitFor();
      await page.waitForFunction(id=>document.querySelector(`[data-bkf-collection="${id}"] [data-render-state]`)?.getAttribute('data-render-state')!=='loading',id);
      assert.equal(await preview.getAttribute('data-render-state'),'ready');
      checkpoint(`${width}px ${id}: rendering front and rotation`);
      await preview.screenshot({path:`artifacts/store-characters/${id}-${width}-front.png`});
      const canvas=preview.locator('canvas');const front=await canvas.screenshot();
      for(let i=0;i<6;i++)await preview.getByRole('button',{name:'Rotate right',exact:true}).click();
      assert.notDeepEqual(await canvas.screenshot(),front,'360 controls change rendered view');
      await preview.screenshot({path:`artifacts/store-characters/${id}-${width}-back.png`});
      await preview.getByRole('button',{name:'Reset rotation'}).click();
      assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1),'No horizontal dialog overflow');
      if(width===390){
        checkpoint(`${width}px ${id}: context-loss recovery`);
        await canvas.evaluate(c=>c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
        await preview.getByRole('button',{name:'Retry 3D'}).click();
        await page.waitForFunction(id=>document.querySelector(`[data-bkf-collection="${id}"] [data-render-state]`)?.getAttribute('data-render-state')==='ready',id);
      }
      checkpoint(`${width}px ${id}: leaving 3D`);
      await tabs.getByRole('button',{name:'Full poster'}).click();assert.equal(await preview.count(),0,'3D unmounts on tab exit');
      await dialog.getByRole('button',{name:'Close product',exact:true}).click();
    }
    assert.equal(await page.evaluate(()=>localStorage.getItem('ballknower_solo_my_player_v2')),before,'Saved athlete preserved');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    await page.goto(`${origin}/?storeCharacters=1`);
    await store.locator('[data-store-product="bkf-lowrider"]').waitFor();
    assert.equal(await store.locator('[data-store-product="tunnel-fit"], [data-store-product="ink-pack"]').count(),0,'A character link opens only the Characters department');
    assert.deepEqual(errors,[]);console.log(`PASS ${width}px: all character posters, photos, 3D rotation, disposal, saved athlete isolation`);
    checkpoint(`${width}px: closing context`);
    await context.close();
  }
} catch (error) {
  console.error('Failed at: ' + stage, error); throw error;
} finally {
  checkpoint('Closing browser');
  await browser?.close(); server?.kill(); clearTimeout(watchdog);
}
