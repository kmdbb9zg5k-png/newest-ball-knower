/** CPU scouting observes only already-snapped offensive plays, never the current selection. */
export function rememberOffense(history, mode, playId) {
  if (mode !== 'run' && mode !== 'pass') return history;
  return [...history, typeof playId === 'string' && playId.length <= 64 ? {mode, playId} : mode].slice(-8);
}

export function adaptiveDefenseIndex(history, drive, level, fallback) {
  if (!['pro', 'all-pro'].includes(level)) return fallback;
  const recent = history.slice(-8).map(entry => typeof entry === 'string' ? {mode:entry} : entry).filter(entry => entry && ['run','pass'].includes(entry.mode));
  const minimum = level === 'all-pro' ? 4 : 6;
  if (recent.length < minimum) return fallback;
  const runShare = recent.filter(entry => entry.mode === 'run').length / recent.length;
  const threshold = level === 'all-pro' ? .75 : .8;
  // Down-and-distance and goal-line situations override tendency scouting.
  if (drive.ball >= 80 || drive.clock <= 35 || (drive.down >= 3 && (drive.toGo <= 3 || drive.toGo >= 7))) return fallback;
  // Retain the ordinary call periodically so scouting is a tendency, not certainty.
  const snap = Math.max(0, Math.trunc(drive.plays) || 0);
  if (snap % 3 === 2) return fallback;
  // Recognize the exact repeated play before falling back to broad run/pass scouting.
  // Counter calls use existing coverage/alignment and never change player ratings.
  const counts = new Map();
  for (const entry of recent) {
    if (typeof entry.playId !== 'string') continue;
    const key = entry.mode + ':' + entry.playId;
    const prior = counts.get(key);
    counts.set(key, { ...entry, count: (prior?.count ?? 0) + 1 });
  }
  const repeated = [...counts.values()].sort((a,b) => b.count - a.count || a.playId.localeCompare(b.playId))[0];
  const conceptMin = level === 'all-pro' ? 3 : 4;
  const counters = {
    zone:[3,1], 'gun-read':[3,0], 'gun-draw':[0,3], 'pistol-read':[3,0], 'single-zone':[3,1], 'i-dive':[3,1], 'wild-dive':[3,1],
    stretch:[4,0], toss:[4,0], 'single-stretch':[4,0], 'i-toss':[4,0], 'wild-sweep':[4,0],
    counter:[0,2], 'pistol-power':[3,0], 'i-power':[3,0], 'i-counter':[0,2], 'wild-power':[3,0], 'wild-counter':[0,2],
    mesh:[0,3], 'gun-slants':[3,0], 'gun-curls':[5,0], 'gun-stick':[3,0], 'single-curls':[5,0],
    verts:[2,0], dagger:[2,0], 'i-cross':[2,0], 'gun-levels':[2,0], 'single-levels':[2,0],
    flood:[0,2], 'pistol-flood':[0,2], 'pistol-smash':[2,0], 'i-out':[0,2],
  };
  const conceptPool = repeated && repeated.count >= conceptMin && repeated.count / recent.length >= .5 && Object.hasOwn(counters,repeated.playId) ? counters[repeated.playId] : null;
  if (conceptPool) return conceptPool[(Math.floor(snap / 3) + snap % 3) % conceptPool.length];
  const pool = runShare >= threshold ? [1, 3, 0] : runShare <= 1 - threshold + Number.EPSILON ? [2, 0, 5] : null;
  return pool ? pool[(Math.floor(snap / 3) * 2 + snap % 3) % pool.length] : fallback;
}
