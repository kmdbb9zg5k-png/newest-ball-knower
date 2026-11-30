import assert from 'node:assert/strict';
import { evaluateFranchiseContract, franchiseContractCapRoom, franchiseContractCounter, franchiseContractIsOpen, franchiseContractPriority, franchiseContractYear } from '../franchiseContracts';
import { addFranchiseNewsStory, franchiseContractStory, restoreFranchiseNews } from '../franchiseNews';
import { buildSoloTeamRoster } from '../soloFranchiseEngine';
import { DEFAULT_SALARY_CAP, type Player } from '../types';
import { SOLO_TEAM_THEMES } from '../soloUniverse';

const roster = SOLO_TEAM_THEMES.flatMap(team => buildSoloTeamRoster(team.abbr));
const year = 2029;
const priorities = ['championships', 'pay', 'security'] as const;
const veterans = Object.fromEntries(priorities.map(priority => {
  const player = roster.find(item => franchiseContractPriority(item.id) === priority);
  assert.ok(player, `Missing a ${priority} personality fixture`);
  return [priority, { ...player, salary: 10, ovr: 85 }];
})) as Record<typeof priorities[number], Player>;

const winNow = veterans.championships;
const contenderOffer = franchiseContractCounter(winNow, true);
assert.ok(contenderOffer.annualSalary < franchiseContractCounter(winNow, false).annualSalary);
assert.equal(evaluateFranchiseContract([winNow], winNow.id, contenderOffer, year, true).status, 'signed');
assert.equal(evaluateFranchiseContract([winNow], winNow.id, contenderOffer, year, false).status, 'disputed');

const earnNow = veterans.pay;
const marketOffer = franchiseContractCounter(earnNow, false);
assert.deepEqual(franchiseContractCounter(earnNow, true), marketOffer);
assert.ok(marketOffer.annualSalary > contenderOffer.annualSalary);
assert.equal(evaluateFranchiseContract([earnNow], earnNow.id, contenderOffer, year, true).status, 'disputed');

const secureFuture = veterans.security;
const secureOffer = franchiseContractCounter(secureFuture, true);
assert.equal(evaluateFranchiseContract([secureFuture], secureFuture.id, { ...secureOffer, years: 1 }, year, true).status, 'disputed');
assert.equal(evaluateFranchiseContract([secureFuture], secureFuture.id, { ...secureOffer, guaranteePct: 40 }, year, true).status, 'disputed');
const secureResult = evaluateFranchiseContract([secureFuture], secureFuture.id, secureOffer, year, true);
assert.equal(secureResult.status, 'signed');
assert.equal(JSON.stringify(secureResult), JSON.stringify(evaluateFranchiseContract(JSON.parse(JSON.stringify([secureFuture])), secureFuture.id, secureOffer, year, true)));
assert.equal(secureResult.player.franchiseContract?.throughYear, year + 2);
assert.equal(secureResult.player.salary, secureOffer.annualSalary);
assert.equal(secureResult.player.id, secureFuture.id);
assert.equal(secureResult.player.team, secureFuture.team);
assert.equal(evaluateFranchiseContract(secureResult.roster, secureFuture.id, secureOffer, year, true).status, 'blocked');
assert.equal(franchiseContractIsOpen(secureResult.player, year + 2), false);
assert.equal(franchiseContractIsOpen(secureResult.player, year + 3), true);
assert.equal(franchiseContractYear(year, 17), year);
assert.equal(franchiseContractYear(year, 18), year + 1);

const rookie = { ...secureFuture, franchiseRookie: { year, round: 4, pick: 109, scoutingGrade: 70, initialOverall: 68, developmentTarget: 82 } };
assert.equal(evaluateFranchiseContract([rookie], rookie.id, secureOffer, year + 2, true).status, 'blocked');
assert.equal(franchiseContractIsOpen(rookie, year + 3), true);

for (const delta of [-0.011, 0, 0.001, 0.004, 0.01, 1]) {
  const other = { ...winNow, salary: DEFAULT_SALARY_CAP - marketOffer.annualSalary + delta };
  const full = [earnNow, other];
  const result = evaluateFranchiseContract(full, earnNow.id, marketOffer, year, false);
  assert.equal(result.status, delta > 0 ? 'blocked' : 'signed', `Delta ${delta}`);
  if (result.status === 'signed') assert.equal(result.capAfter, franchiseContractCapRoom(result.roster));
  assert.equal(full[0].salary, 10);
}
for (const annualSalary of [-1, NaN, Infinity, 0.1, 10.001, DEFAULT_SALARY_CAP + 1]) {
  assert.equal(evaluateFranchiseContract([earnNow], earnNow.id, { ...marketOffer, annualSalary }, year, false).status, 'blocked');
}

const storyContext = { id: secureFuture.id, year, week: 4, teamAbbr: 'PHI', teamName: 'Philadelphia Eagles', playerName: secureFuture.name };
const dispute = franchiseContractStory({ ...storyContext, status: 'disputed' });
const agreed = franchiseContractStory({ ...storyContext, week: 5, status: 'agreed' });
const feed = addFranchiseNewsStory(addFranchiseNewsStory(addFranchiseNewsStory([], dispute), dispute), agreed);
assert.equal(feed.length, 2);
assert.deepEqual(restoreFranchiseNews(JSON.parse(JSON.stringify(feed))), [agreed, dispute]);

console.log('Franchise contracts: stable motives, contender discount, guarantee demands, cap boundaries, expiry, rookie protection, replays and news deduplication passed.');
