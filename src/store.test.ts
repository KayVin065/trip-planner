import { expect, test } from 'vitest'
import { labelError, tripError } from './store'

const base = { name: 'Zion', startDate: '2027-04-24', endDate: '2027-05-01', labelIds: [] }

test('tripError accepts a valid trip', () => {
  expect(tripError(base)).toBeNull()
  expect(tripError({ ...base, endDate: base.startDate })).toBeNull()
})

test('tripError rejects bad input', () => {
  expect(tripError({ ...base, name: '  ' })).toMatch(/name/)
  expect(tripError({ ...base, endDate: '' })).toMatch(/dates/)
  expect(tripError({ ...base, endDate: '2027-04-23' })).toMatch(/End date/)
})

test('labelError rejects blanks and duplicates', () => {
  const existing = [{ id: '1', name: 'Road trip', color: '#ff0000' }]
  expect(labelError({ name: 'Abroad', color: '#000000' }, existing)).toBeNull()
  expect(labelError({ name: '', color: '#000000' }, existing)).toMatch(/name/)
  expect(labelError({ name: 'road TRIP', color: '#000000' }, existing)).toMatch(/exists/)
})
