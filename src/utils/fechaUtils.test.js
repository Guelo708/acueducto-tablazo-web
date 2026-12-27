import assert from 'node:assert/strict'
import test from 'node:test'
import { fechaHoyColombia } from './fechaUtils.js'

test('usa la fecha de Colombia aunque en UTC ya sea el dia siguiente', () => {
  assert.equal(fechaHoyColombia(new Date('2026-12-28T00:30:00Z')), '2026-12-27')
  assert.equal(fechaHoyColombia(new Date('2027-01-01T04:59:59Z')), '2026-12-31')
  assert.equal(fechaHoyColombia(new Date('2027-01-01T05:00:00Z')), '2027-01-01')
})
