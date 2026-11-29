import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const mocks = {
  BallKnowerContext: "export const useBallKnower=()=>({currentUser:{id:'hall-user',name:'Hall User'}});",
  CloudSyncProvider: "export const useCloudSyncStatus=()=>'online';export const CloudSyncBadge=()=>null;",
  leaderboardCloud: `
    export const publishCareer=(name,career,userId)=>{
      window.publishes.push({name,career,userId});
      if(window.publishes.length===1)return new Promise((_,reject)=>window.failWrite=()=>reject(Error('Write failed')));
      return Promise.resolve();
    };
    export const fetchLeaderboard=async()=>{
      if(window.failRead){window.failRead=false;throw Error('Read failed')}
      return [{auth_user_id:'online-rival',display_name:'Published rival',championships:4,career_wins:24,best_ball_knower_score:91}];
    };
  `,
};
const bundle = await build({
  stdin: { contents: "import React from 'react';import {createRoot} from 'react-dom/client';import {HallOfFame} from './HallOfFame';createRoot(document.getElementById('root')).render(<HallOfFame/>);", loader: 'tsx', resolveDir: process.cwd() },
  bundle: true, write: false, loader: { '.css': 'empty' }, define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [{ name: 'hall-services', setup(plugin) {
    plugin.onResolve({ filter: /^\.\/(BallKnowerContext|CloudSyncProvider|leaderboardCloud)$/ }, args =>
      args.importer.endsWith('HallOfFame.tsx') ? { path: args.path.slice(2), namespace: 'hall-fixture' } : undefined);
    plugin.onLoad({ filter: /.*/, namespace: 'hall-fixture' }, args => ({ contents: mocks[args.path] }));
  } }],
});
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin !== 'http://hall.test') return route.abort();
    if (route.request().url().endsWith('fixture.js')) return route.fulfill({ contentType: 'application/javascript', body: bundle.outputFiles[0].text });
    return route.fulfill({ contentType: 'text/html', body: '<meta name="viewport" content="width=device-width"><div id="root"></div><script src="/fixture.js"></script>' });
  });
  await page.addInitScript(() => {
    const damaged = location.search === '?damaged';
    const save = damaged ? { championships: 2, achievements: {} } : {
      runs: 1, championships: 1, regularWins: 17, regularLosses: 0, bestRecord: '17-0',
      playoffWins: 3, bestScore: 98, perfectSeasons: 1, achievements: ['Champion'],
    };
    localStorage.setItem('ballknower_solo_career_v1', JSON.stringify(save));
    window.publishes = [];
    window.failRead = damaged;
  });
  await page.goto('http://hall.test/?damaged', { waitUntil: 'domcontentloaded' });
  await page.getByText('Live standings could not refresh.').waitFor();
  assert.equal(await page.getByText('Your Titles').locator('..').innerText(), 'Your Titles\n2');
  assert.equal(await page.evaluate(() => window.publishes.length), 0, 'Incomplete statistics must never overwrite published progress');
  await page.getByRole('button', { name: 'Retry' }).click();
  await page.getByText('Published rival', { exact: true }).waitFor();

  await page.goto('http://hall.test/?complete', { waitUntil: 'domcontentloaded' });
  await page.getByText('Published rival', { exact: true }).waitFor();
  await page.getByText('🏆 Champion').waitFor();
  assert.equal(await page.evaluate(() => window.publishes[0].userId), 'hall-user');
  await page.evaluate(() => window.failWrite());
  await page.getByText('Your career could not sync.').waitFor();
  assert.equal(await page.getByText('Published rival', { exact: true }).isVisible(), true);
  await page.getByRole('button', { name: 'Retry' }).click();
  await page.waitForFunction(() => window.publishes.length === 2);
  await page.getByText('Your career could not sync.').waitFor({ state: 'hidden' });
  console.log('PASS: malformed saves, independent standings, cloud failure and retry at 390px');
} finally {
  await browser.close();
}
