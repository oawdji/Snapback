/** True for absolute http(s) URLs — the only resources we try to inline. */
export function isAbsoluteHttp(url: string): boolean {
  return /^https?:/i.test(url)
}

/** Resolves a possibly-relative URL against a base; returns input on failure. */
export function resolveUrl(href: string, base: string): string {
  try {
    return new URL(href, base).href
  } catch {
    return href
  }
}

const CSS_URL_RE = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g

/**
 * Rewrites relative `url(...)` references inside CSS text to absolute URLs
 * so the inlined <style> keeps working when the original page is gone.
 * http(s), data: and blob: references are left untouched.
 */
export function rewriteCssUrls(css: string, base: string): string {
  return css.replace(CSS_URL_RE, (match, quote: string, url: string) => {
    if (/^(https?:|data:|blob:|about:)/i.test(url)) return match
    const resolved = resolveUrl(url, base)
    return `url(${quote}${resolved}${quote})`
  })
}