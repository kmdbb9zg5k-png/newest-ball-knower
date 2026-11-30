import {useEffect,useSyncExternalStore} from 'react';

export type AnalyticsChoice = 'allow' | 'deny' | 'unset';
const KEY = 'bk_analytics_choice_v1';
const EVENT = 'bk-analytics-choice';
const OPEN = 'bk-open-privacy-settings';
function read(): AnalyticsChoice {
  try {
    const value = window.localStorage.getItem(KEY);
    return value === 'allow' || value === 'deny' ? value : 'unset';
  } catch { return 'unset'; }
}
let choice: AnalyticsChoice = typeof window === 'undefined' ? 'unset' : read();
export function analyticsAllowed(): boolean { return choice === 'allow'; }
function subscribe(fn: () => void) {
  window.addEventListener(EVENT,fn);
  const sync = (e: StorageEvent) => { if(e.key === KEY || e.key === null){choice=read();fn();} };
  window.addEventListener('storage',sync);
  return () => { window.removeEventListener(EVENT,fn);window.removeEventListener('storage',sync); };
}
export function useAnalyticsChoice() { return useSyncExternalStore(subscribe,()=>choice,()=> 'unset' as AnalyticsChoice); }
function choose(next: 'allow'|'deny') {
  choice=next;
  try {
    window.localStorage.setItem(KEY,next);
    if(next==='deny'){
      window.localStorage.removeItem('bk_visitor_location_id_v1');
      window.localStorage.removeItem('bk_visitor_location_sent_day_v1');
    }
  } catch { /* session preference remains available */ }
  window.dispatchEvent(new Event(EVENT));
}
export function openPrivacySettings(){window.dispatchEvent(new Event(OPEN));}

import {useState} from 'react';
export function AnalyticsPreferences(){
  const current=useAnalyticsChoice();
  const [open,setOpen]=useState(false);
  useEffect(()=>{const show=()=>setOpen(true);window.addEventListener(OPEN,show);return()=>window.removeEventListener(OPEN,show)},[]);
  if(!open && current!=='unset')return null;
  return <section aria-label="Optional analytics preferences" className="fixed bottom-0 left-0 right-0 z-[10000] bg-[#10151c] text-white border-t border-zinc-500 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl">
    <div className="mx-auto max-w-3xl space-y-3">
      <h2 className="text-lg font-bold">Privacy preferences</h2>
      <p className="text-sm text-zinc-200">Optional usage and approximate location analytics help improve Ball Knower. You can decline and still play. Necessary storage for sign-in, game progress and preferences remains available.</p>
      <a className="underline text-yellow-200" href="/privacy.html" target="_blank" rel="noopener noreferrer">Privacy policy</a> <span aria-hidden="true">·</span> <a className="underline text-yellow-200" href="/cookies.html" target="_blank" rel="noopener noreferrer">Cookies and device storage</a>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="min-h-11 rounded border border-zinc-300 px-4 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white" onClick={()=>{choose('deny');setOpen(false)}}>Decline optional analytics</button>
        <button type="button" className="min-h-11 rounded border border-zinc-300 px-4 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white" onClick={()=>{choose('allow');setOpen(false)}}>Allow optional analytics</button>
      </div>
    </div>
  </section>
}
