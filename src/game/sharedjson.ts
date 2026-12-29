// ---------- JSON that remembers shared objects ----------
// Age Down keeps ten past years of the game. Big parts of the world (the sports world, its leagues, players and
// history) are shared between those years in memory and only copied where a year changed them. Plain JSON writes
// every shared piece out again for every year; this writes each shared object once and points to it after that,
// and reading it back shares them again in memory.

const MARK = '__shared'
const REF = '__ref'

type Json = null | boolean | number | string | Json[] | { [k: string]: Json }

/** Encodes a value as a JSON-safe tree in which objects reached more than once are stored once. */
export function encodeShared(value: unknown): unknown {
  const seen = new Map<object, number>()
  const count = (v: unknown) => {
    const stack: unknown[] = [v]
    while (stack.length) {
      const x = stack.pop()
      if (!x || typeof x !== 'object') continue
      const n = seen.get(x as object) ?? 0
      seen.set(x as object, n + 1)
      if (n) continue
      if (Array.isArray(x)) for (const y of x) stack.push(y)
      else for (const k in x as object) stack.push((x as Record<string, unknown>)[k])
    }
  }
  count(value)
  const ids = new Map<object, number>()
  const pool: Json[] = []
  const enc = (x: unknown, inArray: boolean): Json | undefined => {
    if (x === undefined || typeof x === 'function' || typeof x === 'symbol') return inArray ? null : undefined
    if (x === null || typeof x !== 'object') return typeof x === 'number' && !Number.isFinite(x) ? null : (x as Json)
    const shared = (seen.get(x) ?? 0) > 1
    if (shared && ids.has(x)) return { [REF]: ids.get(x)! }
    let id = -1
    if (shared) {
      id = pool.length
      ids.set(x, id)
      pool.push(null)
    }
    let out: Json
    if (typeof (x as { toJSON?: unknown }).toJSON === 'function') out = JSON.parse(JSON.stringify(x)) as Json
    else if (Array.isArray(x)) out = x.map((y) => enc(y, true) as Json)
    else {
      const o: Record<string, Json> = {}
      for (const k in x as object) {
        const v = enc((x as Record<string, unknown>)[k], false)
        if (v !== undefined) o[k] = v
      }
      out = o
    }
    if (shared) {
      pool[id] = out
      return { [REF]: id }
    }
    return out
  }
  const root = enc(value, false) ?? null
  if (!pool.length) return root
  return { [MARK]: 1, pool, root }
}

/** Reads what encodeShared wrote (or plain JSON, which passes through untouched). */
export function decodeShared(data: unknown): unknown {
  if (!data || typeof data !== 'object' || (data as Record<string, unknown>)[MARK] !== 1) return data
  const { pool, root } = data as { pool: unknown[]; root: unknown }
  const done = new Map<number, unknown>()
  const isRef = (x: unknown): x is { [REF]: number } => !!x && typeof x === 'object' && !Array.isArray(x) && typeof (x as Record<string, unknown>)[REF] === 'number' && Object.keys(x as object).length === 1
  const dec = (x: unknown): unknown => {
    if (isRef(x)) {
      const id = x[REF]
      if (done.has(id)) return done.get(id)
      // Fill in place so anything pointing back here gets the same object.
      const src = pool[id]
      const shell: unknown = Array.isArray(src) ? [] : src && typeof src === 'object' ? {} : src
      done.set(id, shell)
      if (Array.isArray(src)) for (const y of src) (shell as unknown[]).push(dec(y))
      else if (src && typeof src === 'object') for (const k in src as object) (shell as Record<string, unknown>)[k] = dec((src as Record<string, unknown>)[k])
      return shell
    }
    if (Array.isArray(x)) return x.map(dec)
    if (x && typeof x === 'object') {
      const o: Record<string, unknown> = {}
      for (const k in x as object) o[k] = dec((x as Record<string, unknown>)[k])
      return o
    }
    return x
  }
  return dec(root)
}
