import assert from 'node:assert/strict';
import { MINI_TEAMS, miniTeam } from '../public/play-moment-3d/mini-teams.js';
import { fullCpuPlay, fullInitialDrive, fullSession } from '../public/play-moment-3d/five-minute.js';
import { miniGameFromSearch } from '../public/play-moment-3d/mini-games.js';
import { matchupPassBias, teamTendencies } from '../public/play-moment-3d/team-tendencies.js';

const offense = miniTeam('ABQ');
for (const team of MINI_TEAMS) {
  for (const opponent of MINI_TEAMS) assert.ok(Math.abs(matchupPassBias(team, opponent)) <= .08);
}
assert.equal(matchupPassBias(offense, {}), 0);

const fixtures = [
  // The same offense and roll throw against Richmond and run against Charleston.
  { opponent: 'RIC', down: 2, toGo: 5, attempts: 1 },
  { opponent: 'CHS', down: 2, toGo: 5, attempts: 0 },
  // Third and long takes priority over the matchup in both games.
  { opponent: 'RIC', down: 3, toGo: 9, attempts: 1 },
  { opponent: 'CHS', down: 3, toGo: 9, attempts: 1 },
];
for (const { opponent, down, toGo, attempts } of fixtures) {
  const config = miniGameFromSearch('?mode=five-minute&team=' + opponent + '&opponent=ABQ&difficulty=pro');
  config.tendencies = {
    ...teamTendencies(offense),
    matchupPassBias: matchupPassBias(offense, config.matchup.home),
  };
  const session = fullSession('five-minute');
  session.possession = 'away';
  session.cpu = { ball: 40, down, toGo };
  const drive = { ...fullInitialDrive('five-minute'), clock: 180 };
  assert.equal(fullCpuPlay(session, drive, config, () => .55), true);
  assert.equal(session.stats.away.attempts, attempts);
}
console.log('PASS opponent roster matchups, 1,024 bounded pairings, and situational play calling.');
