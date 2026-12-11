# Snapback — Web Page Snapshot

**English** | [中文](#中文)

---

## English

Save any web page as a **fully offline, self-contained snapshot**, then browse
your timeline of saved pages and compare how they changed.

### Screenshots

**Popup timeline** — snapshots grouped by domain/page, tracking cards at the bottom

![popup timeline](photos/Snipaste_2026-12-11_14-17-21.png)

**Compare side by side** — two versions of a page rendered next to each other

![compare side by side](photos/Snipaste_2026-12-11_14-17-51.png)

**Text diff** — old text left / new text right with line-level coloring

![text diff](photos/Snipaste_2026-12-11_14-18-06.png)

### Features

- **One-click snapshot** — the rendered DOM (not just the URL) is captured and stored locally
- **Local timeline** — grouped, searchable history in the popup, nothing leaves your machine
- **Offline viewer** — snapshots render with zero network requests
- **Change diff** — compare two snapshots of the same page, highlighted
- **Auto-track** — scheduled daily/weekly captures (pick the weekday and time)
- **Timeline scrubber** — slide through all snapshots of a page
- **Export & share** — download a snapshot as a standalone `.html` file that opens anywhere, offline
- **Bilingual UI** — Chinese/English toggle in the popup and viewer; the
  extension name/description follows the browser language via `_locales`

### Tech stack

TypeScript (strict) · Vite + @crxjs/vite-plugin · Manifest V3 · IndexedDB (idb) ·
dual-platform: Chrome ≥ 120 / Edge

### Setup

```bash
npm install
npm run build
```

1. Open `chrome://extensions`, enable **Developer mode**
2. **Load unpacked** → select the `dist/` folder

> After changing code: run `npm run build`, then click the **refresh** icon on
> the extension's card in the extensions page.

### Usage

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

**⑥ Auto-track** — click **＋ Track page** in the popup. Each tracked page
is a card: status dot (green = active, gray = paused), a **click-to-rename**
title, and a toggle switch. The sub-line shows domain + schedule summary;
**⋯** opens the schedule modal (daily/weekly picker, typable time, weekday).
Shortcut: **Ctrl+Shift+S** saves the current page directly.

**⑦ Timeline scrubber** — the slider at the bottom of the viewer slides
through all snapshots of the page.

### Troubleshooting

| Symptom | Cause |
|---------|-------|
| "Cannot capture this page" | Browser-internal pages (`chrome://`, Web Store) or pages still loading are not supported |
| Missing image in a snapshot | Cross-origin image fetch failed (degraded to the original URL) — renders offline-only |
| Tracked page not auto-captured | Browser was closed at the scheduled time (MV3 alarms don't catch up); the sweep retries next round |
| Start over | Remove the extension, or delete the `snapback` IndexedDB database (DevTools → Application → IndexedDB) |

### Structure

```
src/
├── background/   Service worker: message relay, snapshot orchestration
├── content/      Page context: DOM capture, lazy-load trigger, resource inlining
├── popup/        Timeline UI
└── shared/       Types, IndexedDB layer, message protocol (unit-testable)
```

### Polish

- **Compressed thumbnails** — viewport screenshots downscaled to 240px JPEG
  (~30 KB instead of a multi-MB PNG)
- **Keyboard shortcut** — `Ctrl+Shift+S` saves the current page without
  opening the popup
- **Storage cleanup** — once snapshots pass 200 MB, a "Clean up" button appears
  in the popup; it deletes the oldest snapshots until under 150 MB

### Release assets

- **LICENSE** — MIT
- **PRIVACY.md** — privacy policy (all data local, no collection)
- **Icons** — 16/32/48/128 (regenerate: `python scripts/generate-icons.py`)
- **gecko id** — `snapback@web-time-machine` in the manifest (for future Firefox support)

### Tests

```bash
npm run test        # unit tests (Vitest, 23 tests)
npm run test:e2e    # Playwright smoke tests (headed Chrome loads dist/)
```

The e2e test needs a headed browser (extensions don't load in headless mode);
a Chrome window pops up briefly per run.

---

## 中文

> 一键把当前网页保存为**完全离线、自包含**的快照，然后浏览你保存页面的时间线，对比它随时间的变化。
> 浏览器扩展 · Manifest V3 · TypeScript

### 截图

**popup 时间线** — 按域名/页面分组，底部是追踪卡片

![popup timeline](photos/Snipaste_2026-12-11_14-17-21.png)

**并排对比** — 同一页面两个版本左右并排渲染

![compare side by side](photos/Snipaste_2026-12-11_14-17-51.png)

**文本差异** — 左旧右新，行级高亮（红=删除，绿=新增）

![text diff](photos/Snipaste_2026-12-11_14-18-06.png)

### 功能

- **一键快照** — 采集渲染后的完整 DOM（不只是 URL），存入本地
- **本地时间线** — 按域名/页面分组、搜索，popup 内浏览，数据只存你浏览器
- **离线查看** — 快照零网络请求打开
- **变化对比** — 同一页面两个版本并排渲染或文本差异高亮
- **自动追踪** — 设定每日/每周定时快照（可选星期几和时间）
- **时光轴** — 拖动滑块回放同一页面的所有快照
- **导出分享** — 下载独立 `.html` 文件，断网双击即可查看
- **双语界面** — popup 和 viewer 内中/英切换；扩展名/描述随浏览器语言自动切换

### 技术栈

TypeScript（strict）· Vite + @crxjs/vite-plugin · Manifest V3 · IndexedDB（idb）·
双平台：Chrome ≥ 120 / Edge

### 安装

```bash
npm install
npm run build
```

1. 打开 `chrome://extensions`，开启**开发者模式**
2. **加载已解压的扩展程序** → 选择 `dist/` 文件夹

> 改代码后：运行 `npm run build`，再到扩展页点该扩展卡片上的**刷新**按钮。

### 使用

**① 保存页面** — 打开任意网页，点 Snapback 图标 → **保存当前页面**。页面先自动滚动一遍（加载懒加载图片），然后渲染后的 DOM 存入本地。

**② 浏览时间线** — 快照按域名分组，每页（URL）用虚线分隔行显示标题和快照数。搜索按标题/URL 过滤；✕ 删除（有确认）。有两份以上快照的页面在分隔行上有 **⇄** 快捷按钮——一键打开该页面的对比视图。

**③ 查看快照** — 点击任一条快照打开查看器：保存那一刻的完整页面。工具栏：‹ › 切换快照，⇄ 对比，⤓ 导出，↗ 打开原链接。

**④ 对比变化** — 同一页面保存两次以上，查看器里点 **⇄**，选两个版本。两种布局：**并排对比**左右渲染两个完整页面（缩放适配），**文本差异**左旧右新、行级高亮（红=新版删除，绿=新版新增），滚动联动。

**⑤ 导出分享** — 查看器里点 **⤓** 下载独立 `.html` 文件。完全离线（图片/样式已内联），发给任何人断网双击就能看。

**⑥ 自动追踪** — popup 里点 **＋ 追踪页面**。每张追踪卡片：状态点（绿=追踪中，灰=暂停）、**点击改名**的标题、开关。副行显示域名 + 调度摘要；**⋯** 打开调度弹窗（每日/每周选择、可直接输入的时间框、星期选择）。快捷键 **Ctrl+Shift+S** 直接保存当前页。

**⑦ 时光轴** — 查看器底部的滑块在页面所有快照间滑动回放。

### 排错

| 现象 | 原因 |
|------|------|
| "无法保存此页面" | 浏览器内部页（`chrome://`、商店）或页面还在加载 |
| 快照里图片缺失 | 跨域图片抓取失败（降级保留原链接），离线时显示不出来 |
| 追踪页面没自动快照 | 浏览器在预定时间关着（MV3 闹钟不补跑），下轮自动重试 |
| 想清空重来 | 移除扩展，或删除 `snapback` IndexedDB 库（DevTools → Application → IndexedDB） |

### 目录结构

```
src/
├── background/   Service Worker：消息中转、快照编排
├── content/      页面注入：DOM 采集、懒加载触发、资源内联
├── popup/        时间线 UI
└── shared/       类型、存储层、消息协议（可单测）
```

### 亮点

- **压缩缩略图** — 可视区截图缩到 240px JPEG（约 30KB 而非几 MB 的 PNG）
- **键盘快捷键** — `Ctrl+Shift+S` 不开 popup 直接保存当前页
- **存储清理** — 快照超 200MB 时 popup 出现"清理"按钮，删最旧的直到 150MB 以下

### 发布资产

- **LICENSE** — MIT
- **PRIVACY.md** — 隐私政策（数据全本地，零收集）
- **图标** — 16/32/48/128（重新生成：`python scripts/generate-icons.py`）
- **gecko id** — manifest 里的 `snapback@web-time-machine`（为将来 Firefox 支持保留）

### 测试

```bash
npm run test        # 单元测试（Vitest，23 个）
npm run test:e2e    # Playwright 冒烟测试（headed Chrome 加载 dist/）
```

e2e 测试需要 headed 浏览器（扩展在 headless 下不加载），每次运行会短暂弹出 Chrome 窗口。
