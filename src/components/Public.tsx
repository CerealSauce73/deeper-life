import { useState } from 'react'
import { AmountPick } from './AmountPick'
import {
  FOCUSES,
  NAMING,
  PAYOUT_RATES,
  PLEDGE_YEARS,
  STAFFING,
  focusOf,
  givingPledgeProblem,
  namedFor,
  namingProblem,
  payoutOf,
  pledgeProgress,
  staffOf,
  type Focus,
  type FoundationStaff,
  type Institution,
} from '../game/giving'
import { adultKids } from '../game/heirs'
import { CAUSES, GIFT_AMOUNTS, NAMING_GIFT, type Cause } from '../game/fame'
import { LOBBY_COST, OFFICES, PARTIES, campaignProblem, lobbyingProblem, partyInPower, regulationCut, winChance } from '../game/politics'
import { ESTATE_EXEMPTION, TRUST_COST, incomeTaxSaving, irsOdds } from '../game/tax'
import { capitalGainsRate, estateRate } from '../game/places'
import { planEstate } from '../game/legacy'
import type { OfficeKind, Party } from '../game/types'
import { fmtMoney } from '../game/util'
import { compact, pct, type ScreenProps } from './format'
import { WillEditor } from './Legacy'
import { Btn, ConfirmBtn } from './ui'

const OFFSHORE_AMOUNTS = [100_000, 1_000_000, 10_000_000, 100_000_000]
const FOUNDATION_AMOUNTS = [1_000_000, 10_000_000, 100_000_000, 1_000_000_000]
const PARTY_GIFTS = [10_000, 100_000, 1_000_000, 10_000_000]

const AmountSelect = AmountPick

