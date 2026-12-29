import { useState } from 'react'
import { Rename } from './Rename'
import { AmountPick } from './AmountPick'
import {
  CHALLENGES,
  FIELDS,
  FUNDRAISING,
  NP_TYPES,
  SPENDING,
  SPINOUT_CHECKS,
  foundProblem,
  giftDeduction,
  nonprofitsOf,
  npNameIdea,
  prizeProblem,
  programProblem,
  royaltyPrice,
  type Challenge,
  type Field,
  type Fundraising,
  type Nonprofit,
  type NpType,
  type Spending,
  titleCase,
} from '../game/nonprofit'
import { compact, pct, type ScreenProps } from './format'
import { Bar, Btn, Dice } from './ui'

const AMOUNTS = [1e6, 5e6, 10e6, 25e6, 50e6, 100e6, 250e6, 500e6, 1e9, 2.5e9, 5e9, 10e9]
const GIFTS = [1e6, 10e6, 50e6, 100e6, 500e6, 1e9]

/** Nonprofits you found and chair, their research, and the prizes you put up. */
export function Nonprofits(props: ScreenProps) {
  const { game } = props
  const np = nonprofitsOf(game)
  return (
    <>
      <p className="muted small">
        Found a research institute, a cancer center, a university, a museum, a think tank or a disease foundation. Nobody owns a nonprofit: the money you put in is gone from your net worth for good,
        and you get an income tax deduction (up to 60% of your income). You chair the board and decide what it works on. Research can make breakthroughs: drugs get licensed for royalties, new
        technology spins out into startups you can back, and great science can win a Nobel.
      </p>
      {np.orgs.map((o) => (
        <OrgCard key={o.id} {...props} o={o} />
      ))}
      <FoundForm {...props} />
      {np.spinouts.length > 0 && <Spinouts {...props} />}
      <Prizes {...props} />
    </>
  )
}

function FoundForm(props: ScreenProps) {
  const { game } = props
  const [type, setType] = useState<NpType>('research_institute')
  const t = NP_TYPES[type]
  const [field, setField] = useState<Field | ''>(t.fields[0] ?? '')
  const [amount, setAmount] = useState(t.min)
  const [name, setName] = useState('')
  const f = field || undefined
  const why = foundProblem(game, type, amount, f)
  const pickType = (k: NpType) => {
    setType(k)
    setField(NP_TYPES[k].fields[0] ?? '')
    setAmount((a) => Math.max(a, NP_TYPES[k].min))
  }
  return (
    <div className="info-card span-2">
      <h4>Found a nonprofit</h4>
      <ul className="small">
        {(Object.keys(NP_TYPES) as NpType[]).map((k) => (
          <li key={k}>
            <strong>{NP_TYPES[k].label}</strong> ({NP_TYPES[k].example}), from {compact(NP_TYPES[k].min)}: {NP_TYPES[k].blurb}
          </li>
        ))}
      </ul>
      <div className="button-wrap">
        <select className="select small" value={type} onChange={(e) => pickType(e.target.value as NpType)}>
          {(Object.keys(NP_TYPES) as NpType[]).map((k) => (
            <option key={k} value={k}>
              {NP_TYPES[k].label}
            </option>
          ))}
        </select>
        {t.fields.length > 0 && (
          <select className="select small" value={field} onChange={(e) => setField(e.target.value as Field)}>
            {t.fields.map((k) => (
              <option key={k} value={k}>
                First program: {FIELDS[k].label}
              </option>
            ))}
          </select>
        )}
        <AmountPick amounts={AMOUNTS.filter((a) => a >= t.min)} value={amount} onChange={setAmount} />
        <input className="input small" placeholder={`The ${game.character.lastName} ${titleCase(t.label)}`} value={name} maxLength={50} onChange={(e) => setName(e.target.value)} />
        <Dice onPick={() => setName(npNameIdea(game, type, f))} />
        <Btn {...props} action={{ type: 'np_found', npType: type, name, amount, field: f }} disabled={!!why} title={why ?? undefined} primary>
          Found it
        </Btn>
      </div>
      <p className="muted small">{why ?? `Your deduction: about ${compact(giftDeduction(game, amount))} off this year's income tax.`}</p>
    </div>
  )
}

