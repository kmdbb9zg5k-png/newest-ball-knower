import React, { useState } from 'react';
import { Users } from 'lucide-react';
import { SoloPortrait } from './solo/SoloPresentation';
import type { FranchiseRookieDraftPick, FranchiseRookieProspect } from './franchiseRookieDraft';

const PAGE_SIZE = 16;

type Props = {
  year: number;
  pick: FranchiseRookieDraftPick;
  available: FranchiseRookieProspect[];
  selected: FranchiseRookieProspect[];
  ownedPicks: FranchiseRookieDraftPick[];
  cpuPicks: { pick: FranchiseRookieDraftPick; prospect: FranchiseRookieProspect }[];
  onSelect: (prospect: FranchiseRookieProspect) => void;
  onFinish: () => void;
};

export function FranchiseRookieDraftBoard({ year, pick, available, selected, ownedPicks, cpuPicks, onSelect, onFinish }: Props) {
  const [position, setPosition] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const positions = [...new Set(available.map(prospect => prospect.position))].sort();
  const filtered = position ? available.filter(prospect => prospect.position === position) : available;
  const recentPicks = cpuPicks.slice(-5).reverse();

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <section className="min-w-0 rounded-[2rem] border border-[var(--bk-team-accent)]/25 bg-[#10151d] p-4 sm:p-7">
        <div className="flex items-center gap-3 text-[var(--bk-team-accent)]">
          <Users className="shrink-0" />
          <span className="text-[10px] font-black tracking-[.2em]">{year} ROOKIE DRAFT</span>
        </div>
        <h2 className="mt-2 text-3xl font-black sm:text-4xl">YOU'RE ON THE CLOCK</h2>
        <p className="mt-2 text-sm text-zinc-300">Round {pick.round}, pick {pick.slot} · #{pick.overall} overall</p>
        <p className="mt-1 text-sm text-zinc-400">Scout grades are estimates. Even high-confidence picks can surprise you.</p>
        <label className="mt-4 block text-xs font-bold text-zinc-300">
          Filter by position
          <select value={position} onChange={event => { setPosition(event.target.value); setLimit(PAGE_SIZE); }}
            className="ml-2 min-h-11 rounded-xl border border-white/15 bg-black/25 px-2 text-sm text-white">
            <option value="">All positions</option>
            {positions.map(item => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {filtered.slice(0, limit).map(prospect => (
            <button key={prospect.id} type="button" onClick={() => onSelect(prospect)}
              className="flex min-h-20 min-w-0 items-center gap-2 rounded-2xl border border-white/10 bg-black/20 p-2 text-left hover:border-[var(--bk-team-accent)]/50 sm:gap-3 sm:p-3">
              <SoloPortrait player={{
                id: `franchise-rookie-${year}-${prospect.id}`, name: prospect.name, position: prospect.position,
                team: 'FA', teamName: 'Ball Knower Draft Class', age: 22,
              }} size="avatar" />
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-black">{prospect.name}</span>
                <span className="block text-[10px] font-bold text-zinc-400">{prospect.position} · {prospect.school}</span>
                <span className="block text-[10px] text-zinc-400">Speed {prospect.speed}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-xl font-black text-[var(--bk-team-accent)]">{prospect.grade}<span className="sr-only"> scout grade</span></span>
                <span className="block text-[9px] uppercase text-zinc-400">{prospect.confidence} confidence</span>
              </span>
            </button>
          ))}
        </div>
        {limit < filtered.length && (
          <button type="button" className="mt-3 min-h-11 rounded-xl border border-white/15 px-4 text-sm font-bold"
            onClick={() => setLimit(count => count + PAGE_SIZE)}>Show more prospects</button>
        )}
        {!filtered.length && !!available.length && <p className="text-sm text-zinc-400">No players remain at this position.</p>}
        {!available.length && (
          <div className="space-y-2">
            <p className="text-sm text-zinc-400">The remaining prospects do not fit the open roster slots.</p>
            <button type="button" onClick={onFinish} className="min-h-11 rounded-xl border border-white/15 px-4 text-sm font-bold">Finish draft</button>
          </div>
        )}
      </section>
      <aside className="space-y-3">
        <section className="rounded-2xl border border-white/10 bg-[#111] p-4">
          <h3 className="mb-2 text-xs font-black tracking-widest text-[var(--bk-team-accent)]">YOUR DRAFT CLASS</h3>
          <p className="text-xs text-zinc-400">{ownedPicks.length - selected.length} picks remaining</p>
          {selected.map((prospect, index) => (
            <p key={prospect.id} className="mt-2 border-t border-white/5 pt-2 text-sm">
              <b>#{ownedPicks[index]?.overall} · {prospect.name}</b>
              <span className="block text-xs text-zinc-400">{prospect.position} · {prospect.school}</span>
            </p>
          ))}
        </section>
        {!!recentPicks.length && (
          <section className="rounded-2xl border border-white/10 bg-[#111] p-4">
            <h3 className="mb-2 text-xs font-black tracking-widest text-[var(--bk-team-accent)]">LATEST PICKS</h3>
            {recentPicks.map(({ pick, prospect }) => (
              <p key={pick.overall} className="mt-2 border-t border-white/5 pt-2 text-sm">
                <b>#{pick.overall} · {prospect.name}</b>
                <span className="block text-xs text-zinc-400">{pick.ownerTeam === 'LEGACY_TRADED' ? 'CPU' : pick.ownerTeam} · {prospect.position}</span>
              </p>
            ))}
          </section>
        )}
      </aside>
    </div>
  );
}
