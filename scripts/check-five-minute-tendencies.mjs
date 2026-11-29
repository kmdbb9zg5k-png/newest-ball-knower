import assert from 'node:assert/strict';
import { MINI_TEAMS, miniTeam } from '../public/play-moment-3d/mini-teams.js';
import { fullCpuPlay, fullInitialDrive, fullSession } from '../public/play-moment-3d/five-minute.js';
import { miniGameFromSearch } from '../public/play-moment-3d/mini-games.js';
import { cpuPassProbability } from '../public/play-moment-3d/cpu-offense.js';
import { PASSES } from '../public/play-moment-3d/playbook.js';
import { createDefenseScout } from '../public/play-moment-3d/adaptive-defense.js';
import { teamTendencies, teamDefensiveCall, teamPassConcept, teamPassPlan } from '../public/play-moment-3d/team-tendencies.js';
import { DEFENSIVE_CALLS, situationalDefensiveCall } from '../public/play-moment-3d/game.js';

const profiles = MINI_TEAMS.map(teamTendencies);
assert.equal(profiles.length, 32);
assert.ok(profiles.every(profile => profile && Math.abs(profile.passBias) <= .13));
assert.equal(new Set(profiles.map(({passBias,deepPassShare}) => JSON.stringify([passBias,deepPassShare]))).size, profiles.length);
assert.equal(new Set(profiles.map(profile => JSON.stringify(profile.fronts))).size, profiles.length);
const albuquerque = teamTendencies(miniTeam('ABQ'));
const charleston = teamTendencies(miniTeam('CHS'));
const ordinary = { down: 2, toGo: 5, clock: 180, deficit: 0, overtime: 0, ball: 40, plays: 0 };
const plays = PASSES.filter(play => !play.fake);
assert.ok(cpuPassProbability(ordinary, albuquerque) > cpuPassProbability(ordinary));
assert.ok(cpuPassProbability(ordinary, charleston) < cpuPassProbability(ordinary));
const deepCall = teamPassPlan(ordinary, albuquerque, .4);
const quickCall = teamPassPlan(ordinary, charleston, .4);
assert.equal(deepCall.deep, true);
assert.equal(quickCall.deep, false);
assert.notEqual(teamPassConcept(plays, deepCall, .4), teamPassConcept(plays, quickCall, .4));
for (const situational of [{ clock: 120 }, { deficit: 9 }, { down: 3 }, { toGo: 2 }, { overtime: 1 }]) {
  const snap = { ...ordinary, ...situational };
  assert.equal(cpuPassProbability(snap, albuquerque), cpuPassProbability(snap));
  assert.equal(teamPassPlan(snap, albuquerque, .4), null);
}
assert.equal(teamPassConcept(plays, null, .4), plays[Math.floor(plays.length * .4)]);
assert.equal(teamTendencies({}), null);
const front = (snap, profile) => teamDefensiveCall(DEFENSIVE_CALLS, snap, profile, situationalDefensiveCall(snap));
for (const profile of profiles) {
  assert.ok(DEFENSIVE_CALLS.includes(front(ordinary, profile)));
  assert.equal(front({...ordinary, currentPlay:'verts', input:{x:1}}, profile), front(ordinary, profile));
  for (const situational of [{ ball: 80 }, { clock: 35 }, { plays: 2 }, { down: 3, toGo: 7 }, { down: 3, toGo: 3 }]) {
    const snap = { ...ordinary, ...situational };
    assert.equal(front(snap, profile), situationalDefensiveCall(snap));
  }
}
const defensiveSignatures = profiles.map(profile => Array.from({length:32}, (_, plays) => front({...ordinary,plays}, profile).id).join(','));
assert.equal(new Set(defensiveSignatures).size, profiles.length);
const scout = createDefenseScout('all-pro');
for (let i = 0; i < 4; i++) scout.recordSnap('pass','verts',250);
const scoutOptions = { openHuddle:true, overtime:0 };
const rotationDown = { ...ordinary, plays:8 };
const rotationCall = front(rotationDown, albuquerque);
assert.notEqual(rotationCall, situationalDefensiveCall(rotationDown));
assert.equal(DEFENSIVE_CALLS[scout.chooseCall(rotationDown,DEFENSIVE_CALLS.indexOf(rotationCall),scoutOptions).index], rotationCall);
const scoutDown = { ...ordinary, plays:9 };
const rosterCall = front(scoutDown, albuquerque);
const scoutedCall = scout.chooseCall(scoutDown,DEFENSIVE_CALLS.indexOf(rosterCall),scoutOptions);
assert.equal(scoutedCall.report.playId,'verts');
assert.notEqual(DEFENSIVE_CALLS[scoutedCall.index], rosterCall);
for (const [opponent, expectedPasses] of [['ABQ', 1], ['CHS', 0]]) {
  const config = miniGameFromSearch('?mode=five-minute&team=JCY&opponent=' + opponent + '&difficulty=pro');
  config.tendencies = teamTendencies(config.matchup.away);
  const session = fullSession('five-minute');
  session.possession = 'away';
  session.cpu = { ball: 40, down: 2, toGo: 5 };
  const drive = { ...fullInitialDrive('five-minute'), clock: 180 };
  assert.equal(fullCpuPlay(session, drive, config, () => .46), true);
  assert.equal(session.stats.away.attempts, expectedPasses);
}
function simulatedPass(config, clock) {
  const session = fullSession('five-minute');
  session.possession = 'away';
  session.cpu = { ball: 40, down: 2, toGo: 5 };
  const drive = { ...fullInitialDrive('five-minute'), clock };
  const rolls = [.1, .7, .4, .6, .9, .9, .5];
  assert.equal(fullCpuPlay(session, drive, config, () => rolls.shift()), true);
  return { yards:session.stats.away.passYards, remainingRolls:rolls };
}
const config = miniGameFromSearch('?mode=five-minute&team=JCY&opponent=ABQ&difficulty=pro');
const deep = { ...config, tendencies:albuquerque };
const quick = { ...config, tendencies:{ ...albuquerque, deepPassShare:charleston.deepPassShare } };
const deepResult = simulatedPass(deep, 180), quickResult = simulatedPass(quick, 180);
assert.equal(deepResult.yards, quickResult.yards + 7);
assert.deepEqual(deepResult.remainingRolls, quickResult.remainingRolls);
assert.deepEqual(simulatedPass(deep, 120), simulatedPass(config, 120));
console.log('PASS 32 roster-based offensive and defensive profiles with preserved situation calls.');
