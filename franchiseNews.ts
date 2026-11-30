import type { SoloWeek } from './soloSeasonEngine';
import type { TeamTheme } from './teamTheme';
import type { Player } from './types';

export type FranchiseNewsCategory = 'trade' | 'coaching' | 'contract' | 'injury' | 'playoffs' | 'rivalry';
export type FranchiseNewsStory = {
  id: string;
  year: number;
  week: number;
  category: FranchiseNewsCategory;
  kind: 'event' | 'season';
  teamAbbr: string;
  opponentAbbr?: string;
  title: string;
  body: string;
};

export type FranchiseNewsSnapshot = {
  year: number;
  team: TeamTheme;
  teams: readonly TeamTheme[];
  weeks: readonly SoloWeek[];
  playoffs: readonly { round: string; opponent: string; you: number; them: number; won: boolean }[];
  playoffField: readonly { abbr: string; name: string; conference: string; seed: number }[];
};

type StoryContext = { year: number; week: number; teamAbbr: string; teamName: string };
type TradedPlayer = Pick<Player, 'name' | 'ovr'>;

const categories: readonly FranchiseNewsCategory[] = ['trade', 'coaching', 'contract', 'injury', 'playoffs', 'rivalry'];
const latestFirst = (a: FranchiseNewsStory, b: FranchiseNewsStory) =>
  b.year - a.year || b.week - a.week || a.id.localeCompare(b.id);

function normalizeFeed(stories: FranchiseNewsStory[]) {
  return [...new Map(stories.map(story => [story.id, story])).values()].sort(latestFirst).slice(0, 200);
}

export function restoreFranchiseNews(value: unknown): FranchiseNewsStory[] {
  if (!Array.isArray(value)) return [];
  return normalizeFeed(value.filter((story): story is FranchiseNewsStory =>
    Boolean(story) && typeof story.id === 'string' && story.id.length > 0
    && Number.isInteger(story.year) && story.year >= 2026
    && Number.isInteger(story.week) && story.week > 0 && story.week <= 22
    && categories.includes(story.category) && ['event', 'season'].includes(story.kind)
    && typeof story.teamAbbr === 'string' && typeof story.title === 'string' && typeof story.body === 'string'
    && (story.opponentAbbr === undefined || typeof story.opponentAbbr === 'string'),
  ));
}

export function addFranchiseNewsStory(feed: FranchiseNewsStory[], story: FranchiseNewsStory) {
  if (feed.some(item => item.id === story.id)) return feed;
  return normalizeFeed([...feed, story]);
}

export function franchiseTradeStory(context: StoryContext & {
  id: string;
  partner: TeamTheme;
  incoming: TradedPlayer;
  outgoing: readonly TradedPlayer[];
  picks?: readonly string[];
}): FranchiseNewsStory {
  const blockbuster = [context.incoming, ...context.outgoing].some(player => player.ovr >= 90);
  const packageNames = [...context.outgoing.map(player => player.name), ...context.picks ?? []];
  return {
    id: `trade:${context.year}:${context.id}`,
    kind: 'event', category: 'trade', year: context.year, week: context.week,
    teamAbbr: context.teamAbbr, opponentAbbr: context.partner.abbr,
    title: `${blockbuster ? 'Blockbuster trade · ' : ''}${context.teamName} acquire ${context.incoming.name}`,
    body: `${context.partner.name} receive ${packageNames.join(', ')}. The trade is official.`,
  };
}

export function franchiseContractStory(context: StoryContext & {
  id: string;
  playerName: string;
  status: 'disputed' | 'agreed' | 'withdrawn';
  detail?: string;
}): FranchiseNewsStory {
  const headlines = {
    disputed: `${context.playerName} and the ${context.teamName} are at odds over a contract`,
    agreed: `${context.playerName} reaches a deal with the ${context.teamName}`,
    withdrawn: `Contract dispute ends for ${context.playerName}`,
  };
  const details = {
    disputed: 'The parties have yet to agree on a new deal.',
    agreed: 'The club and player have agreed to a new contract.',
    withdrawn: 'The dispute has been withdrawn.',
  };
  return {
    id: `contract:${context.year}:${context.id}:${context.status}`,
    kind: 'event', category: 'contract', year: context.year, week: context.week,
    teamAbbr: context.teamAbbr, title: headlines[context.status], body: context.detail || details[context.status],
  };
}

export function franchiseCoachFiringStory(context: StoryContext & {
  coachId: string;
  coachName: string;
  incomingCoachName?: string;
  reason?: string;
}): FranchiseNewsStory {
  return {
    id: `coach:${context.year}:${context.teamAbbr}:${context.coachId}`,
    kind: 'event', category: 'coaching', year: context.year, week: context.week,
    teamAbbr: context.teamAbbr,
    title: context.incomingCoachName
      ? `${context.teamName} replace ${context.coachName} with ${context.incomingCoachName}`
      : `${context.teamName} dismiss head coach ${context.coachName}`,
    body: context.reason || 'The club has ended the coach’s tenure.',
  };
}

