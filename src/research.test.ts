import { expect, test } from 'vitest'
import { hoursSummary } from './research'

test('hoursSummary collapses identical days and lists differing ones', () => {
  const allDay = Object.fromEntries(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map((d) => [d, 'All Day']))
  expect(hoursSummary(allDay)).toBe('Every day: All Day')
  expect(hoursSummary({ ...allDay, sunday: 'Closed' })).toBe('mon All Day, tue All Day, wed All Day, thu All Day, fri All Day, sat All Day, sun Closed')
  expect(hoursSummary({})).toBe('Every day: Closed')
})
