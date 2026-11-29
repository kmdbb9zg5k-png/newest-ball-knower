import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ executablePath: process.env.BROWSER_PATH || undefined });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await page.route('**/*.supabase.co/**', route => route.abort());
  await page.route('**/api/**', route => route.fulfill({ json: { tracks: [], games: [] } }));
  await page.addInitScript(() => {
    localStorage.setItem('ball-knower-intro-completed-v1', '2');
    localStorage.setItem('ball-knower-team-setup-v2', 'complete');
  });
  // Deliver the score at the field's ordinary same-origin, token-checked final whistle.
  await page.route('**/play-moment-3d-preview.html?bkLegends=*', route => route.fulfill({
    contentType: 'text/html',
    body: `<button onclick="finish()">Finish drill</button><script>
      function finish() {
        const result = { homeScore: 28, awayScore: 21, passYards: 32, rushYards: 0, plays: 3 };
        const token = new URLSearchParams(location.search).get('bkLegends');
        parent.postMessage({ type: 'bk-legends-result', token, result }, location.origin);
      }
    </script>`,
  }));
  await page.goto(process.env.BK_BROWSER_URL ?? 'http://127.0.0.1:4335');
  await page.getByRole('button', { name: 'Play BK Legends', exact: true }).click();
  await page.getByRole('button', { name: /Open free Starter Pack/ }).click();
  await page.getByRole('button', { name: 'Training', exact: true }).click();
  await page.getByRole('button', { name: 'Play drill', exact: true }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Passing Session' });

  // First the write fails, then the read fails on retry. Neither can discard the original win.
  await page.evaluate(() => {
    for (const method of ['getItem', 'setItem']) {
      const original = Storage.prototype[method];
      Storage.prototype[method] = function (key, ...args) {
        if (this === localStorage && key.startsWith('bk-legends-v1:') && window.failStorage === method) {
          throw new DOMException('Storage unavailable', 'SecurityError');
        }
        return original.call(this, key, ...args);
      };
    }
    window.failStorage = 'setItem';
  });
  await dialog.frameLocator('iframe').getByRole('button', { name: 'Finish drill' }).click();
  const retry = dialog.getByRole('button', { name: 'Retry saving result' });
  await retry.waitFor();
  await dialog.getByText(/Final score.*28–21/).waitFor();
  await page.evaluate(() => { window.failStorage = 'getItem'; });
  await retry.click();
  await retry.waitFor();

  // An intervening reward represents another tab. Retrying must build on the latest save.
  await page.evaluate(() => {
    window.failStorage = null;
    const key = Object.keys(localStorage).find(key => key.startsWith('bk-legends-v1:'));
    const save = JSON.parse(localStorage.getItem(key));
    if (save.training !== 0) throw new Error('Training points were awarded before storage recovered');
    save.coins = 125;
    localStorage.setItem(key, JSON.stringify(save));
  });
  await retry.evaluate(button => { button.click(); button.click(); });
  await dialog.getByText('+100 Training Points', { exact: true }).waitFor();
  assert.equal(await retry.count(), 0);
  await page.reload();
  const save = await page.evaluate(() => {
    const key = Object.keys(localStorage).find(key => key.startsWith('bk-legends-v1:'));
    return JSON.parse(localStorage.getItem(key));
  });
  assert.equal(save.training, 100);
  assert.equal(save.coins, 125);
  assert.equal(save.complete, 0);
  console.log('PASS: transient write/read failure, retained result, intervening save, one award after rapid retry and reload.');
} finally {
  await browser.close();
}
