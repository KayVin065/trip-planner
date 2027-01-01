import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useOutletContext, useParams } from 'react-router'
import { apiGet } from '../api'
import type { Ctx } from '../App'
import * as db from '../db'
import { allParks, campgroundUrl, closedDays, filterParks, parkTypes, type NpsAlert, type NpsPark, type ParkType, type RidbFacility } from '../research'
import { eachDay, type SavedPlace, type Trip } from '../store'

/** What a saved place hands to the itinerary form via router state. */
export type ItineraryPrefill = { title: string; location?: string; link?: string }

type Range = { start: string; end: string }

const field = (f: FormData, name: string) => String(f.get(name) ?? '').trim()

/** Form-driven search in pages: the fetcher gets the form and the offset of the page to load. */
function useSearch<T>(pageSize: number, fetcher: (f: FormData, start: number) => Promise<{ items: T[]; total: number }>) {
  const [results, setResults] = useState<T[] | null>(null)
  const [total, setTotal] = useState(0)
  const [start, setStart] = useState(0)
  const [form, setForm] = useState<FormData | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function load(f: FormData, from: number) {
    setBusy(true)
    try {
      const r = await fetcher(f, from)
      setResults(r.items)
      setTotal(r.total)
      setStart(from)
      setForm(f)
      setMsg(null)
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err))
    }
    setBusy(false)
  }
  const search = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); load(new FormData(e.currentTarget), 0) }
  const page = Math.floor(start / pageSize) + 1
  const pages = Math.ceil(total / pageSize)
  const goTo = (n: number) => form && n >= 1 && n <= pages && n !== page && load(form, (n - 1) * pageSize)
  return { results, total, msg, busy, search, page, pages, goTo }
}

function Pager({ s }: { s: { page: number; pages: number; busy: boolean; goTo: (n: number) => void } }) {
  // typed value lives here until Enter or blur, so the box is editable while the page stays put
  const [draft, setDraft] = useState(String(s.page))
  useEffect(() => setDraft(String(s.page)), [s.page])
  if (s.pages < 2) return null
  const commit = () => { const n = Number(draft); n >= 1 && n <= s.pages ? s.goTo(n) : setDraft(String(s.page)) }
  return (
    <p>
      <button type="button" onClick={() => s.goTo(s.page - 1)} disabled={s.busy || s.page <= 1}>Previous</button>{' '}
      Page <input type="number" min={1} max={s.pages} value={draft} style={{ width: '4em' }} disabled={s.busy}
        onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit() } }} /> of {s.pages}{' '}
      <button type="button" onClick={() => s.goTo(s.page + 1)} disabled={s.busy || s.page >= s.pages}>Next</button>
    </p>
  )
}

type NewPlace = Omit<SavedPlace, 'id' | 'tripId'>

/** Inside a trip: one "Save to trip" button. Outside: "Add to trip" reveals a dropdown of the user's trips. */
function SaveControl({ place, trip, trips, saved, onSave }: { place: NewPlace; trip?: Trip; trips: Trip[]; saved: SavedPlace[]; onSave: (tripId: string, place: NewPlace) => void }) {
  const [open, setOpen] = useState(false)
  const savedIn = trips.filter((t) => saved.some((p) => p.tripId === t.id && p.kind === place.kind && p.externalId === place.externalId))
  if (trip) return savedIn.some((t) => t.id === trip.id) ? <span>(saved)</span> : <button type="button" onClick={() => onSave(trip.id, place)}>Save to trip</button>
  if (trips.length === 0) return <small>Create a trip to save this.</small>
  return (
    <>
      {savedIn.length > 0 && <span>(saved to {savedIn.map((t) => t.name).join(', ')}) </span>}
      {open ? (
        <select autoFocus onChange={(e) => { if (e.target.value) onSave(e.target.value, place); setOpen(false) }} onBlur={() => setOpen(false)}>
          <option value="">Choose a trip...</option>
          {trips.map((t) => <option key={t.id} value={t.id} disabled={savedIn.includes(t)}>{t.name}{savedIn.includes(t) ? ' (saved)' : ''}</option>)}
        </select>
      ) : (
        <button type="button" onClick={() => setOpen(true)}>Add to trip</button>
      )}
    </>
  )
}

/** Inside a trip (/trips/:id/research) parks can be saved and are checked against the trip's dates.
 *  Standalone (/research) the visitor picks the dates to check against. */
