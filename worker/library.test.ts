import { scriptShareLimits, sharedScriptLifetime } from '../src/store/scriptShareProtocol'
import type { Art, Library, ShelvedScript } from './library'
import { check, deposit, libraryLimits, purge, read, remove } from './library'

// A shelf in maps and a clock the test moves.
const makeLibrary = () => {
  const scripts = new Map<string, ShelvedScript>()
  const art = new Map<string, Art>()
  const days = new Map<number, { count: number; bytes: number }>()
  let clock = Date.UTC(2026, 11, 6)
  let weight = 0
  const library: Library = {
    shelf: {
      script: code => scripts.get(code),
      addScript: (code, script) => { scripts.set(code, script) },
      addArt: each => { if (!art.has(each.hash)) art.set(each.hash, each) },
      art: hash => art.get(hash),
      extend: (code, expires) => { scripts.set(code, { ...scripts.get(code)!, expires }) },
      remove: code => {
        scripts.delete(code)
        const used = new Set([...scripts.values()].flatMap(script => script.art))
        for (const hash of [...art.keys()]) if (!used.has(hash)) art.delete(hash)
      },
      expired: now => [...scripts].filter(([, script]) => script.expires <= now).map(([code]) => code),
      deposited: day => days.get(day) ?? { count: 0, bytes: 0 },
      countDeposit: (day, bytes) => {
        const before = days.get(day) ?? { count: 0, bytes: 0 }
        days.set(day, { count: before.count + 1, bytes: before.bytes + bytes })
      },
      weight: () => weight,
    },
    now: () => clock,
  }
  return { library, scripts, art, tick: (ms: number) => { clock += ms }, weigh: (bytes: number) => { weight = bytes } }
}

