import { getSnapshotsByUrl, listSnapshots } from '../shared/db'
import { diffLines, domToText } from '../shared/diff'
import { fmt, getLang, setLang, t, type Lang } from '../shared/i18n'
import { hostnameOf, relativeTime } from '../shared/timeline'
import type { Snapshot } from '../shared/types'

const backBtn = document.getElementById('back-btn') as HTMLButtonElement
const prevBtn = document.getElementById('prev-btn') as HTMLButtonElement
const nextBtn = document.getElementById('next-btn') as HTMLButtonElement
const openOriginalBtn = document.getElementById('open-original') as HTMLButtonElement
const compareBtn = document.getElementById('compare-btn') as HTMLButtonElement
const exportBtn = document.getElementById('export-btn') as HTMLButtonElement
const langBtn = document.getElementById('lang-btn') as HTMLButtonElement
const tbDivider = document.getElementById('tb-divider') as HTMLElement
const prevWrap = document.getElementById('prev-wrap') as HTMLElement
const nextWrap = document.getElementById('next-wrap') as HTMLElement
const compareWrap = document.getElementById('compare-wrap') as HTMLElement
const titleEl = document.getElementById('snap-title') as HTMLSpanElement
const metaEl = document.getElementById('snap-meta') as HTMLSpanElement
const statusEl = document.getElementById('viewer-status') as HTMLParagraphElement
const frame = document.getElementById('frame') as HTMLIFrameElement
const compareControls = document.getElementById('compare-controls') as HTMLDivElement
const fromSelect = document.getElementById('from-select') as HTMLSelectElement
const toSelect = document.getElementById('to-select') as HTMLSelectElement
const refreshBtn = document.getElementById('refresh-btn') as HTMLButtonElement
const modeBtn = document.getElementById('mode-btn') as HTMLButtonElement
const diffOld = document.getElementById('diff-old') as HTMLPreElement
const diffNew = document.getElementById('diff-new') as HTMLPreElement
const diffOldLabel = document.getElementById('diff-old-label') as HTMLDivElement
const diffNewLabel = document.getElementById('diff-new-label') as HTMLDivElement
const sideBySide = document.getElementById('side-by-side') as HTMLDivElement
const leftFrame = document.getElementById('left-frame') as HTMLIFrameElement
const rightFrame = document.getElementById('right-frame') as HTMLIFrameElement
const leftLabel = document.getElementById('left-label') as HTMLSpanElement
const rightLabel = document.getElementById('right-label') as HTMLSpanElement
const leftScale = document.getElementById('left-scale') as HTMLElement
const rightScale = document.getElementById('right-scale') as HTMLElement
const scrubberRow = document.getElementById('scrubber-row') as HTMLDivElement
const diffOutput = document.getElementById('diff-output') as HTMLElement
const scrubber = document.getElementById('scrubber') as HTMLInputElement
const scrubberLabel = document.getElementById('scrubber-label') as HTMLSpanElement

const params = new URLSearchParams(location.search)
const snapshotId = params.get('id')
const compareUrl = params.get('url')
const isCompareMode = location.hash === '#compare'

let lang: Lang = 'en'
let compareMode: 'side' | 'diff' = 'side'

modeBtn.addEventListener('click', () => {
  compareMode = compareMode === 'side' ? 'diff' : 'side'
  void renderDiff()
})

langBtn.addEventListener('click', async () => {
  lang = lang === 'zh' ? 'en' : 'zh'
  await setLang(lang)
  await applyStaticLabels()
  if (isCompareMode) await initCompare()
  else if (snapshotId) await initView()
})

backBtn.addEventListener('click', () =>
  chrome.tabs.create({ url: chrome.runtime.getURL('src/popup/index.html') }),
)

