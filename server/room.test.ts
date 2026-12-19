import { townLimits } from '../src/store/townProtocol'
import type { Attachment, Room, RoomSocket } from './room'
import { departed, expire, idleLifetime, receive } from './room'

// A room with storage in a map, a clock the test moves, and sockets that record what they hear.
const makeRoom = () => {
  const store = new Map<string, unknown>()
  let alarm: number | undefined
  let clock = 1_000
  const sockets: TestSocket[] = []
  const room: Room = {
    storage: {
      get: async <T>(key: string) => store.get(key) as T | undefined,
      put: async (key, value) => { store.set(key, structuredClone(value)) },
      delete: async key => store.delete(key),
      deleteAll: async () => { store.clear() },
      setAlarm: async at => { alarm = at },
    },
    sockets: () => sockets,
    now: () => clock,
  }
  const connect = () => {
    const socket = new TestSocket()
    sockets.push(socket)
    return socket
  }
  return { room, store, connect, tick: (ms: number) => { clock += ms }, alarm: () => alarm }
}

class TestSocket implements RoomSocket {
  attachment: Attachment = { role: 'pending' }
  open = true
  heard: Record<string, unknown>[] = []
  closedWith?: number
  attach(attachment: Attachment) { this.attachment = attachment }
  send(text: string) { this.heard.push(JSON.parse(text) as Record<string, unknown>) }
  close(code: number) { this.open = false; this.closedWith = code }
  last(t: string) { return this.heard.findLast(message => message.t === t) }
}

const send = (room: Room, socket: RoomSocket, message: object) => receive(room, socket, JSON.stringify(message))

const hosted = async () => {
  const town = makeRoom()
  const host = town.connect()
  await send(town.room, host, { t: 'host', secret: 'secret-one' })
  return { ...town, host }
}

