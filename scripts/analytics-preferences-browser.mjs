import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';

const server = await preview({ preview: { host: '127.0.0.1', port: 4196, strictPort: true } });
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.BROWSER_PATH || undefined });
  const base = 'http://127.0.0.1:4196';
  for (const width of [320, 390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 700 }, isMobile: width < 768, hasTouch: width < 768 });
    let locationRequests = 0;
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== base) return route.abort();
      if (url.pathname === '/api/track-visitor-location') locationRequests++;
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: { tracks: [], games: [], articles: [] } });
      if (url.pathname.startsWith('/_vercel/')) return route.fulfill({ body: '' });
      return route.continue();
    });
    await page.addInitScript(() => {
      localStorage.setItem('ball-knower-team-setup-v2', 'complete');
      localStorage.setItem('ball-knower-intro-completed-v1', '2');
      localStorage.setItem('ball-knower-favorite-team', 'Philadelphia Eagles');
      localStorage.setItem('ball-knower-intro-sound-v1', 'off');
      localStorage.setItem('bk-guide-fantasy-hq-v3', 'seen');
    });
    const dialog = page.getByRole('dialog', { name: 'Privacy preferences' });
    const open = () => page.getByRole('button', { name: 'Privacy preferences', exact: true }).click();
    const saved = () => page.evaluate(() => localStorage.getItem('bk_analytics_choice_v1'));
    await page.goto(base);
    await page.locator('.bk-home-stadium').waitFor();
    assert.equal(await dialog.isVisible(), false);
    const nav = page.getByRole('navigation', { name: width < 768 ? 'Primary navigation' : 'Desktop primary navigation', exact: true });
    await nav.getByRole('button', { name: 'Fantasy', exact: true }).click();
    await page.locator('[data-page="fantasy"].bk-screen').waitFor();
    assert.equal(locationRequests, 0);
    await open();
    const box = await dialog.boundingBox();
    assert(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= 700);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await saved(), null);
    await open();
    await dialog.getByRole('button', { name: 'Decline optional analytics' }).click();
    await page.reload();
    await page.locator('.bk-home-stadium').waitFor();
    assert.equal(await saved(), 'deny');
    assert.equal(locationRequests, 0);
    await open();
    const tracked = page.waitForResponse(response => new URL(response.url()).pathname === '/api/track-visitor-location');
    await dialog.getByRole('button', { name: 'Allow optional analytics' }).click();
    await tracked;
    assert.equal(await saved(), 'allow');
    await open();
    await dialog.getByRole('button', { name: 'Decline optional analytics' }).click();
    const callsBeforeReload = locationRequests;
    await page.reload();
    await page.locator('.bk-home-stadium').waitFor();
    assert.equal(await saved(), 'deny');
    assert.equal(locationRequests, callsBeforeReload);
    console.log(`Privacy preferences passed at ${width}px`);
    await page.close();
  }
} finally {
  await browser?.close();
  await new Promise((resolve, reject) => server.httpServer.close(error => error ? reject(error) : resolve()));
}
