import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.BK_BROWSER_URL ?? 'http://127.0.0.1:4335';
const browser = await chromium.launch({ executablePath: process.env.BROWSER_PATH || undefined, headless: true,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
try {
  await mkdir('artifacts/bk-legends', { recursive: true });
  for (const width of [320, 390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, isMobile: width < 768, hasTouch: width < 768 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*.supabase.co/**', route => route.fulfill({ status: 403, json: {} }));
    await page.route('**/_vercel/**', route => route.fulfill({ body: '' }));
    await page.route('**/api/**', route => route.fulfill({ json: { tracks: [], games: [], articles: [] } }));
    await page.addInitScript(() => {
      localStorage.setItem('ball-knower-intro-completed-v1','2');
      localStorage.setItem('ball-knower-team-setup-v2','complete');
      localStorage.setItem('ball-knower-intro-sound-v1','off');
    });
    await page.goto(base);
    const openLegends = async () => {
      await page.getByRole('button', { name: 'Play BK Legends', exact: true }).click();
      await page.getByTestId('bk-legends').waitFor();
    };
    await openLegends();
    await page.getByRole('button', { name: /Open free Starter Pack/ }).click();
    await page.getByText('0 / 80 complete', { exact: true }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.screenshot({ path: 'artifacts/bk-legends/campaign-' + width + '.png' });
    await page.getByRole('button', { name: 'My Squad', exact: true }).click();
    await page.getByRole('heading', { name: /^QB · / }).waitFor();
    if (width === 320) {
      await page.getByRole('button', { name: /^HB / }).click();
      const workhorse = page.getByRole('region', { name: 'Workhorse' });
      const shortcut = workhorse.getByRole('button', { name: 'Play Rushing Session' });
      // Serve just the field shell so this check covers the host launch/result handoff.
      const fieldPattern = '**/play-moment-3d-preview.html?bkLegends=*';
      await page.route(fieldPattern, route => route.fulfill({ contentType: 'text/html', body: '<title>Drill</title>' }));
      await shortcut.click();
      const drill = page.getByRole('dialog', { name: 'Rushing Session' });
      const field = await (await drill.locator('iframe').elementHandle()).contentFrame();
      await field.waitForURL(fieldPattern);
      await field.evaluate(() => {
        const token = new URLSearchParams(location.search).get('bkLegends');
        parent.postMessage({ type: 'bk-legends-result', token,
          result: { homeScore: 24, awayScore: 21, passYards: 0, rushYards: 30, plays: 6 } }, location.origin);
      });
      await drill.getByRole('button', { name: 'Back to BK Legends' }).click();
      await workhorse.getByText(/30\/40 team rushing yards/).waitFor();
      await page.unroute(fieldPattern);
      // The tap must respect another tab's completed milestone before its storage event arrives.
      await page.evaluate(() => {
        const key = Object.keys(localStorage).find(item => item.startsWith('bk-legends-v1:'));
        const state = JSON.parse(localStorage.getItem(key));
        const hb = Object.values(state.owned).find(card => card.rushDrillBest === 30);
        hb.rushDrillBest = 40;
        localStorage.setItem(key, JSON.stringify(state));
      });
      await shortcut.click();
      await page.getByRole('status').filter({ hasText: 'Workhorse progress changed' }).waitFor();
      assert.equal(await page.getByRole('dialog').count(), 0);
      assert.equal(await shortcut.count(), 0);

      await page.getByRole('button', { name: /^WR2 / }).click();
      const clutch = page.getByRole('region', { name: 'Clutch Receiver' });
      const ghostShortcut = clutch.getByRole('button', { name: 'Play Ghost Drive' });
      await clutch.getByText(/10\+ receiving yards with .+ and score the winning touchdown/).waitFor();
      await page.route(fieldPattern, route => route.fulfill({ contentType: 'text/html', body: '<title>Ghost Drive</title>' }));
      await ghostShortcut.click();
      const ghost = page.getByRole('dialog', { name: 'The Winning Drive' });
      const ghostField = await (await ghost.locator('iframe').elementHandle()).contentFrame();
      await ghostField.waitForURL(fieldPattern);
      await ghostField.evaluate(() => {
        const key = Object.keys(localStorage).find(item => item.startsWith('bk-legends-v1:'));
        const receiver = JSON.parse(localStorage.getItem(key)).lineup[8];
        const token = new URLSearchParams(location.search).get('bkLegends');
        parent.postMessage({ type: 'bk-legends-result', token, result: {
          homeScore: 23, awayScore: 21, passYards: 25, rushYards: 0, plays: 1,
          ghost: { drive: { elapsedMs: 5294, plays: 1, steps: [{ reason: 'TOUCHDOWN', gain: 25, elapsedMs: 5294 }] },
            receivers: [{ id: receiver, yards: 25 }] },
        } }, location.origin);
      });
      await ghost.getByText(/Clutch Receiver 1\/2/).waitFor();
      // A WR moving between starting slots while the result is open invalidates this shortcut's replay.
      await page.evaluate(() => {
        const key = Object.keys(localStorage).find(item => item.startsWith('bk-legends-v1:'));
        const state = JSON.parse(localStorage.getItem(key));
        [state.lineup[7], state.lineup[8]] = [state.lineup[8], state.lineup[7]];
        localStorage.setItem(key, JSON.stringify(state));
      });
      await ghost.getByRole('button', { name: 'Play again' }).click();
      await page.getByRole('status').filter({ hasText: 'Clutch Receiver progress changed' }).waitFor();
      assert.equal(await ghost.count(), 0);
      await clutch.getByText(/0\/2 qualifying Ghost Drive wins/).waitFor();
      await page.getByRole('button', { name: /^WR1 / }).click();
      await clutch.getByText(/1\/2 qualifying Ghost Drive wins/).waitFor();
      await page.unroute(fieldPattern);
    }
    await page.getByRole('button', { name: 'Defense', exact: true }).click();
    await page.getByRole('heading', { name: /^LB3 · / }).waitFor();
    await page.getByRole('button', { name: 'Packs', exact: true }).click();
    assert.ok(await page.getByRole('button', { name: 'Buy Good WR Pack', exact: true }).isDisabled());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));

    if (width === 390) {
      await page.getByRole('button', { name: 'Campaign', exact: true }).click();
      await page.setViewportSize({ width: 844, height: 390 });
      await page.getByRole('button', { name: 'Play challenge' }).click();
      const frame = page.frameLocator('iframe[title="BK Legends 3D football field"]');
      await frame.locator('#breakHuddle').waitFor({ timeout: 45000 });
      assert.equal(await frame.locator('#score').textContent(), '21');
      assert.equal(await frame.locator('#clock').textContent(), '0:45');
      await frame.locator('#breakHuddle').click();
      await frame.locator('#snap').click();
      await frame.locator('#snap').waitFor({ state: 'hidden' });
      const contents = await (await page.locator('iframe[title="BK Legends 3D football field"]').elementHandle()).contentFrame();
      // Inject the final whistle at the bridge boundary. No production override is present.
      await contents.evaluate(() => {
        const token = new URLSearchParams(location.search).get('bkLegends');
        parent.postMessage({ type: 'bk-legends-result', token: 'wrong-token',
          result: { homeScore: 28, awayScore: 21, passYards: 10, rushYards: 0, plays: 2 } }, location.origin);
      });
      assert.equal(await page.getByRole('heading', { name: 'Challenge cleared' }).count(), 0);
      await contents.evaluate(() => {
        const token = new URLSearchParams(location.search).get('bkLegends');
        const message = { type: 'bk-legends-result', token,
          result: { homeScore: 28, awayScore: 21, passYards: 10, rushYards: 0, plays: 2 } };
        parent.postMessage(message, location.origin);
        parent.postMessage(message, location.origin);
      });
      await page.getByRole('heading', { name: 'Challenge cleared' }).waitFor();
      await page.getByRole('button', { name: 'Play next · Find Your Receiver' }).click();
      const second = page.getByRole('dialog', { name: 'Find Your Receiver' });
      await second.locator('iframe').contentFrame().locator('#breakHuddle').waitFor({ timeout: 45000 });
      await second.getByRole('button', { name: 'Leave challenge' }).click();
      await page.getByRole('dialog', { name: 'Leave this challenge?' }).getByRole('button', { name: 'Leave challenge' }).click();
      await page.getByText('1 / 80 complete', { exact: true }).waitFor();
      assert.match(await page.locator('.bkl-header').innerText(), /1,000/);
      await page.reload();
      await openLegends();
      await page.getByText('1 / 80 complete', { exact: true }).waitFor();
      await page.getByRole('heading', { name: 'Find Your Receiver', exact: true }).waitFor();
    }
    await page.setViewportSize({ width, height: 844 });
    const complete = width === 320 ? 10 : width === 390 ? 9 : 79;
    await page.evaluate(complete => {
      const key = Object.keys(localStorage).find(item => item.startsWith('bk-legends-v1:'));
      const save = JSON.parse(localStorage.getItem(key));
      const chapterClaims = complete === 79 ? [0, 1, 2, 3, 4, 5, 6] : [];
      localStorage.setItem(key, JSON.stringify({ ...save, complete, coins: 10000, chapterClaims }));
    }, complete);
    await page.reload();
    await openLegends();
    const rewards = page.getByRole('region', { name: 'Unclaimed chapter packs' });
    const chapterName = complete === 79 ? 'Legacy Game' : 'Training Camp';
    const nextHeading = complete === 79 ? 'Road to Legend complete' : 'First and Ten';
    if (complete === 10) {
      await page.getByRole('heading', { name: nextHeading, exact: true }).waitFor();
      await rewards.getByText('Training Camp Pack', { exact: true }).click();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await rewards.getByRole('button', { name: 'Claim', exact: true }).first().click();
      await rewards.waitFor({ state: 'hidden' });
    } else {
      if (width === 390) await page.setViewportSize({ width: 844, height: 390 });
      await page.getByRole('button', { name: 'Play challenge' }).click();
      const frame = page.locator('iframe[title="BK Legends 3D football field"]');
      await frame.contentFrame().locator('#breakHuddle').waitFor({ timeout: 45000 });
      const contents = await (await frame.elementHandle()).contentFrame();
      await contents.evaluate(() => {
        const token = new URLSearchParams(location.search).get('bkLegends');
        parent.postMessage({ type: 'bk-legends-result', token,
          result: { homeScore: 28, awayScore: 21, passYards: 45, rushYards: 15, plays: 3 } }, location.origin);
      });
      const result = page.getByRole('dialog');
      await result.getByText('+1,000 BK Coins', { exact: true }).waitFor();
      assert.equal(await result.getByRole('button', { name: /^Play next · / }).count(), complete === 79 ? 0 : 1);
      for (const name of [chapterName + ' Pack', ...(complete === 79 ? ['Legacy Pack'] : [])]) {
        const pack = result.locator('details').filter({ has: page.getByText('Claim ' + name, { exact: true }) });
        await pack.locator('summary').click();
        assert.equal(await pack.getByRole('button', { name: 'Claim', exact: true }).count(), 3);
        assert.ok(await result.locator('.bkl-field-result').evaluate(node => node.scrollWidth <= node.clientWidth + 1));
        await pack.getByRole('button', { name: 'Claim', exact: true }).first().click();
        const summary = result.getByText(name + ' claimed', { exact: true });
        await summary.waitFor();
        assert.equal(await summary.evaluate(node => node === document.activeElement), true);
      }
      await result.getByRole('button', { name: 'Back to BK Legends' }).click();
      assert.match(await page.locator('.bkl-header').innerText(), /11,000/);
      await page.setViewportSize({ width, height: 844 });
    }
    await page.reload();
    await openLegends();
    await page.getByRole('heading', { name: nextHeading, exact: true }).waitFor();
    if (complete === 79) await page.getByText('Legacy Pack claimed.', { exact: true }).waitFor();
    assert.equal(await rewards.count(), 0);
    const chapter = page.getByRole('button', { name: new RegExp(chapterName) });
    if ((await chapter.getAttribute('aria-expanded')) !== 'true') await chapter.click();
    await page.getByText('Chapter Pack claimed.', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log('BK Legends browser: starter, roster, packs, real field snap, campaign and final-whistle claims, and reward persistence across mobile and desktop.');
} finally {
  await browser.close();
}
