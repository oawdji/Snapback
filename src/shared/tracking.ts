export type Schedule = 'daily' | 'weekly'

/** A page the user asked Snapback to snapshot on a schedule. */
export interface TrackedPage {
  url: string
  title: string
  /** User-chosen display name; falls back to the page title. */
  label?: string
  enabled: boolean
  createdAt: number
  /** 'daily' | 'weekly' */
  schedule: Schedule
  /** Preferred capture time, HH:MM. */
  atTime: string
  /** Weekly only: 0 = Sunday … 6 = Saturday. */
  onWeekday: number
  /** Last successful auto-capture (ms); absent until the first run. */
  lastRun?: number
}

const STORAGE_KEY = 'tracking'

export const DEFAULT_AT_TIME = '09:00'
export const DEFAULT_ON_WEEKDAY = 1 // Monday

export async function listTracked(): Promise<TrackedPage[]> {
  const result = await chrome.storage.local.get(STORAGE_KEY)
  return (result[STORAGE_KEY] as TrackedPage[] | undefined) ?? []
}

export async function saveTracked(pages: TrackedPage[]): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: pages })
}

export async function trackPage(
  url: string,
  title: string,
  schedule: Schedule = 'daily',
  atTime: string = DEFAULT_AT_TIME,
  onWeekday: number = DEFAULT_ON_WEEKDAY,
): Promise<TrackedPage[]> {
  const pages = await listTracked()
  if (!pages.some((p) => p.url === url)) {
    pages.push({
      url,
      title,
      enabled: true,
      createdAt: Date.now(),
      schedule,
      atTime,
      onWeekday,
    })
    await saveTracked(pages)
  }
  return pages
}

export async function untrack(url: string): Promise<TrackedPage[]> {
  const pages = (await listTracked()).filter((p) => p.url !== url)
  await saveTracked(pages)
  return pages
}

export async function setTrackedEnabled(url: string, enabled: boolean): Promise<TrackedPage[]> {
  const pages = await listTracked()
  const page = pages.find((p) => p.url === url)
  if (page) {
    page.enabled = enabled
    await saveTracked(pages)
  }
  return pages
}

/** Sets the user-chosen display name of one tracked page. */
export async function setLabel(url: string, label: string): Promise<TrackedPage[]> {
  const pages = await listTracked()
  const page = pages.find((p) => p.url === url)
  if (page) {
    page.label = label.trim() || undefined
    await saveTracked(pages)
  }
  return pages
}

/** Updates the schedule fields of one tracked page. */
export async function setSchedule(
  url: string,
  patch: Partial<Pick<TrackedPage, 'schedule' | 'atTime' | 'onWeekday'>>,
): Promise<TrackedPage[]> {
  const pages = await listTracked()
  const page = pages.find((p) => p.url === url)
  if (page) {
    Object.assign(page, patch)
    await saveTracked(pages)
  }
  return pages
}

/**
 * The next scheduled slot at or after `now` (today at atTime for daily; the
 * next onWeekday at atTime for weekly — so weekly pages only capture ON
 * their weekday).
 */
function lastScheduledSlot(page: TrackedPage, now: number): number {
  const d = new Date(now)
  const [h, m] = page.atTime.split(':').map(Number)
  d.setHours(h || 0, m || 0, 0, 0)
  if (page.schedule === 'weekly') {
    const diff = (page.onWeekday - d.getDay() + 7) % 7
    d.setDate(d.getDate() + diff)
  }
  return d.getTime()
}

/**
 * Due pages: the scheduled slot has arrived (now >= slot) and has not been
 * captured yet since it started (lastRun < slot or never ran). The sweep
 * captures at the first run after the scheduled time.
 */
export function pagesDueNow(pages: TrackedPage[], now: number = Date.now()): TrackedPage[] {
  return pages.filter((p) => {
    if (!p.enabled) return false
    const slot = lastScheduledSlot(p, now)
    if (now < slot) return false
    return p.lastRun === undefined || p.lastRun < slot
  })
}