import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import {
  CAMP_BOSS, CAMP_BOSS_REWARDS, CAMPAIGN, GHOST_SCENARIO, TRAINING, buyPack, claimPack, equip, initialLegends, openStarter,
  playerOverall, recordClear, revealPack, trainCard,
} from '../bkLegends.ts';

const port = process.env.BK_LEGENDS_PORT ?? '4335';
const base = 'http://127.0.0.1:' + port;
const lateStarts = process.env.BK_LEGENDS_LATE_STARTS === '1';
const ghostDrive = process.env.BK_LEGENDS_GHOST === '1';
const bossDrive = process.env.BK_LEGENDS_BOSS === '1';
const finalStretch = process.env.BK_LEGENDS_FINAL_STRETCH === '1';
const timeoutCheck = process.env.BK_LEGENDS_TIMEOUT === '1';
const specialRun = lateStarts || ghostDrive || bossDrive || finalStretch || timeoutCheck;
const out = 'artifacts/bk-legends-' + (lateStarts ? 'late-starts' : ghostDrive ? 'ghost' : bossDrive ? 'boss' : finalStretch ? 'final-stretch' : timeoutCheck ? 'timeout' : 'playthrough');
await mkdir(out, { recursive: true });
const preview = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', port, '--strictPort'], { stdio: 'inherit' });
let browser;
let page;
let context;
const report = { rounds: [], starts: [], errors: [], controls: [], captureWarnings: [] };
const requestedRounds = specialRun ? 0 : Number(process.env.BK_LEGENDS_ROUNDS ?? 3);
assert.ok(specialRun || (Number.isInteger(requestedRounds) && requestedRounds >= 1 && requestedRounds <= CAMPAIGN.length), 'Invalid campaign round limit');

// A simulated record of earlier wins only. The target challenge is still unplayed.
function lateCampaignSave(challenge) {
  let save = openStarter(initialLegends());
  for (const scenario of [...TRAINING.slice(0, 2), ...CAMPAIGN.slice(0, challenge - 1)]) {
    const result = { homeScore: 35, awayScore: scenario.awayScore, passYards: 50, rushYards: 50, plays: 12 };
    save = recordClear(save, scenario, result, save.lineup);
  }
  const starter = save.lineup[7];
  save = revealPack(buyPack(save, 'WR', challenge <= 11 ? 'good' : 'elite'), () => 0.25);
  const receiver = save.pack?.choices?.find(id => !save.lineup.includes(id));
  assert.ok(receiver, 'Fixture needs a new receiver');
  save = equip(claimPack(save, receiver), 7, receiver);
  save = trainCard(save, save.lineup[5]);
  assert.equal(save.complete, challenge - 1);
  assert.notEqual(save.lineup[7], starter);
  assert.equal(save.owned[save.lineup[5]].level, 1);
  return save;
}
async function capture(name) {
  if (!page) return;
  try {
    await page.screenshot({ path: out + '/' + name + '.png', timeout: 6000 });
  } catch (error) {
    report.captureWarnings.push({ name, reason: error.message.split('\n')[0] });
  }
}

