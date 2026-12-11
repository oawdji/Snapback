# Snapback — 网页快照（Web Page Snapshot）

> 一键把当前网页保存为**完全离线、自包含**的快照，带时间线管理和变化对比。
> 浏览器扩展 · Manifest V3 · TypeScript

---

## 1. 项目概述

### 1.1 目标

浏览网页时一键"拍快照"，将渲染后的完整页面（DOM + 样式 + 图片）保存为自包含 HTML，
之后随时在扩展内离线查看；同一页面的多次快照形成"时光线"，可对比变化。

### 1.2 与竞品差异

| 能力 | SingleFile | Site Delta | Obsidian Clipper | **本项目** |
|------|:---:|:---:|:---:|:---:|
| 自包含离线快照 | ✅ | ❌ | ❌（markdown 低保真） | ✅ |
| 本地时间线管理 | ❌ | ✅（云端） | ✅ | ✅ |
| 快照间变化对比 | ❌ | ✅（截图） | ❌ | ✅（DOM 对比） |
| 数据完全本地 | ✅ | ❌ | ✅ | ✅ |

### 1.3 范围边界（本期不做）

- 不做云端同步 / 账号系统
- 不做视频 / 流媒体内容存档
- 不做跨浏览器书签级同步
- 不做移动端（桌面 **Chrome + Firefox 双平台同期支持**）
- v2 再做：自动周期追踪（原 P2 F11）

---

## 2. 功能需求

优先级：P0 = MVP 必须 · P1 = 核心体验 · P2 = 进阶亮点

### P0 — 快照与存储

| ID | 需求 | 验收标准 |
|----|------|----------|
| F1 | 一键快照当前页面 | 点击扩展图标或 popup 按钮，content script 采集 `document.documentElement.outerHTML` + 元数据（URL、标题、时间戳），存入 IndexedDB；popup 显示"已保存"反馈 |
| F2 | 快照数据模型 | 每条快照含：`id`、`url`、`title`、`createdAt`、`html`（string）、`thumbnail`（Blob/JPEG） |
| F3 | 离线存储 | IndexedDB 库 `snapshots`，支持 Blob；单快照 HTML 允许 > 5MB；提供按 id 读取与删除接口 |
| F4 | popup 时间线列表 | 按域名分组、按时间倒序；每项显示缩略图、标题、域名、相对时间；提供搜索框（按标题/URL 过滤） |
| F5 | 删除与统计 | 列表项可删除（带确认）；popup 底部显示快照总数 / 占用空间估算 |

### P1 — 离线查看与资源内联

| ID | 需求 | 验收标准 |
|----|------|----------|
| F6 | 资源内联 | 快照保存前，将页面 CSS 与同源图片转换为 data URL 内联进 HTML；快照打开时**无任何网络请求**（DevTools Network 验证） |
| F7 | 懒加载触发 | 保存前自动滚动页面一遍，触发懒加载图片；快照中图片不为空框 |
| F8 | 离线查看器 | viewer 页面以 iframe `srcdoc` 渲染快照；顶部工具栏显示原始 URL、保存时间、域名；支持上一个/下一个快照切换 |
| F9 | CORS 处理 | 跨域资源（图片/CDN）内联失败时降级为保留原 URL，不阻塞保存流程 |

### P2 — 进阶亮点

| ID | 需求 | 验收标准 |
|----|------|----------|
| F10 | 双快照对比 | 同一 URL 选两个快照做 DOM 文本 diff，变化片段高亮（新增绿/删除红） |
| F12 | 导出分享 | 单个快照导出为独立 `.html` 文件下载 |
| F13 | 时光轴回放 | 同一页面多次快照按时间排成滑动轴，拖动查看各版本 |

### v2 规划（自动追踪移入）

| ID | 需求 | 说明 |
|----|------|------|
| F11 | 自动追踪 | 对指定页面设定周期（每日/每周）自动快照；popup 提供追踪列表与开关 |

---

## 3. 非功能需求

