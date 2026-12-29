import { migrate } from './migrate'
import { decodeShared, encodeShared } from './sharedjson'
import type { GameState } from './types'

const AUTOSAVE_KEY = 'deeperlife.autosave'
const SLOTS_KEY = 'deeperlife.slots'
export const SLOT_COUNT = 3

export interface SlotSummary {
  slot: number
  name: string
  age: number
  dead: boolean
  savedAt: string
}

interface StoredSlot {
  savedAt: string
  state: GameState
}

// ---- Storage backend ----
// The desktop app saves into the webview's IndexedDB (hundreds of MB, compressed with gzip) instead of
// localStorage (about 5 MB shared by every save). initSaves() loads everything into memory at start-up, so
// reads stay instant; writes update memory at once and reach the disk a moment later, newest first.
// Without IndexedDB (tests, very old browsers) it falls back to localStorage.

const DB_NAME = 'deeperlife'
/** Saves whose last write to disk failed. */
const failed = new Set<string>()
const retry = new Map<string, unknown>()
const STORE = 'saves'
let db: IDBDatabase | null = null
const mem = new Map<string, unknown>()
const dirty = new Map<string, unknown>()
let flushing: Promise<void> | null = null
let problem = false
const listeners = new Set<(failed: boolean) => void>()

/** Tells the app when saving to disk starts or stops failing. */
export function onSaveProblem(cb: (failed: boolean) => void): () => void {
  listeners.add(cb)
  return () => void listeners.delete(cb)
}
function setProblem(v: boolean) {
  if (problem === v) return
  problem = v
  listeners.forEach((cb) => cb(v))
}

const req = <T>(r: IDBRequest<T>) =>
  new Promise<T>((ok, bad) => {
    r.onsuccess = () => ok(r.result)
    r.onerror = () => bad(r.error)
  })

async function pack(value: unknown): Promise<Blob | string> {
  // Shared pieces (the sports world across Age Down years) are written once.
  const json = JSON.stringify(encodeShared(value))
  if (typeof CompressionStream === 'undefined') return json
  return new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).blob()
}
/**
 * Packs a save, dropping the oldest Age Down years if the whole thing is too big to write out
 * (a late-game life with ten full years of history can pass the browser's limit on one string).
 */
async function packLife(value: unknown): Promise<Blob | string> {
  try {
    return await pack(value)
  } catch (e) {
    const v = value as { state?: { past?: unknown[] } } | null
    const past = v?.state?.past
    if (!Array.isArray(past) || !past.length) throw e
    for (const keep of [5, 2, 0]) {
      if (keep >= past.length) continue
      try {
        return await pack({ ...v, state: { ...v!.state, past: keep ? past.slice(-keep) : [] } })
      } catch {
        // try with less history
      }
    }
    throw e
  }
}
async function unpack(raw: unknown): Promise<unknown> {
  if (typeof raw === 'string') return decodeShared(JSON.parse(raw))
  if (raw instanceof Blob) return decodeShared(JSON.parse(await new Response(raw.stream().pipeThrough(new DecompressionStream('gzip'))).text()))
  return null
}

const LEGACY_KEYS = () => ['deeperlife.autosave', 'deeperlife.slotIndex', 'deeperlife.slots', ...Array.from({ length: SLOT_COUNT }, (_, i) => `deeperlife.slot.${i}`)]

/** Saved later than the other copy (copies without a time count as oldest). */
function newer(a: unknown, b: unknown): boolean {
  const at = (x: unknown) => (x && typeof x === 'object' && 'savedAt' in x ? String((x as { savedAt: unknown }).savedAt) : '')
  return at(a) > at(b)
}

