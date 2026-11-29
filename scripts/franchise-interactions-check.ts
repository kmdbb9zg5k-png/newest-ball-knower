import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  applyFranchiseOpportunities,
  syncFranchiseInteractions,
  advanceFranchiseInteractionSeason,
  createFranchiseInteractions,
  ensureFranchiseWeek,
  isFranchiseInteractionState,
  respondToFranchiseScenario,
  resolveFranchiseWeek,
  ratingsWithFranchiseMorale,
  upgradeFranchisePlayer,
} from '../franchiseInteractions';
import { buildSoloTeamRoster } from '../soloFranchiseEngine';
import type { PlayerLine } from '../soloSeasonEngine';
import { SOLO_TEAM_THEMES } from '../soloUniverse';
import { calculateTeamRatings } from '../evaluation';
import { advanceCoaching, cleanCoaching, coachRatings, hireFranchiseCoach } from '../franchiseCoaching';

let roster = buildSoloTeamRoster(SOLO_TEAM_THEMES[0].abbr);
let state = createFranchiseInteractions(roster, 1);
const scenarioKinds = new Set<string>();

for (let week = 1; week <= 17; week += 1) {
  state = ensureFranchiseWeek(state, roster, week);
  const scenario = state.pendingScenario;
  assert.ok(scenario, `Week ${week} must present a team interaction before simulation.`);
  scenarioKinds.add(scenario.kind);
  const choice = scenario.choices.some(item => item.id === 'commit') ? 'commit' : scenario.choices[0].id;
  state = respondToFranchiseScenario(state, choice, roster);
  assert.equal(state.pendingScenario, null);

  const line: PlayerLine = {
    playerId: scenario.playerId,
    name: roster.find(player => player.id === scenario.playerId)?.name ?? 'Player',
    position: roster.find(player => player.id === scenario.playerId)?.position ?? 'QB',
    fantasyScore: 35,
    passYds: 400, passTD: 4, rushYds: 180, rushTD: 2,
    receptions: 10, recYds: 180, recTD: 2,
    tackles: 12, sacks: 3, picks: 2,
    fgMade: 5, fgAtt: 5, puntsInside20: 4,
  };
  const outcome = resolveFranchiseWeek(state, roster, [line], week, week === 4 ? [{ playerId: roster[1].id, playerName: roster[1].name, position: roster[1].position, weeks: 2, week, severity: 'Moderate' }] : [], true);
  state = outcome.state;
  roster = outcome.roster;
}

for (const kind of ['breakout', 'mentor', 'playing_time', 'leadership', 'media_pressure']) assert.ok(scenarioKinds.has(kind), `Season should vary meetings: missing ${kind}`);
assert.ok(state.notifications.some(notification => notification.kind === 'injury'));
assert.ok(state.notifications.some(notification => notification.kind === 'breakout' && notification.title === 'Goal achieved'));
assert.ok(Object.values(state.development).some(player => player.upgradePoints > 0), 'Weekly performance must create upgrade points.');
assert.ok(isFranchiseInteractionState(JSON.parse(JSON.stringify(state))), 'Interaction state must survive persistence.');

const lowMorale = {
  ...state,
  development: Object.fromEntries(Object.entries(state.development).map(([id, development]) => [id, { ...development, morale: 35 }])),
};
const baseRatings = calculateTeamRatings(roster);
assert.ok(ratingsWithFranchiseMorale(baseRatings, lowMorale, roster).overall < baseRatings.overall, 'Low morale must reduce simulated team ratings.');
const highMorale = {
  ...state,
  development: Object.fromEntries(Object.entries(state.development).map(([id, development]) => [id, { ...development, morale: 92 }])),
};
assert.ok(ratingsWithFranchiseMorale(baseRatings, highMorale, roster).overall > baseRatings.overall, 'High morale must improve simulated team ratings.');

