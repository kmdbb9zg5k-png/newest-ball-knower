import assert from 'node:assert/strict';
import {
  CAMP_BOSS, CAMP_BOSS_REWARDS, CAMPAIGN, CARD_BY_ID, CHAPTERS, FIRST_CLEAR_COINS, GHOST_SCENARIO, PACK_POSITIONS, POSITIONS, TRAINING, boostPack, buyPack, chapterChoices, claimBossReward, claimChapter,
  claimPack, cleared, duplicates, equip, exchangeCard, exchangeCardId, exchangeCost, gameSquad, initialLegends, isLegendsResult, linkedReceivers, openStarter,
  ghostTraitWins, loadLegends, packOptionCount, packTier, playerOverall, recordClear, revealPack, swapIncompletePack, trainCard, trainingCost, trainingOffer, workhorseProgress, type LegendsResult,
} from '../bkLegends';
import { finishLegendsGhost, readLegendsField, setLegendsStart } from '../public/play-moment-3d/legends-field.js';
import { fullCpuPlay, fullCpuResult, fullSession } from '../public/play-moment-3d/five-minute.js';
import { miniGameFromSearch } from '../public/play-moment-3d/mini-games.js';
import { summitDefensiveCall } from '../public/play-moment-3d/game.js';
import { rosterRatings } from '../public/play-moment-3d/mini-teams.js';