/** Opens the save database and loads every save into memory. Safe to call more than once. */
export async function initSaves(): Promise<void> {
  if (db || typeof indexedDB === 'undefined') return
  try {
    // A game window that hasn't fully closed can hold the database for a moment: try a few times before
    // falling back to the small localStorage.
    for (let tries = 0; !db; tries++) {
      try {
        const open = indexedDB.open(DB_NAME, 1)
        open.onupgradeneeded = () => open.result.createObjectStore(STORE)
        db = await req(open)
      } catch (e) {
        if (tries >= 4) throw e
        await new Promise((ok) => setTimeout(ok, 600))
      }
    }
    const tx = db.transaction(STORE, 'readonly').objectStore(STORE)
    const [keys, values] = await Promise.all([req(tx.getAllKeys()), req(tx.getAll())])
    for (let i = 0; i < keys.length; i++) {
      try {
        mem.set(String(keys[i]), await unpack(values[i]))
      } catch {
        // a damaged entry is skipped, not fatal
      }
    }
    // Move saves from localStorage, once; the old copies are removed only after they reach the disk.
    let moved = false
    for (const k of LEGACY_KEYS()) {
      let raw: string | null = null
      try {
        raw = localStorage.getItem(k)
      } catch {
        // ignore
      }
      if (raw == null) continue
      try {
        const v = JSON.parse(raw)
        // A copy left in localStorage (from a run where the database couldn't open) wins if it's newer.
        if (!mem.has(k) || newer(v, mem.get(k))) {
          mem.set(k, v)
          dirty.set(k, v)
          moved = true
          const slot = /^deeperlife\.slot\.(\d+)$/.exec(k)
          const st = (v as StoredSlot | null)?.state
          if (slot && st?.character) {
            const index = (mem.get(INDEX_KEY) as (SlotSummary | null)[] | undefined) ?? []
            index[+slot[1]] = summary(+slot[1], st, (v as StoredSlot).savedAt ?? new Date().toISOString())
            mem.set(INDEX_KEY, index)
            dirty.set(INDEX_KEY, index)
          }
        }
      } catch {
        // ignore
      }
    }
    if (moved) await flush()
    if (!problem)
      for (const k of LEGACY_KEYS())
        try {
          localStorage.removeItem(k)
        } catch {
          // ignore
        }
  } catch {
    db = null
    mem.clear()
  }
}

/** Gives up on a step that never finishes, so one stuck write can't stop every save after it. */
function within<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((ok, bad) => {
    const t = setTimeout(() => bad(new Error('timed out')), ms)
    p.then(
      (v) => (clearTimeout(t), ok(v)),
      (e) => (clearTimeout(t), bad(e)),
    )
  })
}
/** Writes one save and waits until the database says it's really on disk. */
async function put(key: string, value: unknown) {
  // Pack first: a transaction closes itself while we wait on anything else.
  const packed = value === undefined ? undefined : await packLife(value)
  const tx = db!.transaction(STORE, 'readwrite')
  const done = new Promise<void>((ok, bad) => {
    tx.oncomplete = () => ok()
    tx.onerror = () => bad(tx.error)
    tx.onabort = () => bad(tx.error ?? new Error('aborted'))
  })
  const store = tx.objectStore(STORE)
  if (packed === undefined) store.delete(key)
  else store.put(packed, key)
  await done
}

function flush(): Promise<void> {
  if (flushing) return flushing
  // Nothing waiting: return at once. (An async body that never awaits would clear `flushing` before it was
  // even set, leaving it stuck on a finished promise so no save ever reached the disk again.)
  if (!db || !dirty.size) return Promise.resolve()
  // eslint-disable-next-line prefer-const
  let run: Promise<void> | undefined
  run = (async () => {
    await Promise.resolve()
    while (db && dirty.size) {
      const [key, value] = dirty.entries().next().value as [string, unknown]
      dirty.delete(key)
      try {
        await within(put(key, value), 20_000)
        failed.delete(key)
      } catch {
        failed.add(key)
        // Try again with the next save, unless a newer copy is already waiting.
        if (!dirty.has(key)) retry.set(key, value)
      }
      // One small save going through (like the slot list) must not hide a big one that failed.
      setProblem(failed.size > 0)
    }
    if (flushing === run) flushing = null
    // Failed writes get another go a few seconds later.
    if (retry.size && db) {
      for (const [k, v] of retry) if (!dirty.has(k)) dirty.set(k, v)
      retry.clear()
      setTimeout(() => void flush(), 5_000)
    }
  })()
  flushing = run
  return run!
}

/** Saves after a quick burst of clicks go to disk once: packing a big late-game save on every click adds lag. */
let timer: ReturnType<typeof setTimeout> | null = null
let hooked = false
function soon() {
  if (typeof window !== 'undefined' && !hooked) {
    hooked = true
    window.addEventListener('pagehide', () => void flush())
  }
  if (timer) return
  timer = setTimeout(() => {
    timer = null
    void flush()
  }, 300)
}

/** Waits until every save so far is on disk (used before closing and by tests). */
export const savesSettled = () => flush()

const usingDb = () => !!db

