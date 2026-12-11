# Privacy Policy — Snapback

**Last updated: 2026-12-11**

Snapback ("网页快照") stores your snapshots **exclusively on your local
device**. This policy describes what data the extension handles and where it
goes.

## What we collect

**Nothing.** Snapback has no accounts, no telemetry, no analytics, no error
reporting, and no remote servers. There is no service to send data to.

## What is stored locally

- **Page snapshots** — the HTML of pages you save, plus compressed thumbnails,
  stored in your browser's IndexedDB (`snapback` database). They never leave
  your device unless you export a snapshot file yourself.
- **Tracking settings** — the URLs of pages you chose to auto-track and their
  schedules, stored in `chrome.storage.local`.

## Permissions and why they are needed

| Permission | Why |
|------------|-----|
| `<all_urls>` (host) | To read the current page's DOM when you save a snapshot, and to fetch same-origin stylesheets/images so snapshots render offline |
| `storage` | To persist snapshots and tracking settings locally |
| `alarms` | To run the periodic auto-capture sweep for tracked pages |

## Export

You can export any snapshot as a standalone `.html` file at any time. The file
contains the page content you saved; sharing it is your choice.

## Removal

Remove the extension or delete the `snapback` IndexedDB database (DevTools →
Application → IndexedDB) to erase all locally stored data.

## Contact

Issues and questions: open an issue at the project's source repository.
