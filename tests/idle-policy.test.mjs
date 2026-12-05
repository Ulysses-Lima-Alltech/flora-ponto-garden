import test from 'node:test'
import assert from 'node:assert/strict'
import { getIdleState } from '../src/components/kiosk/idlePolicy.ts'

test('warning starts at 75 seconds and expiration is exactly 90 seconds', () => {
  const start = 10_000
  assert.deepEqual(getIdleState(start, start + 74_999), { phase: 'active', remainingMs: 15_001 })
  assert.deepEqual(getIdleState(start, start + 75_000), { phase: 'warning', remainingMs: 15_000 })
  assert.deepEqual(getIdleState(start, start + 89_999), { phase: 'warning', remainingMs: 1 })
  assert.deepEqual(getIdleState(start, start + 90_000), { phase: 'expired', remainingMs: 0 })
})
test('a new interaction restarts the whole 90-second period', () => {
  assert.deepEqual(getIdleState(80_000, 80_000), { phase: 'active', remainingMs: 90_000 })
  assert.equal(getIdleState(80_000, 155_000).phase, 'warning')
  assert.equal(getIdleState(80_000, 170_000).phase, 'expired')
})
test('resuming after a hidden tab uses original deadline, not a new timer', () => {
  assert.deepEqual(getIdleState(0, 85_000), { phase: 'warning', remainingMs: 5_000 })
  assert.deepEqual(getIdleState(0, 150_000), { phase: 'expired', remainingMs: 0 })
})
