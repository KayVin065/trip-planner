// Shapes of the parts of the NPS and RIDB responses the Research page uses.

import { apiGet } from './api'
import { eachDay } from './store'

export type NpsHours = {
  name: string
  standardHours: Record<string, string>
  exceptions: { name: string; startDate: string; endDate: string; exceptionHours: Record<string, string> }[]
}

export type NpsPark = {
  parkCode: string
  fullName: string
  states: string
  designation: string
  url: string
  description: string
  operatingHours: NpsHours[]
}

/** Every NPS site (475 or so), fetched once per page load and filtered locally. */
let catalog: Promise<NpsPark[]> | undefined
export function allParks(): Promise<NpsPark[]> {
  catalog ??= apiGet<{ data: NpsPark[] }>('nps', { path: 'parks', limit: '600' }).then((r) => r.data, (e) => { catalog = undefined; throw e })
  return catalog
}

/** Site types offered as a filter; the pattern runs against the designation. */
export const parkTypes = {
  park: { label: 'National parks', test: /^National (and State )?Parks?\b/ },
  monument: { label: 'National monuments', test: /Monument/ },
  historic: { label: 'Historic sites, trails and battlefields', test: /Histor|Battle|Military/ },
  all: { label: 'All NPS sites', test: /./ },
} as const
export type ParkType = keyof typeof parkTypes

/** Keyword: every word must appear in the name, designation or description; name matches rank first. */
export function filterParks(parks: NpsPark[], f: { q?: string; state?: string; type?: ParkType }): NpsPark[] {
  const words = (f.q ?? '').toLowerCase().split(/\s+/).filter(Boolean)
  const state = (f.state ?? '').toUpperCase()
  const test = parkTypes[f.type ?? 'all'].test
  const inName = (p: NpsPark) => words.every((w) => p.fullName.toLowerCase().includes(w))
  return parks
    .filter((p) => test.test(p.designation))
    .filter((p) => !state || p.states.split(',').includes(state))
    .filter((p) => inName(p) || words.every((w) => `${p.designation} ${p.description}`.toLowerCase().includes(w)))
    .sort((a, b) => Number(inName(b)) - Number(inName(a)) || a.fullName.localeCompare(b.fullName))
}

export type NpsAlert = { id: string; parkCode: string; title: string; category: string; url: string }

export type RidbFacility = {
  FacilityID: string
  FacilityName: string
  FacilityTypeDescription: string
  Reservable: boolean
  FacilityLatitude: number
  FacilityLongitude: number
}

const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

const weekday = (date: string) => days[(new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7]

/** Hours in force on one day: a dated exception wins over the standard week. Undefined when the park lists no hours. */
export function hoursOn(park: NpsPark, date: string): string | undefined {
  // the first entry is the park-wide one; later entries are entrances and visitor centers
  const h = park.operatingHours[0]
  if (!h) return undefined
  const wd = weekday(date)
  const ex = h.exceptions?.find((e) => e.startDate <= date && date <= e.endDate)
  return ex?.exceptionHours?.[wd] ?? h.standardHours[wd] ?? 'Closed'
}

/** Days in the range on which the park is closed. Parks with no hours data count as open. */
export function closedDays(park: NpsPark, start: string, end: string): string[] {
  return eachDay(start, end).filter((d) => hoursOn(park, d) === 'Closed')
}

export const campgroundUrl = (f: RidbFacility) => `https://www.recreation.gov/camping/campgrounds/${f.FacilityID}`