let opportunityState = createFranchiseInteractions(roster, 21);
while (opportunityState.pendingScenario && !opportunityState.pendingScenario.choices.some(choice => choice.id === 'commit')) {
  opportunityState = createFranchiseInteractions(roster, opportunityState.pendingScenario.week + 1);
}
assert.ok(opportunityState.pendingScenario);
const opportunityWeek = opportunityState.pendingScenario.week;
const opportunityPlayerId = opportunityState.pendingScenario.playerId;
opportunityState = respondToFranchiseScenario(opportunityState, 'commit', roster);
const opportunityLines = applyFranchiseOpportunities(opportunityState, roster, [], opportunityWeek);
assert.ok(opportunityLines.some(line => line.playerId === opportunityPlayerId), 'A promised role must generate an actual stat opportunity for the player.');

const upgrade = Object.values(state.development).find(player => player.upgradePoints > 0)!;
const before = roster.find(player => player.id === upgrade.playerId)!;
const upgraded = upgradeFranchisePlayer(state, roster, upgrade.playerId, 'position');
const after = upgraded.roster.find(player => player.id === upgrade.playerId)!;
assert.equal(after.ovr, before.ovr + 1, 'Spending an upgrade point must raise player OVR by one.');
assert.equal(upgraded.state.development[upgrade.playerId].upgradePoints, upgrade.upgradePoints - 1);

// A sustained, missed-promise grievance escalates into a trade demand.
const grievancePlayer = roster.find(player => player.position === 'QB')!;
const grievanceBase = createFranchiseInteractions(roster, 5, undefined, false);
const grievance = { ...grievanceBase,
  development: { ...grievanceBase.development, [grievancePlayer.id]: { ...grievanceBase.development[grievancePlayer.id], morale: 45 } },
  relationships: { [grievancePlayer.id]: { playerId: grievancePlayer.id, trust: 35, meetings: 2, promisesKept: 0, promisesBroken: 1 } },
};
const demand = ensureFranchiseWeek(grievance, roster, 5);
assert.equal(demand.pendingScenario?.kind, 'trade_demand');
assert.equal(demand.pendingScenario?.playerId, grievancePlayer.id);
const repaired = respondToFranchiseScenario(demand, 'honest', roster);
assert.equal(repaired.relationships?.[grievancePlayer.id].trust, 45);
assert.equal(repaired.development[grievancePlayer.id].morale, 51);
const rejected = respondToFranchiseScenario(demand, 'dismiss', roster);
assert.equal(rejected.relationships?.[grievancePlayer.id].trust, 27);
assert.equal(rejected.development[grievancePlayer.id].morale, 37);
assert.equal(rejected.decisions.at(-1)?.playerId, grievancePlayer.id);
assert.equal(respondToFranchiseScenario(rejected, 'dismiss', roster), rejected);
assert.notEqual(ensureFranchiseWeek(JSON.parse(JSON.stringify(rejected)), roster, 6).pendingScenario?.kind, 'trade_demand', 'Cooldown survives reload.');
assert.notEqual(ensureFranchiseWeek(grievanceBase, roster, 5).pendingScenario?.kind, 'trade_demand', 'Healthy players do not demand trades.');
assert.notEqual(ensureFranchiseWeek(grievance, roster, 5, grievancePlayer.id).pendingScenario?.kind, 'trade_demand', 'Focused career meetings are preserved.');

assert.equal(rejected.tradeRequests?.[grievancePlayer.id]?.status, 'requested');
const firstOpenWeek = resolveFranchiseWeek(rejected, roster, [], 5, [], false).state;
const secondOpenWeek = resolveFranchiseWeek(firstOpenWeek, roster, [], 6, [], false).state;
assert.equal(secondOpenWeek.tradeRequests?.[grievancePlayer.id]?.status, 'practice_holdout');
assert.equal(secondOpenWeek.tradeRequests?.[grievancePlayer.id]?.weeksOpen, 2);
assert.equal(resolveFranchiseWeek(secondOpenWeek, roster, [], 6, [], false).state.tradeRequests?.[grievancePlayer.id]?.weeksOpen, 2);
assert.equal(syncFranchiseInteractions(JSON.parse(JSON.stringify(secondOpenWeek)), roster).tradeRequests?.[grievancePlayer.id]?.status, 'practice_holdout');
assert.equal(advanceFranchiseInteractionSeason(secondOpenWeek, roster, 2027).tradeRequests?.[grievancePlayer.id]?.status, 'practice_holdout');
assert.equal(syncFranchiseInteractions(secondOpenWeek, roster.filter(p => p.id !== grievancePlayer.id)).tradeRequests?.[grievancePlayer.id], undefined);
assert.equal(ratingsWithFranchiseMorale(baseRatings, secondOpenWeek, roster).overall, ratingsWithFranchiseMorale(baseRatings, {...secondOpenWeek, tradeRequests: {}}, roster).overall - 1);
const reconciliation = { ...secondOpenWeek, relationships: { ...secondOpenWeek.relationships, [grievancePlayer.id]: { ...secondOpenWeek.relationships![grievancePlayer.id], trust: 56 } }, development: { ...secondOpenWeek.development, [grievancePlayer.id]: { ...secondOpenWeek.development[grievancePlayer.id], morale: 56 } } };
assert.equal(resolveFranchiseWeek(reconciliation, roster, [], 7, [], true).state.tradeRequests?.[grievancePlayer.id], undefined);