const day = 24 * 60 * 60 * 1000
const data = (kind: string, bytes: readonly number[]) => `data:image/${kind};base64,${btoa(bytes.map(byte => String.fromCharCode(byte)).join(''))}`
const png = (...rest: number[]) => data('png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...rest])
const webp = (...rest: number[]) => data('webp', [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, ...rest])

const file = (extra: readonly unknown[] = [], meta: object = {}) => JSON.stringify([
  { id: '_meta', name: 'Night of the Moth', author: 'Ada', ...meta },
  'washerwoman',
  { id: 'moth', name: 'Moth', team: 'townsfolk', ability: 'Each night, choose a player.', image: [png(1), png(2)] },
  ...extra,
])

const shelved = async (text = file()) => {
  const made = makeLibrary()
  const answer = await deposit(made.library, text)
  if (answer.status !== 201) throw new Error(`deposit answered ${answer.status}`)
  return { ...made, ...answer.receipt }
}

describe('short script links', () => {
  it('gives a deposited file back as it came, under a code', async () => {
    const { library, code, key, expires } = await shelved()
    expect(code).toMatch(/^[A-Z2-9]{8}$/)
    expect(key).toHaveLength(32)
    expect(expires).toBe(library.now() + sharedScriptLifetime)
    const answer = read(library, code)
    expect(answer.status).toBe(200)
    expect(JSON.parse((answer as { body: string }).body)).toEqual(JSON.parse(file()))
  })

  it('sets images aside as bytes, each kept once', async () => {
    const twice = file([{ id: 'wasp', name: 'Wasp', team: 'minion', ability: 'Sting.', image: png(1) }], { logo: webp(9) })
    const { library, scripts, art, code } = await shelved(twice)
    expect(scripts.get(code)!.body).not.toContain('data:')
    expect(art.size).toBe(3)
    expect([...art.values()].map(each => each.type).sort()).toEqual(['image/png', 'image/png', 'image/webp'])
    expect(JSON.parse((read(library, code) as { body: string }).body)).toEqual(JSON.parse(twice))

    // The same icon in a second script adds nothing, and outlives the first script.
    const again = await deposit(library, file())
    expect(art.size).toBe(3)
    library.shelf.remove(code)
    expect(art.size).toBe(2)
    expect(read(library, (again as { receipt: { code: string } }).receipt.code).status).toBe(200)
  })

  it('refuses what is not a script file', async () => {
    const { library } = makeLibrary()
    const refused = async (text: string) => (await deposit(library, text)).status
    expect(await refused('not json')).toBe(400)
    expect(await refused('{"id":"_meta","name":"x"}')).toBe(400)
    expect(await refused('["washerwoman"]')).toBe(400) // no _meta names it
    expect(await refused(JSON.stringify([{ id: '_meta', name: 'a' }, { id: '_meta', name: 'b' }]))).toBe(400)
    expect(await refused(JSON.stringify([{ id: '_meta', name: 'a' }, 3]))).toBe(400)
    expect(await refused(JSON.stringify([{ id: '_meta', name: 'a' }, ...Array.from({ length: scriptShareLimits.items }, () => 'imp')]))).toBe(400)
    expect(await refused(JSON.stringify([{ id: '_meta', name: 'a', almanac: 'x'.repeat(scriptShareLimits.text) }]))).toBe(400)
    expect(await refused('x'.repeat(scriptShareLimits.deposit + 1))).toBe(413)
  })

  it('refuses an image that is not what it says, or not an image a browser only draws', async () => {
    const { library } = makeLibrary()
    const withImage = async (image: string) => (await deposit(library, file([{ id: 'x', name: 'X', team: 'demon', ability: 'A.', image }]))).status
    expect(await withImage(png())).toBe(201)
    expect(await withImage(data('jpg', [0xff, 0xd8, 0xff, 0xe0]))).toBe(201)
    expect(await withImage(data('png', [0xff, 0xd8, 0xff, 0xe0]))).toBe(400)
    expect(await withImage(data('webp', [1, 2, 3]))).toBe(400)
    expect(await withImage('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')).toBe(400)
    expect(await withImage('data:text/html;base64,PGI+')).toBe(400)
    expect(await withImage('data:image/png;base64,***')).toBe(400)
    expect(await withImage('art:0')).toBe(400) // the shelf's own mark for an image set aside
    expect(await withImage(data('png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array<number>(scriptShareLimits.image).fill(0)]))).toBe(400)
    // A web address is text like any other and stays where it is.
    expect(await withImage('https://example.com/moth.png')).toBe(201)
  })

  it('forgets a script ninety days after it was last opened', async () => {
    const { library, scripts, art, code, tick } = await shelved()
    tick(sharedScriptLifetime - day)
    expect(read(library, code).status).toBe(200)
    tick(sharedScriptLifetime - day)
    expect(check(library, code).status).toBe(204)
    tick(sharedScriptLifetime)
    expect(read(library, code).status).toBe(404)
    expect(check(library, code).status).toBe(404)
    expect(purge(library)).toBe(1)
    expect(scripts.size).toBe(0)
    expect(art.size).toBe(0)
  })

  it('writes the new wait at most once a day', async () => {
    const { library, scripts, code, expires, tick } = await shelved()
    tick(day - 1)
    read(library, code)
    expect(scripts.get(code)!.expires).toBe(expires)
    tick(1)
    read(library, code)
    expect(scripts.get(code)!.expires).toBe(expires + day)
  })

  it('deletes for the key the deposit gave, and no other', async () => {
    const { library, scripts, code, key } = await shelved()
    expect((await remove(library, code, 'x'.repeat(32))).status).toBe(403)
    expect((await remove(library, 'ABCDEFGH', key)).status).toBe(404)
    expect((await remove(library, 'not a code', key)).status).toBe(404)
    expect(scripts.size).toBe(1)
    expect((await remove(library, code, key)).status).toBe(204)
    expect(scripts.size).toBe(0)
    expect(read(library, code).status).toBe(404)
  })

  it('stops taking deposits past a day\'s share or a full shelf, and takes them again the next day', async () => {
    const { library, tick, weigh } = makeLibrary()
    library.shelf.countDeposit(Math.floor(library.now() / day), libraryLimits.dailyBytes)
    expect((await deposit(library, file())).status).toBe(503)
    tick(day)
    expect((await deposit(library, file())).status).toBe(201)
    for (let i = 1; i < libraryLimits.dailyDeposits; i++) library.shelf.countDeposit(Math.floor(library.now() / day), 1)
    expect((await deposit(library, file())).status).toBe(503)
    tick(day)
    weigh(libraryLimits.weight + 1)
    expect((await deposit(library, file())).status).toBe(503)
  })
})
