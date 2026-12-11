/** Extracts visible text from an HTML string, one line per text node. */
export function domToText(html: string): string[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const lines: string[] = []
  const visit = (element: Element) => {
    if (element.tagName === 'SCRIPT' || element.tagName === 'STYLE') return
    for (const child of element.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent?.trim()
        if (text) lines.push(text)
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        visit(child as Element)
      }
    }
  }
  visit(doc.body)
  return lines
}

export interface DiffLine {
  type: 'equal' | 'added' | 'removed'
  text: string
}

/**
 * Line-level LCS diff. O(n·m) DP — fine for snapshot-scale documents
 * (a few thousand lines). Produces a unified sequence of equal/added/removed.
 */
export function diffLines(oldLines: string[], newLines: string[]): DiffLine[] {
  const n = oldLines.length
  const m = newLines.length
  const dp: number[][] = Array.from({ length: n + 1 }, () =>
    new Array<number>(m + 1).fill(0),
  )
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] =
        oldLines[i] === newLines[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }

  const out: DiffLine[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (oldLines[i] === newLines[j]) {
      out.push({ type: 'equal', text: oldLines[i] })
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'removed', text: oldLines[i] })
      i++
    } else {
      out.push({ type: 'added', text: newLines[j] })
      j++
    }
  }
  while (i < n) out.push({ type: 'removed', text: oldLines[i++] })
  while (j < m) out.push({ type: 'added', text: newLines[j++] })
  return out
}

/** Escapes text for safe HTML embedding. */
export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

/**
 * Renders a diff as HTML: added lines wrapped in <ins>, removed in <del>.
 * Equal lines are plain escaped text inside a <p>.
 */
export function renderDiffHtml(diff: DiffLine[]): string {
  return diff
    .map((line) => {
      const safe = escapeHtml(line.text)
      switch (line.type) {
        case 'added':
          return `<ins>${safe}</ins>`
        case 'removed':
          return `<del>${safe}</del>`
        default:
          return `<p>${safe}</p>`
      }
    })
    .join('\n')
}

/** Convenience: full pipeline from two HTML strings to diff HTML. */
export function diffHtml(oldHtml: string, newHtml: string): string {
  return renderDiffHtml(diffLines(domToText(oldHtml), domToText(newHtml)))
}
