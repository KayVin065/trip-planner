import { useState, type FormEvent } from 'react'
import { Navigate, useOutletContext, useParams } from 'react-router'
import type { Ctx } from '../App'
import * as db from '../db'
import { packingError, type PackingItem, type Traveler } from '../store'

function PackingList({ title, items, travelers, canAssign, onAdd, onPatch, onDelete }: {
  title: string
  items: PackingItem[]
  travelers: Traveler[]
  canAssign: boolean // shared list: choose who is bringing each item
  onAdd: (name: string, quantity: number, travelerId: string | null) => Promise<string | null>
  onPatch: (item: PackingItem, patch: Partial<PackingItem>) => Promise<string | null>
  onDelete: (item: PackingItem) => Promise<string | null>
}) {
  const [msg, setMsg] = useState<string | null>(null)
  const packed = items.filter((i) => i.packed).length
  const groups = canAssign
    ? [{ key: '', label: 'Everyone', items: items.filter((i) => !i.travelerId) }, ...travelers.map((t) => ({ key: t.id, label: t.name, items: items.filter((i) => i.travelerId === t.id) }))].filter((g) => g.items.length)
    : [{ key: '', label: '', items }]

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const values = { name: String(f.get('name')).trim(), quantity: Number(f.get('quantity') || 1), travelerId: String(f.get('travelerId') ?? '') || null }
    const err = packingError(values) ?? (await onAdd(values.name, values.quantity, values.travelerId))
    setMsg(err)
    if (!err) form.reset()
  }

  return (
    <section>
      <h2>{title} <small>{packed} of {items.length} packed</small></h2>
      {items.length === 0 && <p>Nothing on this list yet.</p>}
      {groups.map((g) => (
        <div key={g.key}>
          {g.label && <h3>{g.label}</h3>}
          <ul>
            {g.items.map((i) => (
              <li key={i.id}>
                <label>
                  <input type="checkbox" checked={i.packed} onChange={async (e) => setMsg(await onPatch(i, { packed: e.target.checked }))} />{' '}
                  {i.quantity > 1 && `${i.quantity} x `}{i.packed ? <s>{i.name}</s> : i.name}
                </label>{' '}
                {canAssign && (
                  <select value={i.travelerId ?? ''} onChange={async (e) => setMsg(await onPatch(i, { travelerId: e.target.value || null }))}>
                    <option value="">Everyone</option>
                    {travelers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                )}{' '}
                <button type="button" onClick={async () => setMsg(await onDelete(i))}>Delete</button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <form onSubmit={add}>
        <label>Item <input name="name" /></label>{' '}
        <label>Qty <input name="quantity" type="number" min="1" step="1" defaultValue={1} size={3} /></label>{' '}
        {canAssign && (
          <label>Brought by{' '}
            <select name="travelerId" defaultValue="">
              <option value="">Everyone</option>
              {travelers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
        )}{' '}
        <button type="submit">Add</button>
        {msg && <p role="alert">{msg}</p>}
      </form>
    </section>
  )
}

export default function PackingPage() {
  const { data, session, run } = useOutletContext<Ctx>()
  const { tripId } = useParams()
  const trip = data.trips.find((t) => t.id === tripId)
  if (!trip) return <Navigate to="/" replace />

  const travelers = data.travelers.filter((t) => t.tripId === trip.id)
  const all = data.packing.filter((p) => p.tripId === trip.id)
  const me = session.user.id
  const listProps = (owner: string | null) => ({
    travelers,
    items: all.filter((p) => p.ownerUserId === owner),
    canAssign: owner === null,
    onAdd: (name: string, quantity: number, travelerId: string | null) => run(() => db.addPackingItem(trip.id, owner, { name, quantity, travelerId })),
    onPatch: (item: PackingItem, patch: Partial<PackingItem>) => run(() => db.updatePackingItem(item.id, patch)),
    onDelete: (item: PackingItem) => run(() => db.deletePackingItem(item.id)),
  })

  return (
    <>
      <h1>Packing</h1>
      <PackingList title="Group list" {...listProps(null)} />
      <p><small>Everyone on the trip sees the group list.</small></p>
      <PackingList title="My list" {...listProps(me)} />
      <p><small>Only you can see your list.</small></p>
    </>
  )
}
