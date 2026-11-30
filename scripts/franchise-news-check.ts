import assert from 'node:assert/strict';
import {
  addFranchiseNewsStory, franchiseCoachFiringStory, franchiseContractStory, franchiseTradeStory,
  reconcileFranchiseSeasonNews, restoreFranchiseNews, type FranchiseNewsSnapshot,
} from '../franchiseNews';
import type { SoloWeek } from '../soloSeasonEngine';
import { SOLO_TEAM_THEMES } from '../soloUniverse';

const [team, opponent] = SOLO_TEAM_THEMES;
const context = { year: 2026, week: 6, teamAbbr: team.abbr, teamName: team.name };
const trade = franchiseTradeStory({
  ...context, id: 'completed-offer', partner: opponent, incoming: { name: 'Marcus Bennett', ovr: 92 },
  outgoing: [{ name: 'Myles Harper', ovr: 88 }], picks: ['a first-round pick'],
});
const contract = franchiseContractStory({ ...context, id: 'player-extension', playerName: 'Marcus Bennett', status: 'disputed' });
const coaching = franchiseCoachFiringStory({ ...context, week: 18, coachId: 'coach1', coachName: 'Ellis Morgan' });
const events = [trade, contract, coaching];
assert.match(trade.title, /Blockbuster trade/);
assert.match(trade.body, /Myles Harper, a first-round pick/);
assert.match(contract.title, /over a contract/);
assert.match(coaching.title, /dismiss head coach Ellis Morgan/);
assert.equal(addFranchiseNewsStory(events, trade), events);

const result: SoloWeek = {
  week: 6, opponent: opponent.name, won: true, playerLines: [],
  game: {
    id: 'game', week: 6, homeMemberId: 'franchise-user', awayMemberId: opponent.abbr, homeScore: 24, awayScore: 23,
    winnerId: 'franchise-user', loserId: opponent.abbr, isTie: false, keyMatchupFactor: 'Passing',
  },
  injuries: [{ playerId: 'player', playerName: 'Myles Harper', position: 'WR', weeks: 2, week: 6, severity: 'Moderate' }],
  playoffSeed: 4, playoffOdds: 76, record: '5-1',
};
const snapshot: FranchiseNewsSnapshot = {
  year: context.year, team, teams: SOLO_TEAM_THEMES, weeks: [result], playoffs: [], playoffField: [],
};
const feed = reconcileFranchiseSeasonNews(events, snapshot);
assert.equal(feed.length, 6);
assert.match(feed.find(story => story.category === 'injury')!.title, /Myles Harper expected to miss 2 weeks/);
assert.match(feed.find(story => story.category === 'playoffs')!.body, /76% projected playoff odds/);
assert.match(feed.find(story => story.category === 'rivalry')!.title, /go down to the wire/);
assert.equal(reconcileFranchiseSeasonNews(feed, snapshot), feed, 'Repeating an unchanged snapshot is a no-op');

const restored = restoreFranchiseNews(JSON.parse(JSON.stringify([...feed, trade, null, { id: 'invalid' }])));
assert.deepEqual(restored, feed);

const nextSeason = reconcileFranchiseSeasonNews(restored, { ...snapshot, year: 2027 });
assert.equal(nextSeason.length, 9);
assert.match(nextSeason.find(story => story.year === 2027 && story.category === 'rivalry')!.title, /Rivalry.*heats up/);

const restarted = reconcileFranchiseSeasonNews(feed, { ...snapshot, weeks: [] });
assert.deepEqual(restarted.map(story => story.id).sort(), events.map(story => story.id).sort(), 'A season restart retracts simulated results and keeps completed transactions');

const final = reconcileFranchiseSeasonNews(feed, {
  ...snapshot,
  weeks: Array.from({ length: 17 }, (_, index) => ({ ...result, week: index + 1, injuries: [] })),
  playoffs: [{ round: 'LEGACY BOWL', opponent: opponent.name, you: 38, them: 31, won: true }],
  playoffField: [{ abbr: team.abbr, name: team.name, conference: 'AFC', seed: 1 }],
});
assert(final.some(story => story.title.includes('clinch the AFC No. 1 seed')));
assert(final.some(story => story.title.includes('win the Legacy Bowl')));

console.log('Franchise news checks passed for event wording, football results, forecasts, rivalry history, reload, deduplication, and season restart.');
