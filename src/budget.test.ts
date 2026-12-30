import { expect, test } from 'vitest'
import { balances, budgetCapsError, expenseError, settleUp, shareAmounts, summary, venmoLink } from './budget'
import type { Expense, Settlement, Traveler } from './store'

const travelers: Traveler[] = ['a', 'b', 'c'].map((id) => ({ id, tripId: 't', userId: null, name: id.toUpperCase(), venmo: null }))
const exp = (over: Partial<Expense>): Expense => ({
  id: 'e', tripId: 't', title: 'Gas', amount: 100, date: null, paidBy: 'a', paid: true, split: 'equal',
  shares: [{ travelerId: 'a', amount: null }, { travelerId: 'b', amount: null }, { travelerId: 'c', amount: null }], ...over,
})

test('equal split spreads leftover cents without losing any', () => {
  const s = shareAmounts(exp({ amount: 100 }))
  expect([...s.values()]).toEqual([33.34, 33.33, 33.33])
  expect(shareAmounts(exp({ amount: 0.02 })).get('c')).toBe(0)
  expect(shareAmounts(exp({ amount: null })).size).toBe(0)
})

test('custom split uses the given amounts', () => {
  const s = shareAmounts(exp({ split: 'custom', shares: [{ travelerId: 'a', amount: 70 }, { travelerId: 'b', amount: 30 }] }))
  expect(s.get('a')).toBe(70)
  expect(s.has('c')).toBe(false)
})

test('summary separates paid, remaining and unpriced', () => {
  const s = summary([exp({ amount: 100, paid: true }), exp({ id: 'f', amount: 50.5, paid: false }), exp({ id: 'g', amount: null })])
  expect(s).toEqual({ total: 150.5, unpriced: 1, paid: 100, remaining: 50.5 })
})

test('balances and settleUp net out payers, sharers and recorded payments', () => {
  const b = balances([exp({ amount: 90 })], [], travelers)
  expect(b.get('a')).toBe(60)
  expect(b.get('b')).toBe(-30)
  expect(settleUp(b)).toEqual([{ from: 'b', to: 'a', amount: 30 }, { from: 'c', to: 'a', amount: 30 }])

  const paid: Settlement = { id: 's', tripId: 't', from: 'b', to: 'a', amount: 30 }
  const after = balances([exp({ amount: 90 })], [paid], travelers)
  expect(after.get('b')).toBe(0)
  expect(settleUp(after)).toEqual([{ from: 'c', to: 'a', amount: 30 }])
})

test('planned (unpaid) expenses count toward the budget but not settle-up', () => {
  const planned = exp({ id: 'h', title: 'Hotel', amount: 200, paid: false, paidBy: null, shares: [] })
  expect(summary([planned]).remaining).toBe(200)
  expect([...balances([planned], [], travelers).values()]).toEqual([0, 0, 0])
  expect(expenseError(planned)).toBeNull()
  expect(expenseError({ ...planned, paid: true })).toMatch(/who paid/)
})

test('settleUp handles a debtor who owes two people', () => {
  const b = new Map([['a', 40], ['b', 20], ['c', -60]])
  expect(settleUp(b)).toEqual([{ from: 'c', to: 'a', amount: 40 }, { from: 'c', to: 'b', amount: 20 }])
  expect(settleUp(new Map([['a', 0], ['b', 0]]))).toEqual([])
})

test('expenseError enforces payer, shares and custom sums', () => {
  expect(expenseError(exp({}))).toBeNull()
  expect(expenseError(exp({ amount: null, paidBy: null, shares: [] }))).toBeNull()
  expect(expenseError(exp({ title: ' ' }))).toMatch(/Title/)
  expect(expenseError(exp({ amount: -1 }))).toMatch(/Amount/)
  expect(expenseError(exp({ paidBy: null }))).toMatch(/who paid/)
  expect(expenseError(exp({ shares: [] }))).toMatch(/split among/)
  expect(expenseError(exp({ split: 'custom', shares: [{ travelerId: 'a', amount: 60 }, { travelerId: 'b', amount: 30 }] }))).toMatch(/\$90\.00, not \$100\.00/)
  expect(expenseError(exp({ split: 'custom', shares: [{ travelerId: 'a', amount: 60 }, { travelerId: 'b', amount: null }] }))).toMatch(/custom share/)
})

test('budgetCapsError and venmoLink', () => {
  expect(budgetCapsError({ preferredBudget: null, maxBudget: null })).toBeNull()
  expect(budgetCapsError({ preferredBudget: 6000, maxBudget: 9000 })).toBeNull()
  expect(budgetCapsError({ preferredBudget: 6000, maxBudget: 5000 })).toMatch(/Maximum/)
  expect(budgetCapsError({ preferredBudget: -1, maxBudget: null })).toMatch(/Preferred/)
  expect(venmoLink('@kayla-v', 42.5, 'Zion gas & food')).toBe('https://venmo.com/kayla-v?txn=pay&amount=42.50&note=Zion%20gas%20%26%20food')
})
