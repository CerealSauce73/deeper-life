import { useState } from 'react'
import { fameLabel, fameSources, imageLabel } from '../game/fame'
import { FEED_MIN_AGE, GEAR_COST, MONETIZE_AT, PLATFORMS, POSTS, VERIFIED_AT, feedOf, joinProblem, totalFollowers, type Platform, type PostKind } from '../game/feed'
import { netWorth } from '../game/money'
import { count, compact } from './format'
import { Bar, Btn } from './ui'
import type { PanelProps } from './Panels'

/** One fame score for everything you do, and what's feeding it. */
export function FameCard({ game }: PanelProps) {
  const r = game.renown
  const sources = fameSources(game, netWorth(game))
  return (
    <div className="info-card">
      <h4>Fame</h4>
      <div className="stat-head small">
        <span>{fameLabel(r.fame)}</span>
        <span className="muted">{r.fame}/100</span>
      </div>
      <Bar value={r.fame} kind="fame" />
      <div className="stat-head small">
        <span>Public image: {imageLabel(r.image)}</span>
        <span className="muted">{r.image}/100</span>
      </div>
      <Bar value={r.image} />
      {sources.length ? (
        <ul className="fame-sources small">
          {sources.map((x) => (
            <li key={x.label}>
              <span>{x.label}</span>
              <span className="muted">+{x.points}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">Nobody knows your name yet. Fame comes from followers, fans, sports, office, wealth and heroics, and it fades when you go quiet.</p>
      )}
      {r.fame >= 30 && <p className="muted small">At this level fans recognize you{r.fame >= 45 ? ', paparazzi follow you' : ''}{r.fame >= 55 ? ' and stalkers are a risk' : ''}.</p>}
    </div>
  )
}

function PlatformCard(props: PanelProps & { p: Platform }) {
  const { game, p } = props
  const f = feedOf(game)
  const a = f?.accounts[p]
  const def = PLATFORMS[p]
  const kinds = (Object.keys(POSTS) as PostKind[]).filter((k) => k !== 'charity' || game.character.age >= 16)
  const [kind, setKind] = useState<PostKind>(def.best[0])
  return (
    <li className={`re-card${a ? ' owned' : ''}`}>
      <h4>{def.name}</h4>
      <p className="muted small">{def.blurb}</p>
      {a ? (
        <>
          <p className="small">
            <strong>{count(a.followers)}</strong> followers · {a.posts} posts
          </p>
          <p className="muted small">Best for: {def.best.map((k) => POSTS[k].label.toLowerCase()).join(', ')}</p>
          <div className="button-wrap">
            <select className="select small" value={kind} onChange={(e) => setKind(e.target.value as PostKind)}>
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {POSTS[k].label}
                  {def.best.includes(k) ? ' ★' : ''}
                </option>
              ))}
            </select>
            <Btn {...props} action={{ type: 'feed_post', platform: p, kind }} primary>
              Post
            </Btn>
            <Btn {...props} action={{ type: 'feed_delete', platform: p }}>
              Delete account
            </Btn>
          </div>
        </>
      ) : (
        <Btn {...props} action={{ type: 'feed_join', platform: p }} disabled={!!joinProblem(game, p)} title={joinProblem(game, p) ?? undefined}>
          Make an account
        </Btn>
      )}
    </li>
  )
}

export function SocialPanel(props: PanelProps) {
  const { game } = props
  const f = feedOf(game)
  const total = totalFollowers(game)
  const age = game.character.age
  return (
    <div className="panel-grid">
      <div className="info-card">
        <h4>{f ? `${f.handle}${f.verified ? ' ✓' : ''}` : 'Social media'}</h4>
        {age < FEED_MIN_AGE ? (
          <p className="muted small">You can make accounts at {FEED_MIN_AGE}.</p>
        ) : (
          <>
            <p className="small">
              <strong>{count(total)}</strong> followers across your accounts{f?.virals ? ` · ${f.virals} viral hit${f.virals > 1 ? 's' : ''}` : ''}
            </p>
            <p className="muted small">
              {total >= MONETIZE_AT ? `Creator pay last year: ${compact(f?.earned ?? 0)}. ` : `Platforms start paying at ${count(MONETIZE_AT)} followers. `}
              {total < VERIFIED_AT ? `Verified at ${count(VERIFIED_AT)}.` : 'Brands pay you for sponsored posts.'}
            </p>
            <p className="muted small">Post once a year on each platform. Matching the post to the platform (★) works best. Hot takes and pranks spread fast but can backfire.</p>
            <div className="button-wrap">
              {f && !f.gear && (
                <Btn {...props} action={{ type: 'feed_gear' }} disabled={game.money < GEAR_COST}>
                  Buy camera gear ({compact(GEAR_COST)})
                </Btn>
              )}
            </div>
          </>
        )}
      </div>
      <FameCard {...props} />
      {age >= FEED_MIN_AGE && (
        <ul className="lux-grid span-2">
          {(Object.keys(PLATFORMS) as Platform[]).map((p) => (
            <PlatformCard key={p} {...props} p={p} />
          ))}
        </ul>
      )}
    </div>
  )
}
