import { useState, type FormEvent } from 'react'
import { Navigate, useOutletContext, useParams } from 'react-router'
import type { Ctx } from '../App'
import { balances, budgetCapsError, expenseError, fmtMoney, settleUp, shareAmounts, summary, venmoLink } from '../budget'
import * as db from '../db'
import type { Expense, ExpenseValues, Traveler } from '../store'
import { numOrNull } from './TripFields'

function ExpenseForm({ travelers, expense, onSave, onCancel }: {
  travelers: Traveler[]
  expense?: Expense
  onSave: (values: ExpenseValues, file: File | null) => Promise<string | null>
  onCancel?: () => void
}) {
  const [split, setSplit] = useState<'equal' | 'custom'>(expense?.split ?? 'equal')
  const [msg, setMsg] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const oldShare = (id: string) => expense?.shares.find((s) => s.travelerId === id)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const shares =
      split === 'equal'
        ? f.getAll('in').map((id) => ({ travelerId: String(id), amount: null }))
        : travelers.map((t) => ({ travelerId: t.id, amount: numOrNull(f.get(`share:${t.id}`)) })).filter((s) => s.amount != null)
    const values: ExpenseValues = {
      title: String(f.get('title')),
      amount: numOrNull(f.get('amount')),
      date: String(f.get('date')) || null,
      paidBy: String(f.get('paidBy')) || null,
      paid: f.get('paid') === 'on',
      split,
      note: String(f.get('note')).trim() || undefined,
      shares,
    }
    const file = f.get('receipt')
    const err = expenseError(values)
    if (err) return setMsg(err)
    setSaving(true)
    const saveErr = await onSave(values, file instanceof File && file.size > 0 ? file : null)
    setSaving(false)
    setMsg(saveErr)
    if (!saveErr && !expense) form.reset()
  }

  return (
    <form onSubmit={submit}>
      <label>Title <input name="title" defaultValue={expense?.title} /></label>{' '}
      <label>Amount $ <input name="amount" type="number" min="0" step="0.01" placeholder="unpriced" defaultValue={expense?.amount ?? ''} /></label>{' '}
      <label>Date <input name="date" type="date" defaultValue={expense?.date ?? ''} /></label>{' '}
      <label>Paid by{' '}
        <select name="paidBy" defaultValue={expense?.paidBy ?? ''}>
          <option value="">-</option>
          {travelers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </label>{' '}
      <label><input name="paid" type="checkbox" defaultChecked={expense?.paid ?? false} /> Already paid</label>
      <br /><small>Leave unchecked for something you plan to buy; it counts toward the budget but not toward settling up. Tick it (and pick who paid) once the money is spent.</small>
      <fieldset>
        <legend>
          Split{' '}
          <label><input type="radio" name="split" checked={split === 'equal'} onChange={() => setSplit('equal')} /> equally among</label>{' '}
          <label><input type="radio" name="split" checked={split === 'custom'} onChange={() => setSplit('custom')} /> custom amounts</label>
        </legend>
        {travelers.map((t) => (
          <label key={t.id} style={{ marginRight: 12 }}>
            {split === 'equal' ? (
              <input type="checkbox" name="in" value={t.id} defaultChecked={expense ? !!oldShare(t.id) : true} />
            ) : (
              <input name={`share:${t.id}`} type="number" min="0" step="0.01" size={8} defaultValue={oldShare(t.id)?.amount ?? ''} />
            )}{' '}
            {t.name}
          </label>
        ))}
      </fieldset>
      <label>Note <input name="note" defaultValue={expense?.note} /></label>{' '}
      <label>Receipt photo <input name="receipt" type="file" accept="image/*" /></label>
      <br />
      <button type="submit" disabled={saving}>{saving ? 'Saving...' : expense ? 'Save' : 'Add expense'}</button>{' '}
      {onCancel && <button type="button" onClick={onCancel}>Cancel</button>}
      {msg && <p role="alert">{msg}</p>}
    </form>
  )
}

