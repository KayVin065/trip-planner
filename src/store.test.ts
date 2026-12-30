import { expect, test } from 'vitest'
import { toIcs } from './ics'
import { addDays, eachDay, itemError, labelError, packingError, tripError, type ItineraryItem, type Trip } from './store'

const trip: Trip = { id: 't1', ownerId: 'u1', name: 'Zion', startDate: '2027-04-24', endDate: '2027-05-01', labelIds: [], inviteToken: 'tok', preferredBudget: null, maxBudget: null }
const base = { name: 'Zion', startDate: '2027-04-24', endDate: '2027-05-01', labelIds: [], preferredBudget: null, maxBudget: null }
const item: ItineraryItem = { id: 'i1', tripId: 't1', kind: 'activity', title: 'Hike', date: '2027-04-25' }

test('tripError accepts a valid trip', () => {
  expect(tripError(base)).toBeNull()
  expect(tripError({ ...base, endDate: base.startDate })).toBeNull()
  expect(tripError({ ...base, preferredBudget: 6000, maxBudget: 9000 })).toBeNull()
})

test('tripError rejects bad input', () => {
  expect(tripError({ ...base, name: '  ' })).toMatch(/name/)
  expect(tripError({ ...base, endDate: '' })).toMatch(/dates/)
  expect(tripError({ ...base, endDate: '2027-04-23' })).toMatch(/End date/)
  expect(tripError({ ...base, preferredBudget: 9000, maxBudget: 6000 })).toMatch(/Maximum/)
})

test('tripError refuses to strand an item outside the new dates', () => {
  const lodging: ItineraryItem = { ...item, id: 'i2', kind: 'lodging', title: 'Cabin', date: '2027-04-29', nights: 2 }
  expect(tripError(base, [item, lodging])).toBeNull()
  expect(tripError({ ...base, startDate: '2027-04-26' }, [item])).toMatch(/Hike/)
  expect(tripError({ ...base, endDate: '2027-04-30' }, [lodging])).toMatch(/Cabin/)
})

test('labelError rejects blanks and duplicates', () => {
  const existing = [{ name: 'Road trip' }]
  expect(labelError({ name: 'Abroad', color: '#000000' }, existing)).toBeNull()
  expect(labelError({ name: '', color: '#000000' }, existing)).toMatch(/name/)
  expect(labelError({ name: 'road TRIP', color: '#000000' }, existing)).toMatch(/exists/)
})

test('packingError checks name and quantity', () => {
  expect(packingError({ name: 'Tent', quantity: 1, travelerId: null })).toBeNull()
  expect(packingError({ name: ' ', quantity: 1, travelerId: null })).toMatch(/name/)
  expect(packingError({ name: 'Socks', quantity: 0, travelerId: null })).toMatch(/Quantity/)
  expect(packingError({ name: 'Socks', quantity: 1.5, travelerId: null })).toMatch(/Quantity/)
})

test('date helpers cross month ends and DST', () => {
  expect(addDays('2027-04-30', 1)).toBe('2027-05-01')
  expect(addDays('2027-03-14', 1)).toBe('2027-03-15')
  expect(eachDay('2027-04-30', '2027-05-02')).toEqual(['2027-04-30', '2027-05-01', '2027-05-02'])
})

test('itemError checks dates, times, nights and links', () => {
  expect(itemError(item, trip)).toBeNull()
  expect(itemError({ ...item, title: '' }, trip)).toMatch(/Title/)
  expect(itemError({ ...item, date: '2027-05-02' }, trip)).toMatch(/within/)
  expect(itemError({ ...item, startTime: '10:00', endTime: '09:00' }, trip)).toMatch(/End time/)
  expect(itemError({ ...item, kind: 'lodging', nights: 0 }, trip)).toMatch(/Nights/)
  expect(itemError({ ...item, kind: 'lodging', date: '2027-04-30', nights: 2 }, trip)).toMatch(/Check-out/)
  expect(itemError({ ...item, kind: 'lodging', date: '2027-04-30', nights: 1 }, trip)).toBeNull()
  expect(itemError({ ...item, link: 'www.example.com' }, trip)).toMatch(/Link/)
})

test('toIcs writes timed, all-day and multi-night events', () => {
  const timed: ItineraryItem = { ...item, startTime: '09:30', endTime: '11:00', location: 'Angels Landing, UT', notes: 'Bring water' }
  const lodging: ItineraryItem = { ...item, id: 'i2', kind: 'lodging', title: 'Cabin, near Springdale', date: '2027-04-29', nights: 2, confirmation: 'ABC123' }
  const ics = toIcs(trip, [timed, lodging], new Date('2026-12-29T00:00:00Z'))
  expect(ics).toContain('DTSTART:20270425T093000\r\nDTEND:20270425T110000')
  expect(ics).toContain('LOCATION:Angels Landing\\, UT')
  expect(ics).toContain('DESCRIPTION:Bring water')
  expect(ics).toContain('SUMMARY:Cabin\\, near Springdale')
  expect(ics).toContain('DTSTART;VALUE=DATE:20270429\r\nDTEND;VALUE=DATE:20270501')
  expect(ics).toContain('DESCRIPTION:Confirmation: ABC123')
  expect(ics.split('\r\n').every((l) => l.length <= 75)).toBe(true)
  expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
})
