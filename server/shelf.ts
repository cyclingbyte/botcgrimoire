// The short links' shelf in SQLite, around the rules in library.ts. It does one thing at a time,
// each in a transaction of its own: a deposit waits on hashing halfway through, and a purge or a
// deletion must not run in that gap.
import { DatabaseSync } from 'node:sqlite'

import type { Art, Library, Shelf, ShelvedScript } from './library'
import { check, deposit, purge, purgeEvery, read, remove } from './library'
import { queue } from './queue'

export interface ShelfOptions {
  readonly file: string
  readonly now?: (() => number) | undefined
}

export const openShelf = (options: ShelfOptions) => {
  const now = options.now ?? Date.now
  const db = new DatabaseSync(options.file)
  db.exec('PRAGMA journal_mode = WAL')
  db.exec(`CREATE TABLE IF NOT EXISTS scripts (code TEXT PRIMARY KEY, body TEXT NOT NULL, key_hash TEXT NOT NULL,
    created INTEGER NOT NULL, expires INTEGER NOT NULL, size INTEGER NOT NULL)`)
  db.exec('CREATE INDEX IF NOT EXISTS scripts_expires ON scripts (expires)')
  db.exec('CREATE TABLE IF NOT EXISTS art (hash TEXT PRIMARY KEY, type TEXT NOT NULL, bytes BLOB NOT NULL)')
  db.exec('CREATE TABLE IF NOT EXISTS script_art (code TEXT NOT NULL, place INTEGER NOT NULL, hash TEXT NOT NULL, PRIMARY KEY (code, place))')
  db.exec('CREATE INDEX IF NOT EXISTS script_art_hash ON script_art (hash)')
  db.exec('CREATE TABLE IF NOT EXISTS deposits (day INTEGER PRIMARY KEY, count INTEGER NOT NULL, bytes INTEGER NOT NULL)')

  const pragma = (name: 'page_count' | 'freelist_count' | 'page_size') => Number(db.prepare(`PRAGMA ${name}`).get()![name])

  const shelf: Shelf = {
    script: code => {
      const row = db.prepare('SELECT body, key_hash, expires, size FROM scripts WHERE code = ?').get(code)
      if (!row) return undefined
      const art = db.prepare('SELECT hash FROM script_art WHERE code = ? ORDER BY place').all(code).map(each => each.hash as string)
      return { body: row.body as string, art, keyHash: row.key_hash as string, expires: Number(row.expires), size: Number(row.size) } satisfies ShelvedScript
    },
    addScript: (code, script) => {
      db.prepare('INSERT INTO scripts (code, body, key_hash, created, expires, size) VALUES (?, ?, ?, ?, ?, ?)')
        .run(code, script.body, script.keyHash, now(), script.expires, script.size)
      const link = db.prepare('INSERT INTO script_art (code, place, hash) VALUES (?, ?, ?)')
      script.art.forEach((hash, place) => link.run(code, place, hash))
    },
    addArt: art => { db.prepare('INSERT OR IGNORE INTO art (hash, type, bytes) VALUES (?, ?, ?)').run(art.hash, art.type, art.bytes) },
    art: hash => {
      const row = db.prepare('SELECT type, bytes FROM art WHERE hash = ?').get(hash)
      return row ? { hash, type: row.type as string, bytes: row.bytes as Uint8Array } satisfies Art : undefined
    },
    extend: (code, expires) => { db.prepare('UPDATE scripts SET expires = ? WHERE code = ?').run(expires, code) },
    remove: code => {
      const used = db.prepare('SELECT hash FROM script_art WHERE code = ?').all(code)
      db.prepare('DELETE FROM script_art WHERE code = ?').run(code)
      db.prepare('DELETE FROM scripts WHERE code = ?').run(code)
      const drop = db.prepare('DELETE FROM art WHERE hash = ? AND NOT EXISTS (SELECT 1 FROM script_art WHERE hash = ?)')
      for (const { hash } of used) drop.run(hash as string, hash as string)
    },
    expired: at => db.prepare('SELECT code FROM scripts WHERE expires <= ? LIMIT 500').all(at).map(each => each.code as string),
    deposited: day => {
      const row = db.prepare('SELECT count, bytes FROM deposits WHERE day = ?').get(day)
      return { count: Number(row?.count ?? 0), bytes: Number(row?.bytes ?? 0) }
    },
    countDeposit: (day, bytes) => {
      db.prepare('INSERT INTO deposits (day, count, bytes) VALUES (?, 1, ?) ON CONFLICT (day) DO UPDATE SET count = count + 1, bytes = bytes + excluded.bytes').run(day, bytes)
      db.prepare('DELETE FROM deposits WHERE day < ?').run(day)
    },
    // The pages in use. The file itself never shrinks when scripts are deleted.
    weight: () => (pragma('page_count') - pragma('freelist_count')) * pragma('page_size'),
  }
  const library: Library = { shelf, now }

  const run = queue()
  const inTurn = <T>(work: () => T | Promise<T>): Promise<T> => run(async () => {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = await work()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  })

  const clear = () => inTurn(() => purge(library))
  const daily = () => { void clear().catch(error => console.error('shelf:', error instanceof Error ? error.message : 'unknown error')) }
  daily()
  const purging = setInterval(daily, purgeEvery)

  return {
    deposit: (text: string) => inTurn(() => deposit(library, text)),
    read: (code: string) => inTurn(() => read(library, code)),
    check: (code: string) => inTurn(() => check(library, code)),
    remove: (code: string, key: string) => inTurn(() => remove(library, code, key)),
    purge: clear,
    weight: shelf.weight,
    async close(): Promise<void> {
      clearInterval(purging)
      await run(() => { db.close() })
    },
  }
}
