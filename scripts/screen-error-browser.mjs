import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';

const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } });
const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: {} });
    if (/\/assets\/PlayHub-[^/]+\.js$/.test(url.pathname)) {
      return route.fulfill({ contentType: 'application/javascript', body: 'export function PlayHub(){throw Error("Injected tab failure")}' });
    }
    return route.continue();
  });
  await page.addInitScript(() => {
    localStorage.setItem('ball-knower-intro-completed-v1', '2');
    localStorage.setItem('ball-knower-team-setup-v2', 'complete');
    localStorage.setItem('ballknower_user_v1', JSON.stringify({
      id: 'recovery-user', name: 'Recovery Fixture', email: 'fixture@example.test',
      isAnonymous: false, createdAt: '2026-01-01T00:00:00.000Z',
    }));
  });
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  const nav = page.getByRole('navigation', { name: 'Primary navigation', exact: true });
  const account = page.getByRole('button', { name: 'Account menu', exact: true });
  await nav.getByRole('button', { name: 'Play', exact: true }).waitFor();
  const headerControl = await account.elementHandle();
  await nav.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByRole('heading', { name: 'This screen couldn’t open' }).waitFor();
  await account.click();
  await page.locator('#header-account-menu').getByText('Recovery Fixture', { exact: true }).waitFor();
  await account.click();
  await page.getByRole('button', { name: 'Return home', exact: true }).click();
  await page.locator('.bk-home-stadium').waitFor();
  assert.equal(await headerControl.evaluate(node => node.isConnected), true, 'The same app header stays mounted');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('ballknower_user_v1')).id), 'recovery-user');
  assert.equal(await page.getByRole('heading', { name: 'This screen couldn’t open' }).count(), 0);
  console.log('PASS: failed destination preserves account, navigation and recovery to Home at 390px');
} finally {
  await browser?.close();
  server.httpServer.closeAllConnections();
  await new Promise(resolve => server.httpServer.close(resolve));
}
