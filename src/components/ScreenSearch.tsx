import { useState } from 'react'
import type { LifestyleView } from './Lifestyle'

export type BizView = 'mine' | 'start' | 'stocks' | 'angel' | 'funds' | 'team' | 'bank' | 'golf' | 'realty' | 'wine' | 'spirits'
type Target = { tab: string } | { life: LifestyleView } | { biz: BizView }
interface Entry {
  label: string
  where: string
  words: string
  to: Target
}

// Extra words people search for, mapped to the screen that has them.
const EXTRA: Entry[] = [
  { label: 'Garage', where: 'Lifestyle', words: 'cars mods engine swap tuning restoration drag race dyno mechanic', to: { life: 'garage' } },
  { label: 'Showroom', where: 'Lifestyle', words: 'buy car watch jet yacht luxury dealership', to: { life: 'showroom' } },
  { label: 'Yachts & jets', where: 'Lifestyle', words: 'boat plane helicopter crew charter refit fleet trip', to: { life: 'fleet' } },
  { label: 'Sports teams', where: 'Lifestyle', words: 'buy team owner stadium arena coach gm front office naming rights sports group', to: { life: 'sports' } },
  { label: 'Philanthropy', where: 'Lifestyle', words: 'giving donate charity foundation naming gift pledge nonprofit research', to: { life: 'giving' } },
  { label: 'Islands', where: 'Lifestyle', words: 'island estate private island', to: { life: 'islands' } },
  { label: 'Chief of staff', where: 'Lifestyle', words: 'errands off market find rare', to: { life: 'chief' } },
  { label: 'Staff & office', where: 'Lifestyle', words: 'butler chef security bodyguard assistant personal office', to: { life: 'staff' } },
  { label: 'Media', where: 'Lifestyle', words: 'newspaper tv station outlet', to: { life: 'media' } },
  { label: 'Rich list', where: 'Lifestyle', words: 'billionaires rivals forbes', to: { life: 'rivals' } },
  { label: 'Horses, shows & space', where: 'Lifestyle', words: 'racehorse concours space flight', to: { life: 'passions' } },
  { label: 'Art auction', where: 'Lifestyle', words: 'painting art collection', to: { life: 'auction' } },
  { label: 'My businesses', where: 'Business', words: 'company companies financials statements execs ceo ipo vendors', to: { biz: 'mine' } },
  { label: 'Start a business', where: 'Business', words: 'new company startup found', to: { biz: 'start' } },
  { label: 'Stock market', where: 'Business', words: 'stocks shares invest trade', to: { biz: 'stocks' } },
  { label: 'Angel investing', where: 'Business', words: 'angel seed startups', to: { biz: 'angel' } },
  { label: 'Funds', where: 'Business', words: 'hedge fund private equity buyout', to: { biz: 'funds' } },
  { label: 'Family office', where: 'Money', words: 'cio wealth manager private bank trust will estate heirs', to: { tab: 'familyoffice' } },
  { label: 'Youth sports', where: 'Fame', words: 'club academy community league camp showcase', to: { tab: 'youthsports' } },
  { label: 'Sports', where: 'Fame', words: 'career pro draft awards rings stats sports world standings playoffs', to: { tab: 'sports' } },
  { label: 'Travel', where: 'Life', words: 'vacation trip move abroad language', to: { tab: 'travel' } },
  { label: 'Money & Property', where: 'Money', words: 'real estate house mortgage loans land build rent', to: { tab: 'money' } },
]

/** A search box that jumps to any screen by name or by what's on it. */
export function ScreenSearch({ tabs, go }: { tabs: { id: string; label: string }[]; go: (t: Target) => void }) {
  const [q, setQ] = useState('')
  const all: Entry[] = [...tabs.map((t) => ({ label: t.label, where: 'Tab', words: '', to: { tab: t.id } as Target })), ...EXTRA.filter((e) => !('tab' in e.to) || tabs.some((t) => t.id === (e.to as { tab: string }).tab))]
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean)
  const hits = terms.length ? all.filter((e) => terms.every((w) => `${e.label} ${e.words}`.toLowerCase().includes(w))).slice(0, 8) : []
  return (
    <div className="screen-search">
      <input className="input small" placeholder="🔍 Find a screen" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setQ('')} />
      {hits.length > 0 && (
        <div className="search-hits">
          {hits.map((h) => (
            <button
              key={`${h.where}-${h.label}`}
              className="btn small ghost"
              onClick={() => {
                go(h.to)
                setQ('')
              }}
            >
              {h.label} <span className="muted small">· {h.where}</span>
            </button>
          ))}
        </div>
      )}
      {terms.length > 0 && !hits.length && <div className="search-hits muted small">Nothing matches.</div>}
    </div>
  )
}
