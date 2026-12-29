import { useState } from 'react'
import { Rename } from './Rename'
import {
  HOBBIES,
  MAX_HOBBIES,
  MAX_PETS,
  PET_KINDS,
  adoptCost,
  hobbiesOf,
  hobbyLevel,
  lessonCost,
  petAge,
  petCosts,
  petsOf,
  randomPetName,
  type HobbyId,
  type PetKind,
  type PetSource,
} from '../game/everyday'
import { fmtMoney } from '../game/util'
import { ActionButton, type PanelProps } from './Panels'
import { Dice } from './ui'

const rand = { pick: <T,>(x: readonly T[]) => x[Math.floor(Math.random() * x.length)] }

function Bar({ label, value }: { label: string; value: number }) {
  return (
    <>
      <div className="stat-head small">
        <span>{label}</span>
        <span>{value}%</span>
      </div>
      <div className="bar thin">
        <div className="bar-fill relation" style={{ width: `${value}%` }} />
      </div>
    </>
  )
}

/** Life > Pets. */
export function PetsPanel(props: PanelProps) {
  const { game } = props
  const age = game.character.age
  const kid = age < 18
  const pets = petsOf(game)
  const [kind, setKind] = useState<PetKind>('dog')
  const [source, setSource] = useState<PetSource>('shelter')
  const [name, setName] = useState('')
  const k = PET_KINDS[kind]
  const cost = kid ? 0 : adoptCost(kind, source)
  return (
    <div className="panel-grid">
      <div className="info-card">
        <h4>{kid ? 'Ask for a pet' : 'Get a pet'}</h4>
        <p className="muted small">
          {kid
            ? 'Your parents decide. Small pets are an easier yes than a horse.'
            : 'Shelter pets are cheap and grateful. Breeders sell purebreds that can win shows.'}{' '}
          A pet you spend time with lifts your mood every year{k.health ? `, and a ${k.label.toLowerCase()} keeps you active` : ''}.
        </p>
        <div className="button-wrap">
          <select className="select small" value={kind} onChange={(e) => setKind(e.target.value as PetKind)}>
            {(Object.keys(PET_KINDS) as PetKind[]).map((id) => (
              <option key={id} value={id} disabled={age < PET_KINDS[id].minAge}>
                {PET_KINDS[id].icon} {PET_KINDS[id].label}
                {age < PET_KINDS[id].minAge ? ` (age ${PET_KINDS[id].minAge}+)` : ''}
              </option>
            ))}
          </select>
          {!kid && (
            <select className="select small" value={source} onChange={(e) => setSource(e.target.value as PetSource)}>
              <option value="shelter">From a shelter ({fmtMoney(k.shelter)})</option>
              <option value="breeder">From a breeder ({fmtMoney(k.breeder)})</option>
            </select>
          )}
          <input className="name-input" placeholder="Name (optional)" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
          <Dice onPick={() => setName(randomPetName(rand))} />
        </div>
        <p className="muted small">
          Lives {k.life[0]}-{k.life[1]} years · about {fmtMoney(k.yearly)} a year for food, vets and supplies{kid ? ' (your parents pay)' : ''}.
        </p>
        <div className="button-wrap">
          <ActionButton
            {...props}
            action={{ type: 'pet_adopt', kind, source: kid ? 'shelter' : source, name: name || undefined }}
            label={kid ? `Ask for a ${k.label.toLowerCase()}` : `Bring one home (${fmtMoney(cost)})`}
            disabled={pets.length >= MAX_PETS || age < k.minAge || (cost > 0 && game.money < cost)}
          />
        </div>
        {pets.length >= MAX_PETS && <p className="muted small">That's {MAX_PETS} pets. Your home is full.</p>}
      </div>
      {pets.map((p) => {
        const kk = PET_KINDS[p.kind]
        const old = petAge(game, p)
        return (
          <div key={p.id} className="info-card">
            <h4>
              {kk.icon} {p.name} <Rename {...props} kind="pet" id={p.id} current={p.name} idea="pet" />
              <span className="muted small">
                {' '}
                · {p.breed === kk.mutt ? kk.mutt : p.breed} {kk.label.toLowerCase()} · {old} yr{old === 1 ? '' : 's'} old{old >= p.lifespan - 2 ? ' · getting old' : ''}
                {p.ribbons ? ` · ${p.ribbons} ribbon${p.ribbons > 1 ? 's' : ''}` : ''}
              </span>
            </h4>
            {p.sick && (
              <p className="negative small">
                Sick: {p.sick.what}. Treatment about {fmtMoney(p.sick.cost)}. Untreated, it could be fatal.
              </p>
            )}
            <Bar label="Health" value={p.health} />
            <Bar label="Bond" value={p.bond} />
            {kk.trainable && <Bar label={p.kind === 'horse' ? 'Riding' : p.kind === 'parrot' ? 'Words' : 'Training'} value={p.trained} />}
            <div className="button-wrap">
              <ActionButton {...props} action={{ type: 'pet_care', petId: p.id, what: 'play' }} label={p.kind === 'dog' ? 'Walk and play' : p.kind === 'horse' ? 'Ride' : 'Spend time'} />
              {kk.trainable && <ActionButton {...props} action={{ type: 'pet_care', petId: p.id, what: 'train' }} label="Train" />}
              {p.sick ? (
                <ActionButton {...props} action={{ type: 'pet_care', petId: p.id, what: 'vet' }} label={`Treat (${kid ? 'parents pay' : fmtMoney(p.sick.cost)})`} disabled={!kid && game.money < p.sick.cost} />
              ) : (
                <ActionButton {...props} action={{ type: 'pet_care', petId: p.id, what: 'checkup' }} label="Vet checkup" />
              )}
              {kk.shows && (
                <ActionButton
                  {...props}
                  action={{ type: 'pet_care', petId: p.id, what: 'show' }}
                  label={`Enter a ${kk.shows}`}
                  disabled={p.trained < 40}
                  title={p.trained < 40 ? 'Train more first (40+).' : p.source === 'breeder' ? 'Purebreds can win Best in Show.' : 'Mixed breeds can win ribbons, not Best in Show.'}
                />
              )}
              <ActionButton {...props} action={{ type: 'pet_care', petId: p.id, what: 'rehome' }} label="Rehome" />
            </div>
          </div>
        )
      })}
      {(pets.length > 0 || (game.petMemorial?.length ?? 0) > 0) && (
        <div className="info-card">
          <h4>About your pets</h4>
          {pets.length > 0 && <p className="muted small">They cost about {fmtMoney(petCosts(game))} a year{kid ? ' once you move out' : ''}. Pets you ignore drift away; a bond over 50 keeps you happier every year.</p>}
          {(game.petMemorial?.length ?? 0) > 0 && <p className="muted small">Remembered: {game.petMemorial!.slice().reverse().join(', ')}.</p>}
        </div>
      )}
    </div>
  )
}

/** Life > Hobbies. */
export function HobbiesPanel(props: PanelProps) {
  const { game } = props
  const age = game.character.age
  const mine = hobbiesOf(game)
  const open = (Object.keys(HOBBIES) as HobbyId[]).filter((id) => !mine.some((h) => h.id === id))
  return (
    <div className="panel-grid">
      {mine.map((h) => {
        const d = HOBBIES[h.id]
        const next = d.milestones.find((_m, i) => !h.done.includes(i))
        const fee = lessonCost(game, h.id)
        const rusty = age - h.last >= 2
        return (
          <div key={h.id} className="info-card">
            <h4>
              {d.icon} {d.label}
              <span className="muted small">
                {' '}
                · {hobbyLevel(h.skill)} · since age {h.since}
                {h.earned ? ` · earned ${fmtMoney(h.earned)}` : ''}
              </span>
            </h4>
            <Bar label="Skill" value={h.skill} />
            {rusty && <p className="negative small">Getting rusty: you haven't practiced in {age - h.last} years.</p>}
            <p className="muted small">{next ? `Next milestone at ${next.at}.` : 'Every milestone reached.'}</p>
            {h.done.length > 0 && (
              <ul className="small">
                {h.done.map((i) => (
                  <li key={i}>{d.milestones[i].text}</li>
                ))}
              </ul>
            )}
            <div className="button-wrap">
              <ActionButton {...props} action={{ type: 'hobby_practice', id: h.id }} label="Practice" />
              <ActionButton {...props} action={{ type: 'hobby_practice', id: h.id, lessons: true }} label={`Lessons (${fee ? fmtMoney(fee) : 'parents pay'})`} disabled={fee > 0 && game.money < fee} />
              {d.sell && (
                <ActionButton {...props} action={{ type: 'hobby_sell', id: h.id }} label={`Sell your ${d.sell.what}`} disabled={h.skill < 75 || age < 14} title={h.skill < 75 ? 'Reach Expert (75) first.' : undefined} />
              )}
              <ActionButton {...props} action={{ type: 'hobby_quit', id: h.id }} label="Give up" />
            </div>
          </div>
        )
      })}
      <div className="info-card">
        <h4>Take up a hobby</h4>
        <p className="muted small">
          Practice once a year, free or faster with lessons. Hobbies lift your mood, some keep you fit or sharp, and at Expert level many pay. Skip two years and you get rusty. Up to {MAX_HOBBIES} at once.
        </p>
        <div className="button-wrap">
          {open.map((id) => (
            <ActionButton
              key={id}
              {...props}
              action={{ type: 'hobby_start', id }}
              label={`${HOBBIES[id].icon} ${HOBBIES[id].label}${age < HOBBIES[id].minAge ? ` (age ${HOBBIES[id].minAge}+)` : ''}`}
              disabled={age < HOBBIES[id].minAge || mine.length >= MAX_HOBBIES}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
