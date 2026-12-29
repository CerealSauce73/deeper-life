import { PortfolioPanel } from './Portfolio'
import { ExportLife } from './Transfer'
import { ScreenSearch } from './ScreenSearch'
import { FamilyOfficePanel } from './FamilyOffice'
import { Places } from './Places'
import { cityOf } from '../game/places'
import { useEffect, useMemo, useRef, useState } from 'react'
import { occupation } from '../game/careers'
import { inPrison } from '../game/crime'
import { RecapDialog } from './Recap'
import { act, ageDown, ageUp, canAgeDown, canAgeUp, cheat, choose, continueAs, reroll, type Action } from '../game/engine'
import type { Cheat } from '../game/sandbox'
import { EVENTS_BY_ID } from '../game/events'
import { netWorth } from '../game/money'
import { RELATION_LABELS } from '../game/relationships'
import { SLOT_COUNT, deleteSlot, listSlots, saveToSlot } from '../game/save'
import type { GameState, LogEntry, StatKey } from '../game/types'
import { fmtMoney } from '../game/util'
import { BusinessScreen } from './BusinessScreen'
import { RealEstate } from './RealEstate'
import { SandboxDialog } from './Sandbox'
import { Succession } from './Legacy'
import { CrimePanel } from './Crime'
import { TravelPanel } from './Travel'
import { NetworkPanel } from './Network'
import { CompaniesPanel } from './Companies'
import { Underworld, UnderworldPanel, type UnderworldView } from './Underworld'
import { Lifestyle, RenownBars, type LifestyleView } from './Lifestyle'
import { LicensesPanel } from './Licenses'
import { ActivitiesPanel, BusinessPanel, LifestylePanel, MoneyPanel, PeoplePanel, SchoolPanel, WorkPanel, type PanelProps } from './Panels'
import { TaxesPanel } from './Public'
import { ShowbizPanel, SportsPanel } from './Careers'
import { YouthProgramsPanel } from './YouthPrograms'
import { CasinoPanel } from './Casino'
import { InboxPanel } from './Inbox'
import { unreadCount } from '../game/inbox'
import { HealthPanel } from './Health'
import { EconomyPanel } from './Economy'
import { HobbiesPanel, PetsPanel } from './Everyday'
import { NetWorthPanel } from './NetWorth'
import { SocialPanel } from './Social'
import { LegalPanel, MilitaryPanel, PoliticsPanel } from './Civic'
import { FamilyPanel, RetirementPanel } from './Family'
import { openCases } from '../game/courts'
import { dismissNotice, knownConditions, noticesOf } from '../game/health'

interface Props {
  game: GameState
  setGame: (s: GameState) => void
  onNewLife: () => void
  onMenu: () => void
}

const STAT_LABELS: Record<StatKey, string> = {
  health: 'Health',
  happiness: 'Happiness',
  smarts: 'Smarts',
  looks: 'Looks',
}

const money = fmtMoney

type Tab =
  | 'activities'
  | 'hobbies'
  | 'pets'
  | 'health'
  | 'school'
  | 'work'
  | 'military'
  | 'licenses'
  | 'showbiz'
  | 'sports'
  | 'money'
  | 'networth'
  | 'economy'
  | 'portfolio'
  | 'familyoffice'
  | 'youthsports'
  | 'retirement'
  | 'business'
  | 'casino'
  | 'lifestyle'
  | 'social'
  | 'politics'
  | 'taxes'
  | 'legal'
  | 'underworld'
  | 'crime'
  | 'travel'
  | 'people'
  | 'family'
  | 'network'
  | 'companies'
  | 'inbox'
const JAIL_TABS: Tab[] = ['crime', 'people', 'health', 'inbox']

