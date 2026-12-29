import { useEffect, useState } from 'react'

export type Label = { id: string; name: string; color: string }

export type Trip = {
  id: string
  name: string
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
  labelIds: string[]
}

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

export type Data = { trips: Trip[]; labels: Label[]; items: ItineraryItem[] }

const KEY = 'trip-planner'
const empty: Data = { trips: [], labels: [], items: [] }

// shortcut: localStorage only, move to Supabase in phase 3
function load(): Data {
  try {
    return { ...empty, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return empty
  }
}

export function useData() {
  const [data, setData] = useState(load)
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(data)), [data])
  return [data, setData] as const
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

export function tripError(trip: Omit<Trip, 'id'>, items: ItineraryItem[] = []): string | null {
  if (!trip.name.trim()) return 'Trip name is required'
  if (!trip.startDate || !trip.endDate) return 'Start and end dates are required'
  // ISO dates compare correctly as strings
  if (trip.endDate < trip.startDate) return 'End date must be on or after the start date'
  const outside = items.find((i) => i.date < trip.startDate || itemEnd(i) > trip.endDate)
  if (outside) return `"${outside.title}" would fall outside the trip dates`
  return null
}

export function labelError(label: Omit<Label, 'id'>, existing: Label[]): string | null {
  const name = label.name.trim()
  if (!name) return 'Label name is required'
  if (existing.some((l) => l.name.toLowerCase() === name.toLowerCase())) return 'That label already exists'
  return null
}

export function itemError(item: Omit<ItineraryItem, 'id' | 'tripId'>, trip: Trip): string | null {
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

/** Sort by date, then untimed before timed, then by start time. */
export function byDateTime(a: ItineraryItem, b: ItineraryItem): number {
  return a.date.localeCompare(b.date) || (a.startTime ?? '').localeCompare(b.startTime ?? '')
}
