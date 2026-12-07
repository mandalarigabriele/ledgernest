import type { Trade } from '@/types'

/**
 * Realized gain of every sale, by trade id (trade currency).
 * A stored `realizedPnl` wins; otherwise it is rebuilt by replaying the position's trades in order
 * with a running average cost (purchases first on the same day). A sale that sells more than the
 * replay holds — incomplete history — has no value rather than a wrong one.
 */
export function realizedPnlByTrade(trades: Trade[]): Map<string, number | undefined> {
  const out = new Map<string, number | undefined>()
  const byPosition = new Map<string, Trade[]>()
  for (const t of trades) {
    if (!byPosition.has(t.positionId)) byPosition.set(t.positionId, [])
    byPosition.get(t.positionId)!.push(t)
  }
  for (const list of Array.from(byPosition.values())) {
    const ordered = [...list].sort((a, b) =>
      a.date.localeCompare(b.date) || Number(a.type === 'sell') - Number(b.type === 'sell'))
    let qty = 0
    let avg = 0
    for (const t of ordered) {
      if (t.type === 'buy') {
        const cost = avg * qty + t.price * t.quantity + (t.commission ?? 0)
        qty += t.quantity
        avg = qty > 0 ? cost / qty : 0
        continue
      }
      if (t.realizedPnl !== undefined) {
        out.set(t.id, t.realizedPnl)
      } else if (avg > 0 && qty + 1e-6 >= t.quantity) {
        out.set(t.id, Math.round((t.price * t.quantity - (t.commission ?? 0) - t.quantity * avg) * 100) / 100)
      } else {
        out.set(t.id, undefined)
      }
      qty = Math.max(0, qty - t.quantity)
    }
  }
  return out
}
