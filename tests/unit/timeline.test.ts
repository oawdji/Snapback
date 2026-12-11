import { describe, expect, it } from 'vitest'
import { groupByDomain, groupByUrl, hostnameOf, relativeTime } from '../../src/shared/timeline'
import type { Snapshot } from '../../src/shared/types'

const NOW = new Date('2026-12-10T12:00:00Z').getTime()

function snapshot(id: string, url: string, createdAt: number): Snapshot {
  return { id, url, title: `title-${id}`, createdAt, html: `<html></html>`, thumbnail: null, size: 10 }
}

describe('hostnameOf', () => {
  it('extracts the hostname', () => {
    expect(hostnameOf('https://github.com/foo/bar')).toBe('github.com')
  })

  it('falls back to the raw string on invalid URLs', () => {
    expect(hostnameOf('not a url')).toBe('not a url')
  })
})

describe('relativeTime', () => {
  it('formats recent timestamps compactly', () => {
    expect(relativeTime(NOW - 5_000, NOW)).toBe('just now')
    expect(relativeTime(NOW - 3 * 60_000, NOW)).toBe('3m ago')
    expect(relativeTime(NOW - 2 * 3_600_000, NOW)).toBe('2h ago')
    expect(relativeTime(NOW - 3 * 86_400_000, NOW)).toBe('3d ago')
  })

  it('falls back to a date beyond a week', () => {
    const text = relativeTime(NOW - 8 * 86_400_000, NOW)
    expect(text).toMatch(/2025|2026/) // locale-formatted calendar date
  })
})

describe('groupByDomain', () => {
  it('groups by hostname and orders groups by newest snapshot', () => {
    const groups = groupByDomain([
      snapshot('a', 'https://beta.example.com/x', NOW - 100_000),
      snapshot('b', 'https://alpha.example.com/1', NOW - 200_000),
      snapshot('c', 'https://alpha.example.com/2', NOW - 300_000),
    ])
    expect(groups.map((g) => g.domain)).toEqual(['beta.example.com', 'alpha.example.com'])
    expect(groups[1].snapshots.map((s) => s.id)).toEqual(['b', 'c'])
  })

  it('keeps snapshots newest-first inside each group', () => {
    const groups = groupByDomain([
      snapshot('old', 'https://a.com/x', NOW - 500_000),
      snapshot('new', 'https://a.com/y', NOW - 100_000),
    ])
    expect(groups[0].snapshots.map((s) => s.id)).toEqual(['new', 'old'])
  })
})

describe('groupByUrl', () => {
  it('splits by exact URL, even within one domain', () => {
    const groups = groupByUrl([
      snapshot('a1', 'https://a.com/x', NOW - 100_000),
      snapshot('a2', 'https://a.com/x', NOW - 200_000),
      snapshot('b1', 'https://a.com/y', NOW - 150_000),
    ])
    expect(groups.map((g) => g.url)).toEqual(['https://a.com/x', 'https://a.com/y'])
    expect(groups[0].snapshots.map((s) => s.id)).toEqual(['a1', 'a2'])
  })

  it('orders URL groups by their newest snapshot', () => {
    const groups = groupByUrl([
      snapshot('old', 'https://a.com/old', NOW - 500_000),
      snapshot('new', 'https://a.com/new', NOW - 100_000),
    ])
    expect(groups[0].url).toBe('https://a.com/new')
  })

  it('uses the newest snapshot title for the group label', () => {
    const groups = groupByUrl([
      snapshot('old', 'https://a.com/x', NOW - 500_000),
      snapshot('new', 'https://a.com/x', NOW - 100_000),
    ])
    expect(groups[0].title).toBe('title-new')
  })
})
