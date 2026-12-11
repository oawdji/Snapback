import { describe, expect, it } from 'vitest'
import { pagesDueNow, type TrackedPage } from '../../src/shared/tracking'

// Thursday, Dec 10 2026, 12:00 local.
const BASE = new Date(2026, 11, 10, 12, 0).getTime()

/** Builds a moment BASE + dayOffset days at hour:00. */
function at(dayOffset: number, hour: number): number {
  const d = new Date(BASE)
  d.setDate(d.getDate() + dayOffset)
  d.setHours(hour, 0, 0, 0)
  return d.getTime()
}

const MONDAY = at(-3, 12) // Dec 7, Monday noon
const SUNDAY = at(3, 12) // Dec 13, Sunday noon

function page(overrides: Partial<TrackedPage> = {}): TrackedPage {
  return {
    url: 'a.com',
    title: 'a.com',
    enabled: true,
    createdAt: 0,
    schedule: 'daily',
    atTime: '09:00',
    onWeekday: 1, // Monday
    ...overrides,
  }
}

describe('pagesDueNow', () => {
  it('captures daily pages at/after their scheduled time, once per slot', () => {
    const pages = [
      page(), // daily 09:00, never run, now is 12:00 → due
      page({ atTime: '14:00' }), // slot not reached yet → not due
      page({ lastRun: at(0, 9) }), // captured today already → not due
    ]
    expect(pagesDueNow(pages, BASE).map((p) => p.atTime)).toEqual(['09:00'])
  })

  it('captures weekly pages only on their weekday, once per week', () => {
    // Monday noon, never run → due
    expect(pagesDueNow([page({ schedule: 'weekly' })], MONDAY)).toHaveLength(1)
    // Monday 10:00, captured today → not due again
    expect(
      pagesDueNow([page({ schedule: 'weekly', lastRun: at(-3, 10) })], MONDAY),
    ).toHaveLength(0)
    // Sunday → slot is next Monday → not due
    expect(pagesDueNow([page({ schedule: 'weekly' })], SUNDAY)).toHaveLength(0)
    // Thursday → slot is next Monday → not due
    expect(pagesDueNow([page({ schedule: 'weekly' })], BASE)).toHaveLength(0)
  })

  it('never selects disabled pages', () => {
    expect(pagesDueNow([page({ enabled: false })], BASE)).toHaveLength(0)
  })
})