// The few pieces of the Workers runtime the relay uses, declared here rather than pulling in the
// whole runtime's types, which would clash with the DOM types the app compiles against.
// worker/tsconfig.json compiles the relay with them; the app never sees them.

interface WebSocket {
  serializeAttachment(value: unknown): void
  deserializeAttachment(): unknown
}

interface ResponseInit {
  webSocket?: WebSocket | null
}

declare class WebSocketPair {
  0: WebSocket
  1: WebSocket
}

interface DurableObjectId { readonly name?: string }

interface DurableObjectStub { fetch(request: Request): Promise<Response> }

interface DurableObjectNamespace {
  idFromName(name: string): DurableObjectId
  get(id: DurableObjectId): DurableObjectStub
}

interface DurableObjectStorage {
  get<T = unknown>(key: string): Promise<T | undefined>
  put(key: string, value: unknown): Promise<void>
  delete(key: string): Promise<boolean>
  deleteAll(): Promise<void>
  setAlarm(scheduledTime: number): Promise<void>
  getAlarm(): Promise<number | null>
  readonly sql: SqlStorage
}

interface SqlStorageCursor<T> {
  toArray(): T[]
}

interface SqlStorage {
  exec<T = Record<string, unknown>>(query: string, ...bindings: unknown[]): SqlStorageCursor<T>
  readonly databaseSize: number
}

// The rate limiting binding: so many calls a minute for one key, counted by the host.
interface RateLimit {
  limit(options: { readonly key: string }): Promise<{ readonly success: boolean }>
}

interface DurableObjectState {
  readonly storage: DurableObjectStorage
  acceptWebSocket(ws: WebSocket, tags?: string[]): void
  getWebSockets(tag?: string): WebSocket[]
}

declare module 'cloudflare:workers' {
  export abstract class DurableObject<Env = unknown> {
    protected ctx: DurableObjectState
    protected env: Env
    constructor(ctx: DurableObjectState, env: Env)
    fetch?(request: Request): Response | Promise<Response>
    alarm?(): void | Promise<void>
    webSocketMessage?(ws: WebSocket, message: string | ArrayBuffer): void | Promise<void>
    webSocketClose?(ws: WebSocket, code: number, reason: string, wasClean: boolean): void | Promise<void>
    webSocketError?(ws: WebSocket, error: unknown): void | Promise<void>
  }
}
