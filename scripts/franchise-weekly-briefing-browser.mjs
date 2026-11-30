// Run with node --import tsx after npm run build. Writes only fixture browser storage.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { chromium } from 'playwright';
import { prepareCareerDepthFixture } from './career-depth-fixture.mjs';
import { buildFranchisePlayoffField, buildFranchisePlayoffPath } from '../franchisePlayoffBracket.ts';
import { buildFranchiseWeeklyBriefing } from '../franchiseWeeklyBriefingRules.ts';
import { createFranchiseInteractions } from '../franchiseInteractions.ts';
import { generateGmTradeOffer } from '../gmTradeOffers.ts';
import { buildSoloTeamRoster, franchiseScheduleForYear, SOLO_FRANCHISE_SAVE_KEYS } from '../soloFranchiseEngine.ts';
import { SOLO_TEAM_THEMES } from '../soloUniverse.ts';

const team = 'AUS';
const year = 2039;
const key = SOLO_FRANCHISE_SAVE_KEYS.real;
const roster = buildSoloTeamRoster(team).map((player, index) => index < 3 ? {
  ...player,
  franchiseContract: { signedYear: 2036, throughYear: index === 0 ? 2038 : 2039, guaranteePct: 40 },
} : player);
const injured = roster[4];
const baseOpponents = Object.fromEntries(SOLO_TEAM_THEMES.filter(item => item.abbr !== team)
  .map(item => [item.abbr, buildSoloTeamRoster(item.abbr)]));
const offer = generateGmTradeOffer(team, roster, baseOpponents, 9, year, false, []);
assert(offer);
const opponentRosters = Object.fromEntries(Object.entries(baseOpponents).map(([abbr, players]) => [
  abbr, players.map(player => ({ ...player, ovr: 99, overallRating: 99, attributes: { athleticism: 99, footballIQ: 99 } })),
]));
const schedule = franchiseScheduleForYear(team, year);
const weeks = schedule.slice(0, 8).map((opponent, index) => ({
  week: index + 1,
  opponent: opponent.name,
  won: false,
  game: { homeMemberId: 'franchise-user', awayMemberId: opponent.abbr, homeScore: 10, awayScore: 35 },
  playerLines: [], injuries: [], playoffSeed: 12, playoffOdds: 8, record: `0-${index + 1}`,
}));
const years = Array.from({ length: 13 }, (_, index) => ({
  year: 2026 + index, wins: 8, losses: 9, champion: false, finish: 'Missed the playoffs', leaders: [],
}));
const theme = SOLO_TEAM_THEMES.find(item => item.abbr === team);
const teamOverall = () => 90;
const context = { team: theme, year, roster, teamOverall };
const fresh = buildFranchiseWeeklyBriefing({ ...context, roster: buildSoloTeamRoster(team), season: null });
assert.equal(fresh.period, 'Week 1');
assert.equal(fresh.contracts.length, 0);
assert.equal(fresh.injuries.length, 0);

const conference = buildFranchisePlayoffField(theme, 17, 0, teamOverall, year).find(row => row.abbr === team).conference;
const cutoff = buildFranchisePlayoffField(theme, 0, 0, teamOverall, year)
  .find(row => row.conference === conference && row.seed === 7).wins;
const finalWeek = Array.from({ length: 16 }, (_, index) => ({
  ...weeks[0],
  week: index + 1,
  won: index < cutoff - 1,
  game: { ...weeks[0].game, homeScore: index < cutoff - 1 ? 45 : 3, awayScore: 4 },
}));
const gameState = { year, stage: 'regular', weeks: finalWeek, playoffs: [], injuries: [], playoffField: [] };
const race = buildFranchiseWeeklyBriefing({ ...context, season: gameState });
assert.equal(race.matchup.detail, 'A win clinches a playoff spot. A loss leaves you out of the playoffs.');
const field = buildFranchisePlayoffField(theme, 17, 50, teamOverall, year);
const playoff = buildFranchisePlayoffPath(field, team)[0];
const playoffBrief = buildFranchiseWeeklyBriefing({ ...context, season: { ...gameState, stage: 'playoffs', playoffField: field } });
assert.match(playoffBrief.matchup.title, new RegExp(SOLO_TEAM_THEMES.find(item => item.abbr === playoff.opponentAbbr).name));
assert.equal(playoffBrief.matchup.detail, 'Win to advance. A loss ends your playoff run.');

