import { useState, type FormEvent } from 'react'
import { Link, Navigate, useOutletContext, useParams } from 'react-router'
import { byDateTime, today, tripError, type Trip } from '../store'
import TripFields, { fmtDay, readTripFields } from './TripFields'
import type { Ctx } from './TripsPage'

function countdown(trip: Trip): string {
  const now = today()
  if (now > trip.endDate) return 'This trip is over.'
  if (now >= trip.startDate) return 'Trip in progress!'
  const days = Math.round((Date.parse(trip.startDate) - Date.parse(now)) / 86400000)
  return days === 1 ? 'Trip starts tomorrow!' : `${days} days until the trip.`
}

export default function OverviewPage() {
  const { data, setData } = useOutletContext<Ctx>()
  const { tripId } = useParams()
  const [editing, setEditing] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const trip = data.trips.find((t) => t.id === tripId)
  if (!trip) return <Navigate to="/" replace />

  const items = data.items.filter((i) => i.tripId === trip.id)
  const labels = data.labels.filter((l) => trip.labelIds.includes(l.id))
  const upcoming = items.filter((i) => i.date >= today()).sort(byDateTime).slice(0, 3)

  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const edited = readTripFields(e.currentTarget)
    const err = tripError(edited, items)
    setMsg(err)
    if (err) return
    setData((d) => ({ ...d, trips: d.trips.map((t) => (t.id === trip!.id ? { ...t, ...edited } : t)) }))
    setEditing(false)
  }

  return (
    <>
      <h1>{trip.name}</h1>
      <p>{fmtDay(trip.startDate)} to {fmtDay(trip.endDate)}</p>
      <p>{labels.map((l) => <span key={l.id} className="chip" style={{ background: l.color }}>{l.name}</span>)}</p>
      <p>{countdown(trip)}</p>

      {editing ? (
        <form onSubmit={save}>
          <TripFields labels={data.labels} trip={trip} />
          <button type="submit">Save</button>{' '}
          <button type="button" onClick={() => { setEditing(false); setMsg(null) }}>Cancel</button>
          {msg && <p role="alert">{msg}</p>}
        </form>
      ) : (
        <button type="button" onClick={() => setEditing(true)}>Edit trip</button>
      )}

      <h2>Coming up</h2>
      {upcoming.length === 0 && <p>Nothing scheduled yet. <Link to={`/trips/${trip.id}/itinerary`}>Plan the itinerary</Link>.</p>}
      <ul>
        {upcoming.map((i) => (
          <li key={i.id}>{fmtDay(i.date)}{i.startTime && ` ${i.startTime}`}: {i.title}</li>
        ))}
      </ul>
    </>
  )
}
