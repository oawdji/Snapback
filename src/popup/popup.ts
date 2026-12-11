import type { CaptureResult, RuntimeMessage } from '../shared/messaging'
import type { Snapshot } from '../shared/types'
import { deleteSnapshot, getStorageStats, listSnapshots } from '../shared/db'
import { fmt, getLang, setLang, t, type Lang } from '../shared/i18n'
import { groupByDomain, groupByUrl, hostnameOf, relativeTime, type UrlGroup } from '../shared/timeline'
import {
  DEFAULT_AT_TIME,
  listTracked,
  setLabel,
  setSchedule,
  setTrackedEnabled,
  trackPage,
  untrack,
  type Schedule,
} from '../shared/tracking'

const saveBtn = document.getElementById('save-btn') as HTMLButtonElement
const searchInput = document.getElementById('search-box') as HTMLInputElement
const trackBtn = document.getElementById('track-btn') as HTMLButtonElement
const langBtn = document.getElementById('lang-btn') as HTMLButtonElement
const trackingSection = document.getElementById('tracking-section') as HTMLElement
const trackingList = document.getElementById('tracking-list') as HTMLUListElement
const statusEl = document.getElementById('status') as HTMLParagraphElement
const timelineEl = document.getElementById('timeline') as HTMLUListElement
const statsTextEl = document.getElementById('stats-text') as HTMLSpanElement
const cleanupBtn = document.getElementById('cleanup-btn') as HTMLButtonElement

let allSnapshots: Snapshot[] = []
let objectUrls: string[] = []
let lang: Lang = 'en'

saveBtn.addEventListener('click', async () => {
  saveBtn.disabled = true
  statusEl.hidden = false
  statusEl.textContent = await t('saveCapturing')
  try {
    const result = (await chrome.runtime.sendMessage({
      type: 'CAPTURE_SNAPSHOT',
    } satisfies RuntimeMessage)) as CaptureResult
    statusEl.textContent = result.ok
      ? await fmt('saveSaved', { title: result.snapshot.title })
      : result.error
  } catch (e) {
    statusEl.textContent = await fmt('saveFailed', { error: String(e) })
  }
  saveBtn.disabled = false
  await refresh()
})

trackBtn.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab?.url) {
    statusEl.hidden = false
    statusEl.textContent = await t('cannotTrack')
    return
  }
  await trackPage(tab.url, tab.title ?? tab.url)
  await refreshTracking()
})

langBtn.addEventListener('click', async () => {
  lang = lang === 'zh' ? 'en' : 'zh'
  await setLang(lang)
  await refresh()
})

cleanupBtn.addEventListener('click', async () => {
  cleanupBtn.disabled = true
  await chrome.runtime.sendMessage({ type: 'CLEANUP_OLDEST' })
  cleanupBtn.disabled = false
  await refresh()
})

searchInput.addEventListener('input', () => void render())

async function refresh(): Promise<void> {
  // The popup is an extension page: read IndexedDB directly. Sending Blobs
  // through chrome.runtime messaging loses their Blob identity (Chromium
  // serializes them to plain objects), which breaks object URLs.
  allSnapshots = await listSnapshots()
  lang = await getLang()
  saveBtn.textContent = await t('save')
  saveBtn.title = await t('save')
  trackBtn.textContent = await t('trackBtn')
  trackBtn.title = await t('trackTitle')
  searchInput.placeholder = await t('searchPlaceholder')
  langBtn.textContent = lang === 'zh' ? 'EN' : '中'
  langBtn.title = lang === 'zh' ? 'Switch to English' : '切换到中文'
  render()
  const stats = await getStorageStats()
  statsTextEl.textContent = await fmt('statsFmt', {
    count: String(stats.count),
    bytes: formatBytes(stats.bytes),
  })
  cleanupBtn.hidden = stats.bytes <= 200 * 1024 * 1024
  cleanupBtn.title = await t('cleanupTitle')
  cleanupBtn.textContent = await t('cleanupBtn')
  await refreshTracking()
}

