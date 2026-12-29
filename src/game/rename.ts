import type { GameState, Outcome } from './types'

// Renaming what you own: companies, teams, venues, nonprofits, LLCs, youth programs, boats, planes, pets and horses.

export type RenameKind = 'business' | 'team' | 'stadium' | 'nonprofit' | 'llc' | 'club' | 'league' | 'item' | 'pet' | 'horse'
export type RenameAction = { type: 'rename'; kind: RenameKind; id: string; name: string }

const clean = (name: string) => name.replace(/\s+/g, ' ').trim().slice(0, 60)

interface Target {
  get: (g: GameState) => { name: string } | undefined
  /** Anything else that has to change with the name. */
  after?: (g: GameState, name: string) => void
  why?: string | null
  noun: string
}

function target(s: GameState, kind: RenameKind, id: string): Target | null {
  switch (kind) {
    case 'business': {
      const b = s.businesses.find((x) => x.id === id)
      if (!b) return null
      return {
        noun: 'company',
        why: b.hired ? "You were hired to run it: renaming is the owners' call" : b.ownership <= 0.5 && !b.parentId ? 'You need control of the company to rename it' : null,
        get: (g) => g.businesses.find((x) => x.id === id),
      }
    }
    case 'team': {
      const t = s.sports?.teams.find((x) => x.id === id)
      if (!t) return null
      return { noun: 'team', why: (t.stake ?? 1) <= 0.5 ? 'Only the controlling owner can rebrand a team' : null, get: (g) => g.sports?.teams.find((x) => x.id === id) }
    }
    case 'stadium': {
      const t = s.sports?.teams.find((x) => x.id === id)
      if (!t) return null
      const deal = t.fo?.naming
      const mine = deal && s.businesses.some((b) => b.name === deal.brand)
      return {
        noun: 'venue',
        why: (t.stake ?? 1) <= 0.5 ? 'Only the controlling owner can rename the venue' : deal && !mine ? `${deal.brand} holds the naming rights for ${deal.years} more year${deal.years === 1 ? '' : 's'}` : null,
        get: (g) => g.sports?.teams.find((x) => x.id === id)?.stadium,
        after: (g, name) => {
          const x = g.sports!.teams.find((y) => y.id === id)!
          // Your own company's naming deal ends when you pick another name; the new name sticks after any later deal.
          if (x.fo) {
            if (mine) delete x.fo.naming
            x.fo.oldName = name
          }
          const p = (x.stadium as { project?: { name: string } }).project
          if (p) p.name = name
        },
      }
    }
    case 'nonprofit':
      return s.nonprofits?.orgs.some((x) => x.id === id) ? { noun: 'nonprofit', get: (g) => g.nonprofits?.orgs.find((x) => x.id === id) } : null
    case 'llc':
      return s.properties.find((x) => x.id === id)?.llc ? { noun: 'LLC', get: (g) => g.properties.find((x) => x.id === id)?.llc } : null
    case 'club':
      return s.youth?.giving?.clubs.some((x) => x.id === id) ? { noun: 'program', get: (g) => g.youth?.giving?.clubs.find((x) => x.id === id) } : null
    case 'league':
      return s.youth?.giving?.league ? { noun: 'league', get: (g) => g.youth?.giving?.league as { name: string } | undefined } : null
    case 'item': {
      const it = s.lifestyle.items.find((x) => x.id === id)
      return it && (it.category === 'boat' || it.category === 'plane') ? { noun: it.category === 'boat' ? 'boat' : 'plane', get: (g) => g.lifestyle.items.find((x) => x.id === id) } : null
    }
    case 'pet':
      return s.pets?.some((x) => x.id === id) ? { noun: 'pet', get: (g) => g.pets?.find((x) => x.id === id) } : null
    case 'horse':
      return s.passions?.horses.some((x) => x.id === id) ? { noun: 'horse', get: (g) => g.passions?.horses.find((x) => x.id === id) } : null
  }
}

export function renameProblem(s: GameState, kind: RenameKind, id: string, name: string): string | null {
  const t = target(s, kind, id)
  if (!t) return 'Nothing to rename'
  if (t.why) return t.why
  const n = clean(name)
  if (n.length < 2) return 'Type a name'
  if (n === t.get(s)?.name) return 'That is already its name'
  return null
}

export function rename(s: GameState, a: RenameAction): Outcome | null {
  if (renameProblem(s, a.kind, a.id, a.name)) return null
  const t = target(s, a.kind, a.id)!
  const old = t.get(s)!.name
  const name = clean(a.name)
  return {
    text: `The ${t.noun} formerly known as ${old} is now ${name}.`,
    tone: 'neutral',
    apply: (g) => {
      const x = t.get(g)
      if (!x) return
      x.name = name
      t.after?.(g, name)
    },
  }
}
