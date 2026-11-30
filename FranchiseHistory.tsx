import { Archive, Trophy } from 'lucide-react';
import type { ReactNode } from 'react';
import { franchiseCareerStatLeaders, franchiseStatLabels, type FranchiseHistoryArchive } from './franchiseHistoryArchive';
import { coachCandidate, franchiseCoachTenureKey, type CoachingState } from './franchiseCoaching';

const number = (value: number) => value.toLocaleString();
const record = (wins: number, losses: number) => `${wins}–${losses}`;

function ArchiveSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl border border-white/10 p-3 sm:p-4" aria-label={title}>
      <h3 className="mb-3 text-sm font-black text-[var(--bk-team-accent)]">{title}</h3>
      {children}
    </section>
  );
}

function ArchiveEmpty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-zinc-400">{children}</p>;
}

export function FranchiseHistory({ history, coaching }: { history: FranchiseHistoryArchive; coaching?: CoachingState }) {
  const titles = history.seasons.filter(season => season.champion);
  const highestWins = history.seasons.reduce<typeof history.seasons[number] | undefined>(
    (best, season) => !best || season.wins > best.wins ? season : best, undefined,
  );
  const highestScoring = history.seasons.reduce<typeof history.seasons[number] | undefined>(
    (best, season) => season.pointsFor !== undefined && season.pointsFor > (best?.pointsFor ?? -1) ? season : best, undefined,
  );
  const playerRecords = franchiseCareerStatLeaders(history);
  const retirements = Object.entries(history.players)
    .filter(([, player]) => player.retiredYear !== undefined)
    .sort(([, first], [, second]) => (second.retiredYear ?? 0) - (first.retiredYear ?? 0) || first.name.localeCompare(second.name));
  const inductees = retirements.filter(([, player]) => player.inductedYear !== undefined)
    .sort(([, first], [, second]) => (second.inductedYear ?? 0) - (first.inductedYear ?? 0));
  const coachHistory = [...(coaching?.history ?? [])].reverse();

  return (
    <details className="mb-4 rounded-2xl border border-white/10 bg-[#10151d] px-4 sm:px-5">
      <summary className="min-h-12 cursor-pointer py-3.5 font-black">
        <Archive size={17} className="mx-2 inline align-text-bottom text-[var(--bk-team-accent)]" aria-hidden="true" />
        Franchise history
        <span className="ml-2 text-xs font-medium text-zinc-400">{history.seasons.length} {history.seasons.length === 1 ? 'season' : 'seasons'}</span>
      </summary>
      <div className="space-y-3 pb-4">
        <div className="grid gap-3 md:grid-cols-2">
          <ArchiveSection title="Championships">
            {titles.length ? <ul className="space-y-2 text-sm">{titles.map(season =>
              <li key={season.year} className="flex items-start gap-2">
                <Trophy size={16} className="mt-0.5 shrink-0 text-[var(--bk-team-accent)]" aria-hidden="true" />
                <div>
                  <b>{season.year} Legacy Bowl</b>
                  {season.titleGame && <p className="text-zinc-400">{record(season.titleGame.you, season.titleGame.them)} vs {season.titleGame.opponent}</p>}
                  <p className="text-zinc-400">{season.coachName ? `Coach · ${season.coachName}` : 'Coach unavailable for this season'}</p>
                </div>
              </li>,
            )}</ul> : <ArchiveEmpty>Your Legacy Bowl titles will appear here.</ArchiveEmpty>}
          </ArchiveSection>
          <ArchiveSection title="Coaching records">
            <ul className="space-y-3 text-sm">
              {coaching?.active ? <li>
                <b>{coachCandidate(coaching.active.id)?.name}</b>
                <p className="text-zinc-400">Head coach since Week {coaching.active.hiredWeek}, {coaching.active.hiredYear}</p>
                <p>{record(coaching.active.wins, coaching.active.losses)} overall · {titles.filter(season => season.coachId === franchiseCoachTenureKey(coaching.active!)).length} titles</p>
              </li> : <li><b>Incumbent staff</b><p className="text-zinc-400">Named coaching records begin with your first hire.</p></li>}
              {coachHistory.map(tenure => {
                const key = franchiseCoachTenureKey(tenure);
                return <li key={key}>
                  <b>{coachCandidate(tenure.id)?.name}</b>
                  <p className="text-zinc-400">Week {tenure.hiredWeek}, {tenure.hiredYear} to Week {tenure.endedWeek}, {tenure.endedYear} · {tenure.reason === 'expired' ? 'Contract expired' : 'Replaced'}</p>
                  <p>{record(tenure.wins, tenure.losses)} overall · {titles.filter(season => season.coachId === key).length} titles</p>
                </li>;
              })}
            </ul>
          </ArchiveSection>
          <ArchiveSection title="Retired players">
            {retirements.length ? <ul className="grid gap-2 text-sm sm:grid-cols-2">{retirements.map(([id, player]) =>
              <li key={id} className="min-w-0 break-words">
                <b>{player.name}</b><p className="text-zinc-400">{player.position} · Retired {player.retiredYear}</p>
              </li>,
            )}</ul> : <ArchiveEmpty>Player retirements are recorded at the end of each offseason.</ArchiveEmpty>}
          </ArchiveSection>
          <ArchiveSection title="Franchise Hall of Fame">
            {inductees.length ? <ul className="space-y-2 text-sm">{inductees.map(([id, player]) =>
              <li key={id}><b>{player.name}</b><p className="text-zinc-400">{player.position} · Class of {player.inductedYear} · {player.seasons} seasons with the team</p></li>,
            )}</ul> : <ArchiveEmpty>Eligible franchise greats can be inducted five years after retirement.</ArchiveEmpty>}
          </ArchiveSection>
        </div>
        <ArchiveSection title="Franchise records">
          {highestWins && <dl className="mb-3 grid gap-2 text-sm sm:grid-cols-2">
            <div><dt className="text-zinc-400">Best regular season</dt><dd className="font-bold">{record(highestWins.wins, highestWins.losses)} · {highestWins.year}</dd></div>
            {highestScoring && <div><dt className="text-zinc-400">Most team points in a season</dt><dd className="font-bold">{number(highestScoring.pointsFor!)} · {highestScoring.year}</dd></div>}
          </dl>}
          {playerRecords.length ? <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{playerRecords.map(({ stat, leader, seasonRecord }) =>
            <li key={stat} className="rounded-lg bg-white/5 p-2.5 text-sm">
              <b>{franchiseStatLabels[stat]}</b>
              <p className="mt-1 break-words text-zinc-300">Career · {leader.name} · {number(leader.value)}</p>
              <p className="break-words text-zinc-400">Season · {seasonRecord.name} · {number(seasonRecord.value)} ({seasonRecord.year})</p>
            </li>,
          )}</ul> : !highestWins ? <ArchiveEmpty>Finish a season to set your first franchise records.</ArchiveEmpty> : null}
        </ArchiveSection>
        {history.seasons.length > 0 && <ArchiveSection title="Season history">
          <ul className="grid gap-2 sm:grid-cols-2">{history.seasons.map(season =>
            <li key={season.year} className="rounded-lg bg-white/5 p-3 text-sm">
              <b>{season.year} · {record(season.wins, season.losses)}</b>
              <p className={season.champion ? 'text-[var(--bk-team-accent)]' : 'text-zinc-300'}>{season.finish}</p>
              {season.leaders.length > 0 && <dl className="mt-2 space-y-1 text-xs text-zinc-400">{season.leaders.map(award =>
                <div key={award.award}><dt className="inline">{award.award} · </dt><dd className="inline font-bold text-zinc-200">{award.winner}</dd></div>,
              )}</dl>}
            </li>,
          )}</ul>
        </ArchiveSection>}
      </div>
    </details>
  );
}