const html = await prepareCareerDepthFixture();
const server = createServer(async (request, response) => {
  const path = new URL(request.url, 'http://local').pathname;
  if (path === '/') {
    response.setHeader('Content-Type', 'text/html');
    response.end(html);
    return;
  }
  const file = resolve(path.startsWith('/artifacts/') || path.startsWith('/dist/') ? '.' : 'public', '.' + path);
  try {
    response.setHeader('Content-Type', ({ '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp' })[extname(file)] ?? 'application/octet-stream');
    response.end(await readFile(file));
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({ executablePath: process.env.BROWSER_PATH || undefined, args: ['--no-sandbox'] });
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 844 }, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/**', route => route.fulfill({ json: { available: false } }));
  await page.goto(`http://127.0.0.1:${server.address().port}/?mode=gm`);
  const brief = page.getByRole('region', { name: 'Weekly Briefing', exact: true });
  await brief.waitFor();
  await page.evaluate(({ key, save, season, presented }) => {
    localStorage.setItem(key, JSON.stringify(save));
    localStorage.setItem(`${key}:season`, JSON.stringify(season));
    localStorage.setItem(`bk-gm-alerts-v1:${key}:${save.teamAbbr}:${save.careerId}:${season.year}`, JSON.stringify(presented));
  }, {
    key,
    save: { version: 5, careerId: 'briefing-depth', teamAbbr: team, roster, draftPickAssets: [], gamePlan: 'Balanced attack', opponentRosters, tradeInbox: { pending: offer, decisions: [] } },
    season: {
      version: 2, year, teamAbbr: team, stage: 'regular', weeks, playoffs: [], completedSeasons: years,
      injuries: [
        { playerId: injured.id, playerName: injured.name, position: injured.position, weeks: 2, week: 8, severity: 'Moderate' },
        { playerId: 'prior-roster-player', playerName: 'Traded Player', position: 'QB', weeks: 3, week: 8, severity: 'Moderate' },
      ],
      interactions: { ...createFranchiseInteractions(roster, 9, undefined, false), season: year },
    },
    presented: [offer.id],
  });
  await page.reload();
  await brief.getByText('2039 · Week 9').waitFor();
  await brief.getByText('Eliminated from playoff contention in the current projection.').waitFor();
  await brief.getByText(`Week 9 vs. ${schedule[8].name}`).waitFor();
  await brief.getByText(`${injured.name} · 2 weeks out`).waitFor();
  assert.equal(await brief.getByText(/Traded Player/).count(), 0);
  await brief.getByText('1 more deal is due.').waitFor();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  await brief.getByRole('button', { name: 'Open injury report' }).click();
  const report = page.getByRole('region', { name: 'Injury report', exact: true });
  await report.getByText(injured.name, { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Injury report');

  await brief.getByRole('button', { name: 'Review expiring deals' }).click();
  const contracts = page.getByRole('region', { name: 'Franchise contracts', exact: true });
  await contracts.getByRole('button', { name: 'Submit offer' }).waitFor();
  assert.equal(await contracts.getByLabel('Select a player').inputValue(), roster[0].id);

  const thisWeek = page.getByRole('navigation', { name: 'GM career sections' }).getByRole('button', { name: 'THIS WEEK' });
  await thisWeek.click();
  await brief.getByRole('button', { name: 'Review trade offer' }).click();
  const trade = page.getByRole('dialog');
  await trade.getByRole('button', { name: /^Accept trade/ }).waitFor();
  await trade.getByRole('button', { name: 'Close GM alert' }).click();
  await thisWeek.click();

  await brief.getByRole('button', { name: 'Review matchup' }).click();
  const simulate = page.getByRole('button', { name: 'SIMULATE WEEK 9', exact: true });
  await simulate.waitFor();
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'franchise-season-matchup');
  await simulate.click();
  await brief.getByText('2039 · Week 10').waitFor();
  await brief.getByText(`Week 10 vs. ${schedule[9].name}`).waitFor();
  await brief.getByText(`${injured.name} · 1 week out`).waitFor();
  await brief.getByText('No active offers.').waitFor();
  assert.equal(await brief.getByRole('button', { name: 'Review trade offer' }).count(), 0);

  // A new required player decision can interrupt after the simulation. Close the popup without changing its data.
  const closeAlert = page.getByRole('button', { name: 'Close GM alert' });
  if (await closeAlert.isVisible()) await closeAlert.click();
  await page.getByRole('button', { name: 'Back to Solo Franchise Hub' }).click();
  await brief.getByText('2039 · Week 10').waitFor();
  await page.reload();
  await brief.getByText('No active offers.').waitFor();
  await brief.getByText('Eliminated from playoff contention in the current projection.').waitFor();
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `No overflow at ${width}px`);
  }
  assert.deepEqual(errors, []);
  console.log('PASS Weekly Briefing in a 13-season career, correct elimination, four action destinations, live rollover, stale-offer expiry and reload at 320/390/1280px');
} finally {
  await browser.close();
  await new Promise(done => server.close(done));
}
