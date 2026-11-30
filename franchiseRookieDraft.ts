import { franchiseDraftRounds, type FranchiseDraftPick } from './franchiseDraftPicks';
import { getDraftPositionGroup } from './rosterRules';
import type { TeamTheme } from './teamTheme';
import type { Player, Position } from './types';

export type FranchiseRookieProspect = {
  id: string;
  name: string;
  position: Position;
  school: string;
  grade: number;
  confidence: 'High' | 'Medium' | 'Low';
  speed: number;
};

const FIRST_CLASS = 2027;
const CLASS_SIZE = 256;
const LEGACY_FIRST = ['Avery','Bryce','Caleb','Cameron','Damon','Elijah','Isaiah','Jabari','Jace','Jayden','Kendrick','Khalil','Landon','Marcus','Mason','Miles','Nico','Quentin','Rashad','Roman','Silas','Tariq','Tyrese','Zion'];
const LEGACY_LAST = ['Armstrong','Bennett','Booker','Calloway','Carter','Daniels','Ellis','Franklin','Gaines','Hampton','Holloway','Jefferson','Lawson','McBride','Mitchell','Owens','Prescott','Robinson','Shepherd','Simmons','Sutton','Thornton','Walker','Young'];
const FIRST_NAMES = ['Adrian', 'Alonzo', 'Amir', 'August', 'Brody', 'Cassius', 'Colby', 'Damien', 'Dante', 'Deacon', 'Desmond', 'Donovan', 'Elias', 'Enzo', 'Everett', 'Finn', 'Gideon', 'Harlan', 'Holden', 'Hugo', 'Ike', 'Ishmael', 'Jaxon', 'Jeremiah', 'Jett', 'Jonas', 'Kase', 'Keon', 'Kieran', 'Kingston', 'Kody', 'Leon', 'Lorenzo', 'Luca', 'Makai', 'Matteo', 'Maxwell', 'Milo', 'Monroe', 'Nolan', 'Omari', 'Orion', 'Peyton', 'Phoenix', 'Pierce', 'Reece', 'Remy', 'Roland', 'Sage', 'Seth', 'Shiloh', 'Sterling', 'Talon', 'Tatum', 'Tevin', 'Toby', 'Trent', 'Uriel', 'Victor', 'Wesley', 'Weston', 'Xander', 'Yusuf', 'Zaire'];
const LAST_NAMES = [...LEGACY_LAST, 'Albright', 'Allgood', 'Arden', 'Baines', 'Bramley', 'Brant', 'Browning', 'Carver', 'Clayton', 'Colton', 'Dorsey', 'Dunbar', 'Eldridge', 'Fairchild', 'Fenton', 'Garrison', 'Harwood', 'Hayward', 'Hendricks', 'Hollis', 'Irving', 'Joplin', 'Kirkland', 'Latham', 'Langley', 'Lowell', 'Macklin', 'Merrick', 'Pender', 'Redford', 'Redding', 'Renwick', 'Rivers', 'Rockwell', 'Selby', 'Shaw', 'Tennyson', 'Treadwell', 'Wilcox', 'Willoughby'];
const SCHOOLS = ['Alabama','Arizona State','Clemson','Florida State','Georgia','Iowa','LSU','Miami','Michigan','Notre Dame','Ohio State','Oklahoma','Ole Miss','Oregon','Penn State','Tennessee','Texas','Texas A&M','UCLA','USC','Utah','Virginia Tech','Washington','Wisconsin'];
const LEGACY_POSITIONS = ['QB','EDGE','WR','CB','OT','DT','RB','S','LB','TE','OG','WR'] as const;
const POSITIONS = ['QB', 'RB', 'WR', 'OT', 'EDGE', 'CB', 'DT', 'LB', 'S', 'TE', 'OG', 'WR',
  'RB', 'EDGE', 'CB', 'OT', 'C', 'LB', 'S', 'DT', 'K', 'P'] as const;
const BASE_SPEED = { QB: 74, RB: 87, WR: 89, OT: 57, EDGE: 77, CB: 89, DT: 63, LB: 78,
  S: 85, TE: 77, OG: 55, C: 56, K: 64, P: 66 };

function hash(value: string) {
  let result = 2166136261;
  for (const character of value) result = Math.imul(result ^ character.charCodeAt(0), 16777619);
  return (result ^ (result >>> 16)) >>> 0;
}

function draw(year: number, index: number, trait: string, range: number) {
  return hash(`${year}:${index}:${trait}`) % range;
}

function generationalIndex(year: number) {
  const era = Math.floor((year - FIRST_CLASS) / 11);
  const yearOfEra = FIRST_CLASS + era * 11;
  return year === yearOfEra + 2 + draw(yearOfEra, 0, 'generational-year', 7)
    ? draw(year, 0, 'generational-player', 6)
    : -1;
}

