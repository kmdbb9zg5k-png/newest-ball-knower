import { MINI_TEAMS } from './public/play-moment-3d/mini-teams-data.js';

export const FIRST_CLEAR_COINS = 1000;
const STARTER_MAX_OVERALL = 80;
export const PACK_PRICE = 8 * FIRST_CLEAR_COINS;
export const PREMIUM_PRICE = 6 * FIRST_CLEAR_COINS;
export const PACK_TIERS = {
  good: { label: 'Good', floor: 78, coins: PACK_PRICE, usdCents: 399 },
  elite: { label: 'Elite', floor: 84, coins: PACK_PRICE + PREMIUM_PRICE, usdCents: 799 },
  legendary: { label: 'Legendary', floor: 90, coins: 24 * FIRST_CLEAR_COINS, usdCents: 1199 },
} as const;
export type PackTier = keyof typeof PACK_TIERS;
export const PACK_TIER_IDS = ['good', 'elite', 'legendary'] as const;
export const CHAPTERS = ['Training Camp', 'Move the Chains', 'Red Zone', 'Lockdown', 'Against the Clock', 'Underdogs', 'The Playoff Run', 'Legacy Game'];
export const POSITIONS = ['LT','LG','C','RG','RT','QB','HB','WR','WR','WR','TE','EDGE','DT','DT','EDGE','LB','LB','LB','CB','S','CB','S','FB','K','P'] as const;
export type Position = typeof POSITIONS[number];
export const PACK_POSITIONS: Position[] = ['QB', 'HB', 'WR', 'TE', 'LT', 'EDGE', 'LB', 'CB', 'S', 'K'];
const starterTeam = MINI_TEAMS.find(team => team.abbr === 'JCY')!;
const teamPlayers = (team: typeof starterTeam) => [...team.lineup, team.fullback, team.kicker, team.punter];
const cards = MINI_TEAMS.flatMap(team => teamPlayers(team).map((player, index) => ({ ...player, team: team.name, position: POSITIONS[index] })));
export const CARD_BY_ID = new Map(cards.map(card => [card.id, card]));
const cardOrder = (a: typeof cards[number], b: typeof cards[number]) => b.overall - a.overall || a.id.localeCompare(b.id);
const starterIds = teamPlayers(starterTeam).map(player => player.id);
type Goal = 'win' | 'pass' | 'rush' | 'shutout';
export type Scenario = {
  id: number; title: string; opponent: string; difficulty: string; goal: Goal; target: number;
  ball: number; clock: number; score: number; awayScore: number; defending: boolean; timeouts: number;
};
const chapterTitles = [
  ['First Snap', 'Find Your Receiver', 'Set the Edge', 'Camp Scrimmage', 'Hit the Hole', 'Quick Reads', 'Keep It Clean', 'Air It Out', 'Stay on Schedule', 'Final Cut'],
  ['First and Ten', 'Through the Gap', 'Move the Sticks', 'The Long Drive', 'Two-Minute Tempo', 'Play Action', 'Keep the Drive Alive', 'Control the Clock', 'Find a Seam', 'Drive of the Day'],
  ['Inside the Twenty', 'Tight Windows', 'Punch It In', 'From the Five', 'Corner Route', 'Heavy Set', 'Short Field', 'No Room to Miss', 'Four Downs', 'Red Zone Final'],
  ['The Goal Line Stand', 'Protect the Lead', 'Close the Door', 'No Easy Yards', 'Defend the House', 'Backs to the Wall', 'Last Line', 'Hold the Edge', 'One More Stop', 'Lockdown Final'],
  ['Clock Starts Now', 'No Timeouts', 'Hurry Up', 'Sideline Drive', 'Forty-Five Seconds', 'Need Six', 'One Timeout', 'Beat the Clock', 'Last Possession', 'Final Seconds'],
  ['Road Underdogs', 'Unfriendly Turf', 'Against the Favorite', 'Keep Believing', 'An Early Hole', 'One Possession', 'Win the Trenches', 'Big Road Test', 'Take the Lead', 'The Upset'],
  ['Wild Card', 'Win or Go Home', 'Road to the Divisional', 'Divisional Round', 'Survive and Advance', 'Road Comeback', 'Conference Semifinal', 'One More Game', 'Conference Final', 'Punch Your Ticket'],
  ['The Final Stretch', 'Title Defense', 'Legends at Home', 'The Last Drive', 'Fourth Quarter', 'The Heavyweights', 'The Big Stage', 'Leave Your Mark', 'Championship Eve', 'The Legacy Game'],
];
// Chapter order sets the CPU tier and how much room the player has to recover.
const chapterDifficulty = [
  { difficulty: 'rookie', deficit: 0, timeouts: 3 },
  { difficulty: 'rookie', deficit: 3, timeouts: 3 },
  { difficulty: 'pro', deficit: 4, timeouts: 2 },
  { difficulty: 'pro', deficit: 0, timeouts: 2 },
  { difficulty: 'pro', deficit: 6, timeouts: 1 },
  { difficulty: 'all-pro', deficit: 7, timeouts: 2 },
  { difficulty: 'all-pro', deficit: 10, timeouts: 1 },
  { difficulty: 'all-pro', deficit: 13, timeouts: 1 },
] as const;

