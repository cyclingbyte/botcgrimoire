import { browserName, shortVersion } from './device'

const agents = {
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.7339.122 Mobile/15E148 Safari/604.1',
  samsung: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0',
  firefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:143.0) Gecko/20100101 Firefox/143.0',
  unknown: 'SomethingNew/1.0',
}

describe('device', () => {
  test('the browser is named with its major version and system', () => {
    expect(browserName(agents.mac)).toBe('Chrome 157, macOS')
    expect(browserName(agents.iphone)).toBe('Safari 18, iOS')
    expect(browserName(agents.iphoneChrome)).toBe('Chrome 140, iOS')
    expect(browserName(agents.samsung)).toBe('Samsung Internet 28, Android')
    expect(browserName(agents.edge)).toBe('Edge 140, Windows')
    expect(browserName(agents.firefox)).toBe('Firefox 143, Linux')
    expect(browserName(agents.unknown)).toBe('SomethingNew/1.0')
  })

  test('the version is the first seven characters of the build the worker names', () => {
    expect(shortVersion('botc-grimoire-64d1dcc36328166d3161')).toBe('64d1dcc')
    expect(shortVersion('botc-grimoire-v2')).toBe('v2')
    expect(shortVersion('botc-grimoire-')).toBeUndefined()
    expect(shortVersion('another-cache')).toBeUndefined()
  })
})