function bustIndex(year: number) {
  return 6 + draw(year, 0, 'bust-player', 9);
}

function isLateRoundSleeper(year: number, index: number) {
  return index === 176 + draw(year, 0, 'sleeper-player', 25)
    || index === 211 + draw(year, 0, 'sleeper-player', 13);
}

export function buildFranchiseRookieClass(year: number): FranchiseRookieProspect[] {
  const yearIndex = Math.max(0, year - FIRST_CLASS);
  const generational = generationalIndex(year);
  const bust = bustIndex(year);
  return Array.from({ length: CLASS_SIZE }, (_, index): FranchiseRookieProspect => {
    const legacy = index < LEGACY_POSITIONS.length;
    // Preserve IDs from saves made before the expanded draft board.
    const oldSequence = yearIndex * LEGACY_POSITIONS.length + index;
    const nameSequence = (yearIndex * (CLASS_SIZE - LEGACY_POSITIONS.length) + index - LEGACY_POSITIONS.length) * 113;
    const first = legacy ? LEGACY_FIRST[oldSequence % LEGACY_FIRST.length] : FIRST_NAMES[nameSequence % FIRST_NAMES.length];
    const last = legacy
      ? LEGACY_LAST[(oldSequence * 5 + Math.floor(oldSequence / LEGACY_FIRST.length)) % LEGACY_LAST.length]
      : LAST_NAMES[Math.floor(nameSequence / FIRST_NAMES.length) % LAST_NAMES.length];
    const position = legacy ? LEGACY_POSITIONS[index] : POSITIONS[(index * 7 + yearIndex * 3) % POSITIONS.length];
    const school = SCHOOLS[(oldSequence * 7 + year) % SCHOOLS.length];
    const uncertainty = draw(year, index, 'confidence', 10);
    const confidence = uncertainty >= 7 ? 'High' : uncertainty >= 3 ? 'Medium' : 'Low';
    const grade = index === generational
      ? 95 + draw(year, index, 'blue-chip', 5)
      : index === bust ? 95 + draw(year, index, 'bust-stock', 5)
      : Math.min(99, 96 - Math.floor(index * .13) + draw(year, index, 'stock', 7) - 3);
    const speed = Math.min(99, BASE_SPEED[position] + draw(year, index, 'combine-speed', 15) - 7 + (index === generational ? 6 : 0));
    return { id: `rookie-${year}-${index}-${first}-${last}`.toLowerCase(), name: `${first} ${last}`, position, school, grade, confidence, speed };
  }).sort((first, second) => second.grade - first.grade || first.name.localeCompare(second.name));
}

export function restoreFranchiseRookiePicks(value: unknown, rookieClass: FranchiseRookieProspect[]) {
  if (!Array.isArray(value)) return [];
  const prospectsById = new Map(rookieClass.map(prospect => [prospect.id, prospect]));
  const selected: FranchiseRookieProspect[] = [];
  const used = new Set<string>();
  for (const saved of value) {
    const id = typeof saved === 'string' ? saved : saved?.id;
    const prospect = prospectsById.get(id);
    if (!prospect || used.has(id)) return [];
    selected.push(prospect);
    used.add(id);
  }
  return selected;
}

export type FranchiseRookieDraftPick = FranchiseDraftPick & { slot: number; overall: number };

export function buildFranchiseRookieDraftOrder(
  year: number, userTeam: string, wins: number, teams: string[], assets?: FranchiseDraftPick[],
): FranchiseRookieDraftPick[] {
  const others = teams.filter(team => team !== userTeam)
    .sort((first, second) => hash(`${year}:${first}`) - hash(`${year}:${second}`) || first.localeCompare(second));
  others.splice(Math.min(others.length, Math.max(0, 3 + wins * 2)), 0, userTeam);
  const owners = new Map(assets?.filter(asset => asset.year === year).map(asset => [`${asset.round}:${asset.originalTeam}`, asset.ownerTeam]));
  return franchiseDraftRounds.flatMap(round => others.map((originalTeam, index) => ({
    year, round, originalTeam,
    ownerTeam: owners.get(`${round}:${originalTeam}`) ?? (assets?.length === 0 && originalTeam === userTeam ? 'LEGACY_TRADED' : originalTeam),
    slot: index + 1, overall: (round - 1) * others.length + index + 1,
  })));
}