export function Giving(props: ScreenProps) {
  const { game } = props
  const [amount, setAmount] = useState(100_000)
  const [fund, setFund] = useState(1_000_000)
  const f = game.foundation
  return (
    <>
      <p className="muted small">
        Giving makes you happier and improves your public image. About a quarter of every gift comes back as a tax deduction. Gifts of {compact(NAMING_GIFT)} or more to a hospital, university, museum
        or scholarship fund put your name on it.
      </p>
      <div className="button-wrap">
        <span className="small">Gift size</span>
        <AmountSelect amounts={GIFT_AMOUNTS} value={amount} onChange={setAmount} />
      </div>
      <ul className="lux-grid">
        {(Object.keys(CAUSES) as Cause[]).map((c) => (
          <li key={c} className="re-card">
            <h4>{CAUSES[c].name}</h4>
            {CAUSES[c].building && <p className="muted small">Naming gift: {CAUSES[c].building.toLowerCase()}</p>}
            <Btn {...props} action={{ type: 'donate', cause: c, amount }} disabled={game.character.age < 16 || game.money < amount} primary>
              Give {compact(amount)}
            </Btn>
          </li>
        ))}
      </ul>
      <NamingGifts {...props} />
      {game.named.length > 0 && (
        <>
          <h4>Your name on things</h4>
          <ul className="small">
            {game.named.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </>
      )}
      {(game.pledges ?? []).length > 0 && (
        <p className="small">
          Pledges still to pay: {(game.pledges ?? []).map((p) => `${compact(p.yearly)}/yr for ${p.yearsLeft} more year${p.yearsLeft === 1 ? '' : 's'} (${p.name})`).join('; ')}. Miss one and they take
          your name off.
        </p>
      )}
      <h4>Family foundation</h4>
      {f ? <FoundationPanel {...props} /> : <p className="muted small">A foundation invests its money and gives part of it away every year, forever. It starts at {compact(1_000_000)}.</p>}
      <div className="button-wrap">
        <AmountSelect amounts={FOUNDATION_AMOUNTS} value={fund} onChange={setFund} />
        {f ? (
          <Btn {...props} action={{ type: 'fund_foundation', amount: fund }} disabled={game.money < fund}>
            Add to the foundation
          </Btn>
        ) : (
          <Btn {...props} action={{ type: 'start_foundation', amount: fund }} disabled={game.character.age < 21 || game.money < fund} primary>
            Start a foundation
          </Btn>
        )}
      </div>
      <GivingPledge {...props} />
    </>
  )
}

function NamingGifts(props: ScreenProps) {
  const { game } = props
  const [inst, setInst] = useState<Institution>('university')
  const [tier, setTier] = useState(2)
  const [pledge, setPledge] = useState(true)
  const tiers = NAMING[inst].tiers
  const t = Math.min(tier, tiers.length - 1)
  const why = namingProblem(game, inst, t, pledge)
  return (
    <>
      <h4>Put your name on it</h4>
      <p className="muted small">Real naming gifts at real prices. Most big gifts are pledged and paid over {PLEDGE_YEARS} years.</p>
      <div className="button-wrap">
        <select className="select small" value={inst} onChange={(e) => setInst(e.target.value as Institution)}>
          {(Object.keys(NAMING) as Institution[]).map((k) => (
            <option key={k} value={k}>
              {NAMING[k].label}
            </option>
          ))}
        </select>
        <select className="select small" value={t} onChange={(e) => setTier(Number(e.target.value))}>
          {tiers.map((x, i) => (
            <option key={i} value={i}>
              {compact(x.cost)}: {namedFor(game, x)}
            </option>
          ))}
        </select>
        <select className="select small" value={pledge ? 'pledge' : 'now'} onChange={(e) => setPledge(e.target.value === 'pledge')}>
          <option value="pledge">Pledge over {PLEDGE_YEARS} years</option>
          <option value="now">Pay it all now</option>
        </select>
        <Btn {...props} action={{ type: 'naming_gift', institution: inst, tier: t, pledge }} disabled={!!why} primary>
          Give
        </Btn>
      </div>
      {why && <p className="muted small">{why}</p>}
    </>
  )
}

function FoundationPanel(props: ScreenProps) {
  const { game, run, locked } = props
  const f = game.foundation!
  const focus = FOCUSES[focusOf(f)]
  const kids = adultKids(game).filter((k) => !(f.board ?? []).includes(k.id))
  return (
    <>
      <p className="small">
        <strong>{f.name}</strong> holds {fmtMoney(f.endowment)} and has given away {fmtMoney(f.granted)}
        {f.impact ? `: about ${f.impact.toLocaleString('en-US')} ${focus.unit}` : ''}.
        {(f.board ?? []).length > 0 &&
          ` Board: ${(f.board ?? [])
            .map((id) => game.family.find((r) => r.id === id)?.firstName)
            .filter(Boolean)
            .join(', ')}.`}
      </p>
      <div className="button-wrap">
        <select className="select small" value={focusOf(f)} disabled={locked} onChange={(e) => run({ type: 'foundation_set', focus: e.target.value as Focus })}>
          {(Object.keys(FOCUSES) as Focus[]).map((k) => (
            <option key={k} value={k}>
              Focus: {FOCUSES[k].label}
            </option>
          ))}
        </select>
        <select className="select small" value={payoutOf(f)} disabled={locked} onChange={(e) => run({ type: 'foundation_set', payout: Number(e.target.value) })}>
          {PAYOUT_RATES.map((p) => (
            <option key={p} value={p}>
              Give {Math.round(p * 100)}% a year{p === 0.05 ? ' (legal minimum)' : ''}
            </option>
          ))}
        </select>
        <select className="select small" value={staffOf(f)} disabled={locked} onChange={(e) => run({ type: 'foundation_set', staff: e.target.value as FoundationStaff })}>
          {(Object.keys(STAFFING) as FoundationStaff[]).map((k) => (
            <option key={k} value={k}>
              {STAFFING[k].label}
              {STAFFING[k].cost ? ` (${Math.round(STAFFING[k].cost * 1000) / 10}% a year)` : ''}
            </option>
          ))}
        </select>
        {kids.map((k) => (
          <Btn key={k.id} {...props} action={{ type: 'foundation_board', personId: k.id }}>
            Put {k.firstName} on the board
          </Btn>
        ))}
      </div>
      <p className="muted small">{focus.blurb} A professional staff costs more but does more good with every dollar. Giving more than 5% shrinks the endowment but builds goodwill faster.</p>
    </>
  )
}

function GivingPledge(props: ScreenProps) {
  const { game } = props
  const gp = game.givingPledge
  const p = pledgeProgress(game)
  return (
    <>
      <h4>The Giving Pledge</h4>
      {gp ? (
        <p className="small">
          Signed at {gp.age}. You've given {fmtMoney(p.given)} in this life ({Math.round(p.share * 100)}% of your fortune), and your will leaves {Math.round(p.will * 100)}% to charity.{' '}
          {p.onTrack ? <span className="positive">On track.</span> : <span className="negative">Falling behind. The press checks every five years.</span>}
        </p>
      ) : (
        <>
          <p className="muted small">A public promise to give away most of your wealth, in life or in your will. A big boost to your image, but the press will hold you to it.</p>
          <Btn {...props} action={{ type: 'giving_pledge' }} disabled={!!givingPledgeProblem(game)} title={givingPledgeProblem(game) ?? undefined}>
            Sign the Giving Pledge
          </Btn>
        </>
      )}
      <p className="muted small">Lifetime giving: {fmtMoney(game.givenTotal ?? 0)}.</p>
    </>
  )
}

/** Trust and will, shown with taxes and on the Family tab. */
export function TrustAndWill(props: ScreenProps) {
  const { game } = props
  return (
    <div className="info-card span-2">
      <h4>Estate planning</h4>
      <p className="small">
        When you die, everything above {compact(ESTATE_EXEMPTION)} is taxed at {pct(estateRate(game))}. Gifts to charity in your will are tax-free.
      </p>
      {game.trust ? (
        <p className="small positive">You have a family trust. Your heirs pay much less estate tax and skip probate court.</p>
      ) : (
        <Btn {...props} action={{ type: 'set_trust' }} disabled={game.character.age < 21 || game.money < TRUST_COST} primary>
          Set up a family trust ({compact(TRUST_COST)})
        </Btn>
      )}

      <WillEditor {...props} />
    </div>
  )
}

/** Money > Taxes: what you pay, and offshore. Wills, trusts and the estate plan are on People > Family. */
export function TaxesPanel(props: ScreenProps & { goTo?: (tab: string) => void }) {
  return (
    <div className="panel-grid">
      <div className="info-card span-2">
        <h4>Taxes</h4>
        <Taxes {...props} />
      </div>
      <div className="info-card span-2">
        <h4>Estate planning</h4>
        {props.game.dynasty?.office ? (
          <>
            <p className="muted small">Your family office runs your will, trusts and estate plan, on Money → Family office.</p>
            <button className="btn small" onClick={() => props.goTo?.('familyoffice')}>
              Open Family office
            </button>
          </>
        ) : (
          <>
            <p className="muted small">Your will, family trust and estate plan are with your family, on People → Family.</p>
            <button className="btn small" onClick={() => props.goTo?.('family')}>
              Open Family
            </button>
          </>
        )}
      </div>
    </div>
  )
}

export function Taxes(props: ScreenProps) {
  const { game } = props
  const [amount, setAmount] = useState(1_000_000)
  const o = game.offshore
  const estate = planEstate(game)
  return (
    <>
      <div className="ratio-grid">
        <div>
          <span className="muted small">Taxes paid last year</span>
          <strong>{fmtMoney(game.lastYear.taxes ?? 0)}</strong>
        </div>
        <div>
          <span className="muted small">Income tax you avoid</span>
          <strong>{pct(incomeTaxSaving(game))}</strong>
        </div>
        <div>
          <span className="muted small">Capital gains rate</span>
          <strong>{pct(capitalGainsRate(game) * (1 - incomeTaxSaving(game)), 1)}</strong>
        </div>
        <div>
          <span className="muted small">Estate tax if you died today</span>
          <strong>{fmtMoney(estate.tax)}</strong>
        </div>
      </div>
      <p className="muted small">
        Selling stocks, companies, property or collectibles for more than you paid costs {pct(capitalGainsRate(game), 1)} of the gain where you live (your home gets the first $250K free). An
        accountant cuts both income and gains tax.
      </p>

      <h4>Offshore accounts</h4>
      <p className="muted small">
        Money in the Caymans earns a little interest and stays out of sight. Routing your income through shell companies cuts your income tax a lot more. Both are risky: if the IRS finds out, it takes
        half and fines you, and big cases end in prison. An elite accountant hides things better.
      </p>
      <p className="small">
        Offshore: <strong>{fmtMoney(o.balance)}</strong>
        {o.balance > 0 && <> · Chance the IRS finds it this year: {pct(irsOdds(game))}</>}
        {game.flags.tax_evasion && <span className="negative"> · Caught once already</span>}
      </p>
      <div className="button-wrap">
        <AmountSelect amounts={OFFSHORE_AMOUNTS} value={amount} onChange={setAmount} />
        <Btn {...props} action={{ type: 'move_offshore', amount }} disabled={game.character.age < 21 || game.money < amount}>
          Wire offshore
        </Btn>
        <Btn {...props} action={{ type: 'bring_home' }} disabled={o.balance <= 0}>
          Bring it all home (2% fee)
        </Btn>
      </div>
      <label className="check small">
        <input type="checkbox" checked={o.routing} disabled={props.locked || o.balance <= 0} onChange={(e) => props.run({ type: 'set_routing', on: e.target.checked })} />
        Route my income through shell companies
      </label>
    </>
  )
}

export function Politics(props: ScreenProps) {
  const { game } = props
  const p = game.politics
  const [gift, setGift] = useState(100_000)
  const [kind, setKind] = useState<OfficeKind>('mayor')
  const [budget, setBudget] = useState(OFFICES.mayor.cost)
  const power = partyInPower(game)
  const problem = campaignProblem(game, kind)
  const adult = game.character.age >= 18
  return (
    <>
      <p className="small">
        {power ? `The ${PARTIES[power].name} is in power.` : 'The next national election is coming up.'} {p.party ? `You're a member of the ${PARTIES[p.party].name}.` : "You're an independent."}{' '}
        Influence {p.influence}/100.
        {regulationCut(game) > 0 && <span className="positive"> Friendly laws cut your companies' costs by {pct(regulationCut(game), 1)}.</span>}
      </p>
      <ul className="lux-grid">
        {(Object.keys(PARTIES) as Party[]).map((id) => (
          <li key={id} className={`re-card${p.party === id ? ' owned' : ''}`}>
            <h4>{PARTIES[id].name}</h4>
            <p className="muted small">{PARTIES[id].blurb}</p>
            {p.party === id ? (
              <Btn {...props} action={{ type: 'join_party', party: null }}>
                Leave
              </Btn>
            ) : (
              <Btn {...props} action={{ type: 'join_party', party: id }} disabled={!adult}>
                Join
              </Btn>
            )}
          </li>
        ))}
      </ul>
      <div className="button-wrap">
        <AmountSelect amounts={PARTY_GIFTS} value={gift} onChange={setGift} />
        <Btn {...props} action={{ type: 'party_donation', amount: gift }} disabled={!p.party || game.money < gift}>
          Donate to your party
        </Btn>
        <Btn {...props} action={{ type: 'set_lobbying', on: !p.lobbying }} disabled={!p.lobbying && !!lobbyingProblem(game)} title={p.lobbying ? undefined : (lobbyingProblem(game) ?? undefined)}>
          {p.lobbying ? 'Fire your lobbyists' : `Hire lobbyists (${compact(LOBBY_COST)}/yr)`}
        </Btn>
      </div>
      <p className="muted small">Lobbyists win your companies lighter rules and lower costs, and build influence, but the press loves a lobbying scandal.</p>

      <h4>Elected office</h4>
      {p.office ? (
        <>
          <p className="small">
            You are <strong>{OFFICES[p.office.kind].title.toLowerCase()}</strong> (term {p.office.terms}, up for re-election at {p.office.until}). The job pays{' '}
            {fmtMoney(OFFICES[p.office.kind].salary)} a year and takes most of your time.
          </p>
          <ConfirmBtn {...props} action={{ type: 'resign' }} confirm="Yes, resign">
            Resign
          </ConfirmBtn>
        </>
      ) : p.campaign ? (
        <p className="small">
          You're running for {OFFICES[p.campaign.kind].title.toLowerCase()} with {fmtMoney(p.campaign.budget)}. Voters decide at your next birthday. Chance of winning about{' '}
          {pct(winChance(game, p.campaign.kind, p.campaign.budget))}.
        </p>
      ) : (
        <>
          <p className="muted small">
            You need to be known to win: fame comes from wealth, a public company, your toys, gifts and buildings. A party, money and a good image help. Holding office means a job (and stepping back
            from your companies).
          </p>
          <div className="button-wrap">
            <select
              className="select small"
              value={kind}
              onChange={(e) => {
                const k = e.target.value as OfficeKind
                setKind(k)
                setBudget(OFFICES[k].cost)
              }}
            >
              {(Object.keys(OFFICES) as OfficeKind[]).map((k) => (
                <option key={k} value={k}>
                  {OFFICES[k].title} (age {OFFICES[k].minAge}+, fame {OFFICES[k].minFame}+)
                </option>
              ))}
            </select>
            <AmountSelect amounts={[0.2, 0.5, 1, 2, 4].map((x) => OFFICES[kind].cost * x)} value={budget} onChange={setBudget} />
            <Btn {...props} action={{ type: 'run_for_office', office: kind, budget }} disabled={!!problem || game.money < budget} primary>
              Announce your campaign
            </Btn>
          </div>
          <p className="muted small">{problem ?? `Chance of winning about ${pct(winChance(game, kind, budget))}.`}</p>
        </>
      )}
      {p.held.length > 0 && <p className="muted small">Offices you've held: {p.held.map((k) => OFFICES[k].title).join(', ')}.</p>}
    </>
  )
}