// Coaching changes are explicit, bounded and persistent.
const firstCoach = hireFranchiseCoach(undefined, 'bennett', 2026, 3)!;
assert.equal(firstCoach.active?.throughYear, 2029);
assert.equal(hireFranchiseCoach(firstCoach, 'carter', 2026, 3), undefined);
assert.equal(hireFranchiseCoach(firstCoach, 'bennett', 2026, 4), undefined);
assert.equal(hireFranchiseCoach(firstCoach, 'missing', 2026, 4), undefined);
assert.equal(hireFranchiseCoach(firstCoach, 'carter', 2026, 18), undefined);
const coached = { ...createFranchiseInteractions(roster, 3, undefined, false), coaching: firstCoach };
const coachWin = resolveFranchiseWeek(coached, roster, [], 3, [], true).state;
assert.equal(coachWin.coaching?.active?.wins, 1);
assert.equal(resolveFranchiseWeek(coachWin, roster, [], 3, [], true).state.coaching?.active?.wins, 1);
const secondCoach = hireFranchiseCoach(coachWin.coaching, 'carter', 2026, 4)!;
assert.equal(secondCoach.history[0].wins, 1);
assert.equal(secondCoach.history[0].reason, 'replaced');
assert.equal(cleanCoaching(JSON.parse(JSON.stringify(secondCoach))).active?.id, 'carter');
assert.equal(advanceCoaching(secondCoach, 2029).active, undefined);
assert.equal(advanceCoaching(secondCoach, 2029).history.at(-1)?.reason, 'expired');
const neutralRatings = { ...baseRatings, offense: 80, defense: 80 };
assert.equal(coachRatings(neutralRatings, firstCoach).offense, 82);
assert.equal(coachRatings(neutralRatings, firstCoach).defense, 79);
assert.equal(advanceFranchiseInteractionSeason(coachWin, roster, 2027).coaching?.active?.id, 'bennett');
assert.equal(syncFranchiseInteractions(grievanceBase, roster).coaching, undefined);

const seasonUi = readFileSync(new URL('../FranchiseSeason.tsx', import.meta.url), 'utf8');
const capUi = readFileSync(new URL('../SoloMode.tsx', import.meta.url), 'utf8');
const interactionUi = readFileSync(new URL('../FranchiseInteractionCenter.tsx', import.meta.url), 'utf8');
for (const source of [seasonUi, capUi]) {
  assert.ok(source.includes('FranchiseInteractionCenter'), 'Every Solo season engine must render the interaction center.');
  assert.ok(source.includes('resolveFranchiseWeek'), 'Every Solo season engine must resolve promises against game stats.');
}
for (const requirement of ['Playing-time meeting', 'Breakout opportunity', 'Player upgrades', 'Morale', 'Team notifications']) {
  assert.ok(interactionUi.includes(requirement) || readFileSync(new URL('../franchiseInteractions.ts', import.meta.url), 'utf8').includes(requirement), `Interaction system is missing ${requirement}.`);
}

console.log('Franchise interaction checks passed: weekly decisions, promises, stat goals, morale, injuries, notifications, XP, manual upgrades, OVR growth, persistence, and all shared Solo seasons.');
