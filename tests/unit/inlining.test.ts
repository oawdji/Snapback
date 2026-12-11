import { describe, expect, it } from 'vitest'
import { isAbsoluteHttp, resolveUrl, rewriteCssUrls } from '../../src/shared/inlining'

describe('isAbsoluteHttp', () => {
  it('accepts http and https URLs', () => {
    expect(isAbsoluteHttp('https://a.com/x.css')).toBe(true)
    expect(isAbsoluteHttp('http://a.com/x.css')).toBe(true)
  })

  it('rejects relative, data and blob references', () => {
    expect(isAbsoluteHttp('/style.css')).toBe(false)
    expect(isAbsoluteHttp('style.css')).toBe(false)
    expect(isAbsoluteHttp('data:image/png;base64,AAAA')).toBe(false)
  })
})

describe('resolveUrl', () => {
  it('resolves relative references against the base', () => {
    expect(resolveUrl('img/a.png', 'https://a.com/page/')).toBe('https://a.com/page/img/a.png')
    expect(resolveUrl('/img/a.png', 'https://a.com/page/')).toBe('https://a.com/img/a.png')
  })

  it('passes through absolute URLs and coerces garbage into a valid URL', () => {
    expect(resolveUrl('https://b.com/x', 'https://a.com/')).toBe('https://b.com/x')
    // The WHATWG parser is lenient: garbage becomes a resolved relative path.
    expect(resolveUrl(':::not a url', 'https://a.com/')).toBe('https://a.com/:::not%20a%20url')
  })
})

describe('rewriteCssUrls', () => {
  it('rewrites relative url() to absolute', () => {
    const out = rewriteCssUrls(
      '.a { background: url(img/bg.png); } .b { src: url("font.woff"); }',
      'https://a.com/page/',
    )
    expect(out).toBe(
      '.a { background: url(https://a.com/page/img/bg.png); } .b { src: url("https://a.com/page/font.woff"); }',
    )
  })

  it('leaves http, data and blob references untouched', () => {
    const css = 'a{url(https://cdn.com/x.png)} b{url(data:image/gif;base64,R0lGOD)} c{url(blob:xyz)}'
    expect(rewriteCssUrls(css, 'https://a.com/')).toBe(css)
  })
})