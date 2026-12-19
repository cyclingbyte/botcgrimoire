// The IndexedDB database: one database, two object stores, `games` keyed by id and `settings`
// with the preferences, the saved lists and the editors' drafts under their own keys
// (docs/store.md). Each game is written whole; a log is a few kilobytes and partial writes would
// be machinery for its own sake.
//
// The game, settings and list writes each commit their transaction by hand, right after its last
// request. Left to itself a transaction commits only after the page has heard that its last
// request succeeded, and a page being reloaded or closed is gone before then, which drops a write
// made in its last moments.
// Not 'botc-grimoire': the app this one replaced at botcgrimoire.com left a database of that
// name, at another version and with other stores, in returning browsers.
const DB_NAME = 'botcgrimoire'
const DB_VERSION = 1

export const request = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })

export const done = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })

let opening: Promise<IDBDatabase> | undefined
export let opened: IDBDatabase | undefined

export const openDb = (): Promise<IDBDatabase> => {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains('games')) db.createObjectStore('games', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings')
    }
    req.onsuccess = () => {
      opened = req.result
      resolve(req.result)
    }
    req.onerror = () => {
      opening = undefined
      reject(req.error)
    }
  })
  return opening
}

// For tests, which replace the database between runs.
export const closeDb = async () => {
  if (!opening) return
  const db = await opening
  db.close()
  opening = undefined
  opened = undefined
}

let persistenceAsked = false

// Ask the browser once to keep the games, scripts and characters out of storage eviction, on the
// first write of any of them: someone who only writes scripts needs it as much. A refusal
// changes nothing.
export const askPersistence = () => {
  if (persistenceAsked) return
  persistenceAsked = true
  if (typeof navigator !== 'undefined' && navigator.storage?.persist) void navigator.storage.persist().catch(() => false)
}