async function render(): Promise<void> {
  revokeObjectUrls()
  const query = searchInput.value.trim().toLowerCase()
  const visible = query
    ? allSnapshots.filter((s) => `${s.title} ${s.url}`.toLowerCase().includes(query))
    : allSnapshots

  if (visible.length === 0) {
    const empty = document.createElement('li')
    empty.className = 'empty'
    empty.textContent =
      allSnapshots.length === 0
        ? await t('empty')
        : await fmt('noMatch', { q: searchInput.value.trim() })
    timelineEl.replaceChildren(empty)
    return
  }
  const nodes = await Promise.all(
    groupByDomain(visible).map(async (group) => {
      const li = document.createElement('li')
      li.className = 'group'

      const header = document.createElement('div')
      header.className = 'group-header'
      header.textContent = `${group.domain} (${group.snapshots.length})`
      li.append(header)

      // 方案 B: within a domain, separate pages (URLs) with a dashed
      // separator row; each URL group gets a quick-compare shortcut.
      for (const urlGroup of groupByUrl(group.snapshots)) {
        li.append(await urlSeparator(urlGroup))
        for (const s of urlGroup.snapshots) li.append(await snapshotItem(s))
      }
      return li
    }),
  )
  timelineEl.replaceChildren(...nodes)
}

/** Dashed separator row: page title + snapshot count (+ quick compare). */
async function urlSeparator(urlGroup: UrlGroup): Promise<HTMLLIElement> {
  const li = document.createElement('li')
  li.className = 'url-sep'

  const label = document.createElement('span')
  label.className = 'url-sep-label'
  label.textContent = `${urlGroup.title} · ${await fmt('snapCountFmt', {
    count: String(urlGroup.snapshots.length),
  })}`
  const line = document.createElement('span')
  line.className = 'url-sep-line'
  li.append(label, line)

  if (urlGroup.snapshots.length >= 2) {
    const cmp = document.createElement('button')
    cmp.className = 'url-sep-compare'
    cmp.textContent = '⇄'
    cmp.title = await t('compareTitle')
    cmp.addEventListener('click', () =>
      chrome.tabs.create({
        url: `${chrome.runtime.getURL('src/viewer/index.html')}?url=${encodeURIComponent(
          urlGroup.url,
        )}#compare`,
      }),
    )
    li.append(cmp)
  }
  return li
}

async function snapshotItem(snapshot: Snapshot): Promise<HTMLLIElement> {
  const li = document.createElement('li')
  li.className = 'snapshot-item'
  li.dataset.id = snapshot.id

  if (snapshot.thumbnail) {
    const img = document.createElement('img')
    img.className = 'snapshot-thumb'
    img.src = URL.createObjectURL(snapshot.thumbnail)
    img.alt = ''
    img.loading = 'lazy'
    objectUrls.push(img.src)
    li.append(img)
  }

  const main = document.createElement('div')
  main.className = 'snapshot-main'

  const title = document.createElement('span')
  title.className = 'snapshot-title'
  title.textContent = snapshot.title || snapshot.url
  title.title = snapshot.url

  const meta = document.createElement('span')
  meta.className = 'snapshot-meta'
  meta.textContent = await fmt('metaFmt', {
    domain: hostnameOf(snapshot.url),
    time: relativeTime(snapshot.createdAt, Date.now(), lang),
  })

  main.append(title, meta)
  main.addEventListener('click', () => openViewer(snapshot.id))

  const del = document.createElement('button')
  del.className = 'snapshot-delete'
  del.textContent = 'x'
  del.title = await t('deleteTitle')
  del.addEventListener('click', async () => {
    if (!confirm(await fmt('deleteConfirm', { title: snapshot.title || snapshot.url }))) return
    await deleteSnapshot(snapshot.id)
    await refresh()
  })

  li.append(main, del)
  return li
}

function openViewer(id: string): void {
  const url = chrome.runtime.getURL('src/viewer/index.html')
  chrome.tabs.create({ url: `${url}?id=${encodeURIComponent(id)}` })
}

async function refreshTracking(): Promise<void> {
  const tracked = await listTracked()
  trackingSection.hidden = tracked.length === 0
  const head = trackingSection.querySelector('.tracking-head') as HTMLElement
  if (head) head.textContent = await t('trackedHead')
  const items = await Promise.all(tracked.map((page) => trackedItem(page)))
  trackingList.replaceChildren(...items)
}

