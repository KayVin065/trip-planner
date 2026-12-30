import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useOutletContext, useParams } from 'react-router'
import { apiGet } from '../api'
import type { Ctx } from '../App'
import * as db from '../db'
import { campgroundUrl, hoursSummary, type NpsAlert, type NpsPark, type RidbFacility } from '../research'
import type { SavedPlace } from '../store'

/** What a saved place hands to the itinerary form via router state. */
export type ItineraryPrefill = { title: string; location?: string; link?: string }

function useSearch<T>(fetcher: (q: string) => Promise<T[]>) {
  const [results, setResults] = useState<T[] | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function search(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const q = String(new FormData(e.currentTarget).get('q')).trim()
    if (!q) return
    setBusy(true)
    try {
      setResults(await fetcher(q))
      setMsg(null)
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err))
    }
    setBusy(false)
  }
  return { results, msg, busy, search }
}

export default function ResearchPage() {
  const { data, run } = useOutletContext<Ctx>()
  const { tripId } = useParams()
  const [msg, setMsg] = useState<string | null>(null)
  const [alerts, setAlerts] = useState<NpsAlert[]>([])
  const trip = data.trips.find((t) => t.id === tripId)
  const places = data.places.filter((p) => p.tripId === tripId)
  const savedParkCodes = places.filter((p) => p.kind === 'park' && p.externalId).map((p) => p.externalId!).join(',')

  const parks = useSearch<NpsPark>(async (q) => (await apiGet<{ data: NpsPark[] }>('nps', { path: 'parks', q, limit: '8' })).data)
  const camps = useSearch<RidbFacility>(async (q) => (await apiGet<{ RECDATA: RidbFacility[] }>('ridb', { path: 'facilities', query: q, activity: 'CAMPING', limit: '15' })).RECDATA)

  // current alerts for every saved park, one request
  useEffect(() => {
    if (!savedParkCodes) return setAlerts([])
    apiGet<{ data: NpsAlert[] }>('nps', { path: 'alerts', parkCode: savedParkCodes, limit: '50' }).then((r) => setAlerts(r.data), () => setAlerts([]))
  }, [savedParkCodes])

  if (!trip) return <Navigate to="/" replace />

  const save = async (p: Omit<SavedPlace, 'id' | 'tripId'>) => setMsg(await run(() => db.addPlace(trip.id, p)))
  const isSaved = (kind: SavedPlace['kind'], externalId: string) => places.some((p) => p.kind === kind && p.externalId === externalId)

  async function addLink(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const url = String(f.get('url')).trim()
    const name = String(f.get('name')).trim() || url
    if (!/^https?:\/\//.test(url)) return setMsg('Link must start with http:// or https://')
    await save({ kind: 'link', name, url, externalId: null, note: String(f.get('note')).trim() || null })
    form.reset()
  }

  const prefill = (p: SavedPlace): ItineraryPrefill => ({ title: p.name, location: p.kind === 'link' ? undefined : p.name, link: p.url ?? undefined })

  return (
    <>
      <h1>Research</h1>
      {msg && <p role="alert">{msg}</p>}

      <h2>Saved places</h2>
      {places.length === 0 && <p>Nothing saved yet. Search below or paste a link.</p>}
      <ul>
        {places.map((p) => (
          <li key={p.id}>
            <span className={`chip ${p.kind}`}>{p.kind}</span> <strong>{p.name}</strong>{' '}
            {p.url && <a href={p.url} target="_blank" rel="noreferrer">Open</a>}{' '}
            {p.note && <>| {p.note} </>}
            <Link to={`/trips/${trip.id}/itinerary`} state={prefill(p)}>Add to itinerary</Link>{' '}
            <button type="button" onClick={async () => setMsg(await run(() => db.deletePlace(p.id)))}>Remove</button>
            {p.kind === 'park' && alerts.some((a) => a.parkCode === p.externalId) && (
              <ul>
                {alerts.filter((a) => a.parkCode === p.externalId).map((a) => (
                  <li key={a.id}>{a.category}: {a.url ? <a href={a.url} target="_blank" rel="noreferrer">{a.title}</a> : a.title}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={addLink}>
        <label>Paste a link (Airbnb, hotel, anything) <input name="url" type="url" size={40} /></label>{' '}
        <label>Name <input name="name" /></label>{' '}
        <label>Note <input name="note" /></label>{' '}
        <button type="submit">Save link</button>
      </form>

      <h2>National parks</h2>
      <form onSubmit={parks.search}>
        <label>Search <input name="q" placeholder="Zion" /></label>{' '}
        <button type="submit" disabled={parks.busy}>{parks.busy ? 'Searching...' : 'Search parks'}</button>
        {parks.msg && <p role="alert">{parks.msg}</p>}
      </form>
      {parks.results?.length === 0 && <p>No parks found.</p>}
      <ul>
        {parks.results?.map((p) => (
          <li key={p.parkCode}>
            <strong>{p.fullName}</strong> ({p.states}) <a href={p.url} target="_blank" rel="noreferrer">nps.gov</a>{' '}
            {isSaved('park', p.parkCode) ? <span>(saved)</span> : (
              <button type="button" onClick={() => save({ kind: 'park', name: p.fullName, url: p.url, externalId: p.parkCode, note: null })}>Save to trip</button>
            )}
            <ul>
              {p.operatingHours.map((h) => (
                <li key={h.name}>{h.name}: {hoursSummary(h.standardHours)}{h.description && <> <small>{h.description}</small></>}</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>

      <h2>Campgrounds (Recreation.gov)</h2>
      <form onSubmit={camps.search}>
        <label>Search <input name="q" placeholder="Zion" /></label>{' '}
        <button type="submit" disabled={camps.busy}>{camps.busy ? 'Searching...' : 'Search campgrounds'}</button>
        {camps.msg && <p role="alert">{camps.msg}</p>}
      </form>
      {camps.results?.length === 0 && <p>No campgrounds found.</p>}
      <ul>
        {camps.results?.map((f) => (
          <li key={f.FacilityID}>
            <strong>{f.FacilityName}</strong> {f.Reservable ? <a href={campgroundUrl(f)} target="_blank" rel="noreferrer">Book on Recreation.gov</a> : '(first come, first served)'}{' '}
            {isSaved('campground', f.FacilityID) ? <span>(saved)</span> : (
              <button type="button" onClick={() => save({ kind: 'campground', name: f.FacilityName, url: f.Reservable ? campgroundUrl(f) : null, externalId: f.FacilityID, note: null })}>Save to trip</button>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}
