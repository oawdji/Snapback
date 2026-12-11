/** A single page snapshot stored in IndexedDB. */
export interface Snapshot {
  id: string
  url: string
  title: string
  /** Unix timestamp (ms). */
  createdAt: number
  /** Rendered DOM serialized as HTML. */
  html: string
  /** Small JPEG preview generated at capture time (M3). */
  thumbnail: Blob | null
  /** Approximate byte size of the snapshot. */
  size: number
}

/** Payload returned by the content script when capturing a page. */
export interface CapturedPage {
  html: string
  url: string
  title: string
}