async function trackedItem(page: {
  url: string
  title: string
  label?: string
  enabled: boolean
  schedule: Schedule
  atTime: string
  onWeekday: number
}): Promise<HTMLLIElement> {
  const li = document.createElement('li')
  li.className = 'tracking-item'
  if (!page.enabled) li.classList.add('paused')

  // Same visual language as snapshot cards: status dot | main | actions.
  const dot = document.createElement('span')
  dot.className = 'tracking-status'
  dot.title = page.enabled ? await t('toggleOn') : await t('toggleOff')

  const title = document.createElement('span')
  title.className = 'tracking-title'
  title.textContent = page.label || page.title || page.url
  title.title = await t('renameTitle')
  // Inline rename on click (Enter/blur saves, Esc cancels).
  title.addEventListener('click', async () => {
    const input = document.createElement('input')
    input.className = 'tracking-rename-input'
    input.value = page.label || page.title || page.url
    input.placeholder = await t('renamePlaceholder')
    title.replaceWith(input)
    input.focus()
    input.select()
    let done = false
    const save = async () => {
      if (done) return
      done = true
      await setLabel(page.url, input.value)
      await refreshTracking()
    }
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') void save()
      if (e.key === 'Escape') {
        done = true
        void refreshTracking()
      }
    })
    input.addEventListener('blur', () => void save())
  })

  // Sub line: domain + schedule summary (stacked under the title, like the
  // snapshot meta line).
  const timeLabel = page.atTime || DEFAULT_AT_TIME
  const summary = page.schedule === 'daily'
    ? `${hostnameOf(page.url)} | ${await t('scheduleDaily')} ${timeLabel}`
    : `${hostnameOf(page.url)} | ${await t('scheduleWeekly')} ${await t(
        `weekday${page.onWeekday}`,
      )} ${timeLabel}`
  const meta = document.createElement('span')
  meta.className = 'tracking-meta'
  meta.textContent = summary

  const main = document.createElement('div')
  main.className = 'tracking-main'
  main.append(title, meta)

  // Right side: toggle switch, settings (opens a modal), delete.
  const actions = document.createElement('div')
  actions.className = 'tracking-actions'

  const toggle = document.createElement('input')
  toggle.type = 'checkbox'
  toggle.className = 'tracking-toggle'
  toggle.checked = page.enabled
  toggle.title = page.enabled ? await t('toggleOn') : await t('toggleOff')
  toggle.addEventListener('change', async () => {
    li.classList.toggle('paused', !toggle.checked)
    await setTrackedEnabled(page.url, toggle.checked)
  })

  const menuBtn = document.createElement('button')
  menuBtn.className = 'tracking-menu-btn'
  menuBtn.textContent = '⋯'
  menuBtn.title = await t('menuTitle')
  menuBtn.addEventListener('click', () => openScheduleModal(page))

  const del = document.createElement('button')
  del.className = 'snapshot-delete'
  del.textContent = 'x'
  del.title = await t('stopTrackTitle')
  del.addEventListener('click', async () => {
    if (!confirm(await fmt('stopTrackConfirm', { title: page.label || page.title || page.url }))) return
    li.classList.add('removing')
    setTimeout(async () => {
      await untrack(page.url)
      await refreshTracking()
    }, 220)
  })

  actions.append(toggle, menuBtn, del)
  li.append(dot, main, actions)
  return li
}

interface ModalPage {
  url: string
  schedule: Schedule
  atTime: string
  onWeekday: number
}

let modalEl: HTMLElement | null = null
let modalPage: ModalPage | null = null

/**
 * Small modal for schedule editing: daily/weekly select, a directly
 * typable time input (validated), weekday select. Keeps the tracking card
 * clean — heavy config lives in the popup instead of crammed into the row.
 */
