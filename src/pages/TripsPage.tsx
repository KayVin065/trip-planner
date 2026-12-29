import { useState, type FormEvent } from 'react'
import { Link, useOutletContext } from 'react-router'
import { labelError, tripError, type Data } from '../store'

export type Ctx = { data: Data; setData: (update: (d: Data) => Data) => void }

const today = new Date().toISOString().slice(0, 10)

export default function TripsPage() {
  const { data, setData } = useOutletContext<Ctx>()
  const [tripMsg, setTripMsg] = useState<string | null>(null)
  const [labelMsg, setLabelMsg] = useState<string | null>(null)

  function addTrip(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const trip = {
      name: String(f.get('name')),
      startDate: String(f.get('startDate')),
      endDate: String(f.get('endDate')),
      labelIds: f.getAll('labelIds').map(String),
    }
    const err = tripError(trip)
    setTripMsg(err)
    if (err) return
    setData((d) => ({ ...d, trips: [...d.trips, { ...trip, id: crypto.randomUUID() }] }))
    form.reset()
  }

  function deleteTrip(id: string, name: string) {
    if (!confirm(`Delete trip "${name}"?`)) return
    setData((d) => ({ ...d, trips: d.trips.filter((t) => t.id !== id) }))
  }

  function addLabel(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const label = { name: String(f.get('name')).trim(), color: String(f.get('color')) }
    const err = labelError(label, data.labels)
    setLabelMsg(err)
    if (err) return
    setData((d) => ({ ...d, labels: [...d.labels, { ...label, id: crypto.randomUUID() }] }))
    form.reset()
  }

  function deleteLabel(id: string, name: string) {
    if (!confirm(`Delete label "${name}"? It will be removed from every trip.`)) return
    setData((d) => ({
      labels: d.labels.filter((l) => l.id !== id),
      trips: d.trips.map((t) => ({ ...t, labelIds: t.labelIds.filter((x) => x !== id) })),
    }))
  }

  const labelById = new Map(data.labels.map((l) => [l.id, l]))

  return (
    <>
      <h1>My trips</h1>
      {data.trips.length === 0 && <p>No trips yet. Create one below.</p>}
      <ul>
        {data.trips.map((t) => (
          <li key={t.id}>
            <Link to={`/trips/${t.id}`}>{t.name}</Link> {t.startDate} to {t.endDate}{' '}
            {t.labelIds.map((id) => {
              const l = labelById.get(id)
              return l && <span key={id} className="chip" style={{ background: l.color }}>{l.name}</span>
            })}{' '}
            <button type="button" onClick={() => deleteTrip(t.id, t.name)}>Delete</button>
          </li>
        ))}
      </ul>

      <h2>New trip</h2>
      <form onSubmit={addTrip}>
        <label>Name <input name="name" /></label>{' '}
        <label>Start <input name="startDate" type="date" defaultValue={today} /></label>{' '}
        <label>End <input name="endDate" type="date" defaultValue={today} /></label>
        <fieldset>
          <legend>Labels</legend>
          {data.labels.length === 0 && <span>No labels yet.</span>}
          {data.labels.map((l) => (
            <label key={l.id}>
              <input type="checkbox" name="labelIds" value={l.id} />
              <span className="chip" style={{ background: l.color }}>{l.name}</span>
            </label>
          ))}
        </fieldset>
        <button type="submit">Create trip</button>
        {tripMsg && <p role="alert">{tripMsg}</p>}
      </form>

      <h2>Labels</h2>
      <ul>
        {data.labels.map((l) => (
          <li key={l.id}>
            <span className="chip" style={{ background: l.color }}>{l.name}</span>{' '}
            <button type="button" onClick={() => deleteLabel(l.id, l.name)}>Delete</button>
          </li>
        ))}
      </ul>
      <form onSubmit={addLabel}>
        <label>Name <input name="name" /></label>{' '}
        <label>Color <input name="color" type="color" defaultValue="#4caf50" /></label>{' '}
        <button type="submit">Add label</button>
        {labelMsg && <p role="alert">{labelMsg}</p>}
      </form>
    </>
  )
}
