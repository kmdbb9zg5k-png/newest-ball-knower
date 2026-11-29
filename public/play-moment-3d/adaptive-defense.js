/** CPU scouting observes only already-snapped offensive plays, never the current selection. */
export function rememberOffense(history, mode) {
  if (mode !== 'run' && mode !== 'pass') return history;
  return [...history, mode].slice(-8);
}

export function adaptiveDefenseIndex(history, drive, level, fallback) {
  if (!['pro', 'all-pro'].includes(level)) return fallback;
  const recent = history.slice(-8).filter(mode => mode === 'run' || mode === 'pass');
  const minimum = level === 'all-pro' ? 4 : 6;
  if (recent.length < minimum) return fallback;
  const runShare = recent.filter(mode => mode === 'run').length / recent.length;
  const threshold = level === 'all-pro' ? .75 : .8;
  // Down-and-distance and goal-line situations override tendency scouting.
  if (drive.ball >= 85 || (drive.down >= 3 && drive.toGo <= 2) || (drive.down >= 3 && drive.toGo >= 8)) return fallback;
  // Retain the ordinary call periodically so scouting is a tendency, not certainty.
  const snap = Math.max(0, Math.trunc(drive.plays) || 0);
  if (snap % 3 === 2) return fallback;
  const pool = runShare >= threshold ? [1, 3, 0] : runShare <= 1 - threshold + Number.EPSILON ? [2, 0, 5] : null;
  return pool ? pool[(Math.floor(snap / 3) * 2 + snap % 3) % pool.length] : fallback;
}
