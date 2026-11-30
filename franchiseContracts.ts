import { DEFAULT_SALARY_CAP, type Player } from './types';

export type FranchiseContractPriority = 'championships' | 'pay' | 'security';
export type FranchiseContractOffer = { annualSalary: number; years: number; guaranteePct: number };

export const franchiseContractPriorityLabels: Record<FranchiseContractPriority, string> = {
  championships: 'Championships',
  pay: 'Top salary',
  security: 'Long-term security',
};

const money = (amount: number) => Math.round(amount * 100) / 100;
const priorities: FranchiseContractPriority[] = ['championships', 'pay', 'security'];

export function franchiseContractPriority(playerId: string): FranchiseContractPriority {
  let hash = 2166136261;
  for (const character of playerId) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return priorities[(hash >>> 0) % priorities.length];
}

export function franchiseContractYear(year: number, week: number) {
  return week > 17 ? year + 1 : year;
}

export function franchiseContractThroughYear(player: Player): number | undefined {
  const signed = player.franchiseContract?.throughYear;
  const drafted = player.franchiseRookie?.year;
  if (!Number.isInteger(signed) && !Number.isInteger(drafted)) return;
  return Math.max(Number.isInteger(signed) ? signed! : 0, Number.isInteger(drafted) ? drafted! + 2 : 0);
}

export function franchiseContractIsOpen(player: Player, year: number) {
  return Number.isFinite(player.salary) && player.salary >= 0
    && (franchiseContractThroughYear(player) ?? 0) < year;
}

export function franchiseContractCapRoom(roster: readonly Player[]) {
  return money(DEFAULT_SALARY_CAP - roster.reduce((sum, player) => sum + player.salary, 0));
}

export function franchiseContractCounter(player: Player, contender: boolean): FranchiseContractOffer {
  const priority = franchiseContractPriority(player.id);
  const market = Math.max(1, money(player.salary * (1.04 + Math.max(0, player.ovr - 75) * 0.002)));
  const annualSalary = priority === 'championships' ? market * (contender ? 0.9 : 1.03)
    : priority === 'pay' ? market * 1.12 : market;
  return {
    annualSalary: Math.max(1, money(annualSalary)),
    years: priority === 'security' ? 3 : 2,
    guaranteePct: priority === 'security' ? 65 : 40,
  };
}

export function evaluateFranchiseContract(
  roster: readonly Player[], playerId: string, offer: FranchiseContractOffer, year: number, contender: boolean,
) {
  const player = roster.find(item => item.id === playerId);
  if (!player || !franchiseContractIsOpen(player, year)) return { status: 'blocked', reason: 'This player is not eligible to negotiate right now.' } as const;
  if (!Number.isFinite(offer.annualSalary) || offer.annualSalary < 1 || offer.annualSalary > DEFAULT_SALARY_CAP
    || money(offer.annualSalary) !== offer.annualSalary || !Number.isInteger(offer.years)
    || offer.years < 1 || offer.years > 5 || !Number.isInteger(offer.guaranteePct)
    || offer.guaranteePct < 0 || offer.guaranteePct > 100) {
    return { status: 'blocked', reason: 'Enter a salary of at least $1M and valid contract terms.' } as const;
  }
  const payroll = roster.reduce((sum, item) => sum + item.salary, 0) - player.salary + offer.annualSalary;
  if (roster.some(item => !Number.isFinite(item.salary) || item.salary < 0)) {
    return { status: 'blocked', reason: 'The current roster contains an invalid salary.' } as const;
  }
  if (payroll > DEFAULT_SALARY_CAP + 0.000001) {
    return { status: 'blocked', reason: 'This offer would put the roster over the salary cap.' } as const;
  }
  const capAfter = money(Math.max(0, DEFAULT_SALARY_CAP - payroll));

  const counter = franchiseContractCounter(player, contender);
  const priority = franchiseContractPriority(player.id);
  const accepts = offer.annualSalary >= counter.annualSalary
    && (priority !== 'security' || (offer.guaranteePct >= counter.guaranteePct && offer.years >= counter.years));
  if (!accepts) return { status: 'disputed', counter, capAfter } as const;

  const signed: Player = {
    ...player,
    salary: offer.annualSalary,
    salaryType: 'estimated',
    salarySeason: year,
    salarySource: 'franchise_contract',
    salaryLastUpdated: undefined,
    franchiseContract: {
      signedYear: year,
      throughYear: year + offer.years - 1,
      guaranteePct: offer.guaranteePct,
    },
  };
  return {
    status: 'signed', capAfter, player: signed,
    roster: roster.map(item => item.id === playerId ? signed : item),
  } as const;
}
