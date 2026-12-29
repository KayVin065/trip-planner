import { useEffect, useState } from 'react'

export type Label = { id: string; name: string; color: string }

export type Trip = {
  id: string
  name: string
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
  labelIds: string[]
}

export type Data = { trips: Trip[]; labels: Label[] }

const KEY = 'trip-planner'
const empty: Data = { trips: [], labels: [] }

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

export function tripError(trip: Omit<Trip, 'id'>): string | null {
  if (!trip.name.trim()) return 'Trip name is required'
  if (!trip.startDate || !trip.endDate) return 'Start and end dates are required'
  // ISO dates compare correctly as strings
  if (trip.endDate < trip.startDate) return 'End date must be on or after the start date'
  return null
}

export function labelError(label: Omit<Label, 'id'>, existing: Label[]): string | null {
  const name = label.name.trim()
  if (!name) return 'Label name is required'
  if (existing.some((l) => l.name.toLowerCase() === name.toLowerCase())) return 'That label already exists'
  return null
}