describe('shared town relay', () => {
  it('answers a code nobody shares as unknown', async () => {
    const { room, connect } = makeRoom()
    const screen = connect()
    await send(room, screen, { t: 'watch' })
    expect(screen.last('unknown')).toBeDefined()
    expect(screen.open).toBe(false)
  })

  it('keeps the room for the device that opened it', async () => {
    const { room, connect, host } = await hosted()
    expect(host.attachment.role).toBe('host')
    const other = connect()
    await send(room, other, { t: 'host', secret: 'secret-two' })
    expect(other.last('refused')).toBeDefined()
    expect(other.open).toBe(false)
    const again = connect()
    await send(room, again, { t: 'host', secret: 'secret-one' })
    expect(again.attachment.role).toBe('host')
  })

  it('catches a late screen up with the script and the view, aged by the time since', async () => {
    const { room, connect, host, tick } = await hosted()
    await send(room, host, { t: 'script', script: 'tb' })
    await send(room, host, { t: 'town', view: { seats: [{ id: 's1', name: 'Ana' }] } })
    tick(5_000)
    const screen = connect()
    await send(room, screen, { t: 'watch' })
    expect(screen.last('script')).toEqual({ t: 'script', script: 'tb' })
    expect(screen.last('town')).toEqual({ t: 'town', age: 5_000, view: { seats: [{ id: 's1', name: 'Ana' }] } })
  })

  it('passes a new view on to every screen at once', async () => {
    const { room, connect, host } = await hosted()
    await send(room, host, { t: 'town', view: { n: 1 } })
    const screen = connect()
    await send(room, screen, { t: 'watch' })
    await send(room, host, { t: 'town', view: { n: 2 } })
    expect(screen.last('town')).toEqual({ t: 'town', age: 0, view: { n: 2 } })
  })

  it('hands an own token only to the screen holding that seat', async () => {
    const { room, connect, host } = await hosted()
    await send(room, host, { t: 'own', seat: 's1', token: { character: 'chef' } })
    const ana = connect()
    const ben = connect()
    await send(room, ana, { t: 'watch' })
    await send(room, ben, { t: 'watch' })
    await send(room, ana, { t: 'claim', seat: 's1', key: 'ana-key' })
    expect(ana.last('seat')).toEqual({ t: 'seat', seat: 's1' })
    expect(ana.last('own')).toMatchObject({ seat: 's1', token: { character: 'chef' } })
    await send(room, host, { t: 'own', seat: 's1', token: { character: 'imp' } })
    expect(ana.last('own')).toMatchObject({ token: { character: 'imp' } })
    expect(ben.last('own')).toBeUndefined()
  })

  it('refuses a seat another device holds, and gives it back to the same key', async () => {
    const { room, connect, host } = await hosted()
    await send(room, host, { t: 'town', view: {} })
    const ana = connect()
    await send(room, ana, { t: 'watch' })
    await send(room, ana, { t: 'claim', seat: 's1', key: 'ana-key' })
    const ben = connect()
    await send(room, ben, { t: 'watch' })
    await send(room, ben, { t: 'claim', seat: 's1', key: 'ben-key' })
    expect(ben.last('taken')).toEqual({ t: 'taken', seat: 's1' })
    ana.open = false
    await departed(room)
    const anaAgain = connect()
    await send(room, anaAgain, { t: 'watch' })
    await send(room, anaAgain, { t: 'claim', seat: 's1', key: 'ana-key' })
    expect(anaAgain.last('seat')).toEqual({ t: 'seat', seat: 's1' })
  })

  it('keeps a device in the seat it took, whichever seat it asks for next', async () => {
    const { room, connect, host, store } = await hosted()
    await send(room, host, { t: 'own', seat: 's1', token: { character: 'chef' } })
    await send(room, host, { t: 'own', seat: 's2', token: { character: 'imp' } })
    const ana = connect()
    await send(room, ana, { t: 'watch' })
    await send(room, ana, { t: 'claim', seat: 's1', key: 'ana-key' })
    await send(room, ana, { t: 'claim', seat: 's2', key: 'ana-key' })
    expect(store.get('claims')).toEqual({ s1: 'ana-key' })
    expect(ana.last('seat')).toEqual({ t: 'seat', seat: 's1' })
    expect(ana.heard.filter(message => message.t === 'own').map(message => message.seat)).toEqual(['s1', 's1'])
    // Nothing a screen says gives the seat up either.
    await send(room, ana, { t: 'leave' })
    expect(store.get('claims')).toEqual({ s1: 'ana-key' })
    expect(ana.attachment).toEqual({ role: 'viewer', seat: 's1', key: 'ana-key' })
  })

  it('holds no more seats than a town could have', async () => {
    const { room, connect, store } = await hosted()
    const screen = connect()
    await send(room, screen, { t: 'watch' })
    for (let i = 0; i < townLimits.claims + 5; i++) await send(room, screen, { t: 'claim', seat: `invented-${i}`, key: `key-${i}` })
    expect(Object.keys(store.get('claims') as object)).toHaveLength(townLimits.claims)
    expect(screen.last('taken')).toEqual({ t: 'taken', seat: `invented-${townLimits.claims + 4}` })
  })

  it('tells every screen which seats are held, a late one included', async () => {
    const { room, connect, host } = await hosted()
    const ana = connect()
    const ben = connect()
    await send(room, ana, { t: 'watch' })
    await send(room, ben, { t: 'watch' })
    expect(ben.last('held')).toEqual({ t: 'held', seats: [] })
    await send(room, ana, { t: 'claim', seat: 's1', key: 'ana-key' })
    expect(ben.last('held')).toEqual({ t: 'held', seats: ['s1'] })
    const late = connect()
    await send(room, late, { t: 'watch' })
    expect(late.last('held')).toEqual({ t: 'held', seats: ['s1'] })
    await send(room, host, { t: 'release', seat: 's1' })
    expect(late.last('held')).toEqual({ t: 'held', seats: [] })
  })

  it('tells the Storyteller who watches and which seats are taken', async () => {
    const { room, connect, host } = await hosted()
    const ana = connect()
    await send(room, ana, { t: 'watch' })
    await send(room, ana, { t: 'claim', seat: 's1', key: 'ana-key' })
    expect(host.last('presence')).toEqual({ t: 'presence', watching: 1, seats: [{ seat: 's1', online: true }] })
    ana.open = false
    await departed(room)
    expect(host.last('presence')).toEqual({ t: 'presence', watching: 0, seats: [{ seat: 's1', online: false }] })
  })

  it('keeps the name typed with a new seat until the Storyteller\'s device has recorded it', async () => {
    const { room, connect, host } = await hosted()
    const ana = connect()
    await send(room, ana, { t: 'watch' })
    await send(room, ana, { t: 'claim', seat: 's1', key: 'ana-key', name: '  Ana  ' })
    expect(host.last('presence')).toEqual({ t: 'presence', watching: 1, seats: [{ seat: 's1', online: true, name: 'Ana' }] })
    // A Storyteller's device that connects later is still told.
    const again = connect()
    await send(room, again, { t: 'host', secret: 'secret-one' })
    expect(again.last('presence')).toMatchObject({ seats: [{ seat: 's1', name: 'Ana' }] })
    await send(room, host, { t: 'named', seat: 's1' })
    // A name with a seat already held changes nothing, and a name too long is dropped.
    await send(room, ana, { t: 'claim', seat: 's1', key: 'ana-key', name: 'Other' })
    const ben = connect()
    await send(room, ben, { t: 'watch' })
    await send(room, ben, { t: 'claim', seat: 's2', key: 'ben-key', name: 'x'.repeat(41) })
    expect(host.last('presence')).toEqual({ t: 'presence', watching: 2, seats: [{ seat: 's1', online: true }, { seat: 's2', online: true }] })
  })

  it('lets the Storyteller free a seat', async () => {
    const { room, connect, host, store } = await hosted()
    const ana = connect()
    await send(room, ana, { t: 'watch' })
    await send(room, ana, { t: 'claim', seat: 's1', key: 'ana-key' })
    await send(room, host, { t: 'release', seat: 's1' })
    expect(ana.last('seat')).toEqual({ t: 'seat', seat: null })
    expect(ana.attachment).toEqual({ role: 'viewer' })
    expect(store.get('claims')).toEqual({})
  })

  it('ignores a screen that tries to push', async () => {
    const { room, connect, host, store } = await hosted()
    await send(room, host, { t: 'town', view: { real: true } })
    const screen = connect()
    await send(room, screen, { t: 'watch' })
    await send(room, screen, { t: 'town', view: { real: false } })
    await send(room, screen, { t: 'own', seat: 's1', token: {} })
    expect(store.get('town')).toMatchObject({ text: '{"real":true}' })
    expect(store.has('own:s1')).toBe(false)
  })

  it('forgets everything when the Storyteller stops sharing', async () => {
    const { room, connect, host, store } = await hosted()
    await send(room, host, { t: 'town', view: {} })
    const screen = connect()
    await send(room, screen, { t: 'watch' })
    await send(room, host, { t: 'close' })
    expect(screen.last('closed')).toBeDefined()
    expect(screen.open).toBe(false)
    expect(store.size).toBe(0)
  })

  it('forgets a town after an idle evening, unless its Storyteller is still there', async () => {
    const { room, connect, host, store, alarm } = await hosted()
    expect(alarm()).toBe(1_000 + idleLifetime)
    await expire(room)
    expect(store.size).toBeGreaterThan(0)
    host.open = false
    const screen = connect()
    screen.attach({ role: 'viewer' })
    await expire(room)
    expect(store.size).toBe(0)
    expect(screen.last('closed')).toBeDefined()
  })

  it('drops what is not a message', async () => {
    const { room, connect } = await hosted()
    const screen = connect()
    await receive(room, screen, 'not json')
    await receive(room, screen, '[1,2]')
    expect(screen.attachment.role).toBe('pending')
  })
})