export const CAMPAIGN: Scenario[] = chapterTitles.flatMap((titles, chapter) => titles.map((title, index): Scenario => {
  const final = index === 9;
  const rules = chapterDifficulty[chapter];
  const deficit = rules.deficit + (chapter >= 5 && final ? 1 : 0);
  const defending = chapter === 3 || (chapter === 7 && index === 1);
  const goal = defending ? 'shutout' : final || chapter > 2 ? 'win' : (['win', 'pass', 'rush'] as const)[index % 3];
  const opponent = MINI_TEAMS.filter(team => team.abbr !== 'JCY')[(chapter * 11 + index * 3) % (MINI_TEAMS.length - 1)];
  const ball = chapter === 0 && index === 0 ? 90 : defending ? (index === 0 ? 98 : 62 + index * 3) : chapter === 2 ? (final ? 85 : 81 + index) : chapter === 4 && index === 4 ? 25 : 20 + (index % 5) * 5;
  const clock = chapter === 0 && index === 0 ? 45 : final ? (chapter === 7 ? 300 : 150 + chapter * 12) : defending ? 18 + index * 3 : chapter === 4 ? (index === 4 ? 45 : 42 + index * 4) : chapter >= 5 ? 100 - (chapter - 5) * 10 + index * 3 : 72 + index * 5 + chapter * 3;
  return { id: chapter * 10 + index, title, opponent: opponent.abbr, ball, clock, goal,
    target: goal === 'pass' || goal === 'rush' ? (chapter === 2 ? Math.min(7 + index, 100 - ball) : 12 + chapter * 8 + index * 2) : 0,
    difficulty: rules.difficulty,
    score: defending ? 24 : 21 - deficit,
    awayScore: 21,
    defending, timeouts: chapter === 4 && index === 1 ? 0 : rules.timeouts };
}));

export const RUSH_SESSION_ID = -2;
export const WORKHORSE_YARDS = 40;
export const WORKHORSE_BONUS = 2;
export const TRAINING: Scenario[] = [
  { ...CAMPAIGN[1], id: -1, title: 'Passing Session', target: 20 },
  { ...CAMPAIGN[2], id: RUSH_SESSION_ID, title: 'Rushing Session', target: 20 },
  { ...CAMPAIGN[30], id: -3, title: 'Goal Line Practice' },
];
export const GHOST_SCENARIO: Scenario = {
  ...CAMPAIGN[10], id: -4, title: 'The Winning Drive', score: 17, ball: 75, clock: 55, timeouts: 1,
};
export const GHOST_TRAIT_WINS = 2;
export const GHOST_TRAIT_YARDS = 10;
export const GHOST_TRAIT_BONUS = 3;
export const CAMP_BOSS: Scenario = {
  ...GHOST_SCENARIO, id: -5, title: 'Summit Blitz', opponent: 'SLC', ball: 70, clock: 70,
};
export const CAMP_BOSS_UNLOCK = 10;
export const BOSS_REWARD_BONUS = 4;
export const CAMP_BOSS_REWARDS = [
  { id: 'solo-chs-09', skill: 'receiving', label: 'Quick-game receiver', stat: 'Catching' },
  { id: 'solo-clb-17', skill: 'passBlocking', label: 'Pocket protector', stat: 'Pass protection' },
  { id: 'solo-dsm-04', skill: 'receiving', label: 'Receiving back', stat: 'Catching' },
] as const;