try {
  for (let tries = 0; tries < 80; tries++) {
    if (await fetch(base).then(r => r.ok).catch(() => false)) break;
    assert.ok(tries < 79 && preview.exitCode === null, 'Preview server failed');
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_PATH || undefined,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
  context = await browser.newContext({
    viewport: { width: 844, height: 470 }, hasTouch: true,
    ...(!lateStarts && !timeoutCheck && { recordVideo: { dir: out, size: { width: 640, height: 356 } } }),
  });
  page = await context.newPage();
  page.on('pageerror', error => report.errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== base) return route.abort();
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: { tracks: [], games: [], articles: [] } });
    if (url.pathname === '/play-moment-3d-preview.html' && url.searchParams.has('bkLegends') && !url.searchParams.has('qa')) {
      // Only enable the clock-step and read-only diagnostics used by the existing review harness.
      // The game still determines the final score and sends its own result.
      url.searchParams.set('qa', '1');
      url.searchParams.set('manualFrames', '1');
      return route.fulfill({ status: 307, headers: { location: url.href } });
    }
    return route.continue();
  });
  await page.addInitScript(() => {
    localStorage.setItem('ball-knower-intro-completed-v1', '2');
    localStorage.setItem('ball-knower-team-setup-v2', 'complete');
    localStorage.setItem('ball-knower-intro-sound-v1', 'off');
  });
  await page.goto(base);
  assert.equal(await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), true, 'Runner has no WebGL2');
  const legends = page.getByTestId('bk-legends');
  async function enterLegends() {
    await page.getByRole('button', { name: 'Explore Ball Knower' }).click();
    await page.getByRole('button', { name: 'BK Legends Build a squad and play Road to Legend' }).click();
    await legends.waitFor();
  }
  const homeCover = page.locator('.bk-journey-dialog + .bk-home-legends-cover')
    .and(page.getByRole('button', { name: 'Play BK Legends', exact: true }));
  assert.equal(await page.getByRole('heading', { name: 'Your game starts here.', exact: true }).count(), 0);
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await homeCover.scrollIntoViewIfNeeded();
    await homeCover.locator('img').evaluate(image => image.decode());
    const bounds = await homeCover.boundingBox();
    assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width + 1, 'Home cover overflows at ' + width);
  }
  await homeCover.click();
  await legends.waitFor();
  await legends.locator('.bkl-header').getByRole('button', { name: 'Back', exact: true }).click();
  await homeCover.click();
  await legends.waitFor();
  await legends.getByRole('button', { name: 'My Squad', exact: true }).click();
  await legends.getByRole('heading', { name: 'Depth Chart', exact: true }).waitFor();
  const offense = legends.getByRole('list', { name: 'Offense starters' });
  assert.equal(await offense.getByRole('button').count(), 12);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Depth chart overflows on mobile');
  await legends.getByRole('button', { name: 'Defense', exact: true }).click();
  assert.equal(await legends.getByRole('list', { name: 'Defense starters' }).getByRole('button').count(), 11);
  await legends.getByRole('button', { name: 'Special teams', exact: true }).click();
  assert.equal(await legends.getByRole('list', { name: 'Special teams starters' }).getByRole('button').count(), 2);
  await legends.getByRole('button', { name: /Open free Starter Pack/ }).click();
  await legends.getByRole('button', { name: 'Offense', exact: true }).click();
  await offense.getByRole('button', { name: /^WR2 / }).click();
  await legends.getByRole('heading', { name: /^WR2 · / }).waitFor();
  await legends.getByRole('button', { name: 'Campaign', exact: true }).click();
  await legends.getByText('0 / 80 complete', { exact: true }).waitFor();
  await legends.getByRole('button', { name: 'Packs', exact: true }).click();
  const tiers = legends.getByRole('group', { name: 'Pack tiers' });
  await tiers.locator('img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
  await legends.getByRole('button', { name: 'QB', exact: true }).click();
  assert.equal(await legends.getByRole('button', { name: 'Buy Good QB Pack', exact: true }).isEnabled(), false);
  await tiers.getByRole('button', { name: /Legendary/ }).click();
  await legends.getByText('Unavailable at QB', { exact: true }).waitFor();
  await legends.getByRole('button', { name: 'WR', exact: true }).click();
  await legends.getByRole('button', { name: 'USD', exact: true }).click();
  await tiers.getByText('$11.99', { exact: true }).waitFor();
  assert.equal(await legends.getByRole('button', { name: 'Continue to payment', exact: true }).isEnabled(), false);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Pack showcase overflows on mobile');
  await legends.getByRole('button', { name: 'Campaign', exact: true }).click();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Campaign overflows at ' + width);
    if (!timeoutCheck) await capture('campaign-' + width);
  }
  await page.setViewportSize({ width: 844, height: 470 });

  async function verifyDefenseTimeout(field, click) {
    const state = () => field.locator('body').evaluate(() => window.bk3dDiagnostics());
    const before = await state();
    await click('unitDefenseTimeout');
    const timed = await state();
    assert.equal(timed.mini.timeouts, before.mini.timeouts - 1);
    assert.equal(timed.mini.defenseTimeout, true);
    assert.equal(timed.drive.clock, before.drive.clock);
    assert.equal(await field.locator('#unitDefenseTimeout').isEnabled(), false);
    await click('unitSimBook');
    const after = await state();
    assert.equal(after.mini.defenseTimeout, false);
    const used = timed.drive.clock - after.drive.clock;
    assert.ok(used > 0 && used <= 5);
    report.defenseTimeout = { before: timed.drive.clock, after: after.drive.clock };
    console.log('Defensive timeout verified:', report.defenseTimeout);
  }

  async function playChallenge({ title, ball, clock, attackEndZone, passTarget = 0, rushTarget = 0 }, retry = false) {
    console.log('Starting', title);
    const slug = title.toLowerCase().replaceAll(/[^a-z]+/g, '-');
    const play = ghostDrive ? /Play The Winning Drive|Beat your best/ : bossDrive ? 'Play Summit Blitz' : 'Play challenge';
    await legends.getByRole('button', { name: play, exact: true }).click();
    const iframe = page.locator('iframe[title="BK Legends 3D football field"]');
    await iframe.waitFor();
    const handle = await iframe.elementHandle();
    const field = await handle.contentFrame();
    await field.waitForFunction(() => window.bk3dDiagnostics?.().athletes.ready, null, { timeout: 60_000 });
    const resultHeading = page.getByRole('dialog', { name: title }).getByRole('heading', { name: /Challenge cleared|Objective incomplete/ });
    const state = () => field.evaluate(() => window.bk3dDiagnostics());
    const fieldInput = async (id, event, init) => {
      await field.evaluate(({ id, event, init }) => {
        const target = document.getElementById(id);
        if (!target) throw new Error('Missing field control: ' + id);
        target.dispatchEvent(event.startsWith('key') ? new KeyboardEvent(event, { ...init, bubbles: true }) : new PointerEvent(event, { ...init, bubbles: true }));
      }, { id, event, init });
    };
    const step = async seconds => {
      try { await field.evaluate(s => window.bk3dTest.step(s), seconds); }
      catch (error) { if (!field.isDetached()) throw error; }
    };
    const click = async id => {
      const control = field.locator('#' + id);
      await control.waitFor({ state: 'visible', timeout: 20_000 });
      assert.equal(await control.isEnabled(), true, id + ' is disabled');
      // Activate the same in-game button without waiting for a software-rendered pointer frame.
      await field.evaluate(id => {
        const button = document.getElementById(id);
        if (!button || button.disabled) throw new Error('Unavailable control: ' + id);
        button.click();
      }, id);
      report.controls.push(id);
    };
    const visible = id => field.locator('#' + id).isVisible();
    const initial = await state();
    assert.equal(initial.drive.clock, clock);
    assert.equal(initial.drive.ball, ball);
    const roundStarted = Date.now();
    assert.equal(initial.players[5].teamAbbr, 'BKL');
    if (bossDrive) assert.deepEqual(initial.defense.blitzers, [16, 17]);
    await field.evaluate(() => window.bkSetGraphicsQualityForQA('eco'));
    let kicked = false, liveDefense = 0;
    await capture(slug + '-playbook');
    try {
      for (let action = 0; action < 200; action++) {
        assert.ok(Date.now() - roundStarted < 9 * 60_000, title + ' exceeded its playthrough time budget');
        if (await resultHeading.isVisible()) return;
        if (field.isDetached()) return;
        const current = await state();
        assert.equal(current.glError, 0);
        if (current.ended) return;
        if (current.paused) {
          await click('resume');
        } else if (current.unit?.stage === 'kick' && current.unit.kicking === 'home') {
          if (!current.unit.timing) await click('unitKickButton');
          await step(.75);
          await click('unitKickButton');
          await step(2);
        } else if (current.unit?.kind === 'defense' && current.unit.book) {
          if (liveDefense === 0) {
            await click('unitCallDefense');
            await step(10);
            await step(.8);
            liveDefense++;
          } else {
            if (finalStretch && current.mini.timeouts > 0 && !report.defenseTimeout) {
              await verifyDefenseTimeout(field, click);
              continue;
            }
            await click('unitSimBook');
          }
        } else if (current.unit) {
          await step(3);
        } else if (current.playbook.open) {
          if (current.mini.conversion === 'home') await click('breakHuddle');
          else if ((!attackEndZone || current.mini.overtime) && (!kicked || current.mini.overtime) && current.mini.stats.home.passYards >= passTarget && current.mini.stats.home.rushYards >= rushTarget && await visible('fullFieldGoal') && await field.locator('#fullFieldGoal').isEnabled()) {
            await click('fullFieldGoal');
            kicked = true;
          } else {
            if (current.mini.stats.home.passYards < passTarget || (attackEndZone && current.mini.stats.home.rushYards >= rushTarget)) {
              await click('filterPass');
              await click(retry ? 'call-pass-2' : 'call-pass-1');
            } else if (current.mini.stats.home.rushYards < rushTarget) {
              await click('filterRun');
              await click(retry ? 'call-run-3' : 'call-run-1');
            }
            await click('breakHuddle');
          }
        } else if (current.phase === 'pre') {
          await fieldInput('snap', 'pointerdown', { pointerId: 1, pointerType: 'touch', button: 0, isPrimary: true });
          report.controls.push('snap');
          if (current.mode === 'run') {
            await fieldInput('game', 'keydown', { key: 'ArrowUp', code: 'ArrowUp' });
            await step(5);
            if (!field.isDetached() && !await resultHeading.isVisible()) await fieldInput('game', 'keyup', { key: 'ArrowUp', code: 'ArrowUp' });
          } else await step(1.45);
        } else if (current.phase === 'pass' && !current.throwing) {
          const targets = current.players.filter((player, index) => [7, 8, 9, 10, 6].includes(index) && !player.fallen);
          const defense = current.players.filter(player => player.team === 1 && !player.fallen);
          const score = player => Math.min(...defense.map(d => Math.hypot(d.x - player.x, d.z - player.z))) +
            .25 * Math.max(0, player.z - current.field.scrimmage);
          targets.sort((a, b) => score(b) - score(a));
          const target = current.players.indexOf(targets[0]);
          const input = field.locator('#target-' + target);
          if (await input.isVisible()) {
            await field.evaluate(index => document.getElementById('target-' + index)?.click(), target);
            report.controls.push('pass:' + target);
          }
          await step(3);
        } else if (current.phase === 'cpu' && await visible('fullNext')) {
          await click('fullNext');
        } else {
          await step(5);
        }
      }
    } catch (error) {
      // The app replaces the field with the real result as soon as the game posts it.
      // A browser request already in flight can see that removal before its reply arrives.
      if (!field.isDetached() && !await resultHeading.isVisible()) throw error;
      await resultHeading.waitFor({ timeout: 5000 });
      return;
    }
    throw new Error(title + ' did not reach a result within the control budget');
  }

  const rounds = CAMPAIGN.slice(0, requestedRounds).map((scenario, index) => ({
    title: scenario.title,
    ball: scenario.defending ? 25 : scenario.ball,
    clock: scenario.clock,
    attackEndZone: scenario.goal === 'win' && scenario.id !== 0,
    passTarget: scenario.goal === 'pass' ? scenario.target : 0,
    rushTarget: scenario.goal === 'rush' ? scenario.target : 0,
    next: CAMPAIGN[index + 1]?.title ?? 'Road to Legend complete',
  }));
  for (const [index, round] of rounds.entries()) {
    await playChallenge(round);
    const result = page.getByRole('dialog', { name: round.title });
    await result.getByRole('heading', { name: /Challenge cleared|Objective incomplete/ }).waitFor();
    const cleared = result.getByRole('heading', { name: 'Challenge cleared', exact: true });
    if (!await cleared.isVisible()) {
      report.rounds.push({ challenge: round.title, attempt: 1, result: await result.innerText() });
      await capture('round-' + (index + 1) + '-retry');
      await result.getByRole('button', { name: 'Back to BK Legends' }).click();
      await playChallenge(round, true);
      await result.getByRole('heading', { name: /Challenge cleared|Objective incomplete/ }).waitFor();
    }
    const text = await result.innerText();
    report.rounds.push({ challenge: round.title, result: text });
    await writeFile(out + '/report.json', JSON.stringify(report, null, 2));
    console.log(text);
    await capture('round-' + (index + 1) + '-result');
    await result.getByRole('heading', { name: 'Challenge cleared', exact: true }).waitFor({ timeout: 1500 });
    await result.getByText('+1,000 BK Coins', { exact: true }).waitFor();
    if ((index + 1) % 10 === 0) {
      const reward = index + 1 === CAMPAIGN.length ? 'Chapter Pack and Legacy Pack unlocked.' : 'Chapter Pack unlocked.';
      await result.getByText(reward, { exact: true }).waitFor();
    }
    await result.getByLabel('Challenge stats', { exact: true }).waitFor();
    await result.getByRole('button', { name: 'Back to BK Legends' }).click();
    await legends.getByText((index + 1) + ' / 80 complete', { exact: true }).waitFor();
    await legends.getByRole('heading', { name: round.next, exact: true }).waitFor();
    await page.reload();
    await enterLegends();
    await legends.getByText((index + 1) + ' / 80 complete', { exact: true }).waitFor();
    assert.match(await legends.locator('.bkl-header').innerText(), new RegExp((index + 1) + ',000'));
    await legends.getByRole('heading', { name: round.next, exact: true }).waitFor();
  }
  if (requestedRounds >= 10) {
    const rewards = legends.getByRole('region', { name: 'Unclaimed chapter packs' });
    const trainingCamp = rewards.locator('details').filter({ hasText: 'Training Camp Pack' });
    await trainingCamp.getByText('Training Camp Pack', { exact: true }).click();
    await trainingCamp.getByRole('button', { name: 'Claim', exact: true }).first().click();
    await trainingCamp.waitFor({ state: 'hidden' });
    const chapter = legends.getByRole('button', { name: /Training Camp/ });
    if (await chapter.getAttribute('aria-expanded') !== 'true') await chapter.click();
    await legends.getByText('Chapter Pack claimed.', { exact: true }).waitFor();
    report.chapterPackClaimed = true;
  }
  if (ghostDrive) {
    const { title, ball, clock } = GHOST_SCENARIO;
    await playChallenge({ title, ball, clock, attackEndZone: true });
    const result = page.getByRole('dialog', { name: title });
    await result.getByRole('heading', { name: 'Challenge cleared', exact: true }).waitFor();
    await result.getByText(/New personal best/).waitFor();
    await result.getByText(/Clutch Receiver 1\/2/).waitFor();
    report.ghostResult = await result.innerText();
    console.log(report.ghostResult);
    await capture('ghost-result');
    await result.getByRole('button', { name: 'Back to BK Legends' }).click();
    await page.reload();
    await enterLegends();
    const ghost = legends.getByRole('region', { name: 'Ghost Drive' });
    await ghost.getByText(/Personal best/).click();
    await ghost.getByText(/TOUCHDOWN/).waitFor();
    await ghost.getByRole('button', { name: 'Beat your best' }).waitFor();
    await legends.getByText('0 / 80 complete', { exact: true }).waitFor();
    await playChallenge({ title, ball, clock, attackEndZone: true });
    await result.getByText(/earned Clutch Receiver/).waitFor();
    report.ghostTrait = await result.getByText(/earned Clutch Receiver/).textContent();
    await result.getByRole('button', { name: 'Back to BK Legends' }).click();
    await legends.getByRole('button', { name: 'My Squad', exact: true }).click();
    await legends.getByRole('button', { name: /^WR2 / }).click();
    await legends.getByText(/\+3 catching in BK Legends/).waitFor();
  }
  if (bossDrive || finalStretch) {
    const saveKey = await page.evaluate(() => Object.keys(localStorage).find(key => key.startsWith('bk-legends-v1:')));
    const save = lateCampaignSave(bossDrive ? 11 : 71);
    if (bossDrive) assert.equal(await legends.getByRole('button', { name: 'Play Summit Blitz' }).count(), 0);
    await page.evaluate(({ key, state }) => localStorage.setItem(key, JSON.stringify(state)), { key: saveKey, state: save });
    await page.reload();
    await enterLegends();
    const { title, ball, clock } = bossDrive ? CAMP_BOSS : CAMPAIGN[70];
    await playChallenge({ title, ball, clock, attackEndZone: true });
    const result = page.getByRole('dialog', { name: title });
    report.targetResult = await result.innerText();
    console.log(report.targetResult);
    await result.getByRole('heading', { name: 'Challenge cleared', exact: true }).waitFor({ timeout: 3000 });
    if (bossDrive) {
      await result.getByText(/Boss beaten/).waitFor();
      await result.getByRole('button', { name: 'Back to BK Legends' }).click();
      await page.reload();
      await enterLegends();
      const boss = legends.getByRole('region', { name: 'Summit Blitz' });
      assert.equal(await boss.getByRole('button', { name: /^Claim / }).count(), CAMP_BOSS_REWARDS.length);
      await boss.getByRole('button', { name: 'Claim Ashton Irons' }).click();
      await boss.getByText(/Ashton Irons earned/).waitFor();
      assert.equal(await boss.getByRole('button', { name: /^Claim / }).count(), 0);
      const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
      assert.equal(saved.bossReward, 'solo-clb-17');
      assert.equal(saved.coins, save.coins);
      assert.equal(saved.complete, save.complete);
    }
  }
  if (timeoutCheck) {
    const saveKey = await page.evaluate(() => Object.keys(localStorage).find(key => key.startsWith('bk-legends-v1:')));
    const state = lateCampaignSave(31);
    await page.evaluate(({ key, state }) => localStorage.setItem(key, JSON.stringify(state)), { key: saveKey, state });
    await page.reload();
    await enterLegends();
    await legends.getByRole('button', { name: 'Play challenge', exact: true }).click();
    const field = page.frameLocator('iframe[title="BK Legends 3D football field"]');
    await field.locator('#unitDefenseTimeout').waitFor({ timeout: 60_000 });
    assert.equal(await field.locator('#unitDefenseTimeout').textContent(), 'TIMEOUT · 2');
    await verifyDefenseTimeout(field, id => field.locator('#' + id).click());
  }
  if (lateStarts) {
    // Fixed expectations keep a broken scenario definition from rewriting the test's answer.
    const cases = [
      { challenge: 61, title: 'Wild Card', score: 11, awayScore: 21, clock: 90, ball: 20, timeouts: 1 },
      { challenge: 71, title: 'The Final Stretch', score: 8, awayScore: 21, clock: 80, ball: 20, timeouts: 1 },
      { challenge: 80, title: 'The Legacy Game', score: 7, awayScore: 21, clock: 300, ball: 40, timeouts: 1 },
    ];
    const saveKey = await page.evaluate(() => Object.keys(localStorage).find(key => key.startsWith('bk-legends-v1:')));
    assert.ok(saveKey, 'Starter Pack must create a Legends save');
    for (const { challenge, title, score, awayScore, clock, ball, timeouts } of cases) {
      const save = lateCampaignSave(challenge);
      await page.evaluate(({ key, state }) => localStorage.setItem(key, JSON.stringify(state)), { key: saveKey, state: save });
      await page.reload();
      await enterLegends();
      await legends.getByRole('heading', { name: title, exact: true }).waitFor();
      const situation = legends.getByLabel('Starting situation', { exact: true });
      await situation.getByText(`BK Legends ${score}–${awayScore}`, { exact: true }).waitFor();
      await situation.getByText(String(timeouts), { exact: true }).waitFor();
      await legends.getByRole('button', { name: 'Play challenge', exact: true }).click();
      const field = page.frameLocator('iframe[title="BK Legends 3D football field"]');
      await field.locator('#breakHuddle').waitFor({ timeout: 60_000 });
      assert.equal(await field.locator('#score').textContent(), String(score), title + ' home scoreboard');
      assert.equal(await field.locator('.away strong').textContent(), String(awayScore), title + ' away scoreboard');
      assert.equal(await field.locator('#clock').textContent(), Math.floor(clock / 60) + ':' + String(clock % 60).padStart(2, '0'), title + ' clock display');
      const actual = await field.locator('body').evaluate(() => {
        const { drive, mini, players } = window.bk3dDiagnostics();
        return {
          score: drive.score, awayScore: mini.awayScore, clock: drive.clock, ball: drive.ball, timeouts: mini.timeouts,
          starters: players.filter(player => player.team === 0).map(({ playerId, overall }) => ({ playerId, overall })),
        };
      });
      const starters = save.lineup.slice(0, 11).map(playerId => ({ playerId, overall: playerOverall(save, playerId) }));
      assert.deepEqual(actual, { score, awayScore, clock, ball, timeouts, starters }, title);
      await field.locator('#breakHuddle').focus();
      assert.ok(await field.locator('#paused').isHidden(), 'field should be running before the prompt');
      await legends.getByRole('button', { name: 'Leave challenge', exact: true }).click();
      const leave = page.getByRole('dialog', { name: 'Leave this challenge?' });
      await leave.getByRole('button', { name: 'Keep playing' }).click();
      assert.ok(await field.locator('#paused').isHidden(), 'Keep playing must not require a second resume');
      assert.equal(await field.locator('#score').textContent(), String(score));
      await legends.getByRole('button', { name: 'Leave challenge', exact: true }).click();
      await leave.getByRole('button', { name: 'Leave challenge', exact: true }).click();
      const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), saveKey);
      assert.equal(saved.complete, challenge - 1);
      assert.equal(saved.coins, save.coins);
      report.starts.push({ challenge, title, score, awayScore, clock, ball, timeouts, starters });
      console.log('Verified kickoff:', title);
    }
  }
  assert.deepEqual(report.errors, []);
  console.log(JSON.stringify(report));
} catch (error) {
  report.failure = String(error);
  console.error(JSON.stringify(report));
  await capture('failure');
  throw error;
} finally {
  await writeFile(out + '/report.json', JSON.stringify(report, null, 2));
  await context?.close();
  await browser?.close();
  preview.kill();
}