let state = openStarter(initialLegends());
assert.equal(state.lineup.length, 25);
assert.equal(new Set(state.lineup).size, 25);
assert.deepEqual(state.lineup.map(id => CARD_BY_ID.get(id)?.position), [...POSITIONS]);
assert.equal(openStarter(state), state);
assert.ok(state.lineup.every(id => playerOverall(state, id) <= 80));
// The 25 cards granted by the original (#623) starter pack in field order.
const originalLineup = [
  'solo-jcy-17', 'solo-jcy-21', 'solo-jcy-26', 'solo-jcy-24', 'solo-jcy-20',
  'solo-jcy-01', 'solo-jcy-05', 'solo-jcy-08', 'bk-001-eli-rodriguez', 'solo-jcy-09',
  'solo-jcy-14', 'solo-jcy-27', 'solo-jcy-35', 'solo-jcy-33', 'solo-jcy-28',
  'solo-jcy-36', 'solo-jcy-37', 'solo-jcy-38', 'solo-jcy-42', 'solo-jcy-50',
  'solo-jcy-43', 'solo-jcy-48', 'solo-jcy-06', 'solo-jcy-52', 'solo-jcy-53',
];
const originalGrant = {
  ...initialLegends(), starterOpened: true, lineup: originalLineup,
  owned: Object.fromEntries(originalLineup.map(id => [id, { copies: 1, level: 0, clears: 0 }])),
};
const restore = (save: unknown) => loadLegends({ getItem: () => JSON.stringify(save) }, 'legends');
const restoredStarter = restore(originalGrant);
assert.deepEqual(restoredStarter, state);
assert.deepEqual(gameSquad(restoredStarter), gameSquad(state));
assert.deepEqual(restore(restoredStarter), restoredStarter);
const oldQB = originalLineup[5];
for (const ambiguous of [
  { ...originalGrant, coins: 1000, complete: 1 },
  { ...originalGrant, training: 100 },
  { ...originalGrant, pack: { position: 'WR', premium: true } },
  { ...originalGrant, owned: { ...originalGrant.owned, [oldQB]: { copies: 2, level: 0, clears: 0 } } },
  { ...originalGrant, owned: { ...originalGrant.owned, [oldQB]: { copies: 1, level: 1, clears: 0 } } },
  { ...originalGrant, owned: { ...originalGrant.owned, [oldQB]: { copies: 1, level: 0, clears: 0, starter: false } } },
]) {
  assert.deepEqual(restore(ambiguous), ambiguous);
}
const starterSquad = gameSquad(state);
assert.deepEqual(linkedReceivers(initialLegends()), []);
assert.deepEqual(linkedReceivers(state), state.lineup.slice(7, 10));
const chemistryQB = 'solo-abq-01', chemistryWR = 'solo-abq-08';
const chemistryRoster = { ...state, owned: { ...state.owned,
  [chemistryQB]: { copies: 1, level: 0, clears: 0 },
  [chemistryWR]: { copies: 1, level: 0, clears: 0 },
} };
const unlinked = equip(chemistryRoster, 7, chemistryWR);
const linked = equip(unlinked, 5, chemistryQB);
assert.deepEqual(linkedReceivers(unlinked), state.lineup.slice(8, 10));
assert.deepEqual(linkedReceivers(linked), [chemistryWR]);
const beforeLink = gameSquad(unlinked).lineup[7], afterLink = gameSquad(linked).lineup[7];
assert.equal(afterLink.attributes.receiving, beforeLink.attributes.receiving + 1);
assert.equal(afterLink.overall, beforeLink.overall);
assert.equal(linked.owned, chemistryRoster.owned);
const highRated = { ...linked, owned: { ...linked.owned, [chemistryWR]: { copies: 1, level: 3, clears: 3 } } };
assert.equal(gameSquad(highRated).lineup[7].attributes.receiving, 97);
const bossResult = { homeScore: 23, awayScore: 21, passYards: 30, rushYards: 0, plays: 2 };
assert.equal(recordClear(state, CAMP_BOSS, bossResult, state.lineup), state);
const campDone = { ...state, complete: 10, coins: 10000 };
assert.equal(claimBossReward(campDone, CAMP_BOSS_REWARDS[0].id), campDone);
assert.equal(recordClear(campDone, CAMP_BOSS, { ...bossResult, homeScore: 17 }, state.lineup), campDone);
const bossWon = recordClear(campDone, CAMP_BOSS, bossResult, state.lineup);
assert.equal(bossWon.bossCleared, true);
assert.deepEqual([bossWon.complete, bossWon.coins, bossWon.training], [10, 10000, 0]);
assert.equal(recordClear(bossWon, CAMP_BOSS, bossResult, state.lineup), bossWon);
assert.equal(claimBossReward(bossWon, state.lineup[5]), bossWon);
for (const reward of CAMP_BOSS_REWARDS) {
  const card = CARD_BY_ID.get(reward.id)!;
  const slot = POSITIONS.indexOf(card.position);
  const claimed = claimBossReward(bossWon, reward.id);
  assert.equal(claimed.owned[reward.id].copies, 1);
  assert.equal(claimBossReward(claimed, CAMP_BOSS_REWARDS[1].id), claimed);
  const lineup = gameSquad(equip(claimed, slot, reward.id)).lineup;
  const ratings = rosterRatings({ speed: 75, acceleration: 75, agility: 75 }, lineup[slot]);
  assert.equal(reward.skill === 'passBlocking' ? ratings.passProtection : ratings.catch, card.attributes[reward.skill]! + 4);
}
assert.deepEqual([0, 1, 2, 3].map(plays => summitDefensiveCall({ plays, down: 1, toGo: 10 }).blitzers.length), [2, 0, 1, 1]);
assert.equal(summitDefensiveCall({ plays: 2, down: 3, toGo: 9 }).coverage, 'quarters');
const defenseConfig = miniGameFromSearch('?mode=five-minute&opponent=SLC');
for (const [random, expectedClock] of [[() => 0.99, 55], [() => 0, 56]] as const) {
  const defense = { ...fullSession('five-minute', true), possession: 'away', defenseTimeout: true };
  const drive = { ball: 25, down: 1, toGo: 10, score: 15, clock: 60, plays: 0 };
  assert.equal(fullCpuPlay(defense, drive, defenseConfig, random), true);
  assert.equal(drive.clock, expectedClock);
  assert.equal(defense.defenseTimeout, false);
}
const liveDefense = { ...fullSession('five-minute', true), possession: 'away', defenseTimeout: true };
const liveDrive = { ball: 25, down: 1, toGo: 10, score: 15, clock: 60, plays: 0 };
fullCpuResult(liveDefense, liveDrive, defenseConfig, { live: true, pass: true, incomplete: true, seconds: 3 });
assert.equal(liveDrive.clock, 57);
assert.equal(liveDefense.defenseTimeout, false);
assert.ok([...starterSquad.lineup, starterSquad.fullback, starterSquad.kicker, starterSquad.punter].every(player => player.overall <= 80));
const starterQB = state.lineup[5];
const qbCard = CARD_BY_ID.get(starterQB)!;
assert.equal(starterSquad.lineup[5].attributes.passing, qbCard.attributes.passing! + 80 - qbCard.overall);
assert.equal(playerOverall(trainCard({ ...state, training: 200 }, starterQB), starterQB), 84);
const earnedQB = claimPack({ ...state, pack: { position: 'QB', premium: true, choices: [starterQB] } }, starterQB);
assert.equal(playerOverall(earnedQB, starterQB), qbCard.overall);