export default function ResearchPage() {
  const { data, run } = useOutletContext<Ctx>()
  const { tripId } = useParams()
  const [msg, setMsg] = useState<string | null>(null)
  const [alerts, setAlerts] = useState<NpsAlert[]>([])
  const [range, setRange] = useState<Range | null>(null)
  const trip = data.trips.find((t) => t.id === tripId)
  const places = data.places.filter((p) => p.tripId === tripId)
  const savedParkCodes = places.filter((p) => p.kind === 'park' && p.externalId).map((p) => p.externalId!).join(',')

  const [hidden, setHidden] = useState(0)
  const parks = useSearch<NpsPark>(20, async (f, start) => {
    let dates: Range | null = trip ? { start: trip.startDate, end: trip.endDate } : null
    if (!trip) {
      const s = field(f, 'start')
      const e = field(f, 'end') || s
      if (e < s || (e && !s)) throw new Error('Enter a start date, and an end date on or after it')
      dates = s ? { start: s, end: e } : null
      setRange(dates)
    }
    const matches = filterParks(await allParks(), { q: field(f, 'q'), state: field(f, 'state'), type: field(f, 'type') as ParkType })
    // sites closed on every day of the dates are left out before paging
    const open = dates ? matches.filter((p) => closedDays(p, dates.start, dates.end).length < eachDay(dates.start, dates.end).length) : matches
    setHidden(matches.length - open.length)
    return { items: open.slice(start, start + 20), total: open.length }
  })
  const camps = useSearch<RidbFacility>(15, async (f, start) => {
    const q = field(f, 'q')
    if (!q) throw new Error('Enter a campground name or area')
    const r = await apiGet<{ RECDATA: RidbFacility[]; METADATA: { RESULTS: { TOTAL_COUNT: number } } }>('ridb', { path: 'facilities', query: q, activity: 'CAMPING', limit: '15', offset: String(start) })
    return { items: r.RECDATA, total: r.METADATA.RESULTS.TOTAL_COUNT }
  })

  // start the catalog download now so the first search does not wait for it
  useEffect(() => { allParks().catch(() => {}) }, [])

  // current alerts for every saved park, one request
  useEffect(() => {
    if (!savedParkCodes) return setAlerts([])
    apiGet<{ data: NpsAlert[] }>('nps', { path: 'alerts', parkCode: savedParkCodes, limit: '50' }).then((r) => setAlerts(r.data), () => setAlerts([]))
  }, [savedParkCodes])

  if (tripId && !trip) return <Navigate to="/" replace />

  const dates: Range | null = trip ? { start: trip.startDate, end: trip.endDate } : range
  const dayCount = dates ? eachDay(dates.start, dates.end).length : 0

  const save = async (tripId: string, p: NewPlace) => setMsg(await run(() => db.addPlace(tripId, p)))
  const saveControl = (place: NewPlace) => <SaveControl place={place} trip={trip} trips={data.trips} saved={data.places} onSave={save} />

  async function addLink(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const url = field(f, 'url')
    const name = field(f, 'name') || url
    if (!/^https?:\/\//.test(url)) return setMsg('Link must start with http:// or https://')
    await save(trip!.id, { kind: 'link', name, url, externalId: null, note: field(f, 'note') || null })
    form.reset()
  }

  const prefill = (p: SavedPlace): ItineraryPrefill => ({ title: p.name, location: p.kind === 'link' ? undefined : p.name, link: p.url ?? undefined })

  return (
    <>
      <h1>Research</h1>
      {!trip && <p>Pick dates to see only sites open then. Use "Add to trip" to save a site to one of your trips.</p>}
      {msg && <p role="alert">{msg}</p>}

      {trip && (
        <>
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
        </>
      )}

      <h2>National parks and other NPS sites</h2>
      <form onSubmit={parks.search}>
        {!trip && (
          <>
            <label>From <input name="start" type="date" /></label>{' '}
            <label>To <input name="end" type="date" /></label>{' '}
          </>
        )}
        <label>Type <select name="type">{Object.entries(parkTypes).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}</select></label>{' '}
        <label>Keyword <input name="q" placeholder="Zion" /></label>{' '}
        <label>State <input name="state" placeholder="CO" size={3} maxLength={2} /></label>{' '}
        <button type="submit" disabled={parks.busy}>{parks.busy ? 'Searching...' : 'Search'}</button>
        {parks.msg && <p role="alert">{parks.msg}</p>}
      </form>
      {parks.results?.length === 0 && hidden === 0 && <p>No sites found.</p>}
      {parks.total > 0 && <p>{parks.total} {parks.total === 1 ? 'site' : 'sites'} found.</p>}
      {hidden > 0 && <p>{hidden} {hidden === 1 ? 'site is' : 'sites are'} not listed because {hidden === 1 ? 'it is' : 'they are'} closed {trip ? 'during your trip' : 'on those dates'}.</p>}
      <ul>
        {parks.results?.map((p) => {
          const closed = dates ? closedDays(p, dates.start, dates.end) : []
          return (
          <li key={p.parkCode}>
            <strong>{p.fullName}</strong> <small>{p.designation}</small> ({p.states}) <a href={p.url} target="_blank" rel="noreferrer">nps.gov</a>{' '}
            {saveControl({ kind: 'park', name: p.fullName, url: p.url, externalId: p.parkCode, note: null })}
            {closed.length > 0 && <p role="alert">Closed on {closed.length} of your {dayCount} days: {closed.join(', ')}</p>}
          </li>
          )
        })}
      </ul>
      <Pager s={parks} />

      <h2>Campgrounds (Recreation.gov)</h2>
      <form onSubmit={camps.search}>
        <label>Search <input name="q" placeholder="Zion" /></label>{' '}
        <button type="submit" disabled={camps.busy}>{camps.busy ? 'Searching...' : 'Search campgrounds'}</button>
        {camps.msg && <p role="alert">{camps.msg}</p>}
      </form>
      {camps.results?.length === 0 && <p>No campgrounds found.</p>}
      {camps.total > 0 && <p>{camps.total} {camps.total === 1 ? 'campground' : 'campgrounds'} found.</p>}
      <ul>
        {camps.results?.map((f) => (
          <li key={f.FacilityID}>
            <strong>{f.FacilityName}</strong> {f.Reservable ? <a href={campgroundUrl(f)} target="_blank" rel="noreferrer">Book on Recreation.gov</a> : '(first come, first served)'}{' '}
            {saveControl({ kind: 'campground', name: f.FacilityName, url: f.Reservable ? campgroundUrl(f) : null, externalId: f.FacilityID, note: null })}
          </li>
        ))}
      </ul>
      <Pager s={camps} />
    </>
  )
}