export default function BudgetPage() {
  const { data, run } = useOutletContext<Ctx>()
  const { tripId } = useParams()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [budgetMsg, setBudgetMsg] = useState<string | null>(null)
  const trip = data.trips.find((t) => t.id === tripId)
  if (!trip) return <Navigate to="/" replace />

  const travelers = data.travelers.filter((t) => t.tripId === trip.id)
  const expenses = data.expenses.filter((e) => e.tripId === trip.id)
  const settlements = data.settlements.filter((s) => s.tripId === trip.id)
  const name = (id: string | null) => travelers.find((t) => t.id === id)?.name ?? 'someone'
  const venmo = (id: string) => travelers.find((t) => t.id === id)?.venmo
  const sums = summary(expenses)
  const owed = balances(expenses, settlements, travelers)
  const payments = settleUp(owed)

  async function saveBudget(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const caps = { preferredBudget: numOrNull(f.get('preferredBudget')), maxBudget: numOrNull(f.get('maxBudget')) }
    const err = budgetCapsError(caps) ?? (await run(() => db.updateTrip(trip!.id, { ...trip!, ...caps })))
    setBudgetMsg(err ?? 'Saved')
  }

  async function remove(e: Expense) {
    if (!confirm(`Delete "${e.title}"?`)) return
    setMsg(await run(() => db.deleteExpense(e)))
  }
  async function viewReceipt(path: string) {
    try {
      window.open(await db.receiptUrl(path), '_blank')
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <>
      <h1>Budget</h1>
      <p>
        Known trip total <strong>{fmtMoney(sums.total)}</strong>{sums.unpriced > 0 && ` (${sums.unpriced} unpriced)`} |
        Paid so far <strong>{fmtMoney(sums.paid)}</strong> | Planned, not yet paid <strong>{fmtMoney(sums.remaining)}</strong>
        {travelers.length > 0 && <> | Per person {fmtMoney(sums.total / travelers.length)}</>}
      </p>
      {msg && <p role="alert">{msg}</p>}

      <h2>Trip budget</h2>
      <p>
        {trip.preferredBudget == null && trip.maxBudget == null ? 'No budget set yet.' : (
          <>
            {trip.preferredBudget != null && <>Preferred {fmtMoney(trip.preferredBudget)}, <strong>{sums.total <= trip.preferredBudget ? `${fmtMoney(trip.preferredBudget - sums.total)} left` : `${fmtMoney(sums.total - trip.preferredBudget)} over`}</strong>. </>}
            {trip.maxBudget != null && <>Maximum {fmtMoney(trip.maxBudget)}{sums.total > trip.maxBudget && <strong>, over by {fmtMoney(sums.total - trip.maxBudget)}!</strong>}.</>}
          </>
        )}
      </p>
      <form onSubmit={saveBudget}>
        <label>Preferred group budget $ <input name="preferredBudget" type="number" min="0" step="0.01" defaultValue={trip.preferredBudget ?? ''} /></label>{' '}
        <label>Maximum $ <input name="maxBudget" type="number" min="0" step="0.01" defaultValue={trip.maxBudget ?? ''} /></label>{' '}
        <button type="submit">Save budget</button>
        {budgetMsg && <p role={budgetMsg === 'Saved' ? 'status' : 'alert'}>{budgetMsg}</p>}
      </form>

      <h2>Expenses</h2>
      {expenses.length === 0 && <p>No expenses yet.</p>}
      <ul>
        {expenses.map((e) =>
          editingId === e.id ? (
            <li key={e.id}>
              <ExpenseForm travelers={travelers} expense={e} onCancel={() => setEditingId(null)}
                onSave={async (v, file) => { const err = await run(() => db.updateExpense(e, v, file)); if (!err) setEditingId(null); return err }} />
            </li>
          ) : (
            <li key={e.id}>
              <strong>{e.title}</strong> {e.amount == null ? 'unpriced' : fmtMoney(e.amount)}
              {e.date && ` on ${e.date}`}
              {e.paidBy && `, paid by ${name(e.paidBy)}`}
              {e.amount != null && (e.paid ? ' (paid)' : ' (planned, not yet paid)')}
              {e.amount != null && e.shares.length > 0 && <> | split: {[...shareAmounts(e)].map(([id, amt]) => `${name(id)} ${fmtMoney(amt)}`).join(', ')}</>}
              {e.note && <> | {e.note}</>}{' '}
              {e.receiptPath && <button type="button" onClick={() => viewReceipt(e.receiptPath!)}>Receipt</button>}{' '}
              <button type="button" onClick={() => setEditingId(e.id)}>Edit</button>{' '}
              <button type="button" onClick={() => remove(e)}>Delete</button>
            </li>
          ),
        )}
      </ul>
      <h3>Add expense</h3>
      {travelers.length === 0 ? <p>Add travelers on the Overview page first.</p> : (
        <ExpenseForm travelers={travelers} onSave={(v, file) => run(() => db.addExpense(trip.id, v, file))} />
      )}

      <h2>Settle up</h2>
      <ul>
        {travelers.map((t) => {
          const b = owed.get(t.id) ?? 0
          return <li key={t.id}>{t.name}: {b > 0.005 ? `is owed ${fmtMoney(b)}` : b < -0.005 ? `owes ${fmtMoney(-b)}` : 'settled'}</li>
        })}
      </ul>
      {payments.length === 0 ? <p>Everyone is settled up.</p> : (
        <ul>
          {payments.map((p) => (
            <li key={p.from + p.to}>
              {name(p.from)} pays {name(p.to)} <strong>{fmtMoney(p.amount)}</strong>{' '}
              {venmo(p.to) ? (
                <a href={venmoLink(venmo(p.to)!, p.amount, trip.name)} target="_blank" rel="noreferrer">Pay with Venmo</a>
              ) : (
                <span>({name(p.to)} has no Venmo username)</span>
              )}{' '}
              <button type="button" onClick={async () => setMsg(await run(() => db.addSettlement(trip.id, p.from, p.to, p.amount)))}>Mark as paid</button>
            </li>
          ))}
        </ul>
      )}
      {settlements.length > 0 && (
        <>
          <h3>Recorded payments</h3>
          <ul>
            {settlements.map((s) => (
              <li key={s.id}>
                {name(s.from)} paid {name(s.to)} {fmtMoney(s.amount)}{' '}
                <button type="button" onClick={async () => setMsg(await run(() => db.deleteSettlement(s.id)))}>Undo</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}