const receiver = state.lineup[7];
const ghostResult: LegendsResult = {
  homeScore: 23, awayScore: 21, passYards: 25, rushYards: 0, plays: 1,
  ghost: { drive: { elapsedMs: 5294, plays: 1, steps: [{ reason: 'TOUCHDOWN', gain: 25, elapsedMs: 5294 }] },
    receivers: [{ id: receiver, yards: 25 }, { id: state.lineup[8], yards: 0 }] },
};
const firstGhost = recordClear(state, GHOST_SCENARIO, ghostResult, state.lineup);
assert.equal(firstGhost.ghostBest?.elapsedMs, 5294);
assert.equal(ghostTraitWins(firstGhost, receiver), 1);
assert.equal(ghostTraitWins(firstGhost, state.lineup[8]), 0);
assert.equal(recordClear(firstGhost, GHOST_SCENARIO, { ...ghostResult, homeScore: 17 }, state.lineup), firstGhost);
assert.equal(recordClear(firstGhost, GHOST_SCENARIO, { ...ghostResult, ghost: undefined }, state.lineup), firstGhost);
const restoredGhost = loadLegends({ getItem: () => JSON.stringify(firstGhost) }, 'legends');
const winAgain = recordClear(restoredGhost, GHOST_SCENARIO, ghostResult, state.lineup);
assert.deepEqual(winAgain.ghostBest, firstGhost.ghostBest);
assert.equal(ghostTraitWins(winAgain, receiver), 2);
assert.equal(gameSquad(winAgain).lineup[7].attributes.receiving, Math.min(97, starterSquad.lineup[7].attributes.receiving + 3));
assert.deepEqual([winAgain.coins, winAgain.training, winAgain.complete], [0, 0, 0]);
assert.equal(recordClear(winAgain, GHOST_SCENARIO, ghostResult, state.lineup), winAgain);
const faster = { ...ghostResult, ghost: {
  ...ghostResult.ghost!, drive: { elapsedMs: 4000, plays: 1, steps: [{ reason: 'TOUCHDOWN', gain: 25, elapsedMs: 4000 }] },
} };
assert.equal(recordClear(winAgain, GHOST_SCENARIO, faster, state.lineup).ghostBest?.elapsedMs, 4000);
assert.equal(isLegendsResult({ ...faster, ghost: { ...faster.ghost, drive: { ...faster.ghost.drive, elapsedMs: 3900 } } }), false);
const sessionGhost = fullSession('five-minute', true);
setLegendsStart(sessionGhost, GHOST_SCENARIO);
finishLegendsGhost(sessionGhost, { score: 23, clock: 49.706 });
assert.equal(sessionGhost.result?.won, true);
assert.equal(sessionGhost.conversion, null);
assert.equal(sessionGhost.kickoff, null);

assert.equal(CAMPAIGN.length, 80);
const openingChallenges = CHAPTERS.map((_, index) => CAMPAIGN[index * 10]);
assert.deepEqual(openingChallenges.map(scenario => scenario.difficulty),
  ['rookie', 'rookie', 'pro', 'pro', 'pro', 'all-pro', 'all-pro', 'all-pro']);
const roadToTitle = openingChallenges.slice(-3);
assert.deepEqual(roadToTitle.map(scenario => scenario.awayScore - scenario.score), [7, 10, 13]);
assert.ok(roadToTitle[0].clock > roadToTitle[1].clock && roadToTitle[1].clock > roadToTitle[2].clock);
assert.equal(openingChallenges[3].goal, 'shutout');
assert.equal(CAMPAIGN[41].timeouts, 0);
assert.equal(CAMPAIGN[79].awayScore - CAMPAIGN[79].score, 14);

