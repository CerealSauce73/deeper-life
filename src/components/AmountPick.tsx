import { useState } from 'react'
import { compact } from './format'

/** Reads "2.5m", "$300k", "1.2b", "750,000" as dollars. Returns NaN when it can't. */
export function parseMoney(text: string): number {
  const t = text.trim().toLowerCase().replace(/[$,\s]/g, '')
  const m = t.match(/^(\d*\.?\d+)(k|m|mm|b|bn|t)?$/)
  if (!m) return NaN
  const mult = { k: 1e3, m: 1e6, mm: 1e6, b: 1e9, bn: 1e9, t: 1e12 }[m[2] ?? ''] ?? 1
  return Math.round(parseFloat(m[1]) * mult)
}

/** A typed dollar amount: "2.5m", "300k", "1.2b" or plain digits. Calls onChange with each valid amount. */
export function MoneyInput({ value, onChange, min = 1, max, width = '7em' }: { value: number; onChange: (n: number) => void; min?: number; max?: number; width?: string }) {
  const [text, setText] = useState(compact(value).replace('$', ''))
  const n = parseMoney(text)
  const bad = !Number.isFinite(n) || n < min || (max !== undefined && n > max)
  return (
    <input
      className={`input small${bad ? ' negative' : ''}`}
      style={{ width }}
      value={text}
      placeholder="e.g. 2.5m"
      title={bad ? `Type an amount like 250k, 2.5m or 1.2b${max !== undefined ? ` (up to ${compact(max)})` : ''}` : compact(n)}
      onChange={(e) => {
        setText(e.target.value)
        const x = parseMoney(e.target.value)
        if (Number.isFinite(x) && x >= min && (max === undefined || x <= max)) onChange(x)
      }}
    />
  )
}

/** Preset amounts plus "Custom", which opens a box to type any amount. */
export function AmountPick({ amounts, value, onChange, max }: { amounts: number[]; value: number; onChange: (n: number) => void; max?: number }) {
  const [custom, setCustom] = useState(!amounts.includes(value))
  return (
    <>
      <select
        className="select small"
        value={custom ? 'custom' : value}
        onChange={(e) => {
          if (e.target.value === 'custom') return setCustom(true)
          setCustom(false)
          onChange(Number(e.target.value))
        }}
      >
        {amounts.map((a) => (
          <option key={a} value={a}>
            {compact(a)}
          </option>
        ))}
        <option value="custom">Custom…</option>
      </select>
      {custom && <MoneyInput value={value} onChange={onChange} max={max} />}
    </>
  )
}