export function franchiseRookieDraftBoard(
  rookieClass: FranchiseRookieProspect[], order: FranchiseRookieDraftPick[], userTeam: string, selected: FranchiseRookieProspect[],
) {
  // Reserve picks from older saves that predate the CPU board.
  const available = rookieClass.filter(prospect => !selected.some(pick => pick.id === prospect.id));
  const cpuPicks: { pick: FranchiseRookieDraftPick; prospect: FranchiseRookieProspect }[] = [];
  let selections = selected.length;
  for (const pick of order) {
    if (pick.ownerTeam === userTeam) {
      if (selections === 0) return { available, cpuPicks, currentPick: pick };
      selections -= 1;
      continue;
    }
    // Teams share public information, with different preferences among similarly graded players.
    let bestIndex = 0;
    let bestScore = -Infinity;
    for (let index = 0; index < available.length; index++) {
      const prospect = available[index];
      if (index > 0 && prospect.grade + 4 < bestScore) break;
      const score = prospect.grade + hash(`${pick.ownerTeam}:${prospect.position}`) % 5;
      if (score > bestScore) {
        bestIndex = index;
        bestScore = score;
      }
    }
    const [prospect] = available.splice(bestIndex, 1);
    if (prospect) cpuPicks.push({ pick, prospect });
  }
  return { available, cpuPicks, currentPick: null };
}

export function franchiseRookieToPlayer(prospect: FranchiseRookieProspect, team: TeamTheme, pick: FranchiseRookieDraftPick): Player {
  const { year, round, overall: pickNumber } = pick;
  const index = Number(prospect.id.split('-')[2]);
  const generational = index === generationalIndex(year);
  const sleeper = isLateRoundSleeper(year, index);
  const bust = index === bustIndex(year);
  const errorBand = prospect.confidence === 'High' ? 5 : prospect.confidence === 'Medium' ? 8 : 11;
  const normalOverall = prospect.grade - 14 + draw(year, index, 'projection-error', errorBand * 2 + 1) - errorBand;
  const overall = generational ? 89 + draw(year, index, 'elite-ovr', 4)
    : sleeper ? 72 + draw(year, index, 'sleeper-ovr', 5)
    : bust ? 59 + draw(year, index, 'bust-ovr', 7)
    : Math.max(55, Math.min(85, normalOverall));
  const developmentTarget = generational ? 98 + draw(year, index, 'elite-ceiling', 2)
    : sleeper ? 92 + draw(year, index, 'sleeper-ceiling', 6)
    : bust ? overall + 2 + draw(year, index, 'bust-ceiling', 5)
    : Math.min(91, overall + 3 + draw(year, index, 'ceiling', 9));
  const city = team.name.split(' ').slice(0, -1).join(' ');
  const id = `franchise-rookie-${year}-${prospect.id}`;
  return {
    id, playerId: id, teamId: team.abbr, team: team.abbr, teamAbbreviation: team.abbr,
    teamCity: city, teamName: team.name, name: prospect.name, fullName: prospect.name,
    position: prospect.position, age: 22, experience: 0, starter: false, active: true,
    ovr: overall, overall, overallRating: overall, ratingSource: 'Ball Knower Rookie Draft',
    ratingSeason: year, speed: prospect.speed,
    salary: Number(Math.max(.9, 5.8 - round * .7).toFixed(1)), salaryType: 'estimated',
    archetype: `${prospect.school} rookie`,
    attributes: { athleticism: overall, footballIQ: Math.max(50, overall - 3) },
    franchiseRookie: { year, round, pick: pickNumber, scoutingGrade: prospect.grade, initialOverall: overall, developmentTarget },
  };
}

export function canAddFranchiseRookie(
  roster: Player[], selected: FranchiseRookieProspect[], prospect: FranchiseRookieProspect,
) {
  const group = getDraftPositionGroup(prospect);
  const replaceable = roster.filter(player => player.id !== 'my-player-user' && getDraftPositionGroup(player) === group).length;
  return group !== null && selected.filter(other => getDraftPositionGroup(other) === group).length < replaceable;
}

export function developFranchiseRookies(roster: Player[], year: number): Player[] {
  return roster.map(player => {
    const draft = player.franchiseRookie;
    const rateYear = Number(player.ratingSeason);
    if (!draft || !Number.isFinite(rateYear) || year <= rateYear) return player;
    const experience = Math.max(0, year - draft.year);
    const growthShare = Math.min(experience, 4) / 4;
    const overall = Math.max(player.ovr, Math.round(draft.initialOverall + (draft.developmentTarget - draft.initialOverall) * growthShare));
    const gain = overall - player.ovr;
    return {
      ...player, age: 22 + experience, experience, ratingSeason: year,
      ovr: overall, overall, overallRating: overall, previousRating: gain ? player.ovr : player.previousRating,
      attributes: {
        ...player.attributes,
        athleticism: Math.min(99, player.attributes.athleticism + gain),
        footballIQ: Math.min(99, player.attributes.footballIQ + gain),
      },
    };
  });
}