assert.equal(new Set(CAMPAIGN.map(scenario => scenario.title)).size, 80);
const passing = { homeScore: 30, awayScore: 21, passYards: 70, rushYards: 70, plays: 6 };
assert.equal(isLegendsResult(passing), true);
assert.equal(isLegendsResult({ ...passing, passYards: '70' }), false);
assert.equal(isLegendsResult({ ...passing, plays: -1 }), false);
assert.equal(recordClear(state, CAMPAIGN[1], passing, state.lineup), state);
assert.equal(recordClear(state, CAMPAIGN[0], { ...passing, homeScore: 17 }, state.lineup), state);
assert.equal(cleared(CAMPAIGN[30], { ...passing, awayScore: 22 }), false);
assert.equal(cleared(CAMPAIGN[1], { ...passing, passYards: 0 }), false);
assert.equal(cleared(CAMPAIGN[0], { ...passing, plays: 0 }), false);

// Workhorse tracks one team's best winning Rushing Session with this HB starting.
const hb = state.lineup[6];
const rushingSession = TRAINING[1];
const partialRun = { ...passing, rushYards: 23 };
const partial = recordClear(state, rushingSession, partialRun, state.lineup);
assert.equal(workhorseProgress(state, hb), 0);
assert.equal(workhorseProgress(partial, hb), 23);
assert.equal(workhorseProgress(recordClear(partial, rushingSession, partialRun, state.lineup), hb), 23);
assert.equal(recordClear(partial, rushingSession, { ...passing, homeScore: 17 }, state.lineup), partial);
assert.equal(workhorseProgress(recordClear(partial, TRAINING[0], passing, state.lineup), hb), 23);
const replacement = [...CARD_BY_ID.values()].find(card => card.position === 'HB' && card.id !== hb)!.id;
const changedHB = equip({ ...partial, owned: { ...partial.owned, [replacement]: { copies: 1, clears: 0, level: 0 } } }, 6, replacement);
const finished = recordClear(changedHB, rushingSession, passing, state.lineup);
assert.equal(workhorseProgress(finished, hb), 40);
assert.equal(workhorseProgress(finished, replacement), 0);
const restoredHB = equip(finished, 6, hb);
const oldHB = gameSquad(state).lineup[6];
const newHB = gameSquad(restoredHB).lineup[6];
assert.deepEqual(newHB, { ...oldHB, attributes: { ...oldHB.attributes, rushing: Math.min(97, oldHB.attributes.rushing + 2) } });
assert.equal(finished.training, partial.training + 100);
assert.equal(finished.complete, state.complete);
assert.equal(finished.coins, state.coins);
assert.equal(workhorseProgress(loadLegends({ getItem: () => JSON.stringify(finished) }, 'test'), hb), 40);

const first = recordClear(state, CAMPAIGN[0], passing, state.lineup);
assert.equal(first.coins, 1000);
assert.equal(recordClear(first, CAMPAIGN[0], passing, first.lineup), first);
assert.equal(buyPack(first, 'WR'), first);
let packBudget = openStarter(initialLegends());
for (const scenario of CAMPAIGN.slice(0, 7)) packBudget = recordClear(packBudget, scenario, passing, packBudget.lineup);
assert.equal(buyPack(packBudget, 'WR'), packBudget);
packBudget = recordClear(packBudget, CAMPAIGN[7], passing, packBudget.lineup);
const goodPack = buyPack(packBudget, 'WR');
assert.equal(goodPack.coins, 0);
const shortUpgrade = { ...goodPack, coins: 5 * FIRST_CLEAR_COINS };
assert.equal(boostPack(shortUpgrade), shortUpgrade);
const elitePack = boostPack({ ...goodPack, coins: 6 * FIRST_CLEAR_COINS });
assert.equal(elitePack.pack?.premium, true);
assert.equal(elitePack.coins, 0);
const testBudget = { ...packBudget, coins: 24_000 };
const directElite = buyPack(testBudget, 'QB', 'elite');
assert.equal(directElite.coins, 10_000);
assert.equal(packTier(directElite.pack!), 'elite');
assert.equal(packTier({ position: 'QB', premium: true }), 'elite');
assert.equal(buyPack(testBudget, 'QB', 'legendary'), testBudget);
const shortLegendary = { ...testBudget, coins: 23_999 };
assert.equal(buyPack(shortLegendary, 'WR', 'legendary'), shortLegendary);
const legendary = buyPack(testBudget, 'WR', 'legendary');
assert.equal(legendary.coins, 0);
assert.equal(packTier(legendary.pack!), 'legendary');
assert.equal(boostPack(legendary), legendary);
const revealedLegendary = revealPack(legendary, () => 0);
assert.equal(new Set(revealedLegendary.pack?.choices).size, 3);
assert.ok(revealedLegendary.pack?.choices?.every(id => CARD_BY_ID.get(id)!.overall >= 90));
assert.ok(packOptionCount('QB', 'legendary') < 3);

