import type { Snapshot } from './types'

/** Messages sent from the popup to the background service worker. */
export type RuntimeMessage =
  | { type: 'CAPTURE_SNAPSHOT' }
  | { type: 'CLEANUP_OLDEST' }
  | { type: 'SWEEP_NOW' } // test-only: run the tracking sweep immediately
  | { type: 'FETCH_RESOURCES'; css: string[]; images: string[] }

/** Message sent from the background worker to the content script. */
export type ContentScriptMessage = { type: 'CAPTURE' }

export type CaptureResult =
  | { ok: true; snapshot: Snapshot }
  | { ok: false; error: string }

export type DeleteResult = { ok: true } | { ok: false; error: string }

export type ListResult = Snapshot[]
export type StatsResult = { count: number; bytes: number }
export type SweepResult = { ok: true; captured: number } | { ok: false; error: string }

/** Resource map returned by the background worker after inlining. */
export interface InlineResourcesResult {
  /** Absolute URL → CSS text (failed fetches absent — F9 degradation). */
  css: Record<string, string>
  /** Absolute URL → data URL (failed fetches absent — F9 degradation). */
  images: Record<string, string>
}

/** Message sent from the content script to request resource inlining. */
export type FetchResourcesMessage = {
  type: 'FETCH_RESOURCES'
  css: string[]
  images: string[]
}