import { sameSite } from './origin'

const asked = (url: string, origin?: string) =>
  sameSite(new Request(url, origin === undefined ? {} : { headers: { Origin: origin } }), new URL(url))

describe('who may call the Worker', () => {
  it('answers its own pages and a request that names no origin', () => {
    expect(asked('https://botcgrimoire.com/api/scripts', 'https://botcgrimoire.com')).toBe(true)
    expect(asked('https://botcgrimoire.com/api/scripts')).toBe(true)
    expect(asked('http://127.0.0.1:8787/api/scripts', 'http://localhost:8081')).toBe(true)
  })

  it('refuses another site, an opaque origin and a local page asking the site', () => {
    for (const origin of ['https://example.com', 'null', 'http://localhost:8081']) {
      expect(asked('https://botcgrimoire.com/api/scripts', origin), origin).toBe(false)
    }
  })
})