function openScheduleModal(page: {
  url: string
  schedule: Schedule
  atTime: string
  onWeekday: number
}): void {
  if (!modalEl) {
    const overlay = document.createElement('div')
    overlay.className = 'sb-modal-overlay'

    const card = document.createElement('div')
    card.className = 'sb-modal'

    const title = document.createElement('div')
    title.className = 'sb-modal-title'
    title.textContent = ''

    const schedule = document.createElement('select')
    schedule.className = 'sb-modal-select'
    const schedDaily = document.createElement('option')
    schedDaily.value = 'daily'
    schedDaily.textContent = ''
    const schedWeekly = document.createElement('option')
    schedWeekly.value = 'weekly'
    schedWeekly.textContent = ''
    schedule.append(schedDaily, schedWeekly)

    const timeInput = document.createElement('input')
    timeInput.className = 'sb-modal-time'
    timeInput.placeholder = ''

    const timeError = document.createElement('div')
    timeError.className = 'sb-modal-error'

    const weekdaySelect = document.createElement('select')
    weekdaySelect.className = 'sb-modal-select'
    Array.from({ length: 7 }, (_, day) => {
      const opt = document.createElement('option')
      opt.value = String(day)
      opt.textContent = ''
      weekdaySelect.append(opt)
    })

    const footer = document.createElement('div')
    footer.className = 'sb-modal-footer'

    const del = document.createElement('button')
    del.className = 'sb-modal-delete'
    del.textContent = 'x'

    const closeBtn = document.createElement('button')
    closeBtn.className = 'sb-modal-close'
    closeBtn.textContent = '✕'

    footer.append(del, closeBtn)
    card.append(title, schedule, timeInput, timeError, weekdaySelect, footer)
    overlay.append(card)
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal()
    })
    document.body.append(overlay)
    modalEl = overlay

    // Async labels (i18n); wire events once.
    void (async () => {
      title.textContent = await t('menuTitle')
      schedDaily.textContent = await t('scheduleDaily')
      schedWeekly.textContent = await t('scheduleWeekly')
      closeBtn.textContent = '✕'
      del.textContent = await t('stopTrackTitle')
      timeInput.placeholder = await t('timePlaceholder')
      Array.from(weekdaySelect.options).forEach(async (opt) => {
        opt.textContent = await t(`weekday${Number(opt.value)}`)
      })
      schedule.addEventListener('change', async () => {
        if (!modalPage) return
        const next = schedule.value as Schedule
        timeInput.style.display = next === 'daily' ? '' : 'none'
        weekdaySelect.style.display = next === 'weekly' ? '' : 'none'
        modalPage.schedule = next
        await setSchedule(modalPage.url, { schedule: next })
        await refreshTracking()
      })
      timeInput.addEventListener('change', async () => {
        if (!modalPage) return
        const normalized = normalizeTime(timeInput.value)
        if (normalized === null) {
          timeInput.classList.add('invalid')
          timeError.textContent = await t('timeInvalid')
          timeError.hidden = false
          return
        }
        timeInput.classList.remove('invalid')
        timeError.textContent = ''
        timeError.hidden = true
        timeInput.value = normalized
        modalPage.atTime = normalized
        await setSchedule(modalPage.url, { atTime: normalized })
        await refreshTracking()
      })
      weekdaySelect.addEventListener('change', async () => {
        if (!modalPage) return
        modalPage.onWeekday = Number(weekdaySelect.value)
        await setSchedule(modalPage.url, { onWeekday: modalPage.onWeekday })
        await refreshTracking()
      })
      del.addEventListener('click', async () => {
        if (!modalPage) return
        if (!confirm(await fmt('stopTrackConfirm', { title: modalPage.url }))) return
        await untrack(modalPage.url)
        closeModal()
        await refreshTracking()
      })
      closeBtn.addEventListener('click', closeModal)
    })()
  }

  modalPage = { ...page }
  const overlay = modalEl
  const card = overlay!.querySelector('.sb-modal') as HTMLElement
  const schedule = card.querySelector('.sb-modal-select') as HTMLSelectElement
  const timeInput = card.querySelector('.sb-modal-time') as HTMLInputElement
  const timeError = card.querySelector('.sb-modal-error') as HTMLElement
  const weekdaySelect = card.querySelectorAll('.sb-modal-select')[1] as HTMLSelectElement
  schedule.value = page.schedule
  timeInput.value = page.atTime || DEFAULT_AT_TIME
  timeInput.classList.remove('invalid')
  timeError.textContent = ''
  timeError.hidden = true
  timeInput.style.display = page.schedule === 'daily' ? '' : 'none'
  weekdaySelect.value = String(page.onWeekday)
  weekdaySelect.style.display = page.schedule === 'weekly' ? '' : 'none'
  overlay.classList.add('open')
}

function closeModal(): void {
  if (modalEl) modalEl.classList.remove('open')
  modalPage = null
}

/** Accepts "9:00"/"09:00"/"9:00" and normalizes to HH:MM; null if invalid. */
function normalizeTime(raw: string): string | null {
  const m = /^(\d{1,2}):?(\d{2})$/.exec(raw.trim())
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  return `${String(h).padStart(2, '0')}:${m[2]}`
}

function revokeObjectUrls(): void {
  for (const u of objectUrls) URL.revokeObjectURL(u)
  objectUrls = []
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

refresh()
