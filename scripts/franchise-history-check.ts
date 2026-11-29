import assert from 'node:assert/strict';
import {
  advanceFranchiseHistory,
  franchiseCareerStatLeaders,
  recordFranchiseSeason,
  restoreFranchiseHistory,
  summarizeFranchiseSeason,
} from '../franchiseHistoryArchive';
import { advanceCoaching, franchiseCoachReplacement, franchiseCoachTenureKey, hireFranchiseCoach, recordCoachGame, rewindFranchiseCoachingSeason, type CoachingState } from '../franchiseCoaching';
import { buildSoloTeamRoster, validateFranchiseRoster } from '../soloFranchiseEngine';
import type { SoloWeek } from '../soloSeasonEngine';
import type { Player, SimulationGame } from '../types';

const team = 'AUS';
const startingRoster = buildSoloTeamRoster(team);
const star = { ...startingRoster.find(player => player.position === 'QB')!, age: 27, ovr: 97 };
let roster: Player[] = startingRoster.map(player => player.id === star.id ? star : { ...player, age: 25 });
const originalCap = roster.reduce((total, player) => total + player.salary, 0);
let history = restoreFranchiseHistory(undefined, team, []);
let coaching: CoachingState | undefined;

for (let year = 2026; year < 2061; year++) {
  coaching = advanceCoaching(coaching, year);
  if (year === 2027) coaching = hireFranchiseCoach(coaching, 'bennett', year, 1)!;
  if (year === 2028) {
    const preSeasonCoach = coaching;
    for (let week = 1; week <= 7; week++) coaching = recordCoachGame(coaching, true);
    coaching = hireFranchiseCoach(coaching, 'carter', year, 8)!;
    assert.deepEqual(rewindFranchiseCoachingSeason(coaching, year, Array.from({ length: 7 }, (_, week) => ({
      week: week + 1, won: true,
    }))), { active: preSeasonCoach?.active, history: preSeasonCoach?.history });
    assert.deepEqual(franchiseCoachReplacement(coaching), {
      year: 2028, week: 8, coachId: 'bennett:2027:1', coachName: 'Marcus Bennett', incomingCoachName: 'Danielle Carter',
      reason: 'Danielle Carter signed a 3-year contract to take over as head coach.',
    });
    assert.equal(hireFranchiseCoach(coaching, 'rivera', year, 8), undefined);
  }
  if (year >= 2031) coaching = hireFranchiseCoach(coaching, year % 2 ? 'rivera' : 'bennett', year, 1)!;
  for (let week = 1; week <= 17; week++) coaching = recordCoachGame(coaching, true);

  const quarterback = roster.find(player => player.position === 'QB')!;
  const weeks: SoloWeek[] = Array.from({ length: 17 }, (_, index) => {
    const home = index % 2 === 0;
    const game = {
      homeMemberId: home ? 'franchise-user' : 'opponent',
      awayMemberId: home ? 'opponent' : 'franchise-user',
      homeScore: home ? 31 : 14,
      awayScore: home ? 14 : 31,
    } as SimulationGame;
    return {
      week: index + 1, won: true, opponent: 'Opponent', game, injuries: [], playoffOdds: 100, playoffSeed: 1, record: `${index + 1}-0`,
      playerLines: [{ playerId: quarterback.id, name: quarterback.name, position: 'QB', passYds: 260, passTD: 2, fantasyScore: 27 }],
    };
  });
  const playoffs = year <= 2030 ? [{ round: 'LEGACY BOWL', opponent: 'Opponent', you: 27, them: 21, won: true }] : [];
  const summary = summarizeFranchiseSeason(year, weeks, playoffs, []);
  history = recordFranchiseSeason(history, summary, weeks, playoffs, roster, coaching);
  assert.equal(history.seasons[0].coachId, coaching?.active && franchiseCoachTenureKey(coaching.active));
  assert.equal(history.seasons[0].pointsFor, 31 * 17);
  assert.equal(history.seasons[0].pointsAgainst, 14 * 17);
  assert.equal(recordFranchiseSeason(history, summary, weeks, playoffs, roster), history);
  const transition = advanceFranchiseHistory(history, roster, year);
  history = transition.history;
  roster = transition.roster;
  assert.deepEqual(validateFranchiseRoster(roster), []);
  assert(roster.reduce((total, player) => total + player.salary, 0) <= originalCap);
  assert(!roster.some(player => history.players[player.id]?.retiredYear !== undefined));
}

assert.equal(history.seasons.length, 35);
assert.equal(history.seasons.filter(season => season.champion).length, 5);
assert.equal(history.seasons.find(season => season.year === 2026)?.titleGame?.you, 27);
assert.equal(history.seasons.find(season => season.year === 2026)?.coachName, 'Incumbent staff');
assert.equal(history.seasons.find(season => season.year === 2027)?.coachId, 'bennett:2027:1');
assert.equal(history.seasons.find(season => season.year === 2028)?.coachName, 'Danielle Carter');
assert(coaching && coaching.history.length > 30);
assert.equal(coaching.history[0].wins, 24);
const player = history.players[star.id];
assert(player.retiredYear !== undefined && player.retiredYear >= 2034);
assert.equal(player.inductedYear, player.retiredYear + 5);
assert.equal(player.stats.passYds, player.seasons * 260 * 17);
assert.equal(player.championships, 5);
assert(franchiseCareerStatLeaders(history).some(item => item.stat === 'passYds' && item.seasonRecord.value === 260 * 17));
assert.deepEqual(restoreFranchiseHistory(JSON.parse(JSON.stringify(history)), team, []), JSON.parse(JSON.stringify(history)));
const restoredLegacy = restoreFranchiseHistory(null, team, [history.seasons.at(-1)!]);
assert.equal(restoredLegacy.seasons[0].year, 2026);
assert.equal(restoreFranchiseHistory(history, 'ANOTHER', []).seasons.length, 0);

console.log('PASS 35 franchise seasons, legacy save upgrade, reload, retirement, Hall of Fame, title and stat history, coach tenure, and roster legality');