export function reconcileFranchiseSeasonNews(feed: FranchiseNewsStory[], snapshot: FranchiseNewsSnapshot) {
  const { year, team, teams, weeks, playoffs, playoffField } = snapshot;
  const retained = feed.filter(story => story.kind !== 'season' || story.year !== year);
  const stories: FranchiseNewsStory[] = [];
  const closeGames = new Map<string, number>();
  for (const story of retained) {
    if (story.category === 'rivalry' && story.teamAbbr === team.abbr && story.opponentAbbr && story.year < year) {
      closeGames.set(story.opponentAbbr, (closeGames.get(story.opponentAbbr) ?? 0) + 1);
    }
  }
  const publish = (category: FranchiseNewsCategory, week: number, event: string, title: string, body: string, opponentAbbr?: string) => {
    stories.push({ id: `season:${year}:${team.abbr}:${week}:${event}`, kind: 'season', category, year,
      week, teamAbbr: team.abbr, title, body, ...(opponentAbbr ? { opponentAbbr } : {}) });
  };
  const reportCloseGame = (opponentName: string, week: number, you: number, them: number, stage: string) => {
    const opponent = teams.find(club => club.name === opponentName);
    if (!opponent || !Number.isFinite(you) || !Number.isFinite(them) || Math.abs(you - them) > 7) return;
    const previous = closeGames.get(opponent.abbr) ?? 0;
    closeGames.set(opponent.abbr, previous + 1);
    const result = you === them ? `tied ${you}–${them}` : `${you > them ? 'won' : 'lost'} ${you}–${them}`;
    publish('rivalry', week, `rivalry:${opponent.abbr}`,
      previous ? `Rivalry with the ${opponent.name} heats up` : `${team.name} and ${opponent.name} go down to the wire`,
      `The ${team.name} ${result} in the ${stage}.${previous ? ' The clubs have another one-score finish in their series.' : ''}`,
      opponent.abbr);
  };

  for (const result of weeks) {
    if (!result.game || !Number.isInteger(result.week) || result.week < 1 || result.week > 17 || typeof result.opponent !== 'string') continue;
    for (const injury of Array.isArray(result.injuries) ? result.injuries : []) {
      if (!injury?.playerId || !injury.playerName || typeof injury.position !== 'string' || typeof injury.severity !== 'string'
        || !Number.isInteger(injury.weeks) || injury.weeks < 1) continue;
      publish('injury', result.week, `injury:${injury.playerId}`,
        `${injury.playerName} expected to miss ${injury.weeks === 1 ? 'one week' : `${injury.weeks} weeks`}`,
        `The ${team.name} ${injury.position} sustained a ${injury.severity.toLowerCase()} injury against the ${result.opponent}.`);
    }
    if ([6, 10, 14, 16].includes(result.week) && Number.isFinite(result.playoffOdds) && typeof result.record === 'string') {
      const outlook = result.playoffOdds >= 70 ? 'are in a strong playoff position' : result.playoffOdds >= 40 ? 'remain in the playoff hunt' : 'face an uphill playoff race';
      publish('playoffs', result.week, 'projection', `${team.name} ${outlook}`,
        `Current form puts the club at ${result.playoffOdds}% projected playoff odds with a ${result.record} record through Week ${result.week}.`);
    }
    const home = result.game.homeMemberId === 'franchise-user';
    reportCloseGame(result.opponent, result.week, Number(home ? result.game.homeScore : result.game.awayScore),
      Number(home ? result.game.awayScore : result.game.homeScore), `Week ${result.week} matchup`);
  }

  if (playoffField.length && weeks.length === 17) {
    const seed = playoffField.find(club => club.abbr === team.abbr);
    const wins = weeks.filter(game => game.won).length;
    const record = `${wins}–${weeks.length - wins}`;
    const topSeeds = playoffField.filter(club => club.seed === 1).map(club => club.name).join(' and ');
    publish('playoffs', 17, 'field',
      seed ? `${team.name} clinch the ${seed.conference} No. ${seed.seed} seed` : `${team.name} miss the postseason`,
      `The ${team.name} finished the regular season at ${record}.${topSeeds ? ` ${topSeeds} lead their conferences into the playoffs.` : ''}`);
  }

  for (const [index, game] of playoffs.entries()) {
    if (!game || typeof game.round !== 'string' || typeof game.opponent !== 'string'
      || typeof game.won !== 'boolean' || !Number.isFinite(game.you) || !Number.isFinite(game.them)) continue;
    const week = 18 + index;
    const round = game.round === 'LEGACY BOWL' ? 'Legacy Bowl' : game.round.toLowerCase();
    const opponent = teams.find(club => club.name === game.opponent);
    const title = game.won
      ? `${team.name} ${round === 'Legacy Bowl' ? 'win the Legacy Bowl' : `advance from the ${round}`}`
      : `${game.opponent} end the ${team.name} playoff run`;
    publish('playoffs', week, 'postseason', title,
      `${team.name} ${game.won ? 'beat' : 'fell to'} ${game.opponent} ${game.you}–${game.them} in the ${round}.`,
      opponent?.abbr);
    reportCloseGame(game.opponent, week, game.you, game.them, round);
  }

  const next = normalizeFeed([...retained, ...stories]);
  return next.length === feed.length && next.every((story, index) => {
    const previous = feed[index];
    return story.id === previous.id && story.title === previous.title && story.body === previous.body;
  }) ? feed : next;
}
