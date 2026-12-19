import { offerScriptLink, readAppLink, takeScriptLink, waitingScriptLink, watchScriptLink } from './appLink'
import { siteOrigin } from './server'

describe('a link handed to the app', () => {
  it('opens a town or a script of the site', () => {
    expect(readAppLink(`${siteOrigin}/town?code=abcdef`)).toEqual({ page: 'town', code: 'ABCDEF' })
    expect(readAppLink(`${siteOrigin}/scripts#s=K7M2XQ9R`)).toEqual({ page: 'scripts', fragment: '#s=K7M2XQ9R' })
    expect(readAppLink(`${siteOrigin}/scripts#script=abc`)).toEqual({ page: 'scripts', fragment: '#script=abc' })
    expect(readAppLink(`${siteOrigin}/scripts`)).toEqual({ page: 'scripts' })
  })

  it('leaves every other address alone', () => {
    for (const address of ['https://example.com/town?code=ABCDEF', 'http://botcgrim.cyclingbyte.de/scripts',
      `${siteOrigin}/settings`, `${siteOrigin}/town?code=no`, `${siteOrigin}/town`, 'not an address']) {
      expect(readAppLink(address), address).toBeUndefined()
    }
  })

  it('keeps a script link until the screen takes it', () => {
    let heard = 0
    const stop = watchScriptLink(() => { heard++ })
    offerScriptLink('#s=K7M2XQ9R')
    expect(waitingScriptLink()).toBe('#s=K7M2XQ9R')
    takeScriptLink()
    expect(waitingScriptLink()).toBeUndefined()
    expect(heard).toBe(2)
    stop()
  })
})
