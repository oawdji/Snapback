import type { Snapshot } from './types'
import type { Lang } from './i18n'

export function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return url
  }
}

/** Compact relative timestamp. zh: "3 分钟前"; en: "3m ago". */
export function relativeTime(ts: number, now: number = Date.now(), lang: Lang = 'en'): string {
  const diff = Math.max(0, now - ts)
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 1) return lang === 'zh' ? '刚刚' : 'just now'
  if (minutes < 60) return lang === 'zh' ? `${minutes} 分钟前` : `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return lang === 'zh' ? `${hours} 小时前` : `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return lang === 'zh' ? `${days} 天前` : `${days}d ago`
  return new Date(ts).toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US')
}

export interface DomainGroup {
  domain: string
  snapshots: Snapshot[]
}

/** Snapshots of one URL — the unit the compare/scrubber features work on. */
export interface UrlGroup {
  url: string
  title: string
  snapshots: Snapshot[]
}

/**
 * Splits snapshots into per-URL groups. Groups are ordered by their newest
 * snapshot (newest first); snapshots inside a group stay newest-first.
 */
export function groupByUrl(snapshots: Snapshot[]): UrlGroup[] {
  const groups = new Map<string, Snapshot[]>()
  for (const s of snapshots) {
    const list = groups.get(s.url)
    if (list) list.push(s)
    else groups.set(s.url, [s])
  }
  return [...groups.entries()]
    .map(([url, list]) => {
      const snapshots = list.toSorted((a, b) => b.createdAt - a.createdAt)
      return { url, title: snapshots[0].title || url, snapshots }
    })
    .toSorted((a, b) => b.snapshots[0].createdAt - a.snapshots[0].createdAt)
}

/**
 * Groups snapshots by hostname. Groups are ordered by their newest snapshot
 * (newest group first); snapshots inside a group stay newest-first.
 * Input order is irrelevant — the function sorts defensively.
 */
export function groupByDomain(snapshots: Snapshot[]): DomainGroup[] {
  const groups = new Map<string, Snapshot[]>()
  for (const s of snapshots) {
    const domain = hostnameOf(s.url)
    const list = groups.get(domain)
    if (list) list.push(s)
    else groups.set(domain, [s])
  }
  return [...groups.entries()]
    .map(([domain, list]) => ({
      domain,
      snapshots: list.toSorted((a, b) => b.createdAt - a.createdAt),
    }))
    .toSorted((a, b) => b.snapshots[0].createdAt - a.snapshots[0].createdAt)
}
