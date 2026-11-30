import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { CAMPAIGN, cleared, gameSquad, initialLegends, openStarter } from '../bkLegends.ts';

// The input file contains only normal field controls and their 60 Hz ticks.
// The runner owns the starting state and captures the field's actual final whistle.
const fixture = JSON.parse(await readFile(new URL('./fixtures/bk-legends-first-snap.json', import.meta.url)));
const launch = { scenario: CAMPAIGN[0], squad: gameSquad(openStarter(initialLegends())) };
assert.equal(fixture.version, 1);
assert.equal(fixture.seed, 175);
const fieldDir = new URL('../public/play-moment-3d/', import.meta.url);
const modules = (await readdir(fieldDir)).filter(name => name.endsWith('.js')).sort();
const digest = createHash('sha256').update(JSON.stringify({launch, seed: fixture.seed}));
const entryFiles = ['../play-moment-3d-preview.html', '../player-controls.js', '../football-arena-bridge.js', '../mini-challenge-bridge.js'];
for (const name of [...entryFiles, ...modules]) {
  digest.update(name).update('\0').update(await readFile(new URL(name, fieldDir))).update('\0');
}
const rulesHash = digest.digest('hex');
// Compatible field builds still run all original traces and exact expected outcomes.
assert.ok(
  [fixture.rulesHash, ...(fixture.compatibleRulesHashes ?? [])].includes(rulesHash),
  'Validate the pinned traces against this rules build and starter roster: ' + rulesHash,
);

const server = await preview({configFile: false, build: {outDir: 'public'}, preview: {host: '127.0.0.1', port: 0}});
const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
let browser;

async function replay(trace) {
  const context = await browser.newContext({viewport: {width: 844, height: 390}});
  try {
    const errors = [];
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    const runner = origin + '/first-snap-replay';
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.href !== runner) return route.continue();
      return route.fulfill({contentType: 'text/html', body: '<!doctype html><title>First Snap replay</title><style>iframe{position:fixed;inset:0;width:100%;height:100%;border:0}</style>'});
    });
    await page.goto(runner);
    await page.evaluate(start => {
      const token = crypto.randomUUID();
      sessionStorage.setItem('bk-legends-attempt:' + token, JSON.stringify(start));
      const field = document.createElement('iframe');
      window.replayWhistles = [];
      window.addEventListener('message', event => {
        if (event.origin === location.origin && event.source === field.contentWindow &&
            event.data?.token === token && event.data.type === 'bk-legends-result') {
          window.replayWhistles.push(event.data.result);
        }
      });
      field.src = '/play-moment-3d-preview.html?qa=1&manualFrames=1&bkLegends=' + token;
      document.body.append(field);
    }, launch);
    const handle = await page.locator('iframe').elementHandle();
    const field = await handle.contentFrame();
    await field.waitForFunction(() => window.bk3dDiagnostics?.().athletes.ready, null, {timeout: 90000});
    const terminal = await field.evaluate(({controls, endTick, seed}) => {
      window.bk3dTest.manualFrames();
      window.bkSetGraphicsQualityForQA('eco');
      // The field initializes its Legends RNG with 175 before loading the playbook.
      // Do not reset it here: setup itself is allowed to consume seeded randomness.
      if (seed !== 175) throw new Error('Unsupported Legends seed');
      const buttons = new Set(['fullFieldGoal', 'unitKickButton', 'unitSimBook', 'filterRun', 'call-run-1', 'breakHuddle']);
      let forwardHeld = false;
      function apply(id) {
        const movement = id === 'forwardDown' || id === 'forwardUp';
        if (!buttons.has(id) && !movement && id !== 'snap') throw new Error('Unexpected replay control: ' + id);
        const control = document.getElementById(movement ? 'game' : id);
        if (!control?.getClientRects().length || control.disabled) throw new Error('Control unavailable at tick ' + tick + ': ' + id);
        if (movement) {
          const down = id === 'forwardDown';
          if (down === forwardHeld) throw new Error('Unbalanced movement at tick ' + tick);
          forwardHeld = down;
          control.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', {key: 'ArrowUp', code: 'ArrowUp', bubbles: true}));
        } else if (id === 'snap') {
          control.dispatchEvent(new PointerEvent('pointerdown', {pointerId: 1, pointerType: 'touch', button: 0, isPrimary: true, bubbles: true}));
        } else {
          if (!(control instanceof HTMLButtonElement)) throw new Error('Expected a field button: ' + id);
          control.click();
        }
      }
      let tick = 0;
      function advance(to) {
        if (!Number.isSafeInteger(to) || to < tick || to > 7200) throw new Error('Invalid replay tick');
        while (tick < to) {
          // The engine step API rounds seconds up and caps a call at ten seconds.
          const ticks = Math.min(to - tick, 600);
          window.bk3dTest.step((ticks - 0.25) / 60);
          tick += ticks;
        }
      }
      if (!Array.isArray(controls) || controls.length > 256) throw new Error('Invalid control count');
      for (const [at, id] of controls) {
        advance(at);
        apply(id);
      }
      if (forwardHeld) throw new Error('Unreleased movement at end of trace');
      advance(endTick);
      const state = window.bk3dDiagnostics();
      return {ended: state.ended, clock: state.drive.clock, home: state.drive.score, away: state.mini.awayScore};
    }, {controls: trace.controls, endTick: trace.endTick, seed: fixture.seed});
    assert.equal(terminal.ended, true, trace.name + ' never reached a final whistle');
    await page.waitForFunction(() => window.replayWhistles.length > 0, null, {timeout: 15000});
    const whistles = await page.evaluate(() => window.replayWhistles);
    assert.equal(whistles.length, 1);
    const [result] = whistles;
    assert.equal(result.homeScore, terminal.home);
    assert.equal(result.awayScore, terminal.away);
    assert.deepEqual(errors, []);
    return {...result, clock: terminal.clock, cleared: cleared(launch.scenario, result)};
  } finally {
    await context.close();
  }
}

try {
  browser = await chromium.launch({executablePath: process.env.BROWSER_PATH || undefined,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage']});
  const outcomes = [];
  for (const trace of fixture.traces) {
    const first = await replay(trace);
    assert.deepEqual(first, trace.expected);
    assert.deepEqual(await replay(trace), first, trace.name + ' diverged in a fresh session');
    outcomes.push(first);
    console.log(trace.name, JSON.stringify(first));
  }
  assert.ok(outcomes.some(result => result.cleared), 'Missing winning trace');
  assert.ok(outcomes.some(result => !result.cleared), 'Missing losing trace');
  assert.ok(outcomes.some(result => result.rushYards > 0), 'Missing positive rushing yardage');
} finally {
  await browser?.close();
  await server.close();
}
