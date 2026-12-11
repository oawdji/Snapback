export type Lang = 'zh' | 'en'

/**
 * Central UI copy. Keys are referenced by t()/fmt() from popup and viewer.
 * Adding a language = adding a dictionary here.
 */
const DICTIONARIES: Record<Lang, Record<string, string>> = {
  zh: {
    save: '保存当前页面',
    saveCapturing: '正在保存…',
    saveSaved: '已保存“{title}”',
    saveFailed: '保存失败：{error}',
    searchPlaceholder: '搜索标题或网址…',
    empty: '还没有快照 —— 保存当前页面。',
    noMatch: '没有匹配“{q}”的快照。',
    deleteTitle: '删除快照',
    deleteConfirm: '删除这个快照？\n\n{title}',
    trackTitle: '追踪当前页面，自动周期快照',
    trackBtn: '＋ 追踪页面',
    cannotTrack: '无法追踪此页面。',
    trackedHead: '追踪页面',
    intervalTitle: '自动快照间隔',
    scheduleDaily: '每日',
    scheduleWeekly: '每周',
    atTimeLabel: '时间',
    onWeekdayLabel: '星期',
    timePlaceholder: '09:00',
    timeInvalid: '时间格式无效，应为 HH:MM（如 09:00）',
    weekday0: '周日', weekday1: '周一', weekday2: '周二', weekday3: '周三',
    weekday4: '周四', weekday5: '周五', weekday6: '周六',
    toggleOn: '自动快照开启',
    toggleOff: '自动快照关闭',
    renameTitle: '点击改名',
    renamePlaceholder: '给追踪起个名字（可选）',
    menuTitle: '更多设置',
    stopTrackTitle: '停止追踪',
    stopTrackConfirm: '停止追踪此页面？\n\n{title}',
    statsFmt: '{count} 个快照 | {bytes}',
    cleanupTitle: '删除最旧的快照以释放空间',
    cleanupBtn: '清理',
    backTitle: '返回时间线',
    prevTitle: '上一个快照',
    nextTitle: '下一个快照',
    noPrevSnapshot: '已经是第一个快照',
    noNextSnapshot: '已经是最后一个快照',
    navDisabledInCompare: '对比模式下导航不可用',
    compareTitle: '对比两个快照',
    exportTitle: '导出快照为独立 HTML 文件',
    openOriginalTitle: '打开原网址',
    missingId: '缺少快照 ID。',
    notFound: '快照不存在 —— 可能已被删除。',
    missingUrl: '缺少对比目标网址。',
    needTwo: '此页面不足两个快照 —— 对比需要两个。',
    pickTwo: '请选择两个不同的快照进行对比。',
    gone: '其中一个快照已不存在。',
    metaFmt: '{domain} · 保存于 {time}',
    snapCountFmt: '{count} 个快照',
    compareMetaFmt: '{count} 个快照',
    fromLabel: '从',
    toLabel: '到',
    refreshTitle: '重新计算差异',
    refreshBtn: '刷新',
    modeSideBySide: '并排对比',
    modeDiff: '文本差异',
  },
  en: {
    save: 'Save current page',
    saveCapturing: 'Capturing…',
    saveSaved: 'Saved “{title}”',
    saveFailed: 'Save failed: {error}',
    searchPlaceholder: 'Search title or URL…',
    empty: 'No snapshots yet — save the current page.',
    noMatch: 'No snapshots match “{q}”.',
    deleteTitle: 'Delete snapshot',
    deleteConfirm: 'Delete this snapshot?\n\n{title}',
    trackTitle: 'Track the current page for automatic snapshots',
    trackBtn: '＋ Track page',
    cannotTrack: 'Cannot track this page.',
    trackedHead: 'Tracked pages',
    intervalTitle: 'Auto-capture schedule',
    scheduleDaily: 'daily',
    scheduleWeekly: 'weekly',
    atTimeLabel: 'at',
    onWeekdayLabel: 'on',
    timePlaceholder: '09:00',
    timeInvalid: 'Invalid time format — use HH:MM (e.g. 09:00)',
    weekday0: 'Sun', weekday1: 'Mon', weekday2: 'Tue', weekday3: 'Wed',
    weekday4: 'Thu', weekday5: 'Fri', weekday6: 'Sat',
    toggleOn: 'Auto-capture on',
    toggleOff: 'Auto-capture off',
    renameTitle: 'Click to rename',
    renamePlaceholder: 'Name this tracking (optional)',
    menuTitle: 'More settings',
    stopTrackTitle: 'Stop tracking',
    stopTrackConfirm: 'Stop tracking this page?\n\n{title}',
    statsFmt: '{count} snapshots | {bytes}',
    cleanupTitle: 'Delete the oldest snapshots until storage is smaller',
    cleanupBtn: 'Clean up',
    backTitle: 'Back to timeline',
    prevTitle: 'Previous snapshot',
    nextTitle: 'Next snapshot',
    noPrevSnapshot: 'Already the first snapshot',
    noNextSnapshot: 'Already the last snapshot',
    navDisabledInCompare: 'Navigation unavailable in compare mode',
    compareTitle: 'Compare two snapshots',
    exportTitle: 'Export snapshot as a standalone .html file',
    openOriginalTitle: 'Open original URL',
    missingId: 'Missing snapshot id.',
    notFound: 'Snapshot not found — it may have been deleted.',
    missingUrl: 'Missing URL to compare.',
    needTwo: 'This page has fewer than two snapshots — compare needs two.',
    pickTwo: 'Pick two different snapshots to compare.',
    gone: 'One of the snapshots no longer exists.',
    metaFmt: '{domain} · saved {time}',
    compareMetaFmt: '{count} snapshots',
    snapCountFmt: '{count} snapshots',
    fromLabel: 'From',
    toLabel: 'To',
    refreshTitle: 'Recompute diff',
    refreshBtn: 'Refresh',
    modeSideBySide: 'Side by side',
    modeDiff: 'Text diff',
  },
}

const STORAGE_KEY = 'snapback-lang'

/** Manual choice first, then the browser UI language. */
export async function getLang(): Promise<Lang> {
  const stored = await chrome.storage.local.get(STORAGE_KEY)
  if (stored[STORAGE_KEY] === 'zh' || stored[STORAGE_KEY] === 'en') {
    return stored[STORAGE_KEY]
  }
  return chrome.i18n.getUILanguage().toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

export async function setLang(lang: Lang): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: lang })
}

/** Looks up a string; falls back to English, then to the key itself. */
export async function t(key: string): Promise<string> {
  return fmt(key)
}

/** Looks up a string and substitutes {placeholders}. */
export async function fmt(key: string, params: Record<string, string> = {}): Promise<string> {
  const lang = await getLang()
  let text = DICTIONARIES[lang][key] ?? DICTIONARIES.en[key] ?? key
  for (const [name, value] of Object.entries(params)) {
    text = text.replaceAll(`{${name}}`, value)
  }
  return text
}
