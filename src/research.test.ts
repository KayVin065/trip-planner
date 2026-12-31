import { expect, test } from 'vitest'
import { closedDays, filterParks, type NpsPark } from './research'

const week = (v: string) => Object.fromEntries(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map((d) => [d, v]))
const park = (hours: NpsPark['operatingHours']): NpsPark => ({ parkCode: 'x', fullName: 'X', states: 'MI', designation: '', url: '', description: '', operatingHours: hours })

test('closedDays honours dated exceptions over standard hours', () => {
  const winter = { name: 'Winter', startDate: '2026-11-01', endDate: '2027-04-15', exceptionHours: week('Closed') }
  const isle = park([{ name: 'Park', standardHours: week('All Day'), exceptions: [winter] }])
  expect(closedDays(isle, '2026-12-28', '2027-01-02')).toHaveLength(6)
  expect(closedDays(isle, '2027-04-14', '2027-04-17')).toEqual(['2027-04-14', '2027-04-15'])
  expect(closedDays(isle, '2027-07-01', '2027-07-03')).toEqual([])
  // a weekend-only closure in the standard week
  const weekdays = park([{ name: 'Park', standardHours: { ...week('9am-5pm'), sunday: 'Closed' }, exceptions: [] }])
  expect(closedDays(weekdays, '2027-01-01', '2027-01-04')).toEqual(['2027-01-03']) // a Sunday
  expect(closedDays(park([]), '2027-01-01', '2027-01-04')).toEqual([])
})

test('filterParks matches type, state and every keyword, names first', () => {
  const site = (fullName: string, designation: string, states: string, description = ''): NpsPark => ({ parkCode: fullName, fullName, states, designation, url: '', description, operatingHours: [] })
  const all = [
    site('Rocky Mountain National Park', 'National Park', 'CO', 'Alpine tundra'),
    site('Blue Ridge Parkway', 'Parkway', 'NC,VA', 'Mountain views'),
    site('Dinosaur National Monument', 'National Monument', 'CO,UT', 'Fossils in the rocky mountain west'),
    site('Glacier Bay National Park & Preserve', 'National Park & Preserve', 'AK'),
    site('Sequoia & Kings Canyon National Parks', 'National Parks', 'CA'),
    site('Colonial National Historical Park', 'National Historical Park', 'VA'),
  ]
  expect(filterParks(all, { type: 'park' }).map((p) => p.parkCode)).toEqual(['Glacier Bay National Park & Preserve', 'Rocky Mountain National Park', 'Sequoia & Kings Canyon National Parks'])
  expect(filterParks(all, { q: 'rocky mountain' }).map((p) => p.parkCode)).toEqual(['Rocky Mountain National Park', 'Dinosaur National Monument'])
  expect(filterParks(all, { q: 'mountain', state: 'va' }).map((p) => p.parkCode)).toEqual(['Blue Ridge Parkway'])
  expect(filterParks(all, { q: 'mountain', type: 'monument' }).map((p) => p.parkCode)).toEqual(['Dinosaur National Monument'])
  expect(filterParks(all, { q: 'tundra fossils' })).toEqual([])
})
