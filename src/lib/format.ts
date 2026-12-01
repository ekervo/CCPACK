/** Formats an exact decimal string from the API for display (up to 2 decimals, no trailing zeros). */
export const formatCc = (value: string): string =>
  Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 })

export const formatUtc = (iso: string): string =>
  new Date(iso).toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
    timeZoneName: 'short',
  })

/** "0.4000000000" -> "0.4", "8.0000000000" -> "8". Keeps the exact value, only drops trailing zeros. */
export const trimDecimal = (value: string): string =>
  value.includes('.') ? value.replace(/0+$/, '').replace(/\.$/, '') : value

const SCALE = 10
const toUnits = (value: string): bigint => {
  const [whole = '0', frac = ''] = value.split('.')
  return BigInt(whole || '0') * 10n ** BigInt(SCALE) + BigInt(frac.padEnd(SCALE, '0').slice(0, SCALE) || '0')
}

/** Exact comparison of two decimal strings: -1, 0 or 1. */
export const cmpDecimal = (a: string, b: string): -1 | 0 | 1 => {
  const x = toUnits(a)
  const y = toUnits(b)
  return x < y ? -1 : x > y ? 1 : 0
}

/** "42s ago", "5m ago", "3h ago", "2d ago" from an age in seconds. */
export const formatAge = (seconds: number): string => {
  if (seconds < 60) return `${seconds}s ago`
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)}h ago`
  return `${Math.floor(seconds / 86_400)}d ago`
}

const fromUnits = (units: bigint): string => {
  const scale = 10n ** BigInt(SCALE)
  const whole = units / scale
  const frac = (units % scale).toString().padStart(SCALE, '0').replace(/0+$/, '')
  return frac ? `${whole}.${frac}` : `${whole}`
}

/** Exact decimal times a whole number, e.g. mulDecimal("10", 3) = "30". */
export const mulDecimal = (value: string, n: number): string => fromUnits(toUnits(value) * BigInt(n))

/** Exact decimal subtraction (a - b); never below zero. */
export const subDecimal = (a: string, b: string): string => {
  const d = toUnits(a) - toUnits(b)
  return fromUnits(d < 0n ? 0n : d)
}

/** A valid positive $CC amount with at most 10 decimals. */
export const isAmount = (value: string): boolean => /^\d+(\.\d{1,10})?$/.test(value) && toUnits(value) > 0n

/** `<hint>::1220<64 hex>`: the full Party ID shape (no shortened "..." form). */
export const isPartyId = (v: string): boolean => /^[A-Za-z0-9._-]{1,115}::1220[0-9a-fA-F]{64}$/.test(v)

export const addDecimal = (a: string, b: string): string => fromUnits(toUnits(a) + toUnits(b))
