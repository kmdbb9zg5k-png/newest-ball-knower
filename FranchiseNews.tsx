import React, { useState } from 'react';
import { Newspaper } from 'lucide-react';
import type { FranchiseNewsCategory, FranchiseNewsStory } from './franchiseNews';
import { soloTeamLogoUrl } from './soloUniverse';

const labels: Record<FranchiseNewsCategory, string> = {
  trade: 'Trades',
  coaching: 'Coaching',
  contract: 'Contracts',
  injury: 'Injuries',
  playoffs: 'Playoffs',
  rivalry: 'Rivalries',
};

export function FranchiseNews({ stories }: { stories: readonly FranchiseNewsStory[] }) {
  const [category, setCategory] = useState<FranchiseNewsCategory | 'all'>('all');
  const availableCategories = (Object.keys(labels) as FranchiseNewsCategory[]).filter(key => stories.some(story => story.category === key));
  const activeCategory = category === 'all' || availableCategories.includes(category) ? category : 'all';
  const articles = activeCategory === 'all' ? stories : stories.filter(story => story.category === activeCategory);
  return (
    <section aria-labelledby="franchise-news-title" className="mt-3 overflow-hidden rounded-[2rem] border border-white/10 bg-[#10151d] text-white">
      <header className="border-b border-white/10 bg-gradient-to-br from-emerald-400/15 via-transparent to-transparent px-5 py-6 sm:px-7">
        <div className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-emerald-300">
          <Newspaper size={16} aria-hidden="true" /> Franchise News Network
        </div>
        <h2 id="franchise-news-title" className="mt-3 text-3xl font-black sm:text-4xl">League News</h2>
      </header>
      <div className="px-5 pb-6 sm:px-7">
        {availableCategories.length > 0 && (
          <div role="group" aria-label="Filter league news" className="flex flex-wrap gap-2 py-4">
            {(['all', ...availableCategories] as const).map(key => (
              <button key={key} type="button" aria-pressed={activeCategory === key} onClick={() => setCategory(key)}
                className={`min-h-11 rounded-full px-4 text-xs font-bold ${activeCategory === key ? 'bg-emerald-300 text-black' : 'bg-white/5 text-zinc-300'}`}>
                {key === 'all' ? 'All stories' : labels[key]}
              </button>
            ))}
          </div>
        )}
        {articles.length === 0 ? (
          <p className="pt-5 text-sm leading-6 text-zinc-400">League stories will appear as your franchise plays games and makes moves.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {articles.map(story => (
              <article key={story.id} className="min-w-0 rounded-2xl border border-white/10 bg-black/25 p-4">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold">
                  <span className="text-emerald-300">{labels[story.category]}</span>
                  <span className="text-zinc-400">{story.year} · {story.week > 17 ? 'Postseason' : `Week ${story.week}`}</span>
                </div>
                <div className="mt-3 flex items-start gap-3">
                  <img src={soloTeamLogoUrl(story.teamAbbr)} alt="" width={40} height={40} loading="lazy" className="h-10 w-10 shrink-0 object-contain" />
                  <div className="min-w-0">
                    <h3 className="break-words text-base font-black leading-snug">{story.title}</h3>
                    <p className="mt-1 break-words text-sm leading-6 text-zinc-300">{story.body}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
