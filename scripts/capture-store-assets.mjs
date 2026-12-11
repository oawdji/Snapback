/**
 * Captures store-ready screenshots: popup timeline, viewer, side-by-side
 * compare, and text diff. Run after `npm run build`.
 */
import { chromium } from '@playwright/test'
import path from 'node:path'
import http from 'node:http'
import { mkdir } from 'node:fs/promises'

const DIST = path.resolve('dist')
const OUT = path.resolve('screenshots')
const FIXTURE_PORT = 8792

const server = http.createServer((req, res) => {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Example Article</title>
  <style>body{font-family:sans-serif;max-width:720px;margin:40px auto;padding:0 20px}h1{color:#2b6cb0}p{line-height:1.7}</style>
  </head><body><h1>Example Article — Version A</h1>
  <p>Snapback captures rendered pages as fully offline snapshots. This fixture page
  exists only so the screenshots show realistic content.</p>
  <p>Save this page twice to see the compare features.</p>
  <p>https://example.com/article</p></body></html>`
  res.writeHead(200, { 'content-type': 'text/html' })
  res.end(html)
})
await new Promise((r) => server.listen(FIXTURE_PORT, '127.0.0.1', r))

const context = await chromium.launchPersistentContext('', {
  headless: false,
  viewport: { width: 1280, height: 800 },
  args: [`--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`, '--no-sandbox'],
})

const page = context.pages()[0] ?? (await context.newPage())
let worker = context.serviceWorkers()[0]
if (!worker) worker = await context.waitForEvent('serviceworker')
const id = new URL(worker.url()).host

async function saveCurrentPage() {
  await page.evaluate(() => chrome.runtime.sendMessage({ type: 'CAPTURE_SNAPSHOT' }))
}

// Save two snapshots of the fixture page (edit between saves).
const fixture = await context.newPage()
await fixture.goto(`http://127.0.0.1:${FIXTURE_PORT}/`)
await fixture.bringToFront()
// Navigate the popup tab (fixture stays the ACTIVE tab; background captures it).
await page.goto(`chrome-extension://${id}/src/popup/index.html`)
await saveCurrentPage()
await page.waitForTimeout(1500)

await fixture.evaluate(() => {
  document.querySelector('h1').textContent = 'Example Article — Version B'
  document.body.innerHTML += '<p>Second paragraph added in version B.</p>'
})
await fixture.bringToFront()
await saveCurrentPage()
await page.waitForTimeout(1500)
await fixture.close()

const popupUrl = `chrome-extension://${id}/src/popup/index.html`
const ids = await page.evaluate(async () => {
  const db = await new Promise((res, rej) => {
    const r = indexedDB.open('snapback')
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
  const all = await new Promise((res) => {
    const r = db.transaction('snapshots').objectStore('snapshots').getAll()
    r.onsuccess = () => res(r.result)
  })
  return all.map((s) => ({ id: s.id, url: s.url }))
})

await mkdir(OUT, { recursive: true })

// 1. Popup timeline
await page.setViewportSize({ width: 360, height: 640 })
await page.goto(popupUrl)
await page.waitForTimeout(800)
await page.screenshot({ path: path.join(OUT, 'popup-timeline.png') })

// 2. Viewer (single snapshot)
await page.setViewportSize({ width: 1280, height: 800 })
const first = ids.find((s) => s.url.includes('example.com')) ?? ids[0]
await page.goto(`chrome-extension://${id}/src/viewer/index.html?id=${first.id}`)
await page.waitForTimeout(1200)
await page.screenshot({ path: path.join(OUT, 'viewer.png') })

// 3. Side-by-side compare
const compareUrl = `chrome-extension://${id}/src/viewer/index.html?url=${encodeURIComponent(
  first.url,
)}#compare`
await page.goto(compareUrl)
await page.waitForTimeout(2500)
await page.screenshot({ path: path.join(OUT, 'compare-side-by-side.png') })

// 4. Text diff
await page.click('#mode-btn')
await page.waitForTimeout(600)
await page.screenshot({ path: path.join(OUT, 'compare-text-diff.png') })

console.log('screenshots written to', OUT)
await context.close()
server.close()