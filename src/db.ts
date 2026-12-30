import type { Data, Expense, ExpenseValues, ItineraryItem, Label, LocalData, PackingItem, PackingValues, SavedPlace, Settlement, Traveler, Trip, TripValues } from './store'
import { supabase } from './supabase'

type TripRow = {
  id: string; owner_id: string; name: string; start_date: string; end_date: string; label_ids: string[]; invite_token: string
  preferred_budget: number | string | null; max_budget: number | string | null
}
type LabelRow = { id: string; user_id: string; name: string; color: string }
type TravelerRow = { id: string; trip_id: string; user_id: string | null; name: string; venmo: string | null }
type ItemRow = {
  id: string; trip_id: string; kind: ItineraryItem['kind']; title: string; date: string
  start_time: string | null; end_time: string | null; nights: number | null
  location: string | null; notes: string | null; confirmation: string | null; link: string | null
}
type ExpenseRow = {
  id: string; trip_id: string; title: string; amount: number | string | null; date: string | null; paid_by: string | null
  paid: boolean; split: 'equal' | 'custom'; note: string | null; receipt_path: string | null
  expense_shares: { traveler_id: string; amount: number | string | null }[]
}
type SettlementRow = { id: string; trip_id: string; from_traveler: string; to_traveler: string; amount: number | string }
type PlaceRow = { id: string; trip_id: string; kind: SavedPlace['kind']; name: string; url: string | null; external_id: string | null; note: string | null }
const toPlace = (r: PlaceRow): SavedPlace => ({ id: r.id, tripId: r.trip_id, kind: r.kind, name: r.name, url: r.url, externalId: r.external_id, note: r.note })
type PackingRow = { id: string; trip_id: string; owner_user_id: string | null; traveler_id: string | null; name: string; quantity: number; packed: boolean }

type NewItem = Omit<ItineraryItem, 'id' | 'tripId'>

// numeric columns can arrive as strings
const num = (v: number | string | null) => (v == null ? null : Number(v))

const toTrip = (r: TripRow): Trip => ({
  id: r.id, ownerId: r.owner_id, name: r.name, startDate: r.start_date, endDate: r.end_date, labelIds: r.label_ids, inviteToken: r.invite_token,
  preferredBudget: num(r.preferred_budget), maxBudget: num(r.max_budget),
})
const fromTrip = (t: TripValues) => ({
  name: t.name, start_date: t.startDate, end_date: t.endDate, label_ids: t.labelIds, preferred_budget: t.preferredBudget, max_budget: t.maxBudget,
})

const toLabel = (r: LabelRow): Label => ({ id: r.id, ownerId: r.user_id, name: r.name, color: r.color })
const toTraveler = (r: TravelerRow): Traveler => ({ id: r.id, tripId: r.trip_id, userId: r.user_id, name: r.name, venmo: r.venmo })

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

const toExpense = (r: ExpenseRow): Expense => ({
  id: r.id, tripId: r.trip_id, title: r.title, amount: num(r.amount), date: r.date, paidBy: r.paid_by, paid: r.paid, split: r.split,
  note: r.note ?? undefined, receiptPath: r.receipt_path ?? undefined,
  shares: r.expense_shares.map((s) => ({ travelerId: s.traveler_id, amount: num(s.amount) })),
})
const fromExpense = (e: ExpenseValues) => ({
  title: e.title, amount: e.amount, date: e.date, paid_by: e.paidBy, paid: e.paid, split: e.split, note: e.note ?? null,
})

const toPacking = (r: PackingRow): PackingItem => ({
  id: r.id, tripId: r.trip_id, ownerUserId: r.owner_user_id, travelerId: r.traveler_id, name: r.name, quantity: r.quantity, packed: r.packed,
})
const toSettlement = (r: SettlementRow): Settlement => ({ id: r.id, tripId: r.trip_id, from: r.from_traveler, to: r.to_traveler, amount: Number(r.amount) })

function ok<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

export async function loadAll(): Promise<Data> {
  const [trips, labels, items, travelers, expenses, settlements, packing, places] = await Promise.all([
    supabase.from('trips').select('*').order('start_date'),
    supabase.from('labels').select('*').order('name'),
    supabase.from('itinerary_items').select('*'),
    supabase.from('travelers').select('*').order('created_at'),
    supabase.from('expenses').select('*, expense_shares(traveler_id, amount)').order('date', { nullsFirst: false }).order('created_at'),
    supabase.from('settlements').select('*').order('created_at'),
    supabase.from('packing_items').select('*').order('created_at'),
    supabase.from('saved_places').select('*').order('created_at'),
  ])
  return {
    trips: ok<TripRow[]>(trips).map(toTrip),
    labels: ok<LabelRow[]>(labels).map(toLabel),
    items: ok<ItemRow[]>(items).map(toItem),
    travelers: ok<TravelerRow[]>(travelers).map(toTraveler),
    expenses: ok<ExpenseRow[]>(expenses).map(toExpense),
    settlements: ok<SettlementRow[]>(settlements).map(toSettlement),
    packing: ok<PackingRow[]>(packing).map(toPacking),
    places: ok<PlaceRow[]>(places).map(toPlace),
  }
}

export const addPlace = async (tripId: string, p: Omit<SavedPlace, 'id' | 'tripId'>) =>
  ok(await supabase.from('saved_places').insert({ trip_id: tripId, kind: p.kind, name: p.name, url: p.url, external_id: p.externalId, note: p.note }))
