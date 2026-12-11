import { isAbsoluteHttp, rewriteCssUrls } from '../shared/inlining'
import type { InlineResourcesResult } from '../shared/messaging'
import type { CapturedPage } from '../shared/types'

const SCROLL_STEP_MS = 150
const SETTLE_MS = 400
const MAX_SCROLL_STEPS = 40 // cap long pages so capture never takes forever

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'CAPTURE') {
    handleCaptureRequest()
      .then(sendResponse)
      .catch((e: unknown) => sendResponse({ ok: false, error: String(e) }))
    return true
  }
  return false
})

async function handleCaptureRequest(): Promise<CapturedPage> {
  // Wait for the page to finish rendering: capturing right after navigation
  // gets an SPA shell (empty DOM) — that's the "refresh and it works" case.
  await waitForPageReady()

  // F7: scroll the page so lazy-loaded images actually load before capture.
  await triggerLazyLoad()

  // F6/F9: collect resources, let the background fetch them (host_permissions
  // bypass page CORS), then inline what succeeded and keep the rest as-is.
  const { css, images } = collectResources()
  const inlined = (await chrome.runtime.sendMessage({
    type: 'FETCH_RESOURCES',
    css,
    images,
  })) as InlineResourcesResult
  applyInlining(inlined)

  let captured: CapturedPage = {
    html: document.documentElement.outerHTML,
    url: location.href,
    title: document.title,
  }

  // SPA hydration race: the DOM may still be an empty shell moments after
  // load. If the captured page looks like a shell, retry once after a delay.
  if (looksLikeShell(captured.html)) {
    await sleep(800)
    await triggerLazyLoad()
    captured = {
      html: document.documentElement.outerHTML,
      url: location.href,
      title: document.title,
    }
  }

  return captured
}

/** Waits until the document is fully loaded (or 2s cap). */
function waitForPageReady(): Promise<void> {
  if (document.readyState === 'complete') return Promise.resolve()
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, 2000)
    const onReady = () => {
      clearTimeout(timer)
      resolve()
    }
    window.addEventListener('load', onReady, { once: true })
  })
}

/** True when the captured HTML is an unhydrated SPA shell (no real content). */
function looksLikeShell(html: string): boolean {
  if (html.length > 20_000) return false // real pages carry markup
  const text = document.body?.innerText?.trim() ?? ''
  return text.length < 80 // shells have little or no rendered text
}

/** Smoothly scroll top→bottom so lazy images load, then return to the top. */
async function triggerLazyLoad(): Promise<void> {
  const step = window.innerHeight
  const max = document.documentElement.scrollHeight
  if (max <= step) return // page fits in one viewport — nothing to trigger

  let y = 0
  let steps = 0
  while (y < max && steps < MAX_SCROLL_STEPS) {
    window.scrollTo(0, y)
    await sleep(SCROLL_STEP_MS)
    y += step
    steps++
  }
  if (y < max) window.scrollTo(0, max) // jump to the end on very long pages
  await sleep(SETTLE_MS)
  window.scrollTo(0, 0)
}

/** Absolute http(s) URLs of every stylesheet and loaded image on the page. */
function collectResources(): { css: string[]; images: string[] } {
  const css = [
    ...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
  ]
    .map((link) => link.href)
    .filter(isAbsoluteHttp)

  const images = [...document.images]
    .map((img) => img.currentSrc || img.src)
    .filter(isAbsoluteHttp)

  return {
    css: [...new Set(css)],
    images: [...new Set(images)],
  }
}

/** Replaces inlinable <link> stylesheets with <style> and img src with data URLs. */
function applyInlining(inlined: InlineResourcesResult): void {
  for (const link of document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')) {
    const href = link.href
    const cssText = inlined.css[href]
    if (!cssText) continue // F9: fetch failed — keep the original link
    const style = document.createElement('style')
    style.textContent = rewriteCssUrls(cssText, location.href)
    link.replaceWith(style)
  }

  for (const img of document.images) {
    const src = img.currentSrc || img.src
    const dataUrl = inlined.images[src]
    if (dataUrl) img.src = dataUrl
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}