function OrgCard(props: ScreenProps & { o: Nonprofit }) {
  const { game, run, locked, o } = props
  const t = NP_TYPES[o.type]
  const [gift, setGift] = useState(10e6)
  const free = t.fields.filter((f) => !o.programs.some((p) => p.field === f))
  const [newField, setNewField] = useState<Field | ''>(free[0] ?? '')
  const pick = newField && free.includes(newField) ? newField : free[0]
  const pharmas = game.businesses.filter((b) => b.type === 'pharma' && !b.parentId)
  const ly = o.lastYear
  return (
    <div className="info-card span-2">
      <h4>
        {o.name} <Rename {...props} kind="nonprofit" id={o.id} current={o.name} idea="nonprofit" />{' '}
        <span className="muted small">
          · {t.label}, since age {o.since}
        </span>
      </h4>
      <p className="small">
        Endowment <strong>{compact(o.endowment)}</strong> · reputation {o.rating}/100 · you've given {compact(o.given)}
      </p>
      <Bar value={o.rating} />
      {ly.spent > 0 && (
        <p className="muted small">
          Last year: investments {ly.returns >= 0 ? 'made' : 'lost'} {compact(Math.abs(ly.returns))}, donors gave {compact(ly.raised)}
          {ly.grants ? `, government grants added ${compact(ly.grants)}` : ''}
          {ly.royalties ? `, royalties paid ${compact(ly.royalties)}` : ''}. It spent {compact(ly.spent)} on its work.
        </p>
      )}
      <div className="button-wrap">
        <select className="select small" value={o.spending} disabled={locked} onChange={(e) => run({ type: 'np_set', id: o.id, spending: e.target.value as Spending })}>
          {(Object.keys(SPENDING) as Spending[]).map((k) => (
            <option key={k} value={k}>
              Spending: {SPENDING[k].label}
            </option>
          ))}
        </select>
        <select className="select small" value={o.fundraising} disabled={locked} onChange={(e) => run({ type: 'np_set', id: o.id, fundraising: e.target.value as Fundraising })}>
          {(Object.keys(FUNDRAISING) as Fundraising[]).map((k) => (
            <option key={k} value={k}>
              Fundraising: {FUNDRAISING[k].label}
            </option>
          ))}
        </select>
        <AmountPick amounts={GIFTS} value={gift} onChange={setGift} />
        <Btn {...props} action={{ type: 'np_give', id: o.id, amount: gift }} disabled={game.money < gift}>
          Give
        </Btn>
      </div>
      <p className="muted small">
        {SPENDING[o.spending].blurb} {FUNDRAISING[o.fundraising].blurb}
        {o.fundraising === 'campaign' && o.rating < 50 ? ' Its reputation is too low for a campaign to work well yet.' : ''}
      </p>

      {t.fields.length > 0 && (
        <>
          <h5>Research programs</h5>
          {o.programs.length === 0 && <p className="muted small">No programs yet.</p>}
          <ul className="small plain-list">
            {o.programs.map((p) => (
              <li key={p.id}>
                <strong>{FIELDS[p.field].label}</strong>, led by {p.lead.name} (skill {p.lead.skill}) · {compact(p.funding)} last year
                {p.breakthroughs ? ` · ${p.breakthroughs} breakthrough${p.breakthroughs === 1 ? '' : 's'}` : ''}
                <div className="muted">{FIELDS[p.field].blurb}</div>
                <Bar value={p.progress} kind="mid" />
                <div className="button-wrap">
                  <span className="muted">Next breakthrough: {Math.round(p.progress)}% of the way</span>
                  <select className="select small" value={p.weight} disabled={locked} onChange={(e) => run({ type: 'np_program_set', id: o.id, programId: p.id, weight: Number(e.target.value) })}>
                    <option value={1}>Small share of the budget</option>
                    <option value={2}>Normal share</option>
                    <option value={3}>Big share</option>
                  </select>
                  <Btn {...props} action={{ type: 'np_program_set', id: o.id, programId: p.id, weight: null }} danger>
                    Wind down
                  </Btn>
                </div>
              </li>
            ))}
          </ul>
          {pick && (
            <div className="button-wrap">
              <select className="select small" value={pick} onChange={(e) => setNewField(e.target.value as Field)}>
                {free.map((k) => (
                  <option key={k} value={k}>
                    {FIELDS[k].label}
                  </option>
                ))}
              </select>
              <Btn {...props} action={{ type: 'np_program', id: o.id, field: pick }} disabled={!!programProblem(game, o.id, pick)} title={programProblem(game, o.id, pick) ?? undefined}>
                Start a program
              </Btn>
            </div>
          )}
        </>
      )}

      {o.assets.length > 0 && (
        <>
          <h5>Breakthroughs</h5>
          <ul className="small plain-list">
            {o.assets.map((a) => (
              <li key={a.id}>
                <strong>{a.name}</strong> ({FIELDS[a.field].label.toLowerCase()}) · could sell {compact(a.peak)} a year ·{' '}
                {a.status === 'open' && (
                  <>
                    waiting for a licensee.{' '}
                    <Btn {...props} action={{ type: 'np_license', id: o.id, assetId: a.id, to: 'pharma' }} primary>
                      License to big pharma
                    </Btn>{' '}
                    {pharmas.map((b) => (
                      <Btn
                        key={b.id}
                        {...props}
                        action={{ type: 'np_license', id: o.id, assetId: a.id, to: b.id }}
                        disabled={b.cash < a.peak * 0.03}
                        title={`Costs ${b.name} ${compact(a.peak * 0.03)} up front`}
                      >
                        License to {b.name}
                      </Btn>
                    ))}
                  </>
                )}
                {a.status === 'licensed' && (
                  <>
                    licensed to {a.licensee} for a {pct(a.royalty ?? 0, 1)} royalty
                    {(a.lag ?? 0) > 0 ? `, in trials for ${a.lag} more year${a.lag === 1 ? '' : 's'}` : `, selling ${compact(a.sales ?? 0)} a year, ${Math.max(0, a.patent ?? 0)} years of patent left`}
                    .{' '}
                    <Btn {...props} action={{ type: 'np_sell_royalty', id: o.id, assetId: a.id }}>
                      Sell the royalty for {compact(royaltyPrice(a))}
                    </Btn>
                  </>
                )}
                {a.status === 'sold' && <span className="muted">royalty sold or ended.</span>}
                {a.status === 'spun' && <span className="muted">spun out into a startup.</span>}
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="button-wrap">
        <Btn {...props} action={{ type: 'np_perks', id: o.id }} danger disabled={o.endowment < 1e6}>
          Bill it for your personal costs
        </Btn>
        <span className="muted small">Self-dealing. The IRS fines it at twice the amount when it finds out, and the papers love the story.</span>
      </div>
    </div>
  )
}

function Spinouts(props: ScreenProps) {
  const { game } = props
  const [check, setCheck] = useState(SPINOUT_CHECKS[1])
  return (
    <div className="info-card span-2">
      <h4>Startups from your breakthroughs</h4>
      <p className="muted small">They're raising their first round now. Offers last two years.</p>
      <div className="button-wrap">
        <AmountPick amounts={SPINOUT_CHECKS} value={check} onChange={setCheck} />
      </div>
      <ul className="small plain-list">
        {nonprofitsOf(game).spinouts.map((sp) => (
          <li key={sp.id}>
            <strong>{sp.name}</strong>, from {sp.from}, at a {compact(sp.valuation)} valuation{' '}
            <Btn {...props} action={{ type: 'np_spinout', spinId: sp.id, amount: check }} disabled={game.money < check || check > sp.valuation * 0.3}>
              Invest {compact(check)}
            </Btn>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Prizes(props: ScreenProps) {
  const { game } = props
  const running = nonprofitsOf(game).prizes
  return (
    <div className="info-card span-2">
      <h4>Prize challenges</h4>
      <p className="muted small">
        Put up a prize, like the XPRIZE: teams around the world race to win it. You pay 15% to run it now, and the purse only if someone wins within ten years. A win makes you famous and the winners
        start a company you can back. Teams usually spend far more than the purse trying.
      </p>
      {running.length > 0 && (
        <ul className="small">
          {running.map((p) => (
            <li key={p.id}>
              <strong>{CHALLENGES[p.challenge].label}</strong>: {compact(p.purse)} purse, {p.teams} teams competing, {Math.max(0, 10 - (game.character.age - p.since))} years left
            </li>
          ))}
        </ul>
      )}
      <ul className="small plain-list">
        {(Object.keys(CHALLENGES) as Challenge[])
          .filter((c) => !running.some((p) => p.challenge === c))
          .map((c) => {
            const why = prizeProblem(game, c)
            return (
              <li key={c}>
                <strong>{CHALLENGES[c].label}</strong> · {compact(CHALLENGES[c].purse)} purse · <span className="muted">{CHALLENGES[c].blurb}</span>{' '}
                <Btn {...props} action={{ type: 'np_prize', challenge: c }} disabled={!!why} title={why ?? undefined}>
                  Put it up
                </Btn>
              </li>
            )
          })}
      </ul>
    </div>
  )
}
