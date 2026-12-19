import { deleteScriptLinks, deleteSharedScript, fetchSharedScript, forgetSharedLink, linkForScript, readSharedLinks, rememberSharedLink, scriptPrint, sharedLinkFor, shareScript } from './scriptShare'
import type { SharedLink } from './scriptShare'
import { isScriptCode, mintScriptCode, sharedScriptLifetime, shortLinkCode, shortLinkPath } from './scriptShareProtocol'

describe('a short link\'s code', () => {
  test('is eight characters, with no 0, O, 1, I or L', () => {
    for (let i = 0; i < 50; i++) expect(mintScriptCode()).toMatch(/^[A-HJKMNP-Z2-9]{8}$/)
    expect(isScriptCode('K7M2XQ9R')).toBe(true)
    expect(isScriptCode('K7M2XQ9')).toBe(false)
    expect(isScriptCode('K7M2XQ9O')).toBe(false)
    expect(isScriptCode('k7m2xq9r')).toBe(false)
  })

  test('is read from a link, wherever the link stands', () => {
    expect(shortLinkCode(`https://botcgrim.cyclingbyte.de${shortLinkPath('K7M2XQ9R')}`)).toBe('K7M2XQ9R')
    expect(shortLinkCode('Here it is: https://botcgrim.cyclingbyte.de/scripts#s=k7m2xq9r.')).toBe('K7M2XQ9R')
    expect(shortLinkCode('#s=K7M2XQ9R')).toBe('K7M2XQ9R')
  })

  test('is not found in anything else', () => {
    expect(shortLinkCode('')).toBeUndefined()
    expect(shortLinkCode('not a script')).toBeUndefined()
    expect(shortLinkCode('K7M2XQ9R')).toBeUndefined()
    expect(shortLinkCode('https://botcgrim.cyclingbyte.de/scripts#s=K7M2XQ9RR')).toBeUndefined()
    expect(shortLinkCode('https://botcgrim.cyclingbyte.de/scripts#s=K7M2XQ9O')).toBeUndefined()
    expect(shortLinkCode('https://botcgrim.cyclingbyte.de/scripts#s=K7M2')).toBeUndefined()
    expect(shortLinkCode('https://botcgrim.cyclingbyte.de/scripts#script=K7M2XQ9R')).toBeUndefined()
    expect(shortLinkCode('https://example.com/K7M2XQ9R')).toBeUndefined()
  })
})

describe('the site\'s answers', () => {
  const calls: { url: string; init: RequestInit }[] = []
  const answer = (response: Response | Error) => {
    calls.length = 0
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, init })
      if (response instanceof Error) throw response
      return response
    })
  }
  afterEach(() => vi.unstubAllGlobals())

  const receipt = { code: 'K7M2XQ9R', key: 'k'.repeat(32), expires: 5 }

  test('a deposit gives the receipt, or says why there is none', async () => {
    answer(Response.json(receipt, { status: 201 }))
    expect(await shareScript('[1]')).toEqual(receipt)
    expect(calls[0]).toMatchObject({ url: '/api/scripts', init: { method: 'POST', body: '[1]', cache: 'no-store' } })
    answer(new TypeError('offline'))
    expect(await shareScript('[1]')).toBe('offline')
    answer(new Response(null, { status: 413 }))
    expect(await shareScript('[1]')).toBe('tooLarge')
    answer(new Response(null, { status: 400 }))
    expect(await shareScript('[1]')).toBe('refused')
    for (const status of [429, 500, 503]) {
      answer(new Response(null, { status }))
      expect(await shareScript('[1]')).toBe('busy')
    }
    // A page of some captive network answering in the site's place is no receipt.
    answer(new Response('<html>', { status: 201 }))
    expect(await shareScript('[1]')).toBe('busy')
  })

  test('a code gives its file, or says why there is none', async () => {
    answer(new Response('[{"id":"_meta","name":"Mine"}]'))
    expect(await fetchSharedScript('K7M2XQ9R')).toEqual({ file: '[{"id":"_meta","name":"Mine"}]' })
    expect(calls[0]!.url).toBe('/api/scripts/K7M2XQ9R')
    answer(new Response(null, { status: 404 }))
    expect(await fetchSharedScript('K7M2XQ9R')).toBe('gone')
    answer(new TypeError('offline'))
    expect(await fetchSharedScript('K7M2XQ9R')).toBe('offline')
    answer(new Response(null, { status: 429 }))
    expect(await fetchSharedScript('K7M2XQ9R')).toBe('failed')
  })

  test('a link is deleted with its key, and one already forgotten counts as deleted', async () => {
    const link: SharedLink = { ...receipt, print: 'p', name: 'Mine', created: 1 }
    answer(new Response(null, { status: 204 }))
    expect(await deleteSharedScript(link)).toBe(true)
    expect(calls[0]).toMatchObject({ url: '/api/scripts/K7M2XQ9R', init: { method: 'DELETE', headers: { Authorization: `Bearer ${link.key}` } } })
    answer(new Response(null, { status: 404 }))
    expect(await deleteSharedScript(link)).toBe(true)
    answer(new Response(null, { status: 403 }))
    expect(await deleteSharedScript(link)).toBe(false)
    answer(new TypeError('offline'))
    expect(await deleteSharedScript(link)).toBe(false)
  })
})

