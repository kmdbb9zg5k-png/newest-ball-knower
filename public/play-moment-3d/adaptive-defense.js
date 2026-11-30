/** CPU scouting observes only already-snapped offensive plays, never the current selection. */
const recentLimit = 8;
const firstHalfLimit = 16;
const halftimeClock = 150;
const adjustmentSnaps = 3;

export function calledRunSide(play, flip) {
  const width = play?.path?.[2]?.[0] ?? 0;
  const finish = play?.path?.at(-1)?.[0] ?? 0;
  // Counter paths begin with a false step. Scout only runs that keep the same edge.
  if (play?.option || play?.fake || Math.abs(width) < 4 || Math.sign(width) !== Math.sign(finish)) return 0;
  return Math.sign(width * flip);
}

export function rememberOffense(history, mode, playId, side = 0) {
  if (mode !== 'run' && mode !== 'pass') return history;
  const eligibleSide = mode === 'run' && (side === -1 || side === 1);
  const knownPlay = typeof playId === 'string' && playId.length <= 64;
  const entry = eligibleSide ? {mode, playId:knownPlay ? playId : undefined, side} : knownPlay ? {mode, playId} : mode;
  return [...history, entry].slice(-recentLimit);
}

const conceptCounters = {
  zone:[3,1], 'gun-read':[3,0], 'gun-draw':[0,3], 'pistol-read':[3,0], 'single-zone':[3,1], 'i-dive':[3,1], 'wild-dive':[3,1],
  stretch:[4,0], toss:[4,0], 'single-stretch':[4,0], 'i-toss':[4,0], 'wild-sweep':[4,0],
  counter:[0,2], 'pistol-power':[3,0], 'i-power':[3,0], 'i-counter':[0,2], 'wild-power':[3,0], 'wild-counter':[0,2],
  mesh:[0,3], 'gun-slants':[3,0], 'gun-curls':[5,0], 'gun-stick':[3,0], 'single-curls':[5,0],
  verts:[2,0], dagger:[2,0], 'i-cross':[2,0], 'gun-levels':[2,0], 'single-levels':[2,0],
  flood:[0,2], 'pistol-flood':[0,2], 'pistol-smash':[2,0], 'i-out':[0,2],
};

function repeatedRunSide(known, minimum) {
  const left = known.filter(entry => entry.side === -1).length;
  const right = known.filter(entry => entry.side === 1).length;
  if (Math.max(left, right) < minimum || Math.max(left, right) < (left + right) * .8) return 0;
  return left > right ? -1 : 1;
}

function tendency(history, level) {
  if (level !== 'pro' && level !== 'all-pro') return null;
  const known = history.map(entry => typeof entry === 'string' ? {mode:entry} : entry)
    .filter(entry => entry?.mode === 'run' || entry?.mode === 'pass');
  const minimum = level === 'all-pro' ? 4 : 6;
  if (known.length < minimum) return null;
  const counts = new Map();
  for (const entry of known) {
    if (typeof entry.playId !== 'string') continue;
    const key = entry.mode + ':' + entry.playId;
    const prior = counts.get(key);
    counts.set(key, {...entry, count:(prior?.count ?? 0) + 1});
  }
  const repeated = [...counts.values()].sort((a,b) => b.count - a.count || a.playId.localeCompare(b.playId))[0];
  const conceptMinimum = level === 'all-pro' ? 3 : 4;
  if (repeated && repeated.count >= conceptMinimum && repeated.count / known.length >= .5 && Object.hasOwn(conceptCounters,repeated.playId)) {
    return {mode:repeated.mode, playId:repeated.playId, pool:conceptCounters[repeated.playId], side:repeated.mode === 'run' ? repeatedRunSide(known, conceptMinimum) : 0};
  }
  const runs = known.filter(entry => entry.mode === 'run').length;
  const threshold = level === 'all-pro' ? .75 : .8;
  if (runs / known.length >= threshold) return {mode:'run', pool:[1, 3, 0], side:repeatedRunSide(known, conceptMinimum)};
  if ((known.length - runs) / known.length >= threshold) return {mode:'pass', pool:[2, 0, 5]};
  return null;
}

function counterCall(report, drive) {
  // Down, distance, goal line and late-clock strategy take precedence over scouting.
  if (!report || drive.ball >= 80 || drive.clock <= 35 || (drive.down >= 3 && (drive.toGo <= 3 || drive.toGo >= 7))) return null;
  // Keep the ordinary call every third snap and rotate the remaining counters.
  const snap = Math.max(0, Math.trunc(drive.plays) || 0);
  if (snap % 3 === 2) return null;
  const round = Math.floor(snap / 3);
  const offset = report.playId ? round + snap % 3 : round * 2 + snap % 3;
  return report.pool[offset % report.pool.length];
}

export function adaptiveDefenseIndex(history, drive, level, fallback) {
  return counterCall(tendency(history.slice(-recentLimit), level), drive) ?? fallback;
}

/** Gather first-half footage separately from the rolling view. Boundary plans last three snaps at most. */
export function createDefenseScout(level) {
  let recent = [], firstHalf = [];
  let snaps = 0, possession = null, halftime = null;
  return {
    recordSnap(mode, playId, clock, side) {
      const updated = rememberOffense(recent, mode, playId, side);
      if (updated === recent) return;
      recent = updated;
      snaps++;
      if (!halftime && clock > halftimeClock) firstHalf = [...firstHalf, recent.at(-1)].slice(-firstHalfLimit);
    },
    beginPossession() {
      possession = {start:snaps, report:tendency(recent, level)};
    },
    chooseCall(drive, fallback, {openHuddle, overtime}) {
      if (!halftime && openHuddle && !overtime && drive.clock <= halftimeClock) {
        halftime = {start:snaps, report:tendency(firstHalf, level)};
        firstHalf = [];
      }
      const halfPlan = halftime?.report && snaps - halftime.start < adjustmentSnaps && !overtime;
      const drivePlan = possession?.report && snaps - possession.start < adjustmentSnaps;
      const report = halfPlan ? halftime.report : drivePlan ? possession.report : tendency(recent, level);
      const source = halfPlan ? 'halftime' : drivePlan ? 'possession' : 'recent';
      const counter = counterCall(report, drive);
      return {
        index:counter ?? fallback,
        frontShift:counter === null ? 0 : (report.side ?? 0) * .85,
        // Explain what the CPU has learned even when down and distance favor a situational call.
        report:report ? {mode:report.mode, playId:report.playId, source, ...(report.side && {side:report.side})} : null,
      };
    },
  };
}

export function scoutingFeedback(report, playName) {
  if (!report) return '';
  const label = report.source === 'halftime' ? 'Halftime scouting' : report.source === 'possession' ? 'New drive scouting' : 'CPU scouting';
  if (report.side) return label + ' · Defense noticed repeated outside runs in the same direction. Flip the play or try inside.';
  if (playName) return label + ' · Defense noticed repeated ' + playName + '. Switch concepts.';
  return report.mode === 'run'
    ? label + ' · Defense noticed frequent runs. Mix in a pass.'
    : label + ' · Defense noticed frequent passes. Mix in a run.';
}
