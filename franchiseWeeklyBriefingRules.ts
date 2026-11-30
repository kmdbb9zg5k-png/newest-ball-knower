import type { FranchiseWeeklySeason } from './FranchiseSeason';
import { buildFranchisePlayoffField, buildFranchisePlayoffPath } from './franchisePlayoffBracket';
import { franchiseContractThroughYear } from './franchiseContracts';
import { franchiseScheduleForYear } from './soloFranchiseEngine';
import { SOLO_TEAM_THEMES } from './soloUniverse';
import type { TeamTheme } from './teamTheme';
import type { Player } from './types';

const roundNames: Record<string, string> = {
  'WILD CARD': 'Wild Card',
  DIVISIONAL: 'Divisional Round',
  'CONFERENCE CHAMPIONSHIP': 'Conference Championship',
  'LEGACY BOWL': 'Legacy Bowl',
};

type BriefingContext = {
  team: TeamTheme;
  year: number;
  season: FranchiseWeeklySeason | null;
  roster: readonly Player[];
  teamOverall: (team: TeamTheme) => number;
};

export function buildFranchiseWeeklyBriefing({ team, year, season, roster, teamOverall }: BriefingContext) {
  const current = season?.year === year ? season : null;
  const weeks = current?.weeks ?? [];
  const wins = weeks.filter(game => game.won).length;
  const losses = weeks.length - wins;
  const rosterById = new Map(roster.map(player => [player.id, player]));
  const injuries = (current?.injuries ?? [])
    .filter(injury => injury && Number.isInteger(injury.weeks) && injury.weeks > 0 && rosterById.has(injury.playerId))
    .map(injury => ({ ...injury, playerName: rosterById.get(injury.playerId)!.name }))
    .sort((a, b) => b.weeks - a.weeks || a.playerName.localeCompare(b.playerName));
  const contracts = roster.flatMap(player => {
    const throughYear = franchiseContractThroughYear(player);
    return throughYear !== undefined && throughYear <= year ? [{ player, throughYear }] : [];
  }).sort((a, b) => a.throughYear - b.throughYear || b.player.ovr - a.player.ovr || a.player.name.localeCompare(b.player.name));

  let period: string;
  let matchup: { title: string; detail: string; action: string };
  if (current?.stage === 'finished' || current?.stage === 'draft') {
    const lastRound = current.playoffs.at(-1);
    period = current.stage === 'draft' ? 'Rookie draft' : 'Offseason';
    matchup = {
      title: current.stage === 'draft' ? 'Rookie draft underway' : 'Season complete',
      detail: lastRound?.round === 'LEGACY BOWL' && lastRound.won ? 'Legacy Bowl champions.'
        : lastRound && !lastRound.won ? `Eliminated in the ${roundNames[lastRound.round] ?? 'playoffs'}.`
        : weeks.length === 17 && !lastRound && !current.playoffField.some(seed => seed.abbr === team.abbr)
          ? 'Your team missed the playoffs.' : 'The next game is in the new season.',
      action: current.stage === 'draft' ? 'Continue draft' : 'Review season result',
    };
  } else if (current?.stage === 'playoffs') {
    const game = buildFranchisePlayoffPath(current.playoffField, team.abbr)[current.playoffs.length];
    const opponent = game && SOLO_TEAM_THEMES.find(item => item.abbr === game.opponentAbbr);
    period = 'Playoffs';
    matchup = game && opponent ? {
      title: `${roundNames[game.round]} vs. ${opponent.name}`,
      detail: game.round === 'LEGACY BOWL'
        ? 'Win the title or finish as runner-up.'
        : 'Win to advance. A loss ends your playoff run.',
      action: 'Review playoff matchup',
    } : {
      title: 'Playoff bracket needs review',
      detail: 'Rebuild the bracket in Season to see the next matchup.',
      action: 'Open playoff bracket',
    };
  } else if (weeks.length === 17) {
    period = 'Selection Sunday';
    matchup = {
      title: 'Playoff selection is ready',
      detail: `Your regular season ended ${wins}–${losses}. Reveal the playoff field to see your result.`,
      action: 'Open Selection Sunday',
    };
  } else {
    const week = weeks.length + 1;
    const opponent = franchiseScheduleForYear(team.abbr, year)[week - 1];
    period = `Week ${week}`;
    let detail = `A win moves you to ${wins + 1}–${losses}. A loss puts you at ${wins}–${losses + 1}. Both outcomes leave a path to the playoffs.`;
    const qualifies = (seasonWins: number, differential: number) =>
      buildFranchisePlayoffField(team, seasonWins, differential, teamOverall, year).some(seed => seed.abbr === team.abbr);
    const bestDifferential = Number.MAX_SAFE_INTEGER;
    const worstDifferential = Number.MIN_SAFE_INTEGER;
    const maxWins = wins + 18 - week;
    if (week === 17) {
      const currentDifferential = weeks.reduce((sum, item) => sum + (
        item.game.homeMemberId === 'franchise-user'
          ? item.game.homeScore - item.game.awayScore
          : item.game.awayScore - item.game.homeScore
      ), 0);
      const stakes = (seasonWins: number, worst: number, best: number) => {
        if (qualifies(seasonWins, worst)) return 'clinches a playoff spot';
        return qualifies(seasonWins, best) ? 'leaves qualification to point differential' : 'leaves you out of the playoffs';
      };
      detail = `A win ${stakes(wins + 1, currentDifferential + 1, bestDifferential)}. A loss ${stakes(wins, worstDifferential, currentDifferential - 1)}.`;
    } else if (!qualifies(maxWins, bestDifferential)) {
      detail = 'Eliminated from playoff contention in the current projection.';
    } else if (qualifies(wins, worstDifferential)) {
      detail = 'A playoff spot is secure in the current projection. This game still affects seeding.';
    } else if (!qualifies(maxWins - 1, bestDifferential)) {
      detail = 'Win to stay in playoff contention. A loss eliminates your team in the current projection.';
    } else if (qualifies(wins + 1, worstDifferential)) {
      detail = 'A win secures a playoff spot in the current projection.';
    }
    matchup = { title: `Week ${week} vs. ${opponent.name}`, detail, action: 'Review matchup' };
  }

  return { period, injuries, contracts, matchup };
}
