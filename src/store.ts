import { budgetCapsError } from './budget'

export type Label = { id: string; ownerId: string; name: string; color: string }

export type Trip = {
  id: string
  ownerId: string
  name: string
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
  labelIds: string[]
  inviteToken: string
  preferredBudget: number | null
  maxBudget: number | null
}

/** The fields a user fills in for a trip. */
export type TripValues = Pick<Trip, 'name' | 'startDate' | 'endDate' | 'labelIds' | 'preferredBudget' | 'maxBudget'>

export type Traveler = { id: string; tripId: string; userId: string | null; name: string; venmo: string | null }

export type ItemKind = 'activity' | 'travel' | 'lodging'

// Times are local to wherever you are that day; no time zone is stored.
export type ItineraryItem = {
  id: string
  tripId: string
  kind: ItemKind
  title: string
  date: string // YYYY-MM-DD; for lodging, the check-in date
  startTime?: string // HH:MM
  endTime?: string // HH:MM
  nights?: number // lodging only
  location?: string
  notes?: string
  confirmation?: string
  link?: string
}

export type Share = { travelerId: string; amount: number | null } // amount null = equal share

export type Expense = {
  id: string
  tripId: string
  title: string
  amount: number | null // null = not priced yet
  date: string | null
  paidBy: string | null // traveler id
  paid: boolean // paid to the vendor already
  split: 'equal' | 'custom'
  note?: string
  receiptPath?: string
  shares: Share[]
}

export type ExpenseValues = Omit<Expense, 'id' | 'tripId' | 'receiptPath'>

/** A payment between travelers to settle up, recorded by hand. */
export type Settlement = { id: string; tripId: string; from: string; to: string; amount: number }

export type PackingItem = {
  id: string
  tripId: string
  ownerUserId: string | null // null = shared group list, else that person's private list
  travelerId: string | null // who is bringing it (shared list only)
  name: string
  quantity: number
  packed: boolean
}

export type PackingValues = Pick<PackingItem, 'name' | 'quantity' | 'travelerId'>

export type SavedPlace = {
  id: string
  tripId: string
  kind: 'park' | 'campground' | 'link'
  name: string
  url: string | null
  externalId: string | null // NPS parkCode or RIDB FacilityID
  note: string | null
}

export type Data = {
  places: SavedPlace[]
  trips: Trip[]
  labels: Label[]
  items: ItineraryItem[]
  travelers: Traveler[]
  expenses: Expense[]
  settlements: Settlement[]
  packing: PackingItem[]
}

/** Shape of the pre-account data phases 1 and 2 kept in localStorage. */
export type LocalData = {
  trips: { id: string; name: string; startDate: string; endDate: string; labelIds: string[] }[]
  labels: { id: string; name: string; color: string }[]
  items: ItineraryItem[]
}

export const LOCAL_KEY = 'trip-planner'

export function loadLocal(): LocalData | null {
  try {
    const d = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? 'null')
    return d?.trips?.length ? { trips: d.trips, labels: d.labels ?? [], items: d.items ?? [] } : null
  } catch {
    return null
  }
}

// Date math in UTC so DST never shifts a calendar day.
export function addDays(date: string, n: number): string {
  const d = new Date(date + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function eachDay(start: string, end: string): string[] {
  const days = []
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d)
  return days
}

export function today(): string {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

/** Last calendar day an item occupies (check-out day for lodging). */
export function itemEnd(item: Pick<ItineraryItem, 'kind' | 'date' | 'nights'>): string {
  return item.kind === 'lodging' ? addDays(item.date, item.nights ?? 1) : item.date
}

export function tripError(trip: TripValues, items: ItineraryItem[] = []): string | null {
  if (!trip.name.trim()) return 'Trip name is required'
  if (!trip.startDate || !trip.endDate) return 'Start and end dates are required'
  // ISO dates compare correctly as strings
  if (trip.endDate < trip.startDate) return 'End date must be on or after the start date'
  const outside = items.find((i) => i.date < trip.startDate || itemEnd(i) > trip.endDate)
  if (outside) return `"${outside.title}" would fall outside the trip dates`
  return budgetCapsError(trip)
}

export function labelError(label: Pick<Label, 'name' | 'color'>, existing: Pick<Label, 'name'>[]): string | null {
  const name = label.name.trim()
  if (!name) return 'Label name is required'
  if (existing.some((l) => l.name.toLowerCase() === name.toLowerCase())) return 'That label already exists'
  return null
}

export function itemError(item: Omit<ItineraryItem, 'id' | 'tripId'>, trip: Pick<Trip, 'startDate' | 'endDate'>): string | null {
  if (!item.title.trim()) return 'Title is required'
  if (!item.date) return 'Date is required'
  if (item.date < trip.startDate || item.date > trip.endDate) return 'Date must be within the trip'
  if (item.startTime && item.endTime && item.endTime < item.startTime) return 'End time must be after the start time'
  if (item.kind === 'lodging') {
    if (!Number.isInteger(item.nights) || item.nights! < 1) return 'Nights must be a whole number of at least 1'
    if (itemEnd(item) > trip.endDate) return 'Check-out would be after the trip ends'
  }
  if (item.link && !/^https?:\/\//.test(item.link)) return 'Link must start with http:// or https://'
  return null
}

export function packingError(p: PackingValues): string | null {
  if (!p.name.trim()) return 'Item name is required'
  if (!Number.isInteger(p.quantity) || p.quantity < 1) return 'Quantity must be a whole number of at least 1'
  return null
}

/** Sort by date, then untimed before timed, then by start time. */
export function byDateTime(a: ItineraryItem, b: ItineraryItem): number {
  return a.date.localeCompare(b.date) || (a.startTime ?? '').localeCompare(b.startTime ?? '')
}
