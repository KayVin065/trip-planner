import { useState, type FormEvent } from 'react'
import { Link, Navigate, useOutletContext, useParams } from 'react-router'
import type { Ctx } from '../App'
import { fmtMoney, summary } from '../budget'
import * as db from '../db'
import { byDateTime, today, tripError, type Trip } from '../store'
import TripFields, { fmtDay, readTripFields } from './TripFields'

function countdown(trip: Trip): string {
  const now = today()
  if (now > trip.endDate) return 'This trip is over.'
  if (now >= trip.startDate) return 'Trip in progress!'
  const days = Math.round((Date.parse(trip.startDate) - Date.parse(now)) / 86400000)
  return days === 1 ? 'Trip starts tomorrow!' : `${days} days until the trip.`
}

export default function OverviewPage() {
  const { data, session, run } = useOutletContext<Ctx>()
  const { tripId } = useParams()
  const [editing, setEditing] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [guestMsg, setGuestMsg] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const trip = data.trips.find((t) => t.id === tripId)
  if (!trip) return <Navigate to="/" replace />

  const items = data.items.filter((i) => i.tripId === trip.id)
  const labels = data.labels.filter((l) => trip.labelIds.includes(l.id))
  const travelers = data.travelers.filter((t) => t.tripId === trip.id)
  const upcoming = items.filter((i) => i.date >= today()).sort(byDateTime).slice(0, 3)
  const sums = summary(data.expenses.filter((e) => e.tripId === trip.id))
  const inviteLink = `${location.origin}/join/${trip.inviteToken}`
  const myLabels = data.labels.filter((l) => l.ownerId === session.user.id)

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const edited = readTripFields(e.currentTarget)
    const err = tripError(edited, items) ?? (await run(() => db.updateTrip(trip!.id, edited)))
    setMsg(err)
    if (!err) setEditing(false)
  }

  async function addGuest(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const name = String(f.get('name')).trim()
    const venmo = String(f.get('venmo')).trim() || null
    const err = name ? await run(() => db.addGuest(trip!.id, name, venmo)) : 'Name is required'
    setGuestMsg(err)
    if (!err) form.reset()
  }

  async function removeTraveler(id: string, name: string) {
    if (!confirm(`Remove ${name} from this trip?`)) return
    setGuestMsg(await run(() => db.deleteTraveler(id)))
  }

  return (
    <>
      <h1>{trip.name}</h1>
      <p>{fmtDay(trip.startDate)} to {fmtDay(trip.endDate)}</p>
      <p>{labels.map((l) => <span key={l.id} className="chip" style={{ background: l.color }}>{l.name}</span>)}</p>
      <p>{countdown(trip)}</p>

      {editing ? (
        <form onSubmit={save}>
          <TripFields labels={myLabels} trip={trip} />
          <button type="submit">Save</button>{' '}
          <button type="button" onClick={() => { setEditing(false); setMsg(null) }}>Cancel</button>
          {msg && <p role="alert">{msg}</p>}
        </form>
      ) : (
        <>
          <button type="button" onClick={() => setEditing(true)}>Edit trip</button>
          {msg && <p role="alert">{msg}</p>}
        </>
      )}

      <h2>Budget</h2>
      <p>
        Known trip budget <strong>{fmtMoney(sums.total)}</strong>{sums.unpriced > 0 && ` (${sums.unpriced} expenses still unpriced)`} |
        Paid to vendors <strong>{fmtMoney(sums.paid)}</strong> | Remaining vendor costs <strong>{fmtMoney(sums.remaining)}</strong> |
        Preferred {trip.preferredBudget == null ? 'not set' : fmtMoney(trip.preferredBudget)}, maximum {trip.maxBudget == null ? 'not set' : fmtMoney(trip.maxBudget)}{' '}
        <Link to={`/trips/${trip.id}/budget`}>Full budget</Link>
      </p>

      <h2>Travelers</h2>
      <ul>
        {travelers.map((t) => (
          <li key={t.id}>
            {t.name}{t.userId ? '' : ' (guest)'}{t.userId === session.user.id ? ' (you)' : ''}{t.venmo && `, Venmo @${t.venmo.replace(/^@/, '')}`}{' '}
            {t.userId !== session.user.id && <button type="button" onClick={() => removeTraveler(t.id, t.name)}>Remove</button>}
          </li>
        ))}
      </ul>
      <form onSubmit={addGuest}>
        <label>Add a guest (no account needed) <input name="name" /></label>{' '}
        <label>Venmo username (optional) <input name="venmo" /></label>{' '}
        <button type="submit">Add guest</button>
        {guestMsg && <p role="alert">{guestMsg}</p>}
      </form>
      <p>
        <label>Invite link <input readOnly value={inviteLink} size={50} onFocus={(e) => e.currentTarget.select()} /></label>{' '}
        <button type="button" onClick={() => navigator.clipboard.writeText(inviteLink).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy'}</button>
        <br />Anyone with this link can join the trip after signing in.
      </p>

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
