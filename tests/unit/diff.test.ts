// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { diffHtml, diffLines, domToText, escapeHtml } from '../../src/shared/diff'

describe('domToText', () => {
  it('extracts trimmed text lines, skipping scripts and styles', () => {
    const lines = domToText('<html><body><h1>Hello</h1><p>World</p><script>var x = 1;</script></body></html>')
    expect(lines).toEqual(['Hello', 'World'])
  })

  it('returns no lines for empty bodies', () => {
    expect(domToText('<html><body></body></html>')).toEqual([])
  })
})

describe('diffLines (LCS)', () => {
  it('marks common lines equal and changed lines added/removed', () => {
    const diff = diffLines(['a', 'b', 'c'], ['a', 'x', 'c'])
    expect(diff).toEqual([
      { type: 'equal', text: 'a' },
      { type: 'removed', text: 'b' },
      { type: 'added', text: 'x' },
      { type: 'equal', text: 'c' },
    ])
  })

  it('handles pure insertion', () => {
    expect(diffLines(['a'], ['a', 'b'])).toEqual([
      { type: 'equal', text: 'a' },
      { type: 'added', text: 'b' },
    ])
  })

  it('handles pure deletion', () => {
    expect(diffLines(['a', 'b'], ['a'])).toEqual([
      { type: 'equal', text: 'a' },
      { type: 'removed', text: 'b' },
    ])
  })

  it('handles empty sides', () => {
    expect(diffLines([], ['x'])).toEqual([{ type: 'added', text: 'x' }])
    expect(diffLines(['x'], [])).toEqual([{ type: 'removed', text: 'x' }])
  })
})

describe('escapeHtml', () => {
  it('escapes the four dangerous characters', () => {
    expect(escapeHtml('<script>"x" & y</script>')).toBe(
      '&lt;script&gt;&quot;x&quot; &amp; y&lt;/script&gt;',
    )
  })
})

describe('diffHtml', () => {
  it('renders added and removed lines with ins/del markup', () => {
    const html = diffHtml('<p>old</p>', '<p>new</p>')
    expect(html).toContain('<del>old</del>')
    expect(html).toContain('<ins>new</ins>')
  })

  it('never emits unescaped html from snapshot content', () => {
    const html = diffHtml('<p>&lt;img onerror=alert(1)&gt;</p>', '<p>safe</p>')
    expect(html).not.toContain('<img onerror')
    expect(html).toContain('&lt;img')
  })
})