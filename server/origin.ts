// Who may call the server. A page on another site may not open a town or deposit a script: the
// server answers its own pages, the Android app, and on a local server while developing, a page
// served locally on another port.
const local = (hostname: string) => hostname === 'localhost' || hostname === '127.0.0.1'

// The Android app's page comes from the app itself, under this origin, whatever site it asks.
export const appOrigin = 'https://localhost'

// A request with no Origin header passes: a WebSocket from a tool or a link opened by hand sends
// none.
export const sameSite = (origin: string | null | undefined, url: URL): boolean => {
  if (!origin || origin === appOrigin) return true
  try {
    const from = new URL(origin)
    return from.host === url.host || (local(from.hostname) && local(url.hostname))
  } catch {
    return false
  }
}
