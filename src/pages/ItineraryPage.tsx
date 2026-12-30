import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useOutletContext, useParams } from 'react-router'
import type { Ctx } from '../App'
import type { ItineraryPrefill } from './ResearchPage'
import * as db from '../db'
import { toIcs } from '../ics'
import { byDateTime, eachDay, itemEnd, itemError, type ItemKind, type ItineraryItem, type Trip } from '../store'
import { fmtDay } from './TripFields'

const kinds: ItemKind[] = ['activity', 'travel', 'lodging']

type Draft = Omit<ItineraryItem, 'id' | 'tripId'>

function ItemForm({ trip, item, prefill, onSave, onCancel }: {
  trip: Trip
  item?: ItineraryItem
  prefill?: ItineraryPrefill // from "Add to itinerary" on the Research page
  onSave: (draft: Draft) => Promise<string | null>
  onCancel?: () => void
}) {
  const [kind, setKind] = useState<ItemKind>(item?.kind ?? 'activity')
  const [msg, setMsg] = useState<string | null>(null)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const str = (k: string) => String(f.get(k) ?? '').trim() || undefined
    const draft: Draft = {
      kind,
      title: String(f.get('title')),
      date: String(f.get('date')),
      startTime: kind === 'lodging' ? undefined : str('startTime'),
      endTime: kind === 'lodging' ? undefined : str('endTime'),
      nights: kind === 'lodging' ? Number(f.get('nights')) : undefined,
      location: str('location'),
      confirmation: str('confirmation'),
      link: str('link'),
      notes: str('notes'),
    }
    const err = itemError(draft, trip) ?? (await onSave(draft))
    setMsg(err)
    if (err) return
    if (!item) {
      form.reset()
      setKind('activity')
    }
  }

  return (
    <form onSubmit={submit}>
      <label>Type{' '}
        <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as ItemKind)}>
          {kinds.map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
      </label>{' '}
      <label>Title <input name="title" defaultValue={item?.title ?? prefill?.title} /></label>{' '}
      <label>{kind === 'lodging' ? 'Check-in' : 'Date'}{' '}
        <input name="date" type="date" min={trip.startDate} max={trip.endDate} defaultValue={item?.date ?? trip.startDate} />
      </label>{' '}
      {kind === 'lodging' ? (
        <label>Nights <input name="nights" type="number" min="1" step="1" defaultValue={item?.nights ?? 1} /></label>
      ) : (
        <>
          <label>Start <input name="startTime" type="time" defaultValue={item?.startTime} /></label>{' '}
          <label>End <input name="endTime" type="time" defaultValue={item?.endTime} /></label>
        </>
      )}
      <br />
      <label>Location <input name="location" defaultValue={item?.location ?? prefill?.location} /></label>{' '}
      <label>Confirmation # <input name="confirmation" defaultValue={item?.confirmation} /></label>{' '}
      <label>Link <input name="link" type="url" defaultValue={item?.link ?? prefill?.link} /></label>
      <br />
      <label>Notes <textarea name="notes" defaultValue={item?.notes} /></label>
      <br />
      <button type="submit">{item ? 'Save' : 'Add item'}</button>{' '}
      {onCancel && <button type="button" onClick={onCancel}>Cancel</button>}
      {msg && <p role="alert">{msg}</p>}
    </form>
  )
}

function Item({ item, onEdit, onDelete }: { item: ItineraryItem; onEdit: () => void; onDelete: () => void }) {
  return (
    <li>
      <strong>{item.title}</strong>
      {item.kind === 'travel' && <span className="chip travel">Travel</span>}
      {item.kind === 'lodging' && <span className="chip lodging">Lodging, {item.nights} night{item.nights === 1 ? '' : 's'}</span>}
      {item.startTime && <> {item.startTime}{item.endTime && ` to ${item.endTime}`}</>}
      {item.location && <> at {item.location}</>}
      {item.confirmation && <> (confirmation {item.confirmation})</>}
      {item.link && <> <a href={item.link} target="_blank" rel="noreferrer">Booking link</a></>}
      {item.notes && <p>{item.notes}</p>}
      <button type="button" onClick={onEdit}>Edit</button>{' '}
      <button type="button" onClick={onDelete}>Delete</button>
    </li>
  )
}