export function goalText(scenario: Scenario) {
  if (scenario.id === GHOST_SCENARIO.id || scenario.id === CAMP_BOSS.id) return 'Score the winning touchdown on this drive.';
  if (scenario.goal === 'shutout') return 'Protect your lead without giving up any points.';
  if (scenario.goal === 'pass' || scenario.goal === 'rush') return `Win with at least ${scenario.target} ${scenario.goal === 'pass' ? 'passing' : 'rushing'} yards.`;
  return 'Finish ahead when the clock runs out.';
}
export function opponentName(scenario: Scenario) {
  return MINI_TEAMS.find(team => team.abbr === scenario.opponent)?.name ?? 'BK Rivals';
}

type OwnedCard = { copies: number; level: number; clears: number; starter?: boolean; ghostWins?: number; rushDrillBest?: number };
type Pack = { position: Position; premium: boolean; tier?: PackTier; choices?: string[]; restored?: boolean };
export type LegendsState = {
  version: 1; coins: number; training: number; complete: number;
  owned: Record<string, OwnedCard>; lineup: string[]; chapterClaims: number[];
  starterOpened: boolean; legacyClaimed: boolean; pack?: Pack; ghostBest?: GhostDrive;
  bossCleared?: boolean; bossReward?: string; lastPlayedAt?: number;
};
type GhostDrive = { elapsedMs: number; plays: number; steps: { reason: string; gain: number | null; elapsedMs: number }[] };
type GhostResult = { drive: GhostDrive; receivers: { id: string; yards: number }[] };
export type LegendsResult = { homeScore: number; awayScore: number; passYards: number; rushYards: number; plays: number; ghost?: GhostResult };

function validGhostDrive(drive: GhostDrive | undefined): drive is GhostDrive {
  const validTime = (ms: number) => Number.isSafeInteger(ms) && ms >= 0 && ms <= GHOST_SCENARIO.clock * 1000;
  return Boolean(drive && validTime(drive.elapsedMs) && Number.isSafeInteger(drive.plays) && drive.plays > 0 &&
    Array.isArray(drive.steps) && drive.steps.length > 0 && drive.steps.length <= 24 &&
    drive.steps.every(step => step && typeof step.reason === 'string' && step.reason.length <= 140 &&
      (step.gain === null || Number.isSafeInteger(step.gain)) && validTime(step.elapsedMs) && step.elapsedMs <= drive.elapsedMs));
}

export function isLegendsResult(value: unknown): value is LegendsResult {
  if (!value || typeof value !== 'object') return false;
  const result = value as Partial<LegendsResult>;
  return [result.homeScore, result.awayScore, result.passYards, result.rushYards, result.plays].every(Number.isSafeInteger)
    && result.homeScore! >= 0 && result.awayScore! >= 0 && result.plays! >= 0 &&
    (result.ghost === undefined || Boolean(result.ghost && validGhostDrive(result.ghost.drive) &&
      result.ghost.drive.plays === result.plays && Array.isArray(result.ghost.receivers) && result.ghost.receivers.length <= 3 &&
      result.ghost.receivers.every(receiver => receiver && typeof receiver.id === 'string' && Number.isSafeInteger(receiver.yards))));
}
export const initialLegends = (): LegendsState => ({
  version: 1, coins: 0, training: 0, complete: 0, owned: {}, lineup: [], chapterClaims: [], starterOpened: false, legacyClaimed: false,
});
export function getLegendsCheckpoint(storage: Pick<Storage, 'getItem'>, key: string) {
  try {
    const save = loadLegends(storage, key);
    const validCard = (card: OwnedCard) => card && Number.isSafeInteger(card.copies) && card.copies > 0 &&
      Number.isSafeInteger(card.level) && card.level >= 0 && Number.isSafeInteger(card.clears) && card.clears >= 0;
    if (save.starterOpened !== true || !Object.values(save.owned).every(validCard)) return null;
    if (save.pack && !PACK_POSITIONS.includes(save.pack.position)) return null;
    return save;
  } catch { return null; }
}