| 类别 | 要求 |
|------|------|
| 性能 | 普通文章页快照全流程 ≤ 5s；popup 打开 ≤ 300ms；列表虚拟化（快照 > 200 条不卡） |
| 存储 | IndexedDB 配额内自管理；提供空间占用统计与 LRU 清理建议 |
| 隐私 | 所有数据仅存本地；无任何外发网络请求（manifest 不申请不必要的权限） |
| 兼容 | Chrome ≥ 120 / Edge（MV3）；Firefox ≥ 121（MV3 Service Worker），双平台同期支持 |
| 可靠性 | MV3 Service Worker 休眠不丢任务：长任务分块 + 进度回传，失败可重试 |
| 可维护性 | TypeScript strict 模式；存储层与 UI 解耦（shared 层可单测） |
| 安全 | 不执行快照内嵌脚本（viewer 以 `srcdoc` iframe 渲染，CSP 限制）；不收集用户数据 |

---

## 4. 技术栈

| 层 | 选型 | 理由 |
|----|------|------|
| 语言 | **TypeScript**（strict） | 类型安全，扩展 API 类型生态完善 |
| 构建 | **Vite + @crxjs/vite-plugin** | 社区主流扩展脚手架，支持 HMR 与 Chrome/Firefox 双平台构建 |
| 扩展架构 | **Manifest V3** | Chrome 现行标准；Service Worker + content script |
| 存储 | **IndexedDB**（封装库 `idb`） | 配额大、支持 Blob，替代 10MB 上限的 `chrome.storage.local` |
| UI | **原生 HTML/CSS/JS**（popup + viewer） | 轻量无框架依赖，样式用 CSS 变量做主题 |
| 对比算法 | `diff` 库（P2） | 行级 diff，高亮渲染 |
| 测试 | **Vitest**（单测 shared/存储层）+ **Playwright**（扩展冒烟测试） | 覆盖核心逻辑与关键链路 |
| 规范 | ESLint + Prettier | 统一代码风格 |

### 目录结构

```
web-time-machine/
├── manifest.config.ts          # MV3 清单（权限、脚本注册）
├── src/
│   ├── background/             # Service Worker：消息中转、资源抓取协调
│   │   └── index.ts
│   ├── content/                # 注入页面：DOM 采集、懒加载触发、缩略图
│   │   └── index.ts
│   ├── popup/                  # 时间线 UI
│   │   ├── index.html
│   │   ├── popup.ts
│   │   └── timeline.css
│   ├── viewer/                 # 离线查看器
│   │   ├── index.html
│   │   └── viewer.ts
│   └── shared/                 # 类型、存储层、消息协议（可单测）
│       ├── types.ts
│       ├── db.ts               # IndexedDB 封装
│       └── messaging.ts
├── tests/
│   ├── unit/                   # Vitest
│   └── e2e/                    # Playwright
├── public/                     # 图标、静态资源
└── package.json
```

### 权限清单（最小必要）

```
host_permissions:  <all_urls>     # 采集当前页 DOM + 抓取同源资源
storage                            # IndexedDB 不需要此权限，保留给设置项
```

---

## 5. 里程碑与验收

| 里程碑 | 内容 | 覆盖需求 | 出口标准 |
|--------|------|----------|----------|
| M1 骨架 | manifest + 目录 + popup"保存当前页"→ IndexedDB | F1–F3 | 能保存并在 DevTools Application 看到数据 |
| M2 时间线 ✅ | 列表 UI、分组、搜索、删除、统计、基础查看器入口 | F4–F5 | 保存 3 个页面，列表正确分组排序 |
| M3 离线查看 ✅ | 资源内联、懒加载触发、viewer | F6–F9 | **断网打开快照与在线一致，Network 零请求**（待人工验证） |
| M4 对比 ✅ | 双快照 diff | F10 | 同页两版本对比高亮正确（待人工验证） |
| M5 追踪 ✅ (v2) | 自动周期快照 + 时光轴 | F11（v2）、F13 | 追踪页面后 alarms 周期自动采集；viewer 滑块回放 |

---

## 6. 风险与对策

| 风险 | 对策 |
|------|------|
| MV3 Service Worker 休眠中断长任务 | 任务分块 + `chrome.alarms` 心跳；失败重试 |
| 大页面内联后 HTML 过大（> 50MB） | 图片转 WebP 压缩；超限提示并只内联首屏资源 |
| 跨域图片 fetch 被 CORS 拦截 | background 侧 fetch（host_permissions 已授权）；失败降级保留 URL |
| SPA 页面状态依赖 JS 运行时 | 快照只存 DOM 静态结果，viewer 不执行脚本 |