if (isCompareMode) {
  compareControls.hidden = false
  frame.hidden = true
  diffOutput.hidden = false
  prevBtn.disabled = true
  nextBtn.disabled = true
  openOriginalBtn.hidden = true
  compareBtn.hidden = true
  exportBtn.hidden = true
  tbDivider.hidden = true
  scrubberRow.hidden = true
  initCompare()
} else {
  initView()
}

async function applyStaticLabels(): Promise<void> {
  lang = await getLang()
  langBtn.textContent = lang === 'zh' ? 'EN' : '中'
  langBtn.title = lang === 'zh' ? 'Switch to English' : '切换到中文'
  backBtn.title = await t('backTitle')
  prevWrap.title = await t('prevTitle')
  nextWrap.title = await t('nextTitle')
  compareWrap.title = await t('compareTitle')
  exportBtn.title = await t('exportTitle')
  openOriginalBtn.title = await t('openOriginalTitle')
  refreshBtn.title = await t('refreshTitle')
  refreshBtn.textContent = await t('refreshBtn')
}

async function initView(): Promise<void> {
  await applyStaticLabels()
  if (!snapshotId) {
    showStatus(await t('missingId'))
    return
  }
  const snapshots = await listSnapshots()
  const index = snapshots.findIndex((s) => s.id === snapshotId)
  if (index === -1) {
    showStatus(await t('notFound'))
    return
  }
  render(snapshots, index)
}

async function render(snapshots: Snapshot[], index: number): Promise<void> {
  const snapshot = snapshots[index]
  statusEl.hidden = true

  titleEl.textContent = snapshot.title || snapshot.url
  titleEl.title = snapshot.url
  void (async () => {
    metaEl.textContent = await fmt('metaFmt', {
      domain: hostnameOf(snapshot.url),
      time: relativeTime(snapshot.createdAt, Date.now(), lang),
    })
  })()

  prevBtn.disabled = index === 0
  nextBtn.disabled = index === snapshots.length - 1
  prevWrap.title = index === 0 ? await t('noPrevSnapshot') : await t('prevTitle')
  nextWrap.title =
    index === snapshots.length - 1 ? await t('noNextSnapshot') : await t('nextTitle')

  prevBtn.onclick = () => render(snapshots, index - 1)
  nextBtn.onclick = () => render(snapshots, index + 1)
  openOriginalBtn.onclick = () => chrome.tabs.create({ url: snapshot.url })
  exportBtn.onclick = () => exportSnapshot(snapshot)
  compareBtn.onclick = () =>
    chrome.tabs.create({
      url: `${chrome.runtime.getURL('src/viewer/index.html')}?url=${encodeURIComponent(
        snapshot.url,
      )}#compare`,
    })

  const sameUrl = snapshots.filter((s) => s.url === snapshot.url)
  const multi = sameUrl.length >= 2
  compareBtn.hidden = false
  compareBtn.disabled = !multi
  compareWrap.title = multi ? await t('compareTitle') : await t('needTwo')

  if (multi) {
    const idx = sameUrl.findIndex((s) => s.id === snapshot.id)
    scrubber.min = '0'
    scrubber.max = String(sameUrl.length - 1)
    scrubber.value = String(idx)
    scrubberLabel.textContent = `${idx + 1} / ${sameUrl.length}`
    scrubber.oninput = () => {
      const target = sameUrl[Number(scrubber.value)]
      const gi = snapshots.findIndex((s) => s.id === target.id)
      if (gi >= 0) render(snapshots, gi)
    }
    scrubberRow.hidden = false
  } else {
    scrubberRow.hidden = true
  }

  frame.srcdoc = snapshot.html
}

async function initCompare(): Promise<void> {
  await applyStaticLabels()
  if (!compareUrl) {
    showStatus(await t('missingUrl'))
    return
  }
  const snapshots = await getSnapshotsByUrl(compareUrl)
  if (snapshots.length < 2) {
    showStatus(await t('needTwo'))
    return
  }

  const newest = snapshots[0]
  titleEl.textContent = newest.title || compareUrl
  void (async () => {
    metaEl.textContent = await fmt('compareMetaFmt', { count: String(snapshots.length) })
  })()

  fillSelect(fromSelect, snapshots, snapshots[snapshots.length - 1].id)
  fillSelect(toSelect, snapshots, newest.id)
  renderDiff()
}