// A purchased reveal can outlive catalog entries. Recovery reserves surviving
// offers (even a grandfathered one), respects tier/position and never charges.
const originalChoices = revealedLegendary.pack!.choices!;
const grandfathered = [...CARD_BY_ID.values()].find(card => card.position === 'WR' && card.overall < 90)!.id;
for (const staleChoices of [
  ['retired-a', grandfathered, originalChoices[2]],
  ['retired-a', 'retired-b', 'retired-c'],
  [originalChoices[0], originalChoices[0], originalChoices[2]],
]) {
  const saved = { ...revealedLegendary, pack: { ...revealedLegendary.pack!, choices: staleChoices } };
  const recovered = restore(saved);
  const choices = recovered.pack!.choices!;
  assert.equal(new Set(choices).size, 3);
  for (const [slot, id] of choices.entries()) {
    if (staleChoices.indexOf(id) === slot && CARD_BY_ID.has(id)) continue;
    const replacement = CARD_BY_ID.get(id)!;
    assert.equal(replacement.position, 'WR');
    assert.ok(replacement.overall >= 90);
  }
  for (const [slot, id] of staleChoices.entries()) {
    if (CARD_BY_ID.has(id) && staleChoices.indexOf(id) === slot) assert.equal(choices[slot], id);
  }
  assert.deepEqual(restore(saved), recovered);
  assert.deepEqual(restore(recovered), recovered);
  assert.equal(recovered.coins, saved.coins);
  assert.deepEqual(recovered.owned, saved.owned);
  assert.equal(claimPack(recovered, 'retired-a'), recovered);
  assert.equal(swapIncompletePack(recovered, 'HB'), recovered);
  assert.equal(claimPack(recovered, choices[0]).owned[choices[0]].copies, (saved.owned[choices[0]]?.copies ?? 0) + 1);
}
assert.deepEqual(restore(revealedLegendary), revealedLegendary);
for (const tier of ['retired-tier', '__proto__', 'toString']) {
  const malformed = restore({ ...directElite, pack: { ...directElite.pack, tier, choices: 'invalid reveal' } });
  assert.equal(malformed.coins, directElite.coins);
  assert.deepEqual(malformed.lineup, directElite.lineup);
  assert.equal(packTier(malformed.pack!), 'elite');
  assert.equal(malformed.pack?.choices?.length, 3);
}
const thinPack = restore({ ...revealedLegendary, pack: {
  ...revealedLegendary.pack, position: 'QB', choices: ['retired-a', 'retired-b', 'retired-c'],
} });
assert.equal(thinPack.pack!.choices!.length, packOptionCount('QB', 'legendary'));
assert.deepEqual(restore(thinPack), thinPack);
const swapped = swapIncompletePack(thinPack, 'WR');
assert.equal(swapped.coins, thinPack.coins);
assert.equal(swapped.pack?.tier, 'legendary');
assert.equal(swapped.pack?.position, 'WR');
assert.equal(swapped.pack?.choices, undefined);
assert.equal(swapIncompletePack(swapped, 'WR'), swapped);
assert.equal(revealPack(swapped).pack?.choices?.length, 3);


