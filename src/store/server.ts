// Where the site's server is. A web page asks the origin it came from. The Android app's page
// comes from the app itself, so there the site is named: its requests go to it, and the links it
// shares lead to it. Asked when needed, never at load: the export renders without a window.
import { Capacitor } from '@capacitor/core'

export const siteOrigin = 'https://botcgrim.cyclingbyte.de'

export const isApp = (): boolean => Capacitor.isNativePlatform()

// Before an address under /api/: nothing on the web, where it stays relative.
export const apiBase = (): string => isApp() ? siteOrigin : ''

// The origin a link or a QR code names.
export const publicOrigin = (): string => isApp() ? siteOrigin : window.location.origin