function fillSelect(
  select: HTMLSelectElement,
  snapshots: Snapshot[],
  selectedId: string,
): void {
  const dot = '\u00B7'
  select.replaceChildren(
    ...snapshots.map((s) => {
      const opt = document.createElement('option')
      opt.value = s.id
      opt.textContent = `${relativeTime(s.createdAt, Date.now(), lang)} ${dot} ${(s.title || s.url).slice(0, 60)}`
      if (s.id === selectedId) opt.selected = true
      return opt
    }),
  )
}

async function renderDiff(): Promise<void> {
  const fromId = fromSelect.value
  const toId = toSelect.value
  if (!fromId || !toId || fromId === toId) {
    showStatus(await t('pickTwo'))
    return
  }

  const snapshots = await getSnapshotsByUrl(compareUrl!)
  const from = snapshots.find((s) => s.id === fromId)
  const to = snapshots.find((s) => s.id === toId)
  if (!from || !to) {
    showStatus(await t('gone'))
    return
  }

  statusEl.hidden = true
  modeBtn.textContent = compareMode === 'side' ? await t('modeDiff') : await t('modeSideBySide')

  if (compareMode === 'side') {
    diffOutput.hidden = true
    sideBySide.hidden = false
    leftLabel.textContent = `${from.title || from.url} ${'\u00B7'} ${relativeTime(from.createdAt, Date.now(), lang)}`
    rightLabel.textContent = `${to.title || to.url} ${'\u00B7'} ${relativeTime(to.createdAt, Date.now(), lang)}`
    fitPaneScale(leftScale, rightScale)
    leftFrame.srcdoc = from.html
    rightFrame.srcdoc = to.html
  } else {
    sideBySide.hidden = true
    diffOutput.hidden = false
    const oldText = domToText(from.html)
    const newText = domToText(to.html)
    diffOldLabel.textContent = `${from.title || from.url} ${'\u00B7'} ${relativeTime(from.createdAt, Date.now(), lang)}`
    diffNewLabel.textContent = `${to.title || to.url} ${'\u00B7'} ${relativeTime(to.createdAt, Date.now(), lang)}`
    diffOld.replaceChildren(...renderDiffLines(diffLines(oldText, newText), 'old'))
    diffNew.replaceChildren(...renderDiffLines(diffLines(oldText, newText), 'new'))
  }
}

function renderDiffLines(
  diff: { type: 'equal' | 'added' | 'removed'; text: string }[],
  side: 'old' | 'new',
): HTMLElement[] {
  const lines: HTMLElement[] = []
  for (const line of diff) {
    if (line.type === 'added' && side === 'old') continue
    if (line.type === 'removed' && side === 'new') continue
    const div = document.createElement('div')
    div.className = 'diff-line'
    if (line.type === 'added') div.classList.add('diff-line-added')
    if (line.type === 'removed') div.classList.add('diff-line-removed')
    div.textContent = line.text
    lines.push(div)
  }
  return lines
}

function syncDiffScroll(): void {
  let syncing = false
  const apply = (src: HTMLPreElement, dst: HTMLPreElement) => {
    src.addEventListener('scroll', () => {
      if (syncing) return
      syncing = true
      const ratio =
        src.scrollHeight > src.clientHeight
          ? src.scrollTop / (src.scrollHeight - src.clientHeight)
          : 0
      dst.scrollTop = ratio * Math.max(0, dst.scrollHeight - dst.clientHeight)
      requestAnimationFrame(() => (syncing = false))
    })
  }
  apply(diffOld, diffNew)
  apply(diffNew, diffOld)
}