export const deletePlace = async (id: string) => ok(await supabase.from('saved_places').delete().eq('id', id))

/** ownerUserId null adds to the shared list; a user id adds to that person's private list. */
export const addPackingItem = async (tripId: string, ownerUserId: string | null, p: PackingValues) =>
  ok(await supabase.from('packing_items').insert({ trip_id: tripId, owner_user_id: ownerUserId, name: p.name, quantity: p.quantity, traveler_id: p.travelerId }))
export const updatePackingItem = async (id: string, patch: Partial<PackingValues & { packed: boolean }>) =>
  ok(await supabase.from('packing_items').update({ name: patch.name, quantity: patch.quantity, traveler_id: patch.travelerId, packed: patch.packed }).eq('id', id))
export const deletePackingItem = async (id: string) => ok(await supabase.from('packing_items').delete().eq('id', id))

export const addTrip = async (t: TripValues) => ok(await supabase.from('trips').insert(fromTrip(t)).select('id').single<{ id: string }>())
export const updateTrip = async (id: string, t: TripValues) => ok(await supabase.from('trips').update(fromTrip(t)).eq('id', id))
export const deleteTrip = async (id: string) => ok(await supabase.from('trips').delete().eq('id', id))

export const addLabel = async (l: Pick<Label, 'name' | 'color'>) => ok(await supabase.from('labels').insert(l))
export const deleteLabel = async (id: string) => ok(await supabase.from('labels').delete().eq('id', id))

export const addItem = async (tripId: string, i: NewItem) => ok(await supabase.from('itinerary_items').insert({ ...fromItem(i), trip_id: tripId }))
export const updateItem = async (id: string, i: NewItem) => ok(await supabase.from('itinerary_items').update(fromItem(i)).eq('id', id))
export const deleteItem = async (id: string) => ok(await supabase.from('itinerary_items').delete().eq('id', id))

export const addGuest = async (tripId: string, name: string, venmo: string | null) => ok(await supabase.from('travelers').insert({ trip_id: tripId, name, venmo }))
export const deleteTraveler = async (id: string) => ok(await supabase.from('travelers').delete().eq('id', id))

/** Saves the Venmo username on the profile (for future trips) and on every traveler row of this user. */
export async function updateMyVenmo(userId: string, venmo: string | null) {
  const { error } = await supabase.auth.updateUser({ data: { venmo } })
  if (error) throw new Error(error.message)
  // new traveler rows read the Venmo name from the login token, so get a fresh one now
  await supabase.auth.refreshSession()
  ok(await supabase.from('travelers').update({ venmo }).eq('user_id', userId))
}

export const joinTrip = async (token: string) => ok(await supabase.rpc('join_trip', { token })) as string

const receipts = () => supabase.storage.from('receipts')

async function saveShares(expenseId: string, shares: ExpenseValues['shares']) {
  ok(await supabase.from('expense_shares').delete().eq('expense_id', expenseId))
  if (shares.length) ok(await supabase.from('expense_shares').insert(shares.map((s) => ({ expense_id: expenseId, traveler_id: s.travelerId, amount: s.amount }))))
}

async function saveReceipt(tripId: string, expenseId: string, file: File, oldPath?: string) {
  const path = `${tripId}/${expenseId}-${Date.now()}.${file.name.split('.').pop() ?? 'jpg'}`
  ok(await receipts().upload(path, file))
  ok(await supabase.from('expenses').update({ receipt_path: path }).eq('id', expenseId))
  if (oldPath) await receipts().remove([oldPath])
}

export async function addExpense(tripId: string, e: ExpenseValues, file: File | null) {
  const row = ok(await supabase.from('expenses').insert({ ...fromExpense(e), trip_id: tripId }).select('id').single<{ id: string }>())
  await saveShares(row.id, e.shares)
  if (file) await saveReceipt(tripId, row.id, file)
}

export async function updateExpense(old: Expense, e: ExpenseValues, file: File | null) {
  ok(await supabase.from('expenses').update(fromExpense(e)).eq('id', old.id))
  await saveShares(old.id, e.shares)
  if (file) await saveReceipt(old.tripId, old.id, file, old.receiptPath)
}

export async function deleteExpense(e: Expense) {
  ok(await supabase.from('expenses').delete().eq('id', e.id))
  if (e.receiptPath) await receipts().remove([e.receiptPath])
}

/** A short-lived URL for viewing a receipt photo. */
export const receiptUrl = async (path: string) => ok(await receipts().createSignedUrl(path, 60)).signedUrl

export const addSettlement = async (tripId: string, from: string, to: string, amount: number) =>
  ok(await supabase.from('settlements').insert({ trip_id: tripId, from_traveler: from, to_traveler: to, amount }))
export const deleteSettlement = async (id: string) => ok(await supabase.from('settlements').delete().eq('id', id))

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
    const labelIds = t.labelIds.map((id) => labelId.get(id)).filter((id): id is string => !!id)
    const row = await addTrip({ ...t, labelIds, preferredBudget: null, maxBudget: null })
    const items = local.items.filter((i) => i.tripId === t.id).map((i) => ({ ...fromItem(i), trip_id: row.id }))
    if (items.length) ok(await supabase.from('itinerary_items').insert(items))
  }
}