const TABS: {
  id: Tab
  label: string
  minAge: number
  Panel: (p: PanelProps) => React.ReactNode
}[] = [
  { id: 'activities', label: 'Activities', minAge: 0, Panel: ActivitiesPanel },
  { id: 'hobbies', label: 'Hobbies', minAge: 5, Panel: HobbiesPanel },
  { id: 'pets', label: 'Pets', minAge: 4, Panel: PetsPanel },
  { id: 'health', label: 'Health', minAge: 0, Panel: HealthPanel },
  { id: 'school', label: 'School', minAge: 4, Panel: SchoolPanel },
  { id: 'work', label: 'Work', minAge: 14, Panel: WorkPanel },
  { id: 'licenses', label: 'Licenses', minAge: 15, Panel: LicensesPanel },
  { id: 'military', label: 'Military', minAge: 16, Panel: MilitaryPanel },
  { id: 'showbiz', label: 'Music & Acting', minAge: 5, Panel: ShowbizPanel },
  { id: 'sports', label: 'Sports', minAge: 8, Panel: SportsPanel },
  { id: 'youthsports', label: 'Youth sports', minAge: 18, Panel: YouthProgramsPanel },
  { id: 'money', label: 'Money & Property', minAge: 0, Panel: MoneyPanel },
  { id: 'networth', label: 'Net Worth', minAge: 10, Panel: NetWorthPanel },
  { id: 'economy', label: 'Economy', minAge: 14, Panel: EconomyPanel },
  { id: 'portfolio', label: 'Portfolio', minAge: 10, Panel: PortfolioPanel },
  { id: 'familyoffice', label: 'Family office', minAge: 18, Panel: FamilyOfficePanel },
  { id: 'retirement', label: 'Retirement', minAge: 18, Panel: RetirementPanel },
  { id: 'taxes', label: 'Taxes', minAge: 18, Panel: TaxesPanel },
  { id: 'business', label: 'Business', minAge: 16, Panel: BusinessPanel },
  { id: 'casino', label: 'Casinos', minAge: 18, Panel: CasinoPanel },
  { id: 'lifestyle', label: 'Lifestyle', minAge: 16, Panel: LifestylePanel },
  { id: 'social', label: 'Social & Fame', minAge: 10, Panel: SocialPanel },
  { id: 'politics', label: 'Politics', minAge: 18, Panel: PoliticsPanel },
  { id: 'legal', label: 'Legal', minAge: 18, Panel: LegalPanel },
  { id: 'crime', label: 'Crime', minAge: 10, Panel: CrimePanel },
  { id: 'travel', label: 'Travel', minAge: 16, Panel: TravelPanel },
  { id: 'underworld', label: 'Underworld', minAge: 14, Panel: UnderworldPanel },
  { id: 'people', label: 'People', minAge: 0, Panel: PeoplePanel },
  { id: 'family', label: 'Family', minAge: 18, Panel: FamilyPanel },
  { id: 'network', label: 'Network', minAge: 18, Panel: NetworkPanel },
  { id: 'companies', label: 'Companies', minAge: 16, Panel: CompaniesPanel },
  { id: 'inbox', label: 'Inbox', minAge: 10, Panel: InboxPanel },
]

/** Tabs are grouped so the bar stays short; each group shows its own row of sub-tabs. */
const GROUPS: { id: string; label: string; tabs: Tab[] }[] = [
  { id: 'life', label: 'Life', tabs: ['activities', 'hobbies', 'pets', 'health', 'travel'] },
  { id: 'career', label: 'School & Work', tabs: ['school', 'work', 'licenses', 'military'] },
  { id: 'fame', label: 'Fame', tabs: ['showbiz', 'sports', 'youthsports', 'social'] },
  { id: 'money', label: 'Money', tabs: ['money', 'networth', 'portfolio', 'familyoffice', 'economy', 'retirement', 'taxes'] },
  { id: 'empire', label: 'Empire', tabs: ['business', 'casino', 'lifestyle'] },
  { id: 'power', label: 'Power & Crime', tabs: ['politics', 'legal', 'crime', 'underworld'] },
  { id: 'people', label: 'People', tabs: ['people', 'family', 'network', 'companies'] },
]
const groupOf = (t: Tab) => GROUPS.find((g) => g.tabs.includes(t))

