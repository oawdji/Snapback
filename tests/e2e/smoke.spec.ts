import { test, expect, chromium } from '@playwright/test'
import path from 'node:path'

const DIST = path.resolve('dist')

const FIXTURE = 'http://127.0.0.1:8787/page.html'

test('save -> timeline -> viewer -> diff -> delete', async () => {
  // Extensions require a persistent context; the MV3 service worker's URL
  // carries the extension id.
  const context = await chromium.launchPersistentContext('', {
    headless: false,
    args: [
      `--disable-extensions-except=${DIST}`,
      `--load-extension=${DIST}`,
      '--no-sandbox',
    ],
  })
  const page = context.pages()[0] ?? (await context.newPage())
  page.on('dialog', (dialog) => void dialog.accept())

  try {
    let worker = context.serviceWorkers()[0]
    if (!worker) worker = await context.waitForEvent('serviceworker')
    const id = new URL(worker.url()).host
    const popupUrl = `chrome-extension://${id}/src/popup/index.html`

    // Popup opens with the save button.
    await page.goto(popupUrl)
    await expect(page.locator('#save-btn')).toBeVisible()

    // Fixture tab becomes the active tab; the popup captures *that* page.
    const fixture = await context.newPage()
    await fixture.goto(FIXTURE)
    await fixture.bringToFront()
    await page.click('#save-btn')
    await expect(page.locator('#status')).toContainText(/Saved/i)

    // Timeline shows one snapshot.
    await page.goto(popupUrl)
    await expect(page.locator('.snapshot-item')).toHaveCount(1)
    const firstId = await page.locator('.snapshot-item').getAttribute('data-id')
    expect(firstId).toBeTruthy()

    // Viewer renders the snapshot, with the image inlined as a data URL (M3).
    await page.goto(`chrome-extension://${id}/src/viewer/index.html?id=${firstId}`)
    const frame = page.locator('#frame')
    await expect(frame).toHaveAttribute('srcdoc', /VERSION-A/)
    // View mode must be single-column: compare containers stay hidden.
    await expect(page.locator('#side-by-side')).toBeHidden()
    await expect(page.locator('#diff-output')).toBeHidden()
    await expect(page.locator('#compare-controls')).toBeHidden()
    await expect(frame.contentFrame().locator('h1')).toContainText('Snapback Fixture Page')
    await expect(frame.contentFrame().locator('img')).toHaveAttribute('src', /^data:image\//)

    // Save the second version of the page: same URL, edited content
    // (the realistic "page changed" scenario).
    await fixture.evaluate(() => {
      document.querySelector('.marker')!.textContent = 'VERSION-B: updated content'
    })
    await page.goto(popupUrl)
    await page.click('#save-btn')
    await expect(page.locator('#status')).toContainText(/Saved/i)

    // Two snapshots of the same page; compare button appears.
    await page.goto(popupUrl)
    await expect(page.locator('.snapshot-item')).toHaveCount(2)
    const secondId = await page.locator('.snapshot-item').first().getAttribute('data-id')
    expect(secondId).not.toBe(firstId)

    // Compare mode highlights the changed line. Clicking the button opens a
    // new tab in compare mode.
    await page.goto(`chrome-extension://${id}/src/viewer/index.html?id=${secondId}`)
    await expect(page.locator('#compare-btn')).toBeVisible()
    const comparePagePromise = context.waitForEvent('page')
    await page.click('#compare-btn')
    const comparePage = await comparePagePromise
    await comparePage.waitForLoadState()
    await expect(comparePage.locator('#compare-controls')).toBeVisible()
    // Default compare layout is side-by-side (two rendered pages).
    await expect(comparePage.locator('#side-by-side')).toBeVisible()
    await expect(comparePage.locator('#left-frame')).toHaveAttribute('srcdoc', /VERSION-A/)
    await expect(comparePage.locator('#right-frame')).toHaveAttribute('srcdoc', /VERSION-B/)
    // Regression guard: the card must fill the pane (no short-card symptom).
    // The fixture is shorter than the pane, so the card letterboxes to at
    // least ~90% of the pane height.
    const paneH = await comparePage.evaluate(() => {
      const pane = document.querySelector('#side-by-side .pane')
      return pane ? pane.clientHeight : 0
    })
    await expect
      .poll(async () => comparePage.evaluate(() => {
        const w = document.getElementById('left-scale')
        return w ? Number.parseFloat(w.style.height) : 0
      }), { timeout: 8000 })
      .toBeGreaterThanOrEqual(paneH * 0.9)
    // Switch to text diff and check the highlighting.
    await comparePage.click('#mode-btn')
    await expect(comparePage.locator('#diff-output')).toContainText('VERSION-A')
    await expect(comparePage.locator('#diff-output')).toContainText('VERSION-B')

    // Delete one snapshot from the popup.
    await page.goto(popupUrl)
    await page.locator('.snapshot-item').first().locator('.snapshot-delete').click()
    await expect(page.locator('.snapshot-item')).toHaveCount(1)

    // Cleanup button stays hidden under the storage threshold.
    await expect(page.locator('#cleanup-btn')).toBeHidden()
  } finally {
    await context.close()
  }
})

test('auto-tracking sweep captures a tracked page', async () => {
  const context = await chromium.launchPersistentContext('', {
    headless: false,
    args: [
      `--disable-extensions-except=${DIST}`,
      `--load-extension=${DIST}`,
      '--no-sandbox',
    ],
  })
  const page = context.pages()[0] ?? (await context.newPage())
  page.on('dialog', (dialog) => void dialog.accept())

  try {
    let worker = context.serviceWorkers()[0]
    if (!worker) worker = await context.waitForEvent('serviceworker')
    const id = new URL(worker.url()).host
    const popupUrl = `chrome-extension://${id}/src/popup/index.html`

    // Track the fixture page from the popup.
    const fixture = await context.newPage()
    await fixture.goto(FIXTURE)
    await fixture.bringToFront()
    await page.goto(popupUrl)
    await page.click('#track-btn')
    await expect(page.locator('.tracking-item')).toHaveCount(1)
    // Pin the schedule to 00:00 so the sweep is due regardless of run time.
    await page.evaluate(async () => {
      const result = await chrome.storage.local.get('tracking')
      const pages: Array<{ url: string; atTime: string }> = result.tracking ?? []
      const next = pages.map((p) =>
        p.url.startsWith('http://127.0.0.1:8787') ? { ...p, atTime: '00:00' } : p,
      )
      await chrome.storage.local.set({ tracking: next })
    })
    await page.reload()
    await fixture.close() // the sweep opens its own background tab

    // Trigger the sweep manually (test-only message); never-run pages are
    // due immediately, so the capture should happen right away.
    await page.evaluate(() => chrome.runtime.sendMessage({ type: 'SWEEP_NOW' }))
    await page.reload()
    await expect(page.locator('.snapshot-item')).toHaveCount(1, { timeout: 20_000 })
    await expect(page.locator('.snapshot-title')).toContainText('Snapback Fixture')

    // The background tab the sweep opened must be closed again.
    await page.waitForTimeout(1000)
    const lingering = context.pages().filter((p) => p.url().startsWith(FIXTURE))
    expect(lingering, 'sweep left a background tab open').toHaveLength(0)
  } finally {
    await context.close()
  }
})
