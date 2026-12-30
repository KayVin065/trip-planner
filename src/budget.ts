import type { Expense, ExpenseValues, Settlement, Traveler, TripValues } from './store'

export const cents = (n: number) => Math.round(n * 100) / 100
export const fmtMoney = (n: number) => `$${n.toFixed(2)}`

/** Each traveler's share of one expense. Equal splits give the leftover cents to the first travelers. */
export function shareAmounts(e: Pick<Expense, 'amount' | 'split' | 'shares'>): Map<string, number> {
  const out = new Map<string, number>()
  if (e.amount == null || e.shares.length === 0) return out
  if (e.split === 'custom') {
    for (const s of e.shares) out.set(s.travelerId, s.amount ?? 0)
    return out
  }
  const total = Math.round(e.amount * 100)
  const base = Math.floor(total / e.shares.length)
  let extra = total - base * e.shares.length
  for (const s of e.shares) out.set(s.travelerId, (base + (extra-- > 0 ? 1 : 0)) / 100)
  return out
}

export function summary(expenses: Expense[]) {
  const priced = expenses.filter((e) => e.amount != null)
  const sum = (list: Expense[]) => cents(list.reduce((n, e) => n + (e.amount ?? 0), 0))
  return { total: sum(priced), unpriced: expenses.length - priced.length, paid: sum(priced.filter((e) => e.paid)), remaining: sum(priced.filter((e) => !e.paid)) }
}

/** Net position per traveler: positive is owed money, negative owes money. Only paid expenses count; planned ones have no payer yet. */
export function balances(expenses: Expense[], settlements: Settlement[], travelers: Traveler[]): Map<string, number> {
  const b = new Map(travelers.map((t) => [t.id, 0]))
  const add = (id: string, amt: number) => b.set(id, cents((b.get(id) ?? 0) + amt))
  for (const e of expenses) {
    if (e.amount == null || !e.paid) continue
    if (e.paidBy) add(e.paidBy, e.amount)
    for (const [id, amt] of shareAmounts(e)) add(id, -amt)
  }
  for (const s of settlements) {
    add(s.from, s.amount)
    add(s.to, -s.amount)
  }
  return b
}

/** The fewest payments that bring every balance to zero (largest debtor pays largest creditor first). */
export function settleUp(b: Map<string, number>): { from: string; to: string; amount: number }[] {
  const debtors = [...b].filter(([, v]) => v < -0.005).map(([id, v]) => ({ id, left: -v })).sort((x, y) => y.left - x.left)
  const creditors = [...b].filter(([, v]) => v > 0.005).map(([id, v]) => ({ id, left: v })).sort((x, y) => y.left - x.left)
  const out = []
  let i = 0
  let j = 0
  while (i < debtors.length && j < creditors.length) {
    const amount = cents(Math.min(debtors[i].left, creditors[j].left))
    out.push({ from: debtors[i].id, to: creditors[j].id, amount })
    debtors[i].left = cents(debtors[i].left - amount)
    creditors[j].left = cents(creditors[j].left - amount)
    if (debtors[i].left < 0.005) i++
    if (creditors[j].left < 0.005) j++
  }
  return out
}

export function venmoLink(username: string, amount: number, note: string): string {
  return `https://venmo.com/${encodeURIComponent(username.replace(/^@/, ''))}?txn=pay&amount=${amount.toFixed(2)}&note=${encodeURIComponent(note)}`
}

export function expenseError(e: ExpenseValues): string | null {
  if (!e.title.trim()) return 'Title is required'
  if (e.amount != null && !(Number.isFinite(e.amount) && e.amount >= 0)) return 'Amount must be a number of at least 0'
  if (e.amount == null) return null
  if (e.paid && !e.paidBy) return 'Pick who paid'
  if (e.paid && e.shares.length === 0) return 'Pick at least one person to split among'
  if (e.split === 'custom' && e.shares.length > 0) {
    if (e.shares.some((s) => s.amount == null || s.amount < 0)) return 'Every custom share needs an amount of at least 0'
    const sum = cents(e.shares.reduce((n, s) => n + (s.amount ?? 0), 0))
    if (sum !== cents(e.amount)) return `Custom shares add up to ${fmtMoney(sum)}, not ${fmtMoney(e.amount)}`
  }
  return null
}

export function budgetCapsError(t: Pick<TripValues, 'preferredBudget' | 'maxBudget'>): string | null {
  for (const [label, v] of [['Preferred budget', t.preferredBudget], ['Maximum budget', t.maxBudget]] as const) {
    if (v != null && !(Number.isFinite(v) && v >= 0)) return `${label} must be a number of at least 0`
  }
  if (t.preferredBudget != null && t.maxBudget != null && t.maxBudget < t.preferredBudget) return 'Maximum budget must be at least the preferred budget'
  return null
}
