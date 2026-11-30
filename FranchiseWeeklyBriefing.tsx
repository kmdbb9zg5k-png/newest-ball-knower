import { Activity, ArrowRightLeft, CalendarDays, ChevronRight, FileText, type LucideIcon } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import type { buildFranchiseWeeklyBriefing } from './franchiseWeeklyBriefingRules';

type Props = {
  year: number;
  briefing: ReturnType<typeof buildFranchiseWeeklyBriefing>;
  trade?: { partner: string; incoming?: string; outgoing?: string };
  openInjuries: () => void;
  openContracts: (playerId?: string) => void;
  openTrade: () => void;
  openMatchup: () => void;
};

function BriefingItem({ title, Icon, children, action, onOpen }: {
  title: string;
  Icon: LucideIcon;
  children: ReactNode;
  action?: string;
  onOpen?: () => void;
}) {
  return (
    <article className="min-w-0 rounded-xl border border-white/10 bg-black/20 p-3">
      <h3 className="flex items-center gap-2 text-sm font-black text-white">
        <Icon size={17} className="shrink-0 text-emerald-300" aria-hidden="true" />
        {title}
      </h3>
      <div className="mt-2 space-y-1 text-sm text-zinc-300">{children}</div>
      {action && onOpen && <button type="button" onClick={onOpen} className="-ml-2 mt-1 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-left text-sm font-bold text-emerald-300 hover:bg-white/5">
        {action}<ChevronRight size={16} aria-hidden="true" />
      </button>}
    </article>
  );
}

export function FranchiseWeeklyBriefing({ year, briefing, trade, openInjuries, openContracts, openTrade, openMatchup }: Props) {
  const titleId = useId();
  const { injuries, contracts, matchup } = briefing;
  return (
    <section aria-labelledby={titleId} className="mt-3 rounded-[2rem] border border-emerald-300/20 bg-[#10151d] p-4 sm:p-6">
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={titleId} className="text-xl font-black text-white">Weekly Briefing</h2>
        <p className="text-xs font-bold text-emerald-300">{year} · {briefing.period}</p>
      </header>
      <div className="grid gap-2 sm:grid-cols-2">
        <BriefingItem title="Next game" Icon={CalendarDays} action={matchup.action} onOpen={openMatchup}>
          <p className="font-bold text-white">{matchup.title}</p>
          <p>{matchup.detail}</p>
        </BriefingItem>
        <BriefingItem title="Injuries" Icon={Activity} action="Open injury report" onOpen={openInjuries}>
          {injuries.length ? <>
            <ul className="space-y-1">{injuries.slice(0, 2).map(injury =>
              <li key={injury.playerId}>{injury.playerName} · {injury.weeks} {injury.weeks === 1 ? 'week' : 'weeks'} out</li>,
            )}</ul>
            {injuries.length > 2 && <p>{injuries.length - 2} more in the report.</p>}
          </> : <p>No active injuries.</p>}
        </BriefingItem>
        <BriefingItem title="Expiring contracts" Icon={FileText} action={contracts.length ? 'Review expiring deals' : 'Open contracts'} onOpen={() => openContracts(contracts[0]?.player.id)}>
          {contracts.length ? <>
            <ul className="space-y-1">{contracts.slice(0, 2).map(({ player, throughYear }) =>
              <li key={player.id}>{player.name} · {throughYear < year ? `Expired in ${throughYear}` : `Through ${throughYear}`}</li>,
            )}</ul>
            {contracts.length > 2 && <p>{contracts.length - 2} more {contracts.length === 3 ? 'deal is' : 'deals are'} due.</p>}
          </> : <p>No recorded deals are due this season.</p>}
        </BriefingItem>
        <BriefingItem title="Trade offers" Icon={ArrowRightLeft} action={trade ? 'Review trade offer' : undefined} onOpen={openTrade}>
          {trade ? <>
            <p className="font-bold text-white">{trade.partner}</p>
            {trade.incoming && trade.outgoing
              ? <p>Receive {trade.incoming}. Send {trade.outgoing}.</p>
              : <p>A player is unavailable. Review the offer to clear it.</p>}
            <p>Expires when the week advances.</p>
          </> : <p>No active offers.</p>}
        </BriefingItem>
      </div>
    </section>
  );
}
