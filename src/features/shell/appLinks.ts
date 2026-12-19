// What Android hands the app: a link to the site tapped on the phone (Android App Links), and
// its Back button. The first link waits until this listens, so it is not lost on a cold start.
import { App } from '@capacitor/app'
import { usePathname, useRouter } from 'expo-router'
import { useEffect, useRef } from 'react'

import { offerScriptLink, readAppLink } from '../../store/appLink'
import { isApp } from '../../store/server'
import { townPagePath } from '../../store/townProtocol'
import { closeLayers, pressBack } from '../../ui/back'

export const useAppLinks = () => {
  const router = useRouter()
  const pathname = usePathname()
  const at = useRef(pathname)
  useEffect(() => { at.current = pathname }, [pathname])
  useEffect(() => {
    if (!isApp()) return
    const listening = App.addListener('appUrlOpen', ({ url }) => {
      const link = readAppLink(url)
      if (!link) return
      // A window left open would cover the page the link asks for.
      closeLayers()
      if (link.page === 'town') {
        // Another town takes this one's place, so the old one's connection ends with it.
        if (at.current === '/town') router.replace(townPagePath(link.code))
        else router.push(townPagePath(link.code))
        return
      }
      if (link.fragment !== undefined) offerScriptLink(link.fragment)
      if (at.current !== '/scripts') router.push('/scripts')
    })
    // Listening takes Back over from the web view, so it has to do all of what the browser does:
    // close what is open, else go back a page, else leave the app without ending it.
    const back = App.addListener('backButton', ({ canGoBack }) => {
      if (pressBack()) return
      if (canGoBack) window.history.back()
      else void App.minimizeApp()
    })
    return () => {
      void listening.then(handle => handle.remove())
      void back.then(handle => handle.remove())
    }
  }, [router])
}
