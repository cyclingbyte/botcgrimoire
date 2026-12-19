// Starts the server from the environment: PORT, HOST, DIST (the exported site), DATA_DIR (the
// databases) and TRUST_PROXY=1 behind a reverse proxy that sets X-Forwarded-For.
// DEPOSITS_PER_MINUTE, READS_PER_MINUTE and NEW_TOWNS_PER_HOUR change how often one address may
// ask.
import type { AddressInfo } from 'node:net'

import { createSite } from './app'

const count = (name: string): number | undefined => {
  const value = Number(process.env[name])
  return Number.isInteger(value) && value > 0 ? value : undefined
}

// The app's signing certificates, as `keytool` prints their SHA-256, separated by commas.
const certificates = (process.env.ANDROID_CERT_SHA256 ?? '').split(',').map(each => each.trim().toUpperCase()).filter(Boolean)
  // A mistake here only keeps links from opening in the app: the site still has to start.
  .filter(each => {
    const fingerprint = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(each)
    if (!fingerprint) console.warn('ANDROID_CERT_SHA256 holds something that is no SHA-256 fingerprint, and it is left out')
    return fingerprint
  })

const port = Number(process.env.PORT ?? 3000)
const host = process.env.HOST ?? '0.0.0.0'
const site = createSite({
  dist: process.env.DIST ?? 'dist',
  data: process.env.DATA_DIR ?? 'data',
  trustProxy: process.env.TRUST_PROXY === '1',
  appCertificates: certificates,
  perMinute: { deposits: count('DEPOSITS_PER_MINUTE'), reads: count('READS_PER_MINUTE') },
  caps: count('NEW_TOWNS_PER_HOUR') === undefined ? {} : { newTownsPerHour: count('NEW_TOWNS_PER_HOUR')! },
})

site.server.listen(port, host, () => console.log(`Listening on port ${(site.server.address() as AddressInfo).port}`))

// Without these a container's first process ignores the signal to stop. Sockets are told to come
// back, and the databases are closed.
const stop = () => { void site.close().then(() => process.exit(0), () => process.exit(1)) }
process.once('SIGTERM', stop)
process.once('SIGINT', stop)