type PanelSize = 'normal' | 'tall'
const SIZE_KEY = 'deeperlife.panelSize'
function loadSize(): PanelSize {
  try {
    return localStorage.getItem(SIZE_KEY) === 'tall' ? 'tall' : 'normal'
  } catch {
    return 'normal'
  }
}

/** Closest people shown in the sidebar; the People tab lists everyone. */
const SIDEBAR_RELATIONS = ['spouse', 'partner', 'child', 'mother', 'father', 'guardian', 'sibling']

function StatBar({ label, value }: { label: string; value: number }) {
  const level = value >= 60 ? 'high' : value >= 30 ? 'mid' : 'low'
  return (
    <div className="stat">
      <div className="stat-head">
        <span>{label}</span>
        <span>{value}%</span>
      </div>
      <div className="bar">
        <div className={`bar-fill ${level}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  )
}

function Timeline({ log }: { log: LogEntry[] }) {
  const endRef = useRef<HTMLDivElement>(null)
  const byAge = useMemo(() => {
    const groups: { age: number; entries: LogEntry[] }[] = []
    for (const e of log) {
      const last = groups[groups.length - 1]
      if (last && last.age === e.age) last.entries.push(e)
      else groups.push({ age: e.age, entries: [e] })
    }
    return groups
  }, [log])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [log.length])

  return (
    <div className="timeline">
      {byAge.map((g) => (
        <section key={g.age} className="year">
          <h3>Age {g.age}</h3>
          {g.entries.map((e, i) => (
            <p key={i} className={`entry ${e.tone}`}>
              {e.text}
            </p>
          ))}
        </section>
      ))}
      <div ref={endRef} />
    </div>
  )
}

function SaveDialog({ game, onClose }: { game: GameState; onClose: () => void }) {
  const [slots, setSlots] = useState(listSlots)
  const [failed, setFailed] = useState(false)
  return (
    <div className="overlay" onClick={onClose}>
      <div className="panel dialog" onClick={(e) => e.stopPropagation()}>
        <h2>Save Game</h2>
        <p className="muted">Your game also autosaves after every move.</p>
        {failed && <p className="negative small">That didn't save: the game couldn't write to disk. Try again in a moment.</p>}
        <ul className="slot-list">
          {Array.from({ length: SLOT_COUNT }, (_, i) => (
            <li key={i} className="slot-row">
              <span>
                <strong>Slot {i + 1}:</strong> {slots[i] ? `${slots[i]!.name}, age ${slots[i]!.age}` : 'empty'}
              </span>
              <span className="row-buttons">
                <button
                  className="btn small primary"
                  onClick={() => {
                    setFailed(!saveToSlot(i, game))
                    setSlots(listSlots())
                  }}
                >
                  Save here
                </button>
                {slots[i] && (
                  <button
                    className="btn small ghost"
                    onClick={() => {
                      deleteSlot(i)
                      setSlots(listSlots())
                    }}
                  >
                    Delete
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
        <h4>Move this life to another device</h4>
        <p className="muted small">Export it to a file, then open it on your phone or PC with "Import a save file" on the main menu.</p>
        <ExportLife game={game} />
        <button className="btn" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  )
}

type NavProps = { tabs: { id: Tab; label: string }[]; current: Tab; sick: number; cases: number; onPick: (t: Tab) => void; last: Record<string, Tab> }

function Badges({ ids, sick, cases }: { ids: Tab[]; sick: number; cases: number }) {
  return (
    <>
      {ids.includes('health') && sick > 0 && <span className="badge bad">{sick}</span>}
      {ids.includes('legal') && cases > 0 && <span className="badge bad">{cases}</span>}
    </>
  )
}

/** The group tabs. Picking a group goes back to the sub-tab you last had open there. */
function TabNav({ tabs, current, sick, cases, onPick, last }: NavProps) {
  const open = tabs.map((t) => t.id)
  const groups = GROUPS.map((g) => ({ ...g, tabs: g.tabs.filter((t) => open.includes(t)) })).filter((g) => g.tabs.length)
  const mine = groupOf(current)
  return (
    <nav className="tabs">
      {groups.map((g) => (
        <button key={g.id} className={mine?.id === g.id ? 'active' : ''} onClick={() => onPick(g.tabs.includes(last[g.id]) ? last[g.id] : g.tabs[0])}>
          {g.tabs.length === 1 ? tabs.find((t) => t.id === g.tabs[0])!.label : g.label}
          <Badges ids={g.tabs} sick={sick} cases={cases} />
        </button>
      ))}
    </nav>
  )
}

/** The sub-tabs inside the open group. Hidden when the group has only one. */
function SubNav({ tabs, current, sick, cases, onPick }: NavProps) {
  const g = groupOf(current)
  const subs = tabs.filter((t) => g?.tabs.includes(t.id))
  if (subs.length < 2) return null
  return (
    <nav className="tabs sub-tabs">
      {subs.map((t) => (
        <button key={t.id} className={t.id === current ? 'active' : ''} onClick={() => onPick(t.id)}>
          {t.label}
          <Badges ids={[t.id]} sick={sick} cases={cases} />
        </button>
      ))}
    </nav>
  )
}

function InboxButton({ unread, active, onPick }: { unread: number; active: boolean; onPick: () => void }) {
  return (
    <button className={`btn small ghost inbox-button${active ? ' active' : ''}`} title="Inbox" onClick={onPick}>
      ✉ Inbox
      {unread > 0 && <span className="badge">{unread}</span>}
    </button>
  )
}

/** How many moves Undo & reroll can take back. */
const UNDO_LIMIT = 30

export function GameScreen({ game, setGame: replaceGame, onNewLife, onMenu }: Props) {
  const [showSave, setShowSave] = useState(false)
  // Phones: the stats and family list fold away under the name so the game itself fits on screen.
  const [moreOpen, setMoreOpen] = useState(false)
  const [showSandbox, setShowSandbox] = useState(false)
  const [showRecap, setShowRecap] = useState(false)
  // Sandbox undo history. Kept in memory only, so it starts fresh after a load.
  const [undo, setUndo] = useState<GameState[]>([])
  const setGame = (next: GameState) => {
    if (next === game) return
    if (game.sandbox) setUndo((u) => [...u.slice(1 - UNDO_LIMIT), game])
    replaceGame(next)
  }
  const undoMove = () => {
    const earlier = undo[undo.length - 1]
    if (!earlier) return
    setUndo(undo.slice(0, -1))
    replaceGame(reroll(earlier))
  }
  /** Returns false when the cheat couldn't be done. */
  const runCheat = (c: Cheat) => {
    const next = cheat(game, c)
    setGame(next)
    return next !== game
  }
  const [tab, setTabState] = useState<Tab>('activities')
  // The sub-tab last open in each group.
  const [lastTabs, setLastTabs] = useState<Record<string, Tab>>({})
  const setTab = (t: Tab) => {
    setTabState(t)
    const g = groupOf(t)
    if (g) setLastTabs((m) => ({ ...m, [g.id]: t }))
  }
  const [size, setSizeState] = useState<PanelSize>(loadSize)
  const setSize = (next: PanelSize) => {
    setSizeState(next)
    try {
      localStorage.setItem(SIZE_KEY, next)
    } catch {
      // Size just won't be remembered.
    }
  }
  const [popped, setPopped] = useState(false)
  const [showRealEstate, setShowRealEstate] = useState(false)
  const [realEstateStart, setRealEstateStart] = useState<'office' | undefined>()
  const [businessView, setBusinessView] = useState<'mine' | 'start' | 'stocks' | 'angel' | 'funds' | 'team' | 'bank' | 'golf' | 'realty' | 'wine' | 'spirits' | null>(null)
  const [lifestyleView, setLifestyleView] = useState<LifestyleView | null>(null)
  const [underworldView, setUnderworldView] = useState<UnderworldView | null>(null)
  const [showPlaces, setShowPlaces] = useState(false)
  const c = game.character
  const pending = game.pending[0]
  const pendingEvent = pending ? EVENTS_BY_ID[pending.eventId] : undefined
  // Behind bars, only a few tabs make sense, and the Crime tab becomes your cell.
  const jailed = inPrison(game)
  const tabs = TABS.filter((t) => c.age >= t.minAge && (!jailed || JAIL_TABS.includes(t.id))).map((t) => (jailed && t.id === 'crime' ? { ...t, label: 'Prison' } : t))
  const unread = unreadCount(game)
  const current = tabs.find((t) => t.id === tab) ?? tabs[0]
  const run = (a: Action) => setGame(act(game, a))
  const locked = game.dead || !!pending || (jailed && current.id !== 'crime')
  const closeOnes = game.family
    .filter((r) => SIDEBAR_RELATIONS.includes(r.relation))
    .sort((a, b) => SIDEBAR_RELATIONS.indexOf(a.relation) - SIDEBAR_RELATIONS.indexOf(b.relation))

  const nav: NavProps = { tabs, current: current.id, sick: knownConditions(game).length, cases: openCases(game).length, onPick: setTab, last: lastTabs }
  const showInbox = tabs.some((t) => t.id === 'inbox')

  const panelProps: PanelProps = {
    game,
    run,
    locked,
    openRealEstate: () => {
      setRealEstateStart(undefined)
      setShowRealEstate(true)
    },
    openBusiness: setBusinessView,
    openLifestyle: setLifestyleView,
    openUnderworld: setUnderworldView,
    openPlaces: () => setShowPlaces(true),
    update: replaceGame,
    goTo: (t) => setTab(t as Tab),
  }

  return (
    <div className="game">
      <aside className={`sidebar panel${moreOpen ? ' open' : ''}`}>
        <div className="who">
          <div className="avatar">{c.firstName[0]}</div>
          <div>
            <h2>
              {c.firstName} {c.lastName}
            </h2>
            <p className="muted">
              Age {c.age}
              {game.vampire ? ` (looks ${game.vampire.turnedAt})` : ''} · {c.gender === 'male' ? 'Male' : 'Female'} · Born {c.birthYear}
            </p>
            <p className="muted occupation">{occupation(game)}</p>
            <p className="muted small">Lives in {cityOf(game).label}</p>
            {game.legacy.generation > 1 && <p className="muted small">Generation {game.legacy.generation} of the {c.lastName} family</p>}
            {game.sandbox && <span className="chip sb-badge">Sandbox</span>}
          </div>
        </div>
        <button className="btn small ghost mobile-only more-toggle" onClick={() => setMoreOpen(!moreOpen)}>
          {moreOpen ? 'Hide stats ▴' : `Stats, family & save ▾ · ${money(game.money)}`}
        </button>
        <div className="sidebar-more">

        <div className="money">
          <span className="muted">Bank</span>
          <strong className={game.money < 0 ? 'negative' : ''}>{money(game.money)}</strong>
        </div>
        {netWorth(game) !== game.money && (
          <div className="money sub">
            <span className="muted">Net worth</span>
            <span>{money(netWorth(game))}</span>
          </div>
        )}

        {(Object.keys(STAT_LABELS) as StatKey[]).map((k) => (
          <StatBar key={k} label={STAT_LABELS[k]} value={game.stats[k]} />
        ))}
        {c.age >= 10 && <RenownBars fame={game.renown.fame} image={game.renown.image} />}

        <h3 className="section-title">Family</h3>
        <ul className="family">
          {closeOnes.map((r) => (
            <li key={r.id} className={r.alive ? '' : 'deceased'}>
              <div className="stat-head">
                <span>
                  {r.firstName}{' '}
                  <span className="muted">
                    ({RELATION_LABELS[r.relation].toLowerCase()}, {r.alive ? r.age : 'deceased'})
                  </span>
                </span>
              </div>
              {r.alive && (
                <div className="bar thin">
                  <div className="bar-fill relation" style={{ width: `${r.closeness}%` }} />
                </div>
              )}
            </li>
          ))}
        </ul>

        <div className="sidebar-actions">
          <button className="btn small" onClick={() => setShowSave(true)}>
            Save
          </button>
          <button className="btn small" onClick={() => setShowSandbox(true)}>
            Sandbox
          </button>
          <button className="btn small ghost" onClick={onMenu}>
            Menu
          </button>
          {game.sandbox && (
            <button className="btn small sb-undo" disabled={!undo.length} title="Take back your last move with fresh luck, so it can turn out differently." onClick={undoMove}>
              ↶ Undo & reroll
            </button>
          )}
        </div>
        </div>
      </aside>

      <main className="main">
        <Timeline log={game.log} />

        <footer className={`actions panel ${size}`}>
          <div className="action-body">
            {inPrison(game) && <p className="prison-banner">You're in prison until age {String(game.flags.prison_until)}. Spend your time from the Prison tab.</p>}
            <div className="tab-bar">
              <TabNav {...nav} />
              <div className="panel-tools">
                <ScreenSearch
                  tabs={tabs}
                  go={(t) => ('tab' in t ? setTab(t.tab as Tab) : 'life' in t ? setLifestyleView(t.life) : setBusinessView(t.biz))}
                />
                {showInbox && <InboxButton unread={unread} active={current.id === 'inbox'} onPick={() => setTab('inbox')} />}
                <button className="btn small ghost desk-only" title={size === 'tall' ? 'Make this panel smaller' : 'Make this panel bigger'} onClick={() => setSize(size === 'tall' ? 'normal' : 'tall')}>
                  {size === 'tall' ? '▾ Smaller' : '▴ Bigger'}
                </button>
                <button className="btn small ghost desk-only" title="Open in a big window" onClick={() => setPopped(true)}>
                  ⤢ Pop out
                </button>
              </div>
            </div>
            <SubNav {...nav} />
            <div className="tab-content">
              <current.Panel {...panelProps} />
            </div>
          </div>
          <div className="age-buttons">
            <button className="btn primary age-up" disabled={!canAgeUp(game)} onClick={() => setGame(ageUp(game))}>
              Age Up
            </button>
            <button
              className="btn small ghost age-down"
              disabled={!canAgeDown(game)}
              title="Go back a year. Markets and world news replay the same; your own luck is rerolled."
              onClick={() => setGame(ageDown(game))}
            >
              ↺ Age Down
            </button>
            {game.recap && game.recap.to === game.character.age && (
              <button className="btn small ghost" onClick={() => setShowRecap(true)}>
                Year in review
              </button>
            )}
          </div>
        </footer>
      </main>

      {popped && !game.dead && (
        <div className="overlay" onClick={() => setPopped(false)}>
          <div className="panel dialog big-panel" onClick={(e) => e.stopPropagation()}>
            <div className="tab-bar">
              <TabNav {...nav} />
              <div className="panel-tools">
                {showInbox && <InboxButton unread={unread} active={current.id === 'inbox'} onPick={() => setTab('inbox')} />}
                <button className="btn small primary" disabled={!canAgeUp(game)} onClick={() => setGame(ageUp(game))}>
                  Age Up
                </button>
                <button className="btn small ghost" onClick={() => setPopped(false)}>
                  Close
                </button>
              </div>
            </div>
            <SubNav {...nav} />
            {inPrison(game) && <p className="prison-banner">You're in prison until age {String(game.flags.prison_until)}.</p>}
            <p className="muted small big-panel-latest">{game.log[game.log.length - 1]?.text}</p>
            <div className="big-panel-content">
              <current.Panel {...panelProps} />
            </div>
          </div>
        </div>
      )}

      {pending && pendingEvent?.choices && !game.dead && (
        <div className="overlay">
          <div className="panel dialog event">
            <p className="event-text">{pending.text}</p>
            <div className="choices">
              {pendingEvent.choices
                .map((ch, i) => [ch, i] as const)
                .sort(([x], [y]) => Number(!!y.top) - Number(!!x.top))
                .map(([ch, i]) =>
                ch.hidden?.(game) ? null : (
                  <button key={i} className="btn choice" onClick={() => setGame(choose(game, i))}>
                    {ch.text?.(game) ?? ch.label}
                  </button>
                ),
              )}
            </div>
            {game.sandbox && (
              <div className="row-buttons sb-event-tools">
                <button className="btn small ghost" onClick={() => runCheat({ type: 'skip_event' })}>
                  Skip this event
                </button>
                <button className="btn small ghost" disabled={!undo.length} onClick={undoMove}>
                  ↶ Undo & reroll
                </button>
                <button className="btn small ghost" onClick={() => setShowSandbox(true)}>
                  Sandbox
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {!pending && !game.dead && noticesOf(game)[0] && (
        <div className="overlay">
          <div className={`panel dialog notice ${noticesOf(game)[0].tone}`}>
            <h2>{noticesOf(game)[0].title}</h2>
            <p className="event-text">{noticesOf(game)[0].text}</p>
            <div className="choices">
              {noticesOf(game)[0].doctor && (
                <button
                  className="btn primary"
                  onClick={() => {
                    replaceGame(dismissNotice(game, noticesOf(game)[0].id))
                    setTab('health')
                    setPopped(false)
                  }}
                >
                  See a doctor
                </button>
              )}
              <button className="btn" onClick={() => replaceGame(dismissNotice(game, noticesOf(game)[0].id))}>
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {game.dead && (
        <div className="overlay">
          <div className="panel dialog">
            <h2>Rest in peace</h2>
            <p>
              {c.firstName} {c.lastName} died of {game.causeOfDeath} at age {c.age}.
            </p>
            <p className="muted">
              {occupation(game)} · Net worth: {money(netWorth(game))} · Happiness: {game.stats.happiness}%
            </p>
            {game.estate && game.estate.tax > 0 && (
              <p className="muted">
                Estate tax took {money(game.estate.tax)}. Your heirs received {money(game.estate.heirs)}.
              </p>
            )}
            {(game.named.length > 0 || game.foundation) && (
              <p className="muted">Your legacy: {[...game.named, ...(game.foundation ? [game.foundation.name] : [])].join(', ')}.</p>
            )}
            <Succession
              game={game}
              onContinue={(id) => {
                setUndo([])
                replaceGame(continueAs(game, id))
                setTab('activities')
              }}
            />
            <div className="menu-buttons">
              <button className="btn primary" onClick={onNewLife}>
                Start a new life
              </button>
              {canAgeDown(game) && (
                <button className="btn" onClick={() => setGame(ageDown(game))}>
                  ↺ Go back a year
                </button>
              )}
              {game.sandbox && (
                <button className="btn" onClick={() => runCheat({ type: 'revive' })}>
                  Come back to life (sandbox)
                </button>
              )}
              <button className="btn ghost" onClick={onMenu}>
                Main menu
              </button>
            </div>
          </div>
        </div>
      )}

      {businessView && !pending && !game.dead && (
        <BusinessScreen game={game} run={run} locked={locked} initialView={businessView} onClose={() => setBusinessView(null)} />
      )}
      {lifestyleView && !pending && !game.dead && (
        <Lifestyle
          game={game}
          run={run}
          locked={locked}
          initialView={lifestyleView}
          onClose={() => setLifestyleView(null)}
          openOffice={() => {
            setLifestyleView(null)
            setRealEstateStart('office')
            setShowRealEstate(true)
          }}
        />
      )}
      {underworldView && !pending && !game.dead && (
        <Underworld game={game} run={run} locked={locked} initialView={underworldView} onClose={() => setUnderworldView(null)} />
      )}
      {showPlaces && !pending && !game.dead && <Places game={game} run={run} locked={locked} onClose={() => setShowPlaces(false)} />}
      {showRealEstate && !pending && !game.dead && <RealEstate game={game} run={run} locked={locked} start={realEstateStart} onClose={() => setShowRealEstate(false)} />}

      {showRecap && game.recap && <RecapDialog recap={game.recap} onClose={() => setShowRecap(false)} />}
      {showSave && <SaveDialog game={game} onClose={() => setShowSave(false)} />}
      {showSandbox && <SandboxDialog game={game} cheat={runCheat} onClose={() => setShowSandbox(false)} />}
    </div>
  )
}
