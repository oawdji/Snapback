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

  // Title row: status dot + editable title + toggle switch.
  const row = document.createElement('div')
  row.className = 'tracking-row'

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

  const toggle = document.createElement('input')
  toggle.type = 'checkbox'
  toggle.className = 'tracking-toggle'
  toggle.checked = page.enabled
  toggle.title = page.enabled ? await t('toggleOn') : await t('toggleOff')
  toggle.addEventListener('change', async () => {
    // Optimistic visual state; the paused style flips with the switch.
    li.classList.toggle('paused', !toggle.checked)
    await setTrackedEnabled(page.url, toggle.checked)
  })

  row.append(dot, title, toggle)

  // Sub row: domain + schedule summary + menu button.
  const sub = document.createElement('div')
  sub.className = 'tracking-sub'
  const timeLabel = page.atTime || DEFAULT_AT_TIME
  const summary = page.schedule === 'daily'
    ? `${hostnameOf(page.url)} | ${await t('scheduleDaily')} ${timeLabel}`
    : `${hostnameOf(page.url)} | ${await t('scheduleWeekly')} ${await t(
        `weekday${page.onWeekday}`,
      )} ${timeLabel}`
  const meta = document.createElement('span')
  meta.textContent = summary
  const menuBtn = document.createElement('button')
  menuBtn.className = 'tracking-menu-btn'
  menuBtn.textContent = '⋯'
  menuBtn.title = await t('menuTitle')
  menuBtn.addEventListener('click', () => li.classList.toggle('open'))
  sub.append(meta, menuBtn)

  // Expandable menu: schedule editing + delete (animated open/close).
  const menu = document.createElement('div')
  menu.className = 'tracking-menu'

  // Schedule: daily (with a time) or weekly (with a weekday).
  const schedule = document.createElement('select')
  schedule.className = 'tracking-interval'
  schedule.title = await t('intervalTitle')
  const schedDaily = document.createElement('option')
  schedDaily.value = 'daily'
  schedDaily.textContent = await t('scheduleDaily')
  schedDaily.selected = page.schedule === 'daily'
  const schedWeekly = document.createElement('option')
  schedWeekly.value = 'weekly'
  schedWeekly.textContent = await t('scheduleWeekly')
  schedWeekly.selected = page.schedule === 'weekly'
  schedule.append(schedDaily, schedWeekly)

  const timeInput = document.createElement('input')
  timeInput.type = 'time'
  timeInput.className = 'tracking-time'
  timeInput.value = page.atTime || DEFAULT_AT_TIME
  timeInput.title = await t('atTimeLabel')
  timeInput.style.display = page.schedule === 'daily' ? '' : 'none'

  const weekdaySelect = document.createElement('select')
  weekdaySelect.className = 'tracking-weekday'
  weekdaySelect.title = await t('onWeekdayLabel')
  const weekdayOptions = await Promise.all(
    Array.from({ length: 7 }, async (_, day) => {
      const opt = document.createElement('option')
      opt.value = String(day)
      opt.textContent = await t(`weekday${day}`)
      if (page.onWeekday === day) opt.selected = true
      return opt
    }),
  )
  weekdaySelect.append(...weekdayOptions)
  weekdaySelect.style.display = page.schedule === 'weekly' ? '' : 'none'

  schedule.addEventListener('change', async () => {
    const next = schedule.value as Schedule
    timeInput.style.display = next === 'daily' ? '' : 'none'
    weekdaySelect.style.display = next === 'weekly' ? '' : 'none'
    await setSchedule(page.url, { schedule: next })
    await refreshTracking()
  })
  timeInput.addEventListener('change', async () => {
    await setSchedule(page.url, { atTime: timeInput.value })
  })
  weekdaySelect.addEventListener('change', async () => {
    await setSchedule(page.url, { onWeekday: Number(weekdaySelect.value) })
  })

  const del = document.createElement('button')
  del.className = 'tracking-delete'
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
  menu.append(schedule, timeInput, weekdaySelect, del)

  li.append(row, sub, menu)
  return li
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
