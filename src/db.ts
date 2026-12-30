import type { Data, ItineraryItem, Label, LocalData, Traveler, Trip, TripValues } from './store'
import { supabase } from './supabase'

type TripRow = { id: string; owner_id: string; name: string; start_date: string; end_date: string; label_ids: string[]; invite_token: string }
type LabelRow = { id: string; user_id: string; name: string; color: string }
type TravelerRow = { id: string; trip_id: string; user_id: string | null; name: string }
type ItemRow = {
  id: string; trip_id: string; kind: ItineraryItem['kind']; title: string; date: string
  start_time: string | null; end_time: string | null; nights: number | null
  location: string | null; notes: string | null; confirmation: string | null; link: string | null
}

type NewItem = Omit<ItineraryItem, 'id' | 'tripId'>

const toTrip = (r: TripRow): Trip => ({
  id: r.id, ownerId: r.owner_id, name: r.name, startDate: r.start_date, endDate: r.end_date, labelIds: r.label_ids, inviteToken: r.invite_token,
})
const fromTrip = (t: TripValues) => ({ name: t.name, start_date: t.startDate, end_date: t.endDate, label_ids: t.labelIds })

const toLabel = (r: LabelRow): Label => ({ id: r.id, ownerId: r.user_id, name: r.name, color: r.color })
const toTraveler = (r: TravelerRow): Traveler => ({ id: r.id, tripId: r.trip_id, userId: r.user_id, name: r.name })

// Postgres returns times as HH:MM:SS; the app uses HH:MM
const toItem = (r: ItemRow): ItineraryItem => ({
  id: r.id, tripId: r.trip_id, kind: r.kind, title: r.title, date: r.date,
  startTime: r.start_time?.slice(0, 5), endTime: r.end_time?.slice(0, 5), nights: r.nights ?? undefined,
  location: r.location ?? undefined, notes: r.notes ?? undefined, confirmation: r.confirmation ?? undefined, link: r.link ?? undefined,
})
const fromItem = (i: NewItem) => ({
  kind: i.kind, title: i.title, date: i.date, start_time: i.startTime ?? null, end_time: i.endTime ?? null, nights: i.nights ?? null,
  location: i.location ?? null, notes: i.notes ?? null, confirmation: i.confirmation ?? null, link: i.link ?? null,
})

function ok<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

export async function loadAll(): Promise<Data> {
  const [trips, labels, items, travelers] = await Promise.all([
    supabase.from('trips').select('*').order('start_date'),
    supabase.from('labels').select('*').order('name'),
    supabase.from('itinerary_items').select('*'),
    supabase.from('travelers').select('*').order('created_at'),
  ])
  return {
    trips: ok<TripRow[]>(trips).map(toTrip),
    labels: ok<LabelRow[]>(labels).map(toLabel),
    items: ok<ItemRow[]>(items).map(toItem),
    travelers: ok<TravelerRow[]>(travelers).map(toTraveler),
  }
}

export const addTrip = async (t: TripValues) => ok(await supabase.from('trips').insert(fromTrip(t)).select('id').single<{ id: string }>())
export const updateTrip = async (id: string, t: TripValues) => ok(await supabase.from('trips').update(fromTrip(t)).eq('id', id))
export const deleteTrip = async (id: string) => ok(await supabase.from('trips').delete().eq('id', id))

export const addLabel = async (l: Pick<Label, 'name' | 'color'>) => ok(await supabase.from('labels').insert(l))
export const deleteLabel = async (id: string) => ok(await supabase.from('labels').delete().eq('id', id))

export const addItem = async (tripId: string, i: NewItem) => ok(await supabase.from('itinerary_items').insert({ ...fromItem(i), trip_id: tripId }))
export const updateItem = async (id: string, i: NewItem) => ok(await supabase.from('itinerary_items').update(fromItem(i)).eq('id', id))
export const deleteItem = async (id: string) => ok(await supabase.from('itinerary_items').delete().eq('id', id))

export const addGuest = async (tripId: string, name: string) => ok(await supabase.from('travelers').insert({ trip_id: tripId, name }))
export const deleteTraveler = async (id: string) => ok(await supabase.from('travelers').delete().eq('id', id))

export const joinTrip = async (token: string) => ok(await supabase.rpc('join_trip', { token })) as string

/** One-time upload of trips saved in this browser before accounts existed. */
export async function uploadLocal(local: LocalData, existingLabels: Label[]) {
  const labelId = new Map<string, string>()
  for (const l of local.labels) {
    // reuse a label of the same name so a retried upload does not collide
    const found = existingLabels.find((e) => e.name.toLowerCase() === l.name.toLowerCase())
    const id = found?.id ?? ok(await supabase.from('labels').insert({ name: l.name, color: l.color }).select('id').single<{ id: string }>()).id
    labelId.set(l.id, id)
  }
  for (const t of local.trips) {
    const row = await addTrip({ ...t, labelIds: t.labelIds.map((id) => labelId.get(id)).filter((id): id is string => !!id) })
    const items = local.items.filter((i) => i.tripId === t.id).map((i) => ({ ...fromItem(i), trip_id: row.id }))
    if (items.length) ok(await supabase.from('itinerary_items').insert(items))
  }
}