assert.equal(claimChapter(first, 0, chapterChoices(0)[0]), first);
for (const scenario of CAMPAIGN) state = recordClear(state, scenario, passing, state.lineup);
assert.equal(state.complete, 80);
assert.equal(state.coins, 80_000);
for (let chapter = 0; chapter <= CHAPTERS.length; chapter++) {
  const choices = chapterChoices(chapter);
  assert.equal(new Set(choices).size, 3);
  state = claimChapter(state, chapter, choices[0]);
  assert.equal(claimChapter(state, chapter, choices[1]), state);
}
assert.equal(state.legacyClaimed, true);
for (const position of PACK_POSITIONS) {
  const premium = revealPack(boostPack(buyPack(state, position)), () => 0.25);
  assert.equal(premium.pack?.choices?.length, 3);
  assert.ok(premium.pack?.choices?.every(id => CARD_BY_ID.get(id)!.overall >= 84));
  assert.equal(revealPack(premium), premium);
  assert.equal(boostPack(premium), premium);
}
const buy = () => {
  const packed = revealPack(boostPack(buyPack(state, 'WR')), () => 0);
  const id = packed.pack!.choices![0];
  state = claimPack(packed, id);
  assert.equal(claimPack(state, id), state);
  return id;
};
const card = buy();
for (let i = 0; i < 3; i++) assert.equal(buy(), card);
const old = state.lineup[7];
assert.equal(equip(state, 5, card), state);
state = equip(state, 7, card);
assert.equal(state.lineup[7], card);
assert.ok(state.owned[old]);
assert.ok(duplicates(state) >= 3);
const target = exchangeCardId('K')!;
const donor = state.lineup[0];
const split = { ...state, owned: { ...state.owned, [donor]: { ...state.owned[donor], copies: 3 } } };
const preview = exchangeCost(split);
assert.deepEqual(preview, [{ id: donor, copies: 2 }, { id: card, copies: 1 }]);
assert.equal(exchangeCard(state, 'K', preview), state);
const trade = exchangeCard(split, 'K', preview);
assert.equal(trade.owned[donor].copies, 1);
assert.equal(trade.owned[card].copies, split.owned[card].copies - 1);
assert.equal(trade.owned[target].copies, 1);
assert.equal(exchangeCard(trade, 'K', preview), trade);
state = exchangeCard(state, 'K');
assert.ok(state.owned[target]);
assert.equal(state.lineup[7], card);

for (let i = 0; i < 8; i++) state = recordClear(state, TRAINING[0], passing, state.lineup);
assert.equal(state.training, 800);
const initial = playerOverall(state, card);
const offer = trainingOffer(state, 7)!;
assert.deepEqual(offer, { id: card, slot: 7, cost: 200, overall: initial, nextOverall: Math.min(99, initial + 4) });
const switched = { ...state, lineup: [...state.lineup] };
[switched.lineup[7], switched.lineup[8]] = [switched.lineup[8], switched.lineup[7]];
assert.equal(trainCard(switched, card, offer), switched);
const level2 = trainCard(state, card, offer);
const eligibleNext = { ...level2, owned: { ...level2.owned, [card]: { ...level2.owned[card], clears: 3 } } };
assert.equal(trainCard(eligibleNext, card, offer), eligibleNext);
assert.equal(playerOverall(level2, card), initial + 4);
assert.equal(trainingCost(level2, card), 400);
assert.equal(trainCard(level2, card), level2);
state = level2;
for (let i = 0; i < 3; i++) state = recordClear(state, TRAINING[0], passing, state.lineup);
state = trainCard(state, card);
const squad = gameSquad(state);
assert.equal(squad.lineup[7].id, card);
assert.equal(squad.lineup[7].overall, Math.min(99, initial + 8));
assert.ok(squad.lineup[7].attributes.receiving >= CARD_BY_ID.get(card)!.attributes.receiving!);
const token = '00000000-0000-4000-8000-000000000001';
const scenario = CAMPAIGN[30];
const storage = { getItem: (key: string) => key.endsWith(token) ? JSON.stringify({ squad, scenario }) : null };
assert.equal(readLegendsField('?bkLegends=' + token, storage, false), null);
assert.equal(readLegendsField('?bkLegends=' + token, storage, true)?.squad.lineup[7].id, card);
const savedDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
try {
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, get() { throw new Error('Storage blocked'); } });
  assert.equal(readLegendsField('?bkLegends=' + token, undefined, true), null);
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: storage });
  assert.equal(readLegendsField('?bkLegends=' + token, undefined, true)?.squad.lineup[7].id, card);
} finally {
  if (savedDescriptor) Object.defineProperty(globalThis, 'sessionStorage', savedDescriptor);
  else Reflect.deleteProperty(globalThis, 'sessionStorage');
}
const session = fullSession('five-minute', true);
setLegendsStart(session, scenario);
assert.equal(session.possession, 'away');
assert.equal(session.cpu.ball, 98);
assert.equal(session.cpu.toGo, 2);
console.log('BK Legends: all 80 payouts, chapter and legacy rewards, pack upgrade guarantees, exchanges, player upgrades, and field handoff verified.');