const MIN_FRAME_HEIGHT = 720

function applyFrameHeight(frame: HTMLIFrameElement, scale: HTMLElement, h: number): void {
  if (h <= 0) return
  const width = scale.clientWidth
  const s = width > 0 ? width / 1280 : 1
  const paneH = scale.parentElement?.clientHeight ?? 0
  const needed = paneH > 0 ? paneH / s : 0
  const frameH = Math.max(h, MIN_FRAME_HEIGHT, needed)
  frame.style.height = `${frameH}px`
  frame.dataset.contentH = String(frameH)
  fitPaneScale(scale)
}

function fitPaneScale(...scales: HTMLElement[]): void {
  for (const el of scales) {
    const width = el.clientWidth
    if (width <= 0) continue
    const s = width / 1280
    el.style.setProperty('--pane-scale', String(s))
    const frame = el.firstElementChild as HTMLIFrameElement | null
    const contentH = frame?.dataset.contentH ? Number(frame.dataset.contentH) : 0
    const paneH = el.parentElement?.clientHeight ?? 0
    const h = contentH > 0 ? Math.max(contentH * s, paneH) : paneH
    if (h > 0) el.style.height = `${Math.round(h)}px`
  }
}

function measurePaneHeight(frame: HTMLIFrameElement, scale: HTMLElement): void {
  frame.addEventListener('load', () => {
    let last = -1
    let stable = 0
    const timer = setInterval(() => {
      const doc = frame.contentDocument
      const h = doc?.documentElement.scrollHeight || doc?.body?.scrollHeight || 0
      if (h > 0 && h !== last) {
        last = h
        stable = 0
        applyFrameHeight(frame, scale, h)
      } else if (h > 0 && h === last) {
        stable++
        if (stable >= 2) clearInterval(timer)
      }
    }, 400)
    setTimeout(() => clearInterval(timer), 3000)

    try {
      const doc = frame.contentDocument
      const win = doc?.defaultView
      if (doc && win && typeof win.ResizeObserver === 'function') {
        const ro = new win.ResizeObserver(() => {
          const h = doc.documentElement.scrollHeight || doc.body?.scrollHeight || 0
          if (h > 0) applyFrameHeight(frame, scale, h)
        })
        ro.observe(doc.documentElement)
      }
    } catch {
      /* sandbox blocks it */
    }
  })
}

function showStatus(message: string): void {
  statusEl.hidden = false
  statusEl.textContent = message
  frame.removeAttribute('srcdoc')
  leftFrame.removeAttribute('srcdoc')
  rightFrame.removeAttribute('srcdoc')
  diffOld.textContent = ''
  diffNew.textContent = ''
}

fromSelect.addEventListener('change', renderDiff)
toSelect.addEventListener('change', renderDiff)
refreshBtn.addEventListener('click', renderDiff)
window.addEventListener('resize', () => {
  if (!sideBySide.hidden) fitPaneScale(leftScale, rightScale)
})

sideBySide.addEventListener(
  'wheel',
  (e) => {
    if (!e.shiftKey) return
    const pane = (e.target as HTMLElement).closest('.pane') as HTMLElement | null
    if (!pane) return
    e.preventDefault()
    pane.scrollLeft += e.deltaY
  },
  { passive: false },
)

measurePaneHeight(leftFrame, leftScale)
measurePaneHeight(rightFrame, rightScale)
syncDiffScroll()

function exportSnapshot(snapshot: Snapshot): void {
  const blob = new Blob([snapshot.html], { type: 'text/html' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileNameFor(snapshot)
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function fileNameFor(snapshot: Snapshot): string {
  const safe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 40)
  const stamp = new Date(snapshot.createdAt).toISOString().slice(0, 10)
  return `snapback-${safe(hostnameOf(snapshot.url))}-${stamp}-${safe(snapshot.title || 'snapshot')}.html`
}