export function loadLegends(storage: Pick<Storage, 'getItem'>, key: string): LegendsState {
  const raw = storage.getItem(key);
  try {
    const state: LegendsState = JSON.parse(raw ?? 'null');
    if (state?.version === 1 && Number.isInteger(state.complete) && state.complete >= 0 && state.complete <= CAMPAIGN.length &&
      Number.isSafeInteger(state.coins) && state.coins >= 0 && Number.isSafeInteger(state.training) && state.training >= 0 &&
      state.owned && Array.isArray(state.chapterClaims) && Array.isArray(state.lineup) &&
      (state.starterOpened ? state.lineup.length === POSITIONS.length && state.lineup.every((id, index) => state.owned[id] && CARD_BY_ID.get(id)?.position === POSITIONS[index]) : state.lineup.length === 0)) {
      restoreUnplayedStarterOrigins(state);
      if (state.pack) state.pack = restorePackChoices(state.pack);
      if (state.ghostBest && !validGhostDrive(state.ghostBest)) delete state.ghostBest;
      return state;
    }
  } catch { /* A missing or unreadable save starts a new squad. */ }
  return initialLegends();
}
// Early v1 saves omitted the origin of every card. Only the untouched starter
// grant has an identifiable origin; leave saves with any evidence of play alone.
function restoreUnplayedStarterOrigins(state: LegendsState) {
  if (state.starterOpened !== true || state.legacyClaimed !== false ||
      state.complete !== 0 || state.coins !== 0 || state.training !== 0 ||
      state.chapterClaims.length || state.pack || state.ghostBest || state.bossCleared || state.bossReward ||
      Object.keys(state.owned).length !== starterIds.length) return;
  const originalGrant = starterIds.every((id, index) => {
    const card = state.owned[id];
    return state.lineup[index] === id && card?.copies === 1 &&
      card.level === 0 && card.clears === 0 && card.starter === undefined && card.ghostWins === undefined && card.rushDrillBest === undefined;
  });
  if (originalGrant) {
    for (const id of starterIds) state.owned[id].starter = true;
  }
}
function addCard(state: LegendsState, id: string, starter = false): LegendsState {
  const owned = state.owned[id] ?? { copies: 0, level: 0, clears: 0 };
  return { ...state, owned: { ...state.owned, [id]: { ...owned, copies: owned.copies + 1, starter } } };
}
export function openStarter(state: LegendsState) {
  if (state.starterOpened) return state;
  return starterIds.reduce((roster, id) => addCard(roster, id, true), { ...state, starterOpened: true, lineup: starterIds });
}
export function equip(state: LegendsState, index: number, id: string) {
  if (!state.owned[id] || !state.lineup[index] || CARD_BY_ID.get(id)?.position !== POSITIONS[index]) return state;
  const lineup = [...state.lineup];
  const currentIndex = lineup.indexOf(id);
  if (currentIndex !== -1) lineup[currentIndex] = lineup[index];
  lineup[index] = id;
  return { ...state, lineup };
}
function baseOverall(state: LegendsState, id: string) {
  const overall = CARD_BY_ID.get(id)?.overall ?? 0;
  return state.owned[id]?.starter ? Math.min(overall, STARTER_MAX_OVERALL) : overall;
}
function overallAtLevel(state: LegendsState, id: string, level: number) {
  return Math.min(99, baseOverall(state, id) + 4 * level);
}
export function playerOverall(state: LegendsState, id: string) {
  return overallAtLevel(state, id, state.owned[id]?.level ?? 0);
}
export function squadOverall(state: LegendsState) {
  return state.lineup.length ? Math.round(state.lineup.reduce((sum, id) => sum + playerOverall(state, id), 0) / state.lineup.length) : 0;
}
export const PASSING_CHEMISTRY_BONUS = 1;
export function linkedReceivers(state: LegendsState) {
  const quarterback = CARD_BY_ID.get(state.lineup[POSITIONS.indexOf('QB')]);
  if (quarterback?.position !== 'QB') return [];
  return state.lineup.filter((id, index) => {
    const receiver = CARD_BY_ID.get(id);
    return POSITIONS[index] === 'WR' && receiver?.position === 'WR' && receiver.team === quarterback.team;
  });
}
export function workhorseProgress(state: LegendsState, id: string) {
  const yards = state.owned[id]?.rushDrillBest;
  return CARD_BY_ID.get(id)?.position === 'HB' && typeof yards === 'number' && Number.isSafeInteger(yards)
    ? Math.max(0, Math.min(WORKHORSE_YARDS, yards)) : 0;
}
export function gameSquad(state: LegendsState) {
  const linked = linkedReceivers(state);
  const players = state.lineup.map(id => {
    const card = CARD_BY_ID.get(id)!;
    const boost = playerOverall(state, id) - card.overall;
    const attributes = Object.fromEntries(Object.entries(card.attributes).filter((entry): entry is [string, number] => typeof entry[1] === 'number')
      .map(([key, rating]) => [key, Math.min(97, rating + boost)]));
    if (card.position === 'HB' && workhorseProgress(state, id) === WORKHORSE_YARDS) {
      attributes.rushing = Math.min(97, attributes.rushing + WORKHORSE_BONUS);
    }
    if (linked.includes(id)) attributes.receiving = Math.min(97, attributes.receiving + PASSING_CHEMISTRY_BONUS);
    if (ghostTraitWins(state, id) === GHOST_TRAIT_WINS && typeof attributes.receiving === 'number') {
      attributes.receiving = Math.min(97, attributes.receiving + GHOST_TRAIT_BONUS);
    }
    const bossReward = state.bossReward === id && CAMP_BOSS_REWARDS.find(reward => reward.id === id);
    if (bossReward) {
      const boosted = Math.min(97, attributes[bossReward.skill] + BOSS_REWARD_BONUS);
      if (bossReward.skill === 'passBlocking') attributes.passProtection = boosted;
      else attributes.receiving = boosted;
    }
    return { id: card.id, name: card.name, lastName: card.lastName, number: card.number,
      overall: playerOverall(state, id), attributes, ...('speed' in card && typeof card.speed === 'number' ? { speed: Math.min(97, card.speed + boost) } : {}) };
  });
  const meanOverall = (unit: typeof players) => Math.round(unit.reduce((sum, player) => sum + player.overall, 0) / unit.length);
  return { ...starterTeam, name: 'BK Legends', abbr: 'BKL', primary: '#16171b', secondary: '#dfb746',
    overall: squadOverall(state), offense: meanOverall(players.slice(0, 11)), defense: meanOverall(players.slice(11, 22)),
    lineup: players.slice(0,22), fullback: players[22], kicker: players[23], punter: players[24] };
}
export function cleared(scenario: Scenario, result: LegendsResult) {
  if (!isLegendsResult(result) || result.plays < 1 || result.homeScore <= result.awayScore) return false;
  if (scenario.goal === 'pass') return result.passYards >= scenario.target;
  if (scenario.goal === 'rush') return result.rushYards >= scenario.target;
  if (scenario.goal === 'shutout') return result.awayScore === scenario.awayScore;
  return true;
}
export function recordClear(state: LegendsState, scenario: Scenario, result: LegendsResult, playedLineup: readonly string[]) {
  if (scenario.id === GHOST_SCENARIO.id) return recordGhostClear(state, result, playedLineup);
  if (scenario.id === CAMP_BOSS.id) {
    return state.starterOpened && !state.bossCleared && state.complete >= CAMP_BOSS_UNLOCK && cleared(CAMP_BOSS, result) &&
      result.homeScore === CAMP_BOSS.score + 6 && result.awayScore === CAMP_BOSS.awayScore ? { ...state, bossCleared: true } : state;
  }
  if (!state.starterOpened || !cleared(scenario, result) || (scenario.id >= 0 && scenario.id !== state.complete)) return state;
  const owned = { ...state.owned };
  for (const id of new Set(playedLineup)) {
    if (owned[id]?.level === 1) owned[id] = { ...owned[id], clears: Math.min(3, owned[id].clears + 1) };
  }
  if (scenario.id === RUSH_SESSION_ID) {
    const hb = playedLineup[POSITIONS.indexOf('HB')];
    const progress = Math.min(WORKHORSE_YARDS, result.rushYards);
    if (owned[hb] && CARD_BY_ID.get(hb)?.position === 'HB' && progress > workhorseProgress(state, hb)) {
      owned[hb] = { ...owned[hb], rushDrillBest: progress };
    }
  }
  return scenario.id >= 0
    ? { ...state, complete: state.complete + 1, coins: state.coins + FIRST_CLEAR_COINS, owned }
    : { ...state, training: state.training + 100, owned };
}
export function claimBossReward(state: LegendsState, id: string) {
  if (!state.starterOpened || state.complete < CAMP_BOSS_UNLOCK || !state.bossCleared || state.bossReward ||
      !CAMP_BOSS_REWARDS.some(reward => reward.id === id)) return state;
  const next = { ...state, bossReward: id };
  return state.owned[id] ? next : addCard(next, id);
}
export function ghostTraitWins(state: LegendsState, id: string) {
  const wins = state.owned[id]?.ghostWins;
  return CARD_BY_ID.get(id)?.position === 'WR' && Number.isSafeInteger(wins) ? Math.max(0, Math.min(GHOST_TRAIT_WINS, wins!)) : 0;
}

