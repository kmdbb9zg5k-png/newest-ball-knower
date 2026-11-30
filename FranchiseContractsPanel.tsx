import { useState } from 'react';
import {
  evaluateFranchiseContract, franchiseContractCapRoom, franchiseContractCounter,
  franchiseContractIsOpen, franchiseContractPriority, franchiseContractPriorityLabels,
  type FranchiseContractOffer,
} from './franchiseContracts';
import { DEFAULT_SALARY_CAP, type Player } from './types';

type Props = {
  roster: Player[];
  year: number;
  contender: boolean;
  initialPlayerId?: string;
  draftInProgress: boolean;
  onOffer: (id: string, offer: FranchiseContractOffer) => string;
};

const salaryLabel = (amount: number) => `$${amount.toFixed(2)}M`;
const inputClass = 'mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-[#141b25] px-3 text-sm text-white';

export function FranchiseContractsPanel({ roster, year, contender, initialPlayerId, draftInProgress, onOffer }: Props) {
  const initialPlayer = roster.find(player => player.id === initialPlayerId);
  const [playerId, setPlayerId] = useState(initialPlayer?.id ?? '');
  const [annual, setAnnual] = useState(() => initialPlayer ? Math.max(1, initialPlayer.salary).toFixed(2) : '');
  const [years, setYears] = useState(2);
  const [guaranteePct, setGuaranteePct] = useState(40);
  const [response, setResponse] = useState('');
  const players = [...roster].sort((a, b) => b.ovr - a.ovr || a.name.localeCompare(b.name));
  const player = roster.find(item => item.id === playerId);
  const capRoom = franchiseContractCapRoom(roster);
  const eligible = player && franchiseContractIsOpen(player, year);
  const offer = { annualSalary: Number(annual), years, guaranteePct };
  const decision = eligible && annual ? evaluateFranchiseContract(roster, playerId, offer, year, contender) : undefined;

  return (
    <section className="mt-3 rounded-[2rem] border border-white/10 bg-[#10151d] p-4 sm:p-6" aria-label="Franchise contracts" tabIndex={-1}>
      <h2 className="text-3xl font-black">CONTRACTS</h2>
      <p className="mt-2 text-sm text-zinc-300">
        {year} cap room {salaryLabel(capRoom)} of {salaryLabel(DEFAULT_SALARY_CAP)} · {contender ? 'Contending team' : 'Building toward contention'}
      </p>
      {draftInProgress && <p className="mt-3 text-sm text-amber-200">Finish your rookie draft to submit contract offers.</p>}
      <label className="mt-4 block text-sm font-bold">
        Select a player
        <select
          className={inputClass}
          value={playerId}
          onChange={event => {
            const next = roster.find(item => item.id === event.target.value);
            setPlayerId(event.target.value);
            setAnnual(next ? Math.max(1, next.salary).toFixed(2) : '');
            setYears(2);
            setGuaranteePct(40);
            setResponse('');
          }}
        >
          <option value="">Choose from your roster</option>
          {players.map(item => <option key={item.id} value={item.id}>{item.name} · {item.position}</option>)}
        </select>
      </label>
      {player && (
        <div className="mt-4 rounded-xl bg-black/30 p-4">
          <h3 className="text-lg font-black">{player.name}</h3>
          <p className="mt-1 text-sm text-zinc-300">
            Prioritizes {franchiseContractPriorityLabels[franchiseContractPriority(player.id)].toLowerCase()} · Current cap hit {salaryLabel(player.salary)}
          </p>
          {player.franchiseContract && <p className="mt-2 text-sm text-zinc-300">
            {player.franchiseContract.throughYear >= year ? 'Signed through' : 'Last deal expired in'} {player.franchiseContract.throughYear} · {player.franchiseContract.guaranteePct}% guaranteed
          </p>}
          {!eligible && !player.franchiseContract && <p className="mt-2 text-sm text-zinc-300">
            {player.franchiseRookie ? `On a rookie deal through ${player.franchiseRookie.year + 2}.` : 'Unavailable for an extension.'}
          </p>}
          {eligible && (
            <form className="mt-4" onSubmit={event => { event.preventDefault(); setResponse(onOffer(playerId, offer)); }}>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-sm font-bold">Annual salary ($M)
                  <input className={inputClass} type="number" inputMode="decimal" min="1" max={DEFAULT_SALARY_CAP} step=".01" value={annual} onChange={event => setAnnual(event.target.value)} required />
                </label>
                <label className="text-sm font-bold">Contract years
                  <select className={inputClass} value={years} onChange={event => setYears(Number(event.target.value))}>
                    {[1, 2, 3, 4, 5].map(number => <option key={number} value={number}>{number}</option>)}
                  </select>
                </label>
                <label className="text-sm font-bold">Guaranteed
                  <select className={inputClass} value={guaranteePct} onChange={event => setGuaranteePct(Number(event.target.value))}>
                    {[0, 20, 40, 50, 65, 80, 100].map(pct => <option key={pct} value={pct}>{pct}%</option>)}
                  </select>
                </label>
              </div>
              {!!annual && Number.isFinite(offer.annualSalary) && (
                <p className="mt-3 text-sm text-zinc-300">
                  Total {salaryLabel(offer.annualSalary * years)} · Guaranteed {salaryLabel(offer.annualSalary * years * guaranteePct / 100)} · Cap room after offer {salaryLabel(capRoom + player.salary - offer.annualSalary)}
                </p>
              )}
              {decision?.status === 'blocked' && <p className="mt-2 text-sm text-amber-200">{decision.reason}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="submit" disabled={draftInProgress || !decision || decision.status === 'blocked'} className="min-h-11 rounded-xl bg-emerald-300 px-4 text-sm font-black text-black disabled:opacity-50">Submit offer</button>
                <button type="button" onClick={() => {
                  const counter = franchiseContractCounter(player, contender);
                  setResponse(`Agent asks for ${salaryLabel(counter.annualSalary)} annually for ${counter.years} years, ${counter.guaranteePct}% guaranteed.`);
                  setAnnual(counter.annualSalary.toFixed(2));
                  setYears(counter.years);
                  setGuaranteePct(counter.guaranteePct);
                }} className="min-h-11 rounded-xl border border-white/20 px-4 text-sm font-black">Ask agent for terms</button>
              </div>
            </form>
          )}
          {response && <p role="status" className="mt-4 rounded-xl bg-emerald-300/10 p-3 text-sm text-emerald-100">{response}</p>}
        </div>
      )}
    </section>
  );
}
