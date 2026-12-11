# Snapback — Web Page Snapshot

Save any web page as a **fully offline, self-contained snapshot**, then browse
your timeline of saved pages and compare how they changed.

## Features

- **One-click snapshot** — the rendered DOM (not just the URL) is captured and stored locally
- **Local timeline** — grouped, searchable history in the popup, nothing leaves your machine
- **Offline viewer** — snapshots render with zero network requests (M3)
- **Change diff** — compare two snapshots of the same page, highlighted (M4)
- **Bilingual UI** — Chinese/English toggle in the popup and viewer; the
  extension name/description follows the browser language via `_locales`

## Tech stack

TypeScript (strict) · Vite + @crxjs/vite-plugin · Manifest V3 · IndexedDB (idb) ·
dual-platform: Chrome ≥ 120 / Edge / Firefox ≥ 121

## Setup

```bash
npm install
npm run dev        # development build with HMR → dist/
```

### Load in Chrome / Edge

1. Run `npm run dev` (or `npm run build`)
2. Open `chrome://extensions`, enable **Developer mode**
3. **Load unpacked** → select the `dist/` folder

### Load in Firefox

1. Run `npm run build`
2. Open `about:debugging`, **Load Temporary Add-on…** → select `dist/manifest.json`
3. (Publishing to AMO later requires a gecko id in the manifest.)

> After changing code: run `npm run build`, then click the **refresh** icon on
> the extension's card in the extensions page.

## Usage

**① Save a page** — open any page, click the Snapback icon, then **Save current
page**. The page scrolls once first (lazy images load), then the rendered DOM
is stored locally.

**② Browse the timeline** — snapshots are grouped by domain, then each page
(URL) is separated by a dashed row showing its title and snapshot count.
Search filters by title/URL; ✕ deletes (with confirmation). Pages with
two or more snapshots get a **⇄** shortcut on their separator row — one
click opens the compare view for that page.

**③ View a snapshot** — click any snapshot to open the viewer: the exact page
as it looked at capture time. Toolbar: ‹ › switch snapshots, ⇄ compare,
⤓ export, ↗ open the original URL.

**④ Compare changes** — save the same page twice or more, open the viewer and
click **⇄**, pick two versions. Two layouts: **side by side** renders both
pages next to each other (scaled to fit, scrollable), **text diff** shows the
old text left / new text right with line-level coloring (red = removed in the
new version, green = added) and linked scrolling.

**⑤ Export & share** — click **⤓** in the viewer to download a standalone
`.html` file. It is fully offline (images/styles inlined) and opens anywhere,
even without a network.

**⑥ Auto-track (v2)** — click **＋ Track page** in the popup. Each tracked
page is a card: status dot (green = active, gray = paused), a **click-to-rename**
title, and a toggle switch. The sub-line shows domain + schedule summary;
**⋯** opens the settings menu (schedule editing + delete). Delete animates
out (fade + shrink). Shortcut: **Ctrl+Shift+S** saves the current page directly.

**⑦ Timeline scrubber** — the slider at the bottom of the viewer slides
through all snapshots of the page.

### Troubleshooting

| Symptom | Cause |
|---------|-------|
| "Cannot capture this page" | Browser-internal pages (`chrome://`, Web Store) or pages still loading are not supported |
| Missing image in a snapshot | Cross-origin image fetch failed (degraded to the original URL) — renders offline-only |
| Tracked page not auto-captured | Browser was closed at the scheduled time (MV3 alarms don't catch up); the sweep retries next round |
| Start over | Remove the extension, or delete the `snapback` IndexedDB database (DevTools → Application → IndexedDB) |

## Structure

```
src/
├── background/   Service worker: message relay, snapshot orchestration
├── content/      Page context: DOM capture (M3 adds lazy-load + inlining)
├── popup/        Timeline UI
└── shared/       Types, IndexedDB layer, message protocol (unit-testable)
```

## Roadmap

See [REQUIREMENTS.md](./REQUIREMENTS.md) for the full plan.

- **M1 Skeleton** — save current page → IndexedDB ✅
- **M2 Timeline** — domain grouping, search, thumbnails, viewer entry ✅
- **M3 Offline viewer** — resource inlining, lazy-load trigger, zero-network rendering ✅
- **M4 Diff** — two-snapshot comparison with highlighted changes ✅
- **Export** — download a snapshot as a standalone `.html` file ✅
- **v2** — periodic auto-tracking ✅ · timeline scrubber ✅
  - Track a page → Snapback snapshots it daily in a background tab (chrome.alarms sweep)
  - Scrubber in the viewer slides through all snapshots of the page

## Polish

- **Compressed thumbnails** — viewport screenshots downscaled to 240px JPEG
  (~30 KB instead of a multi-MB PNG)
- **Interval picker** — tracked pages can be daily or weekly
- **Keyboard shortcut** — `Ctrl+Shift+S` saves the current page without
  opening the popup
- **Storage cleanup** — once snapshots pass 200 MB, a "Clean up" button appears
  in the popup; it deletes the oldest snapshots until under 150 MB

## Release assets

- **LICENSE** — MIT
- **PRIVACY.md** — privacy policy (all data local, no collection)
- **Icons** — 16/32/48/128 (regenerate: `python scripts/generate-icons.py`)
- **Screenshots** — `screenshots/` (regenerate: `node scripts/capture-store-assets.mjs`)
- **gecko id** — `snapback@web-time-machine` in the manifest (Firefox AMO ready)

## Tests

```bash
npm run test        # unit tests (Vitest, 23 tests)
npm run test:e2e    # Playwright smoke tests (headed Chrome loads dist/):
                    # 1. save -> timeline -> viewer (image inlined as data
                    #    URL) -> diff highlighting -> deletion
                    # 2. auto-tracking: track a page, trigger the sweep
                    #    (SWEEP_NOW), verify the auto-capture and that the
                    #    background tab was closed
```

The e2e test needs a headed browser (extensions don't load in headless mode);
a Chrome window pops up briefly per run.