describe('the links a device made', () => {
  const kept = new Map<string, string>()
  beforeEach(() => {
    kept.clear()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => { kept.set(key, value) },
      removeItem: (key: string) => { kept.delete(key) },
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  const link = (code: string, print: string, expires: number): SharedLink => ({ code, key: 'k'.repeat(32), expires, print, name: 'Mine', created: 1 })

  test('are kept by code and found by their file\'s fingerprint', async () => {
    const print = await scriptPrint('[1]')
    expect(print).toMatch(/^[0-9a-f]{32}$/)
    expect(await scriptPrint('[2]')).not.toBe(print)
    rememberSharedLink(link('AAAAAAAA', print, 100))
    rememberSharedLink(link('BBBBBBBB', 'other', 100))
    rememberSharedLink(link('AAAAAAAA', print, 200))
    expect(readSharedLinks().map(each => each.code)).toEqual(['BBBBBBBB', 'AAAAAAAA'])
    expect(await sharedLinkFor(print, 50)).toMatchObject({ code: 'AAAAAAAA', expires: 200 })
    expect(await sharedLinkFor('none', 50)).toBeUndefined()
    forgetSharedLink('AAAAAAAA')
    forgetSharedLink('BBBBBBBB')
    expect(readSharedLinks()).toEqual([])
    expect(kept.size).toBe(0)
  })

  test('survive anything else left under their key', () => {
    kept.set('botcgrimoire-script-links', 'not json')
    expect(readSharedLinks()).toEqual([])
    kept.set('botcgrimoire-script-links', JSON.stringify([{ code: 'AAAAAAAA' }, link('BBBBBBBB', 'p', 1)]))
    expect(readSharedLinks().map(each => each.code)).toEqual(['BBBBBBBB'])
  })

  test('are asked about only once their ninety days are up', async () => {
    rememberSharedLink(link('AAAAAAAA', 'p', 100))
    const asked: string[] = []
    const site = (status: number | Error) => vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      asked.push(`${init.method} ${url}`)
      if (status instanceof Error) throw status
      return new Response(null, { status })
    })
    site(204)
    expect((await sharedLinkFor('p', 99))?.expires).toBe(100)
    expect(asked).toEqual([])
    // Someone opened it since: it lives on, and the device notes the new wait.
    expect((await sharedLinkFor('p', 100))?.expires).toBe(100 + sharedScriptLifetime)
    expect(asked).toEqual(['HEAD /api/scripts/AAAAAAAA'])
    expect(readSharedLinks()[0]!.expires).toBe(100 + sharedScriptLifetime)
    // No answer keeps the link and its key.
    const later = 200 + sharedScriptLifetime
    site(new TypeError('offline'))
    expect((await sharedLinkFor('p', later))?.code).toBe('AAAAAAAA')
    site(503)
    expect((await sharedLinkFor('p', later))?.code).toBe('AAAAAAAA')
    // The site has forgotten it: so does the device.
    site(404)
    expect(await sharedLinkFor('p', later)).toBeUndefined()
    expect(readSharedLinks()).toEqual([])
  })

  test('a script asked for twice at once is deposited once, and its link is found from then on', async () => {
    let deposits = 0
    vi.stubGlobal('fetch', async () => {
      deposits++
      await new Promise(resolve => setTimeout(resolve, 5))
      return Response.json({ code: 'AAAAAAAA', key: 'k'.repeat(32), expires: 100 }, { status: 201 })
    })
    const [first, second] = await Promise.all([linkForScript('[1]', 'Mine', 50), linkForScript('[1]', 'Mine', 50)])
    expect(first).toMatchObject({ code: 'AAAAAAAA', name: 'Mine', created: 50, print: await scriptPrint('[1]') })
    expect(second).toEqual(first)
    expect(await linkForScript('[1]', 'Mine', 60)).toEqual(first)
    expect(deposits).toBe(1)
    expect(readSharedLinks()).toEqual([first])
  })

  test('a deposit that fails says why, keeps nothing and can be tried again', async () => {
    vi.stubGlobal('fetch', async () => { throw new TypeError('offline') })
    expect(await linkForScript('[1]', 'Mine', 50)).toBe('offline')
    expect(readSharedLinks()).toEqual([])
    vi.stubGlobal('fetch', async () => Response.json({ code: 'AAAAAAAA', key: 'k'.repeat(32), expires: 100 }, { status: 201 }))
    expect(await linkForScript('[1]', 'Mine', 50)).toMatchObject({ code: 'AAAAAAAA' })
  })

  test('deleting a script\'s link deletes the links of its earlier versions too', async () => {
    const mine = link('AAAAAAAA', 'now', 100)
    rememberSharedLink(link('BBBBBBBB', 'before', 100))
    rememberSharedLink({ ...link('CCCCCCCC', 'other', 100), name: 'Another' })
    rememberSharedLink(mine)
    const asked: string[] = []
    const site = (refused: readonly string[]) => vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      asked.push(`${init.method} ${url}`)
      return new Response(null, { status: refused.some(code => url.endsWith(code)) ? 503 : 204 })
    })
    // An earlier link the site could not delete stays for the next time; the link itself is gone.
    site(['BBBBBBBB'])
    expect(await deleteScriptLinks(mine)).toBe(true)
    expect(asked.sort()).toEqual(['DELETE /api/scripts/AAAAAAAA', 'DELETE /api/scripts/BBBBBBBB'])
    expect(readSharedLinks().map(each => each.code)).toEqual(['BBBBBBBB', 'CCCCCCCC'])
    // The link itself not deleted is a failure, and it is kept.
    rememberSharedLink(mine)
    site(['AAAAAAAA'])
    expect(await deleteScriptLinks(mine)).toBe(false)
    expect(readSharedLinks().map(each => each.code)).toEqual(['CCCCCCCC', 'AAAAAAAA'])
  })
})
