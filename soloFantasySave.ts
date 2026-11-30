import { isValidFantasyDraftState, type FantasyDraftState } from './soloFranchiseEngine';

export type FantasyIdentity = { leagueName: string; teamName: string; location: string; logoUrl: string };
export type FantasySave = { version: 3; draft: FantasyDraftState; seasonStarted: boolean; identity: FantasyIdentity };

export function parseFantasyFranchiseSave(raw: string): FantasySave | null {
  try {
    const saved = JSON.parse(raw);
    const draft = saved?.draft;
    if (saved?.version !== 3 || typeof saved.seasonStarted !== 'boolean' || !saved.identity || ![saved.identity.leagueName, saved.identity.teamName, saved.identity.location, saved.identity.logoUrl].every((field: unknown) => typeof field === 'string' && field.trim()) || !isValidFantasyDraftState(draft, saved.seasonStarted)) return null;
    return saved;
  } catch {
    return null;
  }
}
