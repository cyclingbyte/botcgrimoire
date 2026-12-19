import { sameSite } from './origin'

const asked = (url: string, origin?: string) => sameSite(origin, new URL(url))

describe('who may call the server', () => {
  it('answers its own pages and a request that names no origin', () => {
    expect(asked('https://botcgrim.cyclingbyte.de/api/scripts', 'https://botcgrim.cyclingbyte.de')).toBe(true)
    expect(asked('https://botcgrim.cyclingbyte.de/api/scripts')).toBe(true)
    expect(asked('http://127.0.0.1:8787/api/scripts', 'http://localhost:8081')).toBe(true)
  })

  it('answers the Android app, whose page is its own, and nothing that only looks like it', () => {
    expect(asked('https://botcgrim.cyclingbyte.de/api/scripts', 'https://localhost')).toBe(true)
    for (const origin of ['http://localhost', 'https://localhost:8443', 'https://localhost.example.com']) {
      expect(asked('https://botcgrim.cyclingbyte.de/api/scripts', origin), origin).toBe(false)
    }
  })

  it('refuses another site, an opaque origin and a local page asking the site', () => {
    for (const origin of ['https://example.com', 'null', 'http://localhost:8081']) {
      expect(asked('https://botcgrim.cyclingbyte.de/api/scripts', origin), origin).toBe(false)
    }
  })
})