export default function ItineraryPage() {
  const { data, run } = useOutletContext<Ctx>()
  const { tripId } = useParams()
  const [view, setView] = useState<'glance' | 'day'>('glance')
  const [dayIndex, setDayIndex] = useState(0)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const prefill = (useLocation().state ?? undefined) as ItineraryPrefill | undefined
  const trip = data.trips.find((t) => t.id === tripId)
  if (!trip) return <Navigate to="/" replace />

  const items = data.items.filter((i) => i.tripId === trip.id).sort(byDateTime)
  const days = eachDay(trip.startDate, trip.endDate)
  const shownDays = view === 'glance' ? days : [days[Math.min(dayIndex, days.length - 1)]]

  const add = (draft: Draft) => run(() => db.addItem(trip.id, draft))
  const update = async (id: string, draft: Draft) => {
    const err = await run(() => db.updateItem(id, draft))
    if (!err) setEditingId(null)
    return err
  }
  async function remove(item: ItineraryItem) {
    if (!confirm(`Delete "${item.title}"?`)) return
    setMsg(await run(() => db.deleteItem(item.id)))
  }

  function download() {
    const blob = new Blob([toIcs(trip!, items)], { type: 'text/calendar' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${trip!.name}.ics`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <>
      <h1>Itinerary</h1>
      <p>
        <button type="button" disabled={view === 'glance'} onClick={() => setView('glance')}>At a glance</button>{' '}
        <button type="button" disabled={view === 'day'} onClick={() => setView('day')}>Day by day</button>{' '}
        <button type="button" disabled={items.length === 0} onClick={download}>Download calendar (.ics)</button>
      </p>
      {msg && <p role="alert">{msg}</p>}
      {view === 'day' && (
        <p>
          <button type="button" disabled={dayIndex === 0} onClick={() => setDayIndex(dayIndex - 1)}>Previous day</button>{' '}
          Day {dayIndex + 1} of {days.length}{' '}
          <button type="button" disabled={dayIndex >= days.length - 1} onClick={() => setDayIndex(dayIndex + 1)}>Next day</button>
        </p>
      )}

      {shownDays.map((day) => {
        const todays = items.filter((i) => i.date === day)
        // lodging checked in earlier that is still occupied tonight
        const staying = items.filter((i) => i.kind === 'lodging' && i.date < day && day < itemEnd(i))
        const checkouts = items.filter((i) => i.kind === 'lodging' && itemEnd(i) === day)
        return (
          <section key={day}>
            <h3>{fmtDay(day)}</h3>
            {staying.map((i) => {
              const night = Math.round((Date.parse(day) - Date.parse(i.date)) / 86400000) + 1
              return <p key={i.id}>Staying at {i.title} (night {night} of {i.nights})</p>
            })}
            {todays.length + staying.length + checkouts.length === 0 && <p>Nothing planned.</p>}
            <ul>
              {todays.map((i) =>
                editingId === i.id ? (
                  <li key={i.id}>
                    <ItemForm trip={trip} item={i} onSave={(draft) => update(i.id, draft)} onCancel={() => setEditingId(null)} />
                  </li>
                ) : (
                  <Item key={i.id} item={i} onEdit={() => setEditingId(i.id)} onDelete={() => remove(i)} />
                ),
              )}
            </ul>
            {checkouts.length > 0 && <p>Check-out: {checkouts.map((i) => i.title).join(', ')}</p>}
          </section>
        )
      })}

      <h2>Add item</h2>
      {prefill && <p>Filled in from Research: {prefill.title}</p>}
      <ItemForm key={prefill?.title} trip={trip} prefill={prefill} onSave={add} />
    </>
  )
}
