import {
  deleteSnapshot,
  listSnapshots,
  saveSnapshot,
} from '../shared/db'
import type {
  CaptureResult,
  DeleteResult,
  InlineResourcesResult,
  RuntimeMessage,
  StatsResult,
  SweepResult,
} from '../shared/messaging'
import {
  listTracked,
  pagesDueNow,
  saveTracked,
  type TrackedPage,
} from '../shared/tracking'
import type { CapturedPage, Snapshot } from '../shared/types'

const SWEEP_ALARM = 'snapback-sweep'
const SWEEP_INTERVAL_MINUTES = 30 // alarms minimum period; due pages are filtered per-page

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(SWEEP_ALARM, { periodInMinutes: SWEEP_INTERVAL_MINUTES })
})
chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(SWEEP_ALARM, { periodInMinutes: SWEEP_INTERVAL_MINUTES })
})

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === SWEEP_ALARM) void sweepTracking()
})

// Ctrl+Shift+S saves the current page without opening the popup.
chrome.commands.onCommand.addListener((command) => {
  if (command === 'save-snapshot') void handleCapture()
})

chrome.runtime.onMessage.addListener(
  (message: RuntimeMessage, _sender, sendResponse) => {
    switch (message.type) {
      case 'CAPTURE_SNAPSHOT':
        handleCapture()
          .then(sendResponse)
          .catch((e: unknown) =>
            sendResponse({ ok: false, error: String(e) } satisfies CaptureResult),
          )
        return true // keep the message channel open for the async response
      case 'FETCH_RESOURCES':
        fetchResources(message)
          .then(sendResponse)
          .catch((e: unknown) =>
            sendResponse({ ok: false, error: String(e) } satisfies CaptureResult),
          )
        return true
      case 'SWEEP_NOW':
        sweepTracking()
          .then((captured) =>
            sendResponse({ ok: true, captured } satisfies SweepResult),
          )
          .catch((e: unknown) =>
            sendResponse({ ok: false, error: String(e) } satisfies SweepResult),
          )
        return true
      case 'CLEANUP_OLDEST':
        cleanupOldest(150 * 1024 * 1024)
          .then(sendResponse)
          .catch((e: unknown) =>
            sendResponse({ ok: false, error: String(e) } satisfies DeleteResult),
          )
        return true
      default:
        return false
    }
  },
)

/** F11: opens each due page in a background tab, captures, closes the tab. */
async function sweepTracking(): Promise<number> {
  const pages = await listTracked()
  const due = pagesDueNow(pages)
  let captured = 0
  for (const page of due) {
    try {
      await captureTrackedPage(page)
      page.lastRun = Date.now()
      captured++
    } catch {
      /* leave lastRun untouched — retry at the next sweep */
    }
  }
  await saveTracked(pages)
  return captured
}

async function captureTrackedPage(page: TrackedPage): Promise<void> {
  const tab = await chrome.tabs.create({ url: page.url, active: false })
  if (!tab.id) throw new Error('Tab creation failed')
  try {
    await waitForTabComplete(tab.id)
    const captured = await chrome.tabs.sendMessage(tab.id, { type: 'CAPTURE' })
    const snapshot = snapshotFromCaptured(captured)
    await saveSnapshot(snapshot)
  } finally {
    void chrome.tabs.remove(tab.id)
  }
}

function waitForTabComplete(tabId: number, timeoutMs = 30_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const listener = (id: number, info: chrome.tabs.TabChangeInfo) => {
      if (id === tabId && info.status === 'complete') {
        cleanup()
        resolve()
      }
    }
    const timer = setTimeout(() => {
      cleanup()
      reject(new Error('Page load timed out'))
    }, timeoutMs)
    function cleanup(): void {
      clearTimeout(timer)
      chrome.tabs.onUpdated.removeListener(listener)
    }
    chrome.tabs.onUpdated.addListener(listener)
  })
}

async function handleCapture(): Promise<CaptureResult> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab?.id) return { ok: false, error: 'No active tab found.' }

  let captured: CapturedPage
  try {
    captured = await chrome.tabs.sendMessage(tab.id, { type: 'CAPTURE' })
  } catch {
    return {
      ok: false,
      error:
        'Cannot capture this page — browser internal pages, the Web Store, or pages still loading are not supported.',
    }
  }

  // Thumbnail: viewport screenshot compressed to a small JPEG (M2 polish).
  const thumbnail = await captureThumbnail(tab.windowId)

  const snapshot = snapshotFromCaptured(captured, thumbnail)
  await saveSnapshot(snapshot)
  return { ok: true, snapshot }
}

function snapshotFromCaptured(captured: CapturedPage, thumbnail: Blob | null = null): Snapshot {
  return {
    id: crypto.randomUUID(),
    url: captured.url,
    title: captured.title,
    createdAt: Date.now(),
    html: captured.html,
    thumbnail,
    size: new Blob([captured.html]).size,
  }
}

/**
 * Deletes the oldest snapshots until total storage is at or below targetBytes.
 * Returns the remaining stats. A no-op when already under the target.
 */
async function cleanupOldest(targetBytes: number): Promise<StatsResult> {
  const snapshots = await listSnapshots() // newest first
  let bytes = snapshots.reduce((sum, s) => sum + s.size, 0)
  if (bytes <= targetBytes) return { count: snapshots.length, bytes }

  const toDelete = new Set<string>()
  for (let i = snapshots.length - 1; i >= 0; i--) {
    if (bytes <= targetBytes) break
    bytes -= snapshots[i].size
    toDelete.add(snapshots[i].id)
  }
  for (const id of toDelete) await deleteSnapshot(id)
  return { count: snapshots.length - toDelete.size, bytes }
}

/** Compresses the visible-viewport screenshot to a small JPEG for the list. */
async function captureThumbnail(windowId: number): Promise<Blob | null> {
  try {
    const dataUrl = await chrome.tabs.captureVisibleTab(windowId)
    return await compressToJpeg(dataUrl)
  } catch {
    return null // thumbnails are best-effort, never block a save
  }
}

async function compressToJpeg(
  dataUrl: string,
  maxWidth = 240,
  quality = 0.7,
): Promise<Blob> {
  const blob = await (await fetch(dataUrl)).blob()
  const bitmap = await createImageBitmap(blob)
  const scale = Math.min(1, maxWidth / bitmap.width)
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(bitmap.width * scale)),
    Math.max(1, Math.round(bitmap.height * scale)),
  )
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D context unavailable')
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas.convertToBlob({ type: 'image/jpeg', quality })
}
/**
 * Fetches stylesheets and images for inlining. Runs in the service worker so
 * host_permissions bypass page CORS (F9). Any single failure is skipped and
 * the original reference stays in the snapshot.
 */
async function fetchResources(
  message: { type: 'FETCH_RESOURCES'; css: string[]; images: string[] },
): Promise<InlineResourcesResult | { ok: false; error: string }> {
  const css: Record<string, string> = {}
  await Promise.all(
    message.css.map(async (url) => {
      try {
        css[url] = await (await fetch(url, { credentials: 'omit' })).text()
      } catch {
        /* keep original link — degradation */
      }
    }),
  )

  const images: Record<string, string> = {}
  await Promise.all(
    message.images.map(async (url) => {
      try {
        const blob = await (await fetch(url, { credentials: 'omit' })).blob()
        images[url] = await blobToDataUrl(blob)
      } catch {
        /* keep original src — degradation */
      }
    }),
  )

  return { css, images }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}