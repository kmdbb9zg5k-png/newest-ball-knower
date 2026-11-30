const opposite = side => side === 'home' ? 'away' : 'home';
const SCORING_PLAYS = {
  touchdown: { label: 'Touchdown', weight: 60 },
  safety: { label: 'Safety', weight: 55 },
  'field-goal': { label: 'Field goal', weight: 44 },
};

export function allowFiveMinuteFilmRoom(config, challenge = false) {
  return config.mode === 'five-minute' && !config.legendsTitle && !challenge;
}

// Capture the score as the actual result settles, including scores for the side
// opposite the play-by-play entry (such as a safety or a punt return).
export function markFilmEvent(session, drive, entry, kind, side = entry.side, points = 0) {
  if (session.trackFilm) {
    entry.film = { kind, side, points, home: drive.score, away: session.awayScore };
  }
}

function scoredMoment(entry, index, winningLead) {
  const { kind, side, home, away, points } = entry.film;
  const scores = { home, away };
  const after = scores[side] - scores[opposite(side)];
  const before = after - points;
  if (index === winningLead) return { label: 'Lead that held', weight: 110, side, scores };
  if (before < 0 && after > 0) return { label: 'Lead change', weight: 92, side, scores };
  if (before < 0 && after === 0) return { label: 'Game tied', weight: 76, side, scores };
  if (before === 0 && after > 0) return { label: 'Go-ahead score', weight: 68, side, scores };
  const impact = SCORING_PLAYS[kind];
  return impact ? { ...impact, side, scores } : null;
}

function impactMoment(entry, next, index, winningLead) {
  const event = entry.film;
  if (event?.points > 0) return scoredMoment(entry, index, winningLead);
  if (event) {
    const { kind, side, home, away } = event;
    const lateAndClose = (entry.overtime || entry.clock <= 90) && Math.abs(home - away) <= 8;
    if (kind === 'interception' || kind === 'downs') {
      return {
        label: kind === 'interception' ? 'Interception' : 'Turnover on downs',
        side, scores: { home, away }, weight: (lateAndClose ? 79 : 49) + (kind === 'interception' ? 5 : 0),
      };
    }
    if (kind === 'missed-kick' && lateAndClose) {
      return { label: 'Missed field goal', side, scores: { home, away }, weight: 48 };
    }
  }
  if (!['home', 'away'].includes(entry.side) || entry.gain < 20 || !Number.isFinite(entry.gain)) return null;
  // A terminal result can follow the same snap's ordinary play-by-play row.
  if (next?.film && ['touchdown', 'downs', 'safety'].includes(next.film.kind)
    && next.side === entry.side && next.clock === entry.clock && next.overtime === entry.overtime && next.ball === entry.ball) return null;
  return { label: 'Explosive gain', side: entry.side, weight: 26 + Math.min(19, entry.gain - 20) };
}

function coachingTip(log, stats) {
  const homeEvents = log.filter(entry => entry.film?.side === 'home');
  if (homeEvents.some(entry => entry.film.kind === 'interception')) {
    return 'You threw an interception. In the rematch, look for the short outlet when coverage closes on your first read.';
  }
  if (stats.home.sacks > 0) {
    return 'You took a sack. Try a quick throw or checkdown before the rush closes.';
  }
  if (homeEvents.some(entry => entry.film.kind === 'downs')) {
    return 'You turned it over on downs. Take available yards early in the series to leave a shorter fourth down.';
  }
  if (homeEvents.some(entry => entry.film.kind === 'missed-kick')) {
    return 'You missed a field goal. Watch the power meter and finish the kick inside the highlighted window.';
  }
  const biggestAwayGain = log.reduce((largest, entry) => entry.side === 'away' && Number.isFinite(entry.gain) ? Math.max(largest, entry.gain) : largest, 0);
  if (biggestAwayGain >= 20) {
    return `You allowed a ${biggestAwayGain}-yard gain. Keep a defender between the ball carrier and the end zone before closing for the tackle.`;
  }
  if (log.some(entry => entry.film?.side === 'away' && ['interception', 'downs'].includes(entry.film.kind))) {
    return 'Your defense forced a turnover. Try defending the first-down marker on long yardage to end another drive.';
  }
  const homeTouchdown = homeEvents.find(entry => entry.film.kind === 'touchdown');
  if (homeTouchdown) {
    return /RETURN/.test(homeTouchdown.reason) || homeTouchdown.side !== 'home'
      ? 'You scored on a return. Look for the open lane before turning upfield on the next return.'
      : 'Your offense reached the end zone. Keep taking the available gain on early downs so you can use the whole playbook near the goal line.';
  }
  if (homeEvents.some(entry => entry.film.kind === 'field-goal')) {
    return 'You put points up with a field goal. Check the kick distance when a drive stalls in range.';
  }
  const scoredByAway = kind => log.some(entry => entry.film?.side === 'away' && entry.film.kind === kind);
  if (scoredByAway('touchdown')) {
    return 'The opponent reached the end zone. Keep a defender between the ball carrier and the goal line before closing for the tackle.';
  }
  if (scoredByAway('safety')) {
    return 'You gave up a safety. When backed up at your goal line, take the quick outlet or a short gain to get out of the end zone.';
  }
  if (scoredByAway('field-goal')) {
    return 'The opponent scored a field goal. When a drive approaches kicking range, protect the line to gain on third down.';
  }
  if (homeEvents.some(entry => entry.film.kind === 'safety')) {
    return 'Your defense scored a safety. When an opponent is backed up, close the escape lane without losing outside contain.';
  }
  return null;
}

export function buildFiveMinuteFilmRoom(log, stats, final) {
  const winner = final.home > final.away ? 'home' : 'away';
  const latestScore = log.findLast(entry => entry.film?.points > 0)?.film;
  const canIdentifyWinningLead = final.home !== final.away && latestScore?.home === final.home && latestScore?.away === final.away;
  const winningLead = canIdentifyWinningLead ? log.findLastIndex(entry => {
    const event = entry.film;
    if (!(event?.points > 0) || event.side !== winner) return false;
    const lead = event[winner] - event[opposite(winner)];
    return lead > 0 && lead <= event.points;
  }) : -1;
  const moments = log.flatMap((entry, index) => {
    const impact = impactMoment(entry, log[index + 1], index, winningLead);
    return impact ? [{ entry, index, ...impact }] : [];
  }).sort((first, second) => second.weight - first.weight || second.index - first.index)
    .slice(0, 3)
    .sort((first, second) => first.index - second.index);

  return { moments, tip: coachingTip(log, stats) };
}