function read<T>(key: string): T | null {
  if (usingDb()) {
    const v = mem.get(key)
    return v == null ? null : (structuredClone(v) as T)
  }
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

/** False when storage is full or unavailable. */
function write(key: string, value: unknown): boolean {
  if (usingDb()) {
    mem.set(key, value)
    dirty.set(key, value)
    soon()
    return !problem
  }
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

/**
 * Saves a life, keeping as much Age Down history as fits. A late-game life with ten years of history can
 * pass the browser's storage limit, and a save that doesn't fit would otherwise be lost without a word.
 */
function writeLife(key: string, s: GameState, extra: Record<string, unknown> = {}): boolean {
  // On disk every year of Age Down history is kept. In the small localStorage fallback only five
  // (older years are most of a save's size), fewer if even that doesn't fit.
  if (usingDb()) return write(key, { ...extra, state: s })
  for (const keep of [5, 2, 0]) {
    if (keep > s.past.length && keep !== 5) continue
    if (write(key, { ...extra, state: { ...s, past: keep ? s.past.slice(-keep) : [] } })) return true
  }
  return false
}
export function autosave(s: GameState): boolean {
  return writeLife(AUTOSAVE_KEY, s, { savedAt: new Date().toISOString() })
}

export function loadAutosave(): GameState | null {
  const raw = read<{ state?: unknown }>(AUTOSAVE_KEY)
  // Older saves stored the state itself; newer ones wrap it.
  return migrate(raw && 'state' in raw && raw.state ? raw.state : raw)
}

function remove(key: string) {
  if (usingDb()) {
    mem.delete(key)
    dirty.set(key, undefined)
    void flush()
    return
  }
  try {
    localStorage.removeItem(key)
  } catch {
    // ignore
  }
}

export function clearAutosave() {
  remove(AUTOSAVE_KEY)
}

/** Cheap check for the menu's Continue button. */
export function hasAutosave(): boolean {
  if (usingDb()) return mem.get(AUTOSAVE_KEY) != null
  try {
    return localStorage.getItem(AUTOSAVE_KEY) != null
  } catch {
    return false
  }
}

// Each slot has its own key, and a small index lists them without reading every save.
const slotKey = (i: number) => `deeperlife.slot.${i}`
const INDEX_KEY = 'deeperlife.slotIndex'

/** Moves slots from the old single-key format, once. */
function upgradeSlots() {
  const old = read<(StoredSlot | null)[]>(SLOTS_KEY)
  if (!old) return
  remove(SLOTS_KEY)
  const index: (SlotSummary | null)[] = Array.from({ length: SLOT_COUNT }, () => null)
  old.slice(0, SLOT_COUNT).forEach((x, i) => {
    const state = migrate(x?.state)
    if (state && writeLife(slotKey(i), state, { savedAt: x!.savedAt })) index[i] = summary(i, state, x!.savedAt)
  })
  write(INDEX_KEY, index)
}

const summary = (slot: number, s: GameState, savedAt: string): SlotSummary => ({
  slot,
  name: `${s.character.firstName} ${s.character.lastName}`,
  age: s.character.age,
  dead: s.dead,
  savedAt,
})

export function listSlots(): (SlotSummary | null)[] {
  upgradeSlots()
  const index = read<(SlotSummary | null)[]>(INDEX_KEY) ?? []
  return Array.from({ length: SLOT_COUNT }, (_, i) => index[i] ?? null)
}

/** False when the save didn't fit in storage. */
export function saveToSlot(slot: number, s: GameState): boolean {
  const savedAt = new Date().toISOString()
  if (!writeLife(slotKey(slot), s, { savedAt })) return false
  const index = listSlots()
  index[slot] = summary(slot, s, savedAt)
  write(INDEX_KEY, index)
  return true
}

export function loadSlot(slot: number): GameState | null {
  upgradeSlots()
  return migrate(read<StoredSlot>(slotKey(slot))?.state)
}

export function deleteSlot(slot: number) {
  remove(slotKey(slot))
  const index = listSlots()
  index[slot] = null
  write(INDEX_KEY, index)
}

// ---------- Moving a life between devices (PC and phone) ----------

/** One life as a file: gzipped, with shared pieces written once, exactly like a save on disk. */
export async function exportLife(s: GameState): Promise<Blob> {
  const packed = await packLife({ format: 'deeperlife', savedAt: new Date().toISOString(), state: s })
  return typeof packed === 'string' ? new Blob([packed], { type: 'application/json' }) : packed
}

/** Reads a file made by exportLife (on any device). Null if it isn't a Deeper Life save. */
export async function importLife(file: Blob): Promise<GameState | null> {
  try {
    const head = new Uint8Array(await file.slice(0, 2).arrayBuffer())
    const gz = head[0] === 0x1f && head[1] === 0x8b
    const raw = gz ? await unpack(new Blob([file], { type: 'application/gzip' })) : await unpack(await file.text())
    const v = raw as { format?: string; state?: unknown } | null
    if (!v || v.format !== 'deeperlife' || !v.state) return null
    return migrate(v.state)
  } catch {
    return null
  }
}

/** A friendly file name for an exported life. */
export const exportName = (s: GameState) => `deeper-life-${s.character.firstName}-${s.character.lastName}-age-${s.character.age}.dlsave`.replace(/\s+/g, '-')
