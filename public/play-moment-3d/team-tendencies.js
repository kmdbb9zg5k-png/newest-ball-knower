// The five-minute roster orders the offensive line, QB, RB, receivers,
// defensive front, linebackers and secondary in the same slots as the field.
const OL = [0, 1, 2, 3, 4];
const RECEIVERS = [7, 8, 9, 10];
const WIDEOUTS = [7, 8, 9];
const CHECKDOWNS = [6, 10];
const FRONT = [11, 12, 13, 14, 15, 16, 17];
const CORNERS = [18, 20];
const SECONDARY = [18, 19, 20, 21];
const DEEP_CONCEPTS = new Set(['verts', 'dagger', 'flood', 'pistol-smash', 'pistol-flood', 'i-cross']);
const clamp = (rating, limit) => Math.max(-limit, Math.min(limit, rating));

function average(team, slots, stat) {
  const ratings = slots.map(slot => team?.lineup?.[slot]?.attributes?.[stat]).filter(Number.isFinite);
  return ratings.length ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length : null;
}

/** Build the CPU's ordinary call mix from its own starters, independently of the opponent. */
export function teamTendencies(team) {
  const passing = average(team, [5], 'passing');
  const rushing = average(team, [6], 'rushing');
  const receiving = average(team, RECEIVERS, 'receiving');
  const receiversAthleticism = average(team, WIDEOUTS, 'athleticism');
  const checkdowns = average(team, CHECKDOWNS, 'receiving');
  const rush = average(team, FRONT, 'passRush');
  const edgeRush = average(team, [11, 14, 17], 'passRush');
  const interiorRush = average(team, [12, 13, 16, 17], 'passRush');
  const strongSideRush = average(team, [15], 'passRush');
  const runDefense = average(team, FRONT, 'runDefense');
  const cornerCoverage = average(team, CORNERS, 'coverage');
  const coverage = average(team, SECONDARY, 'coverage');
  if ([passing, rushing, receiving, receiversAthleticism, checkdowns, rush, edgeRush, interiorRush,
    strongSideRush, runDefense, cornerCoverage, coverage].some(value => value === null)) {
    return null;
  }
  const strengths = [
    { id: 'over-three', strength: runDefense },
    { id: 'under-man', strength: (strongSideRush + cornerCoverage) / 2 },
    { id: 'nickel-quarters', strength: coverage },
    { id: 'double-a-robber', strength: (interiorRush + rush) / 2 },
    { id: 'edge-fire-three', strength: edgeRush },
    { id: 'press-trap', strength: cornerCoverage },
  ];
  const deepAdvantage = (passing + receiversAthleticism) / 2 - checkdowns;
  const fronts = strengths.map(({ id, strength }) => ({ id, weight: Math.max(2, strength - 70) ** 2 }));
  const frontSeed = fronts.reduce((hash, front) => Math.imul(hash ^ Math.round(front.weight * 100), 16777619), 2166136261);
  return {
    passBias: clamp((passing + (receiving - 82) * .5 - rushing) / 100, .13),
    deepPassShare: .42 + clamp(deepAdvantage / 30, .24),
    fronts,
    frontOffset: (frontSeed >>> 0) / 4294967296,
  };
}

/** Only neutral early downs use personnel. Preserve hurry-up, clock-kill and long-yardage logic. */
export function isNeutralTendencyDown({ down, toGo, clock, deficit, overtime }) {
  const normalDistance = down === 1 ? toGo <= 10 : down === 2 && toGo <= 7;
  return !overtime && normalDistance && toGo > 2 && clock > 120 && Math.abs(deficit) <= 8;
}

/** Sample a passing depth and reuse the same roll for the play inside that group. */
export function teamPassPlan(situation, tendencies, roll) {
  if (!tendencies || !isNeutralTendencyDown(situation)) return null;
  const deep = roll < tendencies.deepPassShare;
  const choice = deep ? roll / tendencies.deepPassShare : (roll - tendencies.deepPassShare) / (1 - tendencies.deepPassShare);
  return { deep, choice };
}

export function teamPassConcept(plays, plan, roll) {
  if (plan) {
    const group = plays.filter(play => DEEP_CONCEPTS.has(play.id) === plan.deep);
    if (group.length) return group[Math.floor(plan.choice * group.length)];
  }
  return plays[Math.floor(roll * plays.length)];
}

/** Favor fronts that fit the roster, with no change to game RNG or situation calls. */
export function teamDefensiveCall(calls, drive, tendencies, fallback) {
  if (!tendencies || drive.ball >= 80 || drive.clock <= 35 || drive.down >= 3 && (drive.toGo <= 3 || drive.toGo >= 7)) {
    return fallback;
  }
  const snap = Math.max(0, Math.trunc(drive.plays) || 0);
  if (snap % 4 >= 2) return fallback;
  // Each two-call block samples a different part of the distribution. Pre-snap setup
  // can repeat without changing the call or advancing the game's random generator.
  const sample = Math.floor(snap / 4) * 2 + snap % 4 + 1;
  const total = tendencies.fronts.reduce((sum, front) => sum + front.weight, 0);
  let ticket = ((tendencies.frontOffset + sample * .6180339887498949) % 1) * total;
  for (const front of tendencies.fronts) {
    ticket -= front.weight;
    if (ticket < 0) return calls.find(call => call.id === front.id) ?? fallback;
  }
  return fallback;
}

/** Compare units before kickoff. Favor the better opportunity on neutral downs. */
export function matchupPassBias(offense, defense) {
  const passBlocking = average(offense, OL, 'passBlocking');
  const runBlocking = average(offense, OL, 'runBlocking');
  const passRush = average(defense, FRONT, 'passRush');
  const runDefense = average(defense, FRONT, 'runDefense');
  const coverage = average(defense, SECONDARY, 'coverage');
  const receiving = average(offense, RECEIVERS, 'receiving');
  if ([passBlocking, runBlocking, passRush, runDefense, coverage, receiving].some(value => value === null)) return 0;
  const passingEdge = (passBlocking - passRush) * .45 + (receiving - coverage) * .55;
  return clamp((passingEdge - (runBlocking - runDefense)) / 125, .08);
}