export function beatsGhost(drive: GhostDrive, best?: GhostDrive) {
  return !best || drive.elapsedMs < best.elapsedMs || (drive.elapsedMs === best.elapsedMs && drive.plays < best.plays);
}

function recordGhostClear(state: LegendsState, result: LegendsResult, playedLineup: readonly string[]) {
  if (!state.starterOpened || !cleared(GHOST_SCENARIO, result) || !result.ghost ||
      result.homeScore !== GHOST_SCENARIO.score + 6 || result.awayScore !== GHOST_SCENARIO.awayScore) return state;
  const { drive, receivers } = result.ghost;
  const ghostBest = beatsGhost(drive, state.ghostBest) ? drive : state.ghostBest;
  const owned = { ...state.owned };
  let hasProgress = false;
  for (const id of new Set(playedLineup.slice(7, 10))) {
    const wins = ghostTraitWins(state, id);
    if (!owned[id] || CARD_BY_ID.get(id)?.position !== 'WR' || wins >= GHOST_TRAIT_WINS ||
        !receivers.some(receiver => receiver.id === id && receiver.yards >= GHOST_TRAIT_YARDS)) continue;
    owned[id] = { ...owned[id], ghostWins: wins + 1 };
    hasProgress = true;
  }
  return hasProgress || ghostBest !== state.ghostBest ? { ...state, ghostBest, owned } : state;
}
export function trainingCost(state: LegendsState, id: string) {
  const owned = state.owned[id];
  if (!owned || playerOverall(state, id) >= 99) return null;
  const ceiling = baseOverall(state, id) >= 90 ? 3 : 2;
  return owned.level < ceiling ? 200 + owned.level * 200 : null;
}
export function trainingOffer(state: LegendsState, slot: number) {
  const id = state.lineup[slot];
  const cost = trainingCost(state, id);
  if (cost === null) return null;
  return { slot, id, cost, overall: playerOverall(state, id), nextOverall: overallAtLevel(state, id, state.owned[id].level + 1) };
}
export function trainCard(state: LegendsState, id: string, offer?: NonNullable<ReturnType<typeof trainingOffer>>) {
  const cost = trainingCost(state, id), card = state.owned[id];
  if (cost === null || state.training < cost || (card.level >= 1 && card.clears < 3)) return state;
  if (offer && (offer.id !== id || state.lineup[offer.slot] !== id || cost !== offer.cost ||
      playerOverall(state, id) !== offer.overall || overallAtLevel(state, id, card.level + 1) !== offer.nextOverall)) return state;
  return { ...state, training: state.training - cost, owned: { ...state.owned, [id]: { ...card, level: card.level + 1 } } };
}
export function packFloor(premium: boolean) { return PACK_TIERS[premium ? 'elite' : 'good'].floor; }
export function packTier(pack: Pack): PackTier {
  return pack.tier && PACK_TIER_IDS.includes(pack.tier) ? pack.tier : (pack.premium ? 'elite' : 'good');
}
function packPool(position: Position, tier: PackTier) {
  return cards.filter(card => card.position === position && card.overall >= PACK_TIERS[tier].floor).sort(cardOrder);
}
function restorePackChoices(pack: Pack): Pack {
  if (pack.choices == null) return pack;
  const offered = Array.isArray(pack.choices) ? pack.choices : [];
  const retained = new Set<string>();
  const slots = Array.from({ length: 3 }, (_, index) => {
    const id = offered[index];
    if (!CARD_BY_ID.has(id) || retained.has(id)) return undefined;
    retained.add(id);
    return id;
  });
  if (offered.length === 3 && retained.size === 3) return pack;

  // Reserve every surviving offer before replacing retired cards. The saved
  // IDs seed each replacement so reloading or retrying a claim cannot reroll it.
  const pool = packPool(pack.position, packTier(pack)).filter(card => !retained.has(card.id));
  const choices = slots.flatMap((id, index) => {
    if (id) return [id];
    if (!pool.length) return [];
    const seed = typeof offered[index] === 'string' ? offered[index] : String(index);
    let hash = index;
    for (const char of seed) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
    return [pool.splice(hash % pool.length, 1)[0].id];
  });
  return { ...pack, choices, restored: true };
}
export function swapIncompletePack(state: LegendsState, position: Position): LegendsState {
  const pack = state.pack;
  if (!pack?.restored || !pack.choices || pack.choices.length >= 3 ||
      !PACK_POSITIONS.includes(position) || position === pack.position ||
      packOptionCount(position, packTier(pack)) < 3) return state;
  return { ...state, pack: { position, premium: pack.premium, tier: packTier(pack) } };
}
export function packOptionCount(position: Position, tier: PackTier) {
  return packPool(position, tier).length;
}
export function buyPack(state: LegendsState, position: Position, tier: PackTier = 'good') {
  const offer = PACK_TIERS[tier];
  if (!offer || !state.starterOpened || state.pack || !PACK_POSITIONS.includes(position) ||
      state.coins < offer.coins || packOptionCount(position, tier) < 3) return state;
  return { ...state, coins: state.coins - offer.coins, pack: { position, premium: tier !== 'good', tier } };
}
export function boostPack(state: LegendsState): LegendsState {
  if (!state.pack || state.pack.choices || packTier(state.pack) !== 'good' || state.coins < PREMIUM_PRICE ||
      packOptionCount(state.pack.position, 'elite') < 3) return state;
  return { ...state, coins: state.coins - PREMIUM_PRICE, pack: { ...state.pack, premium: true, tier: 'elite' } };
}
export function revealPack(state: LegendsState, random = Math.random) {
  if (!state.pack || state.pack.choices) return state;
  const pool = packPool(state.pack.position, packTier(state.pack));
  if (pool.length < 3) return state;
  const choices = Array.from({ length: 3 }, () => pool.splice(Math.floor(random() * pool.length), 1)[0].id);
  return { ...state, pack: { ...state.pack, choices } };
}
export function claimPack(state: LegendsState, id: string) {
  return CARD_BY_ID.has(id) && state.pack?.choices?.includes(id) ? addCard({ ...state, pack: undefined }, id) : state;
}
export function chapterChoices(chapter: number) {
  const positions = ['QB','HB','WR','TE','EDGE','LB','CB','S','K'] as const;
  return Array.from({length: 3}, (_, i) => {
    const pool = cards.filter(card => card.position === positions[(chapter + i * 3) % positions.length] && !starterIds.includes(card.id)).sort(cardOrder);
    const ideal = chapter === CHAPTERS.length ? 92 : 79 + chapter;
    return (pool.find(card => card.overall <= ideal) ?? pool.at(-1)!).id;
  });
}
export function claimChapter(state: LegendsState, chapter: number, id: string) {
  if (chapter < 0 || chapter > CHAPTERS.length || !Number.isInteger(chapter) || !chapterChoices(chapter).includes(id)) return state;
  if (chapter === CHAPTERS.length) return state.complete === CAMPAIGN.length && !state.legacyClaimed ? addCard({ ...state, legacyClaimed: true }, id) : state;
  if (state.complete < (chapter + 1) * 10 || state.chapterClaims.includes(chapter)) return state;
  return addCard({ ...state, chapterClaims: [...state.chapterClaims, chapter] }, id);
}
export function duplicates(state: LegendsState) {
  return Object.values(state.owned).reduce((sum, card) => sum + card.copies - 1, 0);
}
export function exchangeCardId(position: Position) { return packPool(position, 'elite').at(-1)?.id; }
type ExchangeCost = { id: string; copies: number }[];
export function exchangeCost(state: LegendsState): ExchangeCost {
  const cost: ExchangeCost = [];
  let remaining = 3;
  for (const [id, card] of Object.entries(state.owned)) {
    const copies = Math.min(remaining, card.copies - 1);
    if (copies <= 0) continue;
    cost.push({ id, copies });
    remaining -= copies;
    if (remaining === 0) return cost;
  }
  return [];
}
export function exchangeCard(state: LegendsState, position: Position, expectedCost?: ExchangeCost) {
  const id = exchangeCardId(position);
  if (!id || state.owned[id]) return state;
  const cost = exchangeCost(state);
  if (!cost.length || (expectedCost && (expectedCost.length !== cost.length ||
      cost.some((item, i) => item.id !== expectedCost[i].id || item.copies !== expectedCost[i].copies)))) return state;
  const owned = { ...state.owned };
  for (const item of cost) {
    const card = owned[item.id];
    owned[item.id] = { ...card, copies: card.copies - item.copies };
  }
  return addCard({ ...state, owned }, id);
}
