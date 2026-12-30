import { useState, type FormEvent } from 'react'
import { Link, useOutletContext } from 'react-router'
import type { Ctx } from '../App'
import * as db from '../db'
import { LOCAL_KEY, labelError, loadLocal, today, tripError } from '../store'
import TripFields, { readTripFields } from './TripFields'

const blank = { name: '', startDate: today(), endDate: today(), labelIds: [], preferredBudget: null, maxBudget: null }

export default function TripsPage() {
  const { data, session, run } = useOutletContext<Ctx>()
  const [tripMsg, setTripMsg] = useState<string | null>(null)
  const [labelMsg, setLabelMsg] = useState<string | null>(null)
  const [local, setLocal] = useState(loadLocal)
  const me = session.user.id
  const myLabels = data.labels.filter((l) => l.ownerId === me)

  async function addTrip(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const trip = readTripFields(form)
    const err = tripError(trip) ?? (await run(() => db.addTrip(trip)))
    setTripMsg(err)
    if (!err) form.reset()
  }

  async function deleteTrip(id: string, name: string) {
    if (!confirm(`Delete trip "${name}" and its itinerary?`)) return
    setTripMsg(await run(() => db.deleteTrip(id)))
  }

  async function addLabel(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const label = { name: String(f.get('name')).trim(), color: String(f.get('color')) }
    const err = labelError(label, myLabels) ?? (await run(() => db.addLabel(label)))
    setLabelMsg(err)
    if (!err) form.reset()
  }

  async function deleteLabel(id: string, name: string) {
    if (!confirm(`Delete label "${name}"? It will be removed from every trip.`)) return
    setLabelMsg(await run(() => db.deleteLabel(id)))
  }

  async function upload() {
    if (!local) return
    const err = await run(() => db.uploadLocal(local, myLabels))
    setTripMsg(err)
    if (err) return
    localStorage.removeItem(LOCAL_KEY)
    setLocal(null)
  }

  const labelById = new Map(data.labels.map((l) => [l.id, l]))

  return (
    <>
      <h1>My trips</h1>
      {local && (
        <p>
          This browser has {local.trips.length} trip{local.trips.length === 1 ? '' : 's'} saved from before accounts existed.{' '}
          <button type="button" onClick={upload}>Upload to my account</button>
        </p>
      )}
      {data.trips.length === 0 && <p>No trips yet. Create one below.</p>}
      <ul>
        {data.trips.map((t) => (
          <li key={t.id}>
            <Link to={`/trips/${t.id}`}>{t.name}</Link> {t.startDate} to {t.endDate}{' '}
            {t.labelIds.map((id) => {
              const l = labelById.get(id)
              return l && <span key={id} className="chip" style={{ background: l.color }}>{l.name}</span>
            })}{' '}
            {t.ownerId === me ? <button type="button" onClick={() => deleteTrip(t.id, t.name)}>Delete</button> : <span>(shared with you)</span>}
          </li>
        ))}
      </ul>

      <h2>New trip</h2>
      <form onSubmit={addTrip}>
        <TripFields labels={myLabels} trip={blank} />
        <button type="submit">Create trip</button>
        {tripMsg && <p role="alert">{tripMsg}</p>}
      </form>

      <h2>Labels</h2>
      <ul>
        {myLabels.map((l) => (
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
