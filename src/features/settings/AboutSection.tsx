import { useEffect, useRef, useState } from 'react'
import type { SyntheticEvent } from 'react'
import { Image, StyleSheet, Text, View } from 'react-native'

import type { Translate } from '../../content'
import { communityArt } from '../../content/generated/art'
import { Drawer } from '../../ui/Drawer'
import { Icon } from '../../ui/icons'
import { useReducedMotion } from '../../ui/motion'
import { SectionTitle } from '../../ui/Section'
import { shop, TextLink, tip } from '../../ui/TextLink'
import { focusRing, font, palette, radius, space, touch, type } from '../../ui/theme'
import { repository } from './feedback'
import { Coffee, PhysicalGrimoire } from './SupportArt'

const play = (container: Element) => {
  for (const part of container.querySelectorAll<SVGAnimationElement>('animate, animateTransform')) part.beginElement?.()
}

export const AboutSection = ({ t, version }: { readonly t: Translate; readonly version: string | undefined }) => {
  const [credits, setCredits] = useState(false)
  const links = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const replay = (event: SyntheticEvent<HTMLDivElement>) => {
    if (!reduced) play(event.currentTarget)
  }

  // On a phone the first tap opens another tab, so play once when both drawings come into view.
  useEffect(() => {
    if (reduced || !links.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry || entry.intersectionRatio < 0.6) return
      observer.disconnect()
      play(entry.target)
    }, { threshold: 0.6 })
    observer.observe(links.current)
    return () => observer.disconnect()
  }, [reduced])

  return (
    <View style={styles.group}>
      <style href="settings-about" precedence="default">{css}</style>
      <View style={styles.header}>
        <View style={styles.title}><SectionTitle label={t('common.about')} /></View>
        <button type="button" className="settings-credits" aria-haspopup="dialog" onClick={() => setCredits(true)}>
          {t('common.credits')}
          <Icon name="chevronDown" size={15} color={palette.wine} />
        </button>
      </View>
      <div className="settings-columns">
        <div ref={links} className="settings-support">
          <div onPointerEnter={replay} onFocus={replay}>
            <TextLink href={shop} external surface="paper">
              <PhysicalGrimoire key={String(reduced)} />
              <span>{t('common.buyPhysicalGrimoire')}</span>
            </TextLink>
          </div>
          <div onPointerEnter={replay} onFocus={replay}>
            <TextLink href={tip} external surface="paper">
              <Coffee key={String(reduced)} />
              <span>{t('common.buyCoffee')}</span>
            </TextLink>
          </div>
        </div>
        <View style={styles.notice}>
          <div className="settings-project">{t('common.fanProject')}</div>
          <Image source={communityArt['ccc-parchment']} style={styles.badge} resizeMode="contain" accessible={false} />
        </View>
      </div>
      <View style={styles.footer}>
        <div className="settings-source">
          <TextLink href={repository} external surface="paper">
            {t('common.sourceCode')}
            <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12">
              <path d="M2 10 10 2M3 2h7v7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </TextLink>
        </div>
        {version ? <Text style={[type.text.small, styles.muted]}>{t('common.version', { version })}</Text> : null}
      </View>
      <Drawer page visible={credits} title={t('common.gameCredits')} closeLabel={t('common.close')} onClose={() => setCredits(false)}>
        <View style={styles.group}>
          <Text style={[type.text.body, styles.ink]}>{t('common.ownership')}</Text>
          <Text style={[type.text.small, styles.muted]}>{t('common.unofficial')}</Text>
          <Text style={[type.text.small, styles.muted]}>{t('common.codeLicense')}</Text>
        </View>
      </Drawer>
    </View>
  )
}

const styles = StyleSheet.create({
  group: { gap: space.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  title: { flex: 1 },
  notice: { alignSelf: 'center', alignItems: 'center', gap: space.lg },
  badge: { width: 146, height: 55, maxWidth: '100%' },
  footer: { alignItems: 'center', marginTop: -space.sm },
  ink: { color: palette.ink },
  muted: { color: palette.inkMuted },
})

const css = `
.settings-credits {
  display: flex; align-items: center; gap: ${space.xs}px; padding: 0; min-height: ${touch}px; margin: -6px 0;
  border: none; border-radius: ${radius.control}px; background: transparent; color: ${palette.wine}; cursor: pointer;
  font: 14px/18px ${font.body.regular}; text-decoration: underline; text-underline-offset: 3px;
}
.settings-credits:focus-visible { outline: ${focusRing.width}px solid ${palette.ink}; outline-offset: ${focusRing.offset}px; }
.settings-support {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-self: center;
  width: 100%; max-width: 440px; justify-self: center; position: relative; margin-bottom: ${space.xs}px;
}
.settings-support::after {
  content: ''; pointer-events: none; position: absolute; inset: 9% auto 5% 50%;
  width: 1px; background: ${palette.parchmentShade};
}
.settings-support .grimoire-link {
  display: grid; grid-template-rows: 93px 1fr; gap: ${space.sm}px; justify-items: center;
  padding: 0 ${space.xs}px ${space.xs}px; text-align: center; text-wrap: balance;
  font: clamp(15px, 5.2cqw, 16px)/21px ${font.body.bold}; text-decoration-color: ${palette.wine};
}
.settings-support svg { width: 104px; max-width: 100%; align-self: end; filter: drop-shadow(0 1px 1px #49232622); }
.settings-support span { max-width: 146px; }
.settings-support > :last-child .grimoire-link { font: 15px/21px ${font.body.regular}; }
.settings-support > :last-child svg { width: 86px; }
.settings-support > :last-child span { max-width: 128px; }
.settings-source a {
  display: flex; align-items: center; gap: ${space.xs}px; min-height: ${touch}px;
  color: ${palette.wine}; font: 14px/18px ${font.body.regular};
}
.settings-support a:hover, .settings-credits:hover, .settings-source a:hover { text-decoration-thickness: 2px; }
.settings-project { max-width: 390px; color: ${palette.inkMuted}; font: 14px/18px ${font.body.regular}; text-align: center; text-wrap: balance; }
`
