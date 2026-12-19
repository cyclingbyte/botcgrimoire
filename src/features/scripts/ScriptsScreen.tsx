// The /scripts route (docs/app.md, Scripts): the three editions with their logos, the custom
// scripts and the Storyteller's own characters on this device, create controls above
// saved items, and the sheet in read or compose mode or the character editor taking the whole
// screen from here. A share link lands here too, its script in the fragment. Which script is
// open is this screen's own state; the scripts themselves live in the store, and an editor's
// unsaved work is kept beside them until it is saved or discarded.
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import type { CustomScript, Homebrew, Script, UiKey } from '../../content'
import { editionAuthor, gameText, isCustom, scriptAuthor } from '../../content'
import type { SavedScript } from '../../store'
import { takeScriptLink, waitingScriptLink, watchScriptLink } from '../../store/appLink'
import { namesake, sameScriptFile, useStore } from '../../store'
import { isWeb, pickTextFile } from '../../store/browser'
import { linkKey } from '../../store/scriptLink'
import { shortLinkKey } from '../../store/scriptShareProtocol'
import { artIds } from '../../store/scriptSheet'
import { backOrHome } from '../../ui/homePath'
import { Button, IconButton } from '../../ui/Button'
import { Confirm } from '../../ui/Confirm'
import { PaperTexture } from '../../ui/PaperTexture'
import { preloadArt } from '../../ui/preloadArt'
import { PageEnter, Screen } from '../../ui/Screen'
import { SectionTitle } from '../../ui/Section'
import { ScriptListRow, scriptDetails } from '../../ui/ScriptListRow'
import { Token } from '../../ui/Token'
import { palette, radius, space, type } from '../../ui/theme'
import type { CharacterDraft } from './character'
import { CharacterEditor } from './CharacterEditor'
import type { Draft, Unread } from './compose'
import { copyOf, draftOf, editionDraft, emptyDraft, importLink, importText } from './compose'
import type { KeptCharacter } from './drafts'
import { keepCharacter, readKept } from './drafts'
import { ImportScript } from './ImportScript'
import { ScriptComposer } from './ScriptComposer'
import { ScriptReader } from './ScriptReader'
import { useScripts } from './useScripts'

// share: a draft saved from the editor in order to share it opens on the share window.
type Reading = { readonly kind: 'read'; readonly script: Script; readonly saved?: SavedScript; readonly share?: boolean }

type Open =
  | { readonly kind: 'list' }
  | Reading
  | { readonly kind: 'received'; readonly script: CustomScript } // from a share link or a file, until it is kept or left
  // from: the reader it was opened in. resume: the kept draft, with a character being written in it.
  | { readonly kind: 'compose'; readonly draft: Draft; readonly from?: Reading; readonly resume?: Draft; readonly character?: KeptCharacter }
  | { readonly kind: 'character'; readonly character?: Homebrew; readonly resume?: CharacterDraft } // a saved one to edit, or a new one

const carriesLink = (hash: string) => hash.startsWith(linkKey) || hash.startsWith(shortLinkKey)

// A share link's fragment goes once its script is kept or left, so a reload or Back does not
// offer it again. The history entry keeps the router's state.
const forgetLink = () => {
  if (isWeb && carriesLink(window.location.hash)) {
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
  }
}

const unreadWords: Readonly<Record<Unread, UiKey>> = {
  none: 'scripts.linkEmpty', broken: 'scripts.linkBroken', gone: 'scripts.linkGone', offline: 'scripts.linkOffline', failed: 'scripts.linkFailed',
}

// The work an editor left unsaved, reopened as it was, or the list when there is none. Back
// from a reopened draft goes to the list, wherever the editor was first opened from.
const reopened = async (): Promise<Open> => {
  const { script, character } = await readKept()
  if (script) return { kind: 'compose', draft: script.initial, resume: script.draft, ...(character ? { character } : {}) }
  if (character) return { kind: 'character', ...(character.initial ? { character: character.initial } : {}), resume: character.draft }
  return { kind: 'list' }
}

export const ScriptsScreen = () => {
  const router = useRouter()
  const focused = useIsFocused()
  const [open, setOpen] = useState<Open>({ kind: 'list' })
  const scripts = useScripts(focused && open.kind === 'list')
  const { ready, showScript } = useStore()
  const { t } = scripts
  const p = palette
  // The script on screen lends the registry its own homebrew records, so a file's art shows before
  // it is saved. They go in before the state that shows them, so no icon opens on its team's art.
  const view = (next: Open) => {
    showScript(next.kind === 'read' || next.kind === 'received' ? next.script : undefined)
    setOpen(next)
  }
  useEffect(() => () => showScript(undefined), [showScript])
  const { locale } = scripts
  const art = useMemo(
    () => (open.kind === 'read' || open.kind === 'received' ? artIds(open.script, locale) : []),
    [open, locale],
  )
  useEffect(() => (art.length > 0 ? preloadArt(art) : undefined), [art])
  const [deleting, setDeleting] = useState<SavedScript | undefined>(undefined)
  const [deletingCharacter, setDeletingCharacter] = useState<Homebrew | undefined>(undefined)
  const [importing, setImporting] = useState(false)
  // New game sends here for a script it does not list, and the import window opens on arrival.
  // The flag leaves the address at once, so a reload or Back does not open the window again.
  const { import: asked } = useLocalSearchParams<{ import?: string }>()
  const [toImport] = useState(asked === '1')
  const [importOpen, setImportOpen] = useState(toImport)
  useEffect(() => { if (asked) router.setParams({ import: undefined }) }, [asked, router])
  const [keeping, setKeeping] = useState(false)
  const [keepFailed, setKeepFailed] = useState(false)
  const [importErrors, setImportErrors] = useState<readonly string[]>([])

  const back = () => backOrHome(router, locale)
  // Any move off the list drops an old import error, so returning never shows a stale one.
  const show = (next: Open) => { setImportErrors([]); setKeepFailed(false); view(next) }
  const list = () => show({ kind: 'list' })
  const readSaved = (saved: SavedScript) => show({ kind: 'read', script: saved.script, saved })
  const edit = (saved: SavedScript, fromReader = false) =>
    show({ kind: 'compose', draft: draftOf(saved), ...(fromReader ? { from: { kind: 'read', script: saved.script, saved } } : {}) })
  // A new game on the script being read: an edition by its id, a saved script by its own.
  const play = (id: string) => router.push({ pathname: '/new', params: { script: id } })
  // A copy of an edition or a saved script, to compose from. Back returns to the reader it came from.
  const copyFrom = (from: Reading): (() => void) | undefined => {
    const named = (name: string) => t('scripts.copyName', { name })
    const source = from.saved ? draftOf(from.saved) : isCustom(from.script) ? undefined : editionDraft(from.script, gameText(locale).edition(from.script).name, locale)
    return source ? () => show({ kind: 'compose', draft: copyOf(source, named), from }) : undefined
  }

  const invalid = (errors: readonly string[]) => [t('scripts.invalidScript'), ...errors.map(error => error === 'not JSON' ? t('scripts.notJson') : error)]

  // The script a share link carries, or what to say instead, the headline first.
  const readLink = async (link: string): Promise<{ readonly script: CustomScript } | { readonly errors: readonly string[] }> => {
    const read = await importLink(link)
    if (typeof read === 'string') return { errors: [t(unreadWords[read])] }
    return 'errors' in read ? { errors: invalid(read.errors) } : read
  }

  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const openLink = (link: string) => {
    void readLink(link).then((read) => {
      if (!mounted.current) return
      if ('errors' in read) {
        forgetLink()
        view({ kind: 'list' })
        setImportErrors(read.errors)
      } else {
        setImportErrors([])
        setKeepFailed(false)
        view({ kind: 'received', script: read.script })
      }
    })
  }
  // In the Android app a link does not arrive in the address: it waits to be taken, by the
  // Scripts screen on show.
  const sent = useSyncExternalStore(watchScriptLink, waitingScriptLink, () => undefined)
  const tookLink = useRef(false) // so a draft never reopens over the link's script or its error
  useEffect(() => {
    if (!ready || !focused || sent === undefined) return
    tookLink.current = true
    takeScriptLink()
    openLink(sent)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- words are settled once the store is ready
  }, [ready, focused, sent])

  // A share link opens its script in the reader, on arrival or when only the fragment changes.
  // It waits for the store, so its words are in the saved language and a script already saved
  // reads as that one from the start. Arriving without one reopens any unsaved draft; a link
  // opened over a draft sets it aside until the link is left, and so does arriving to import.
  useEffect(() => {
    if (!isWeb || !ready) return
    let live = true
    const arrive = () => {
      if (!carriesLink(window.location.hash)) return false
      openLink(window.location.hash)
      return true
    }
    if (!arrive() && !toImport && !tookLink.current) {
      void reopened().then((next) => {
        if (live) setOpen((current) => (current.kind === 'list' ? next : current))
      })
    }
    window.addEventListener('hashchange', arrive)
    return () => {
      live = false
      window.removeEventListener('hashchange', arrive)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- words are settled once the store is ready
  }, [ready])

  // A picked file opens unsaved in the reader, as a link does, so importing it twice keeps one copy.
  const importScript = async () => {
    setImportErrors([])
    setImporting(true)
    let text: string | undefined
    try {
      text = await pickTextFile()
    } catch {
      setImportErrors([t('scripts.fileUnreadable')])
      return
    } finally {
      setImporting(false)
    }
    if (text === undefined) return
    const read = importText(text)
    if ('errors' in read) setImportErrors(invalid(read.errors))
    else {
      show({ kind: 'received', script: read.script })
    }
  }

  const receivedSame = useMemo(
    () => (open.kind === 'received' ? scripts.custom.find((c) => sameScriptFile(c.saved.script, open.script))?.saved : undefined),
    [open, scripts.custom],
  )
  // An edited version of a script already here, handed back from another device, offers to take
  // the saved one's place, so each round trip does not add a copy.
  const receivedOlder = useMemo(
    () => (open.kind === 'received' && receivedSame === undefined ? namesake(scripts.custom.map((c) => c.saved), open.script) : undefined),
    [open, receivedSame, scripts.custom],
  )

  if (open.kind === 'received') {
    // The same script already on this device reads as that one, so a link or file opened twice
    // or a double tap on Save keeps one copy.
    const shared = open.script
    const same = receivedSame
    const older = receivedOlder
    const leave = () => {
      forgetLink()
      void reopened().then(show)
    }
    const keep = () => {
      setKeeping(true)
      setKeepFailed(false)
      scripts.keep(shared).then(forgetLink, () => setKeepFailed(true)).finally(() => setKeeping(false))
    }
    const replace = (old: SavedScript) => {
      setKeeping(true)
      setKeepFailed(false)
      scripts.replace(old, shared).then(forgetLink, () => setKeepFailed(true)).finally(() => setKeeping(false))
    }
    return (
      <PageEnter key="received">
        <ScriptReader
          script={same?.script ?? shared}
          onBack={leave}
          {...(same
            ? {
                onPlay: () => { forgetLink(); play(same.id) },
                onExport: () => scripts.exportFile(same),
                onEdit: () => { forgetLink(); edit(same, true) },
                onCopy: () => { forgetLink(); copyFrom({ kind: 'read', script: same.script, saved: same })?.() },
              }
            : keeping ? {} : { onSave: keep, ...(older ? { onReplace: () => replace(older) } : {}), saveFailed: keepFailed })}
        />
      </PageEnter>
    )
  }

  if (open.kind === 'read') {
    const saved = open.saved
    const copy = copyFrom(open)
    return (
      <PageEnter key={`read-${saved?.id ?? String(open.script)}`}>
        <ScriptReader
          script={open.script}
          onBack={list}
          share={open.share ?? false}
          onPlay={() => play(saved?.id ?? String(open.script))}
          {...(saved ? { onExport: () => scripts.exportFile(saved), onEdit: () => edit(saved, true) } : {})}
          {...(copy ? { onCopy: copy } : {})}
        />
      </PageEnter>
    )
  }

  // Deleting leaves the scripts and games that carry the character their own copy.
  const confirmCharacterDelete = (
    <Confirm page
      visible={deletingCharacter !== undefined}
      title={t('scripts.deleteCharacterTitle')}
      message={t('scripts.deleteCharacterMessage', { name: deletingCharacter?.name ?? '' })}
      confirmLabel={t('scripts.deleteCharacterConfirm')}
      cancelLabel={t('common.cancel')}
      danger
      onCancel={() => setDeletingCharacter(undefined)}
      onConfirm={() => {
        if (deletingCharacter) void scripts.removeCharacter(deletingCharacter.id)
        // Deleted from its own editor, the character takes that editor's unsaved work with it.
        if (open.kind === 'character') keepCharacter(undefined)
        setDeletingCharacter(undefined)
        list()
      }}
    />
  )

  if (open.kind === 'character') {
    const editing = open.character
    return (
      <>
        <CharacterEditor key={editing?.id ?? 'new'}
          {...(editing ? { initial: editing, onDelete: () => setDeletingCharacter(editing) } : {})}
          {...(open.resume ? { resume: open.resume } : {})}
          onBack={list}
          onSave={(character) => scripts.saveCharacter(character).then(list)}
        />
        {confirmCharacterDelete}
      </>
    )
  }

  if (open.kind === 'compose') {
    const from = open.from
    return (
      <PageEnter key="compose">
        <ScriptComposer
          initial={open.draft}
          {...(open.resume ? { resume: open.resume } : {})}
          {...(open.character ? { resumeCharacter: open.character } : {})}
          onBack={from ? () => show(from) : list}
          onSave={(draft) => scripts.save(draft).then(readSaved)}
          onShare={(draft) => scripts.save(draft).then((saved) => show({ kind: 'read', script: saved.script, saved, share: true }))}
        />
      </PageEnter>
    )
  }

  return (
    <>
      <Screen surface="village" title={t('scripts.title')} onBack={back} backLabel={t('common.back')}>
        <SectionTitle label={t('scripts.editions')} />
        <View>
          {scripts.editions.map((e, index) => (
            <ScriptListRow
              key={e.id}
              divided={index > 0}
              {...(e.logo === undefined ? {} : { logo: e.logo })}
              name={e.name}
              {...scriptDetails(editionAuthor, t('scripts.charactersCount', { count: e.count }))}
              accessibilityLabel={t('scripts.open', { name: e.name })}
              onPress={() => show({ kind: 'read', script: e.id })}
            />
          ))}
        </View>

        <SectionTitle label={t('scripts.yourScripts')} />
        <View style={styles.create}>
          <Button surface="paper" style={styles.createAction} label={t('scripts.compose')} icon="script" variant="primary" onPress={() => show({ kind: 'compose', draft: emptyDraft })} />
          <Button surface="paper" style={styles.createAction} label={t('scripts.import')} icon="import" onPress={() => { setImportErrors([]); setImportOpen(true) }} disabled={importing} />
        </View>
        {importErrors.length > 0 ? (
          <View accessibilityRole="alert" style={[styles.errors, { backgroundColor: p.parchment }]}>
            <PaperTexture page radius={radius.tile} />
            {importErrors.map((error, index) => <Text key={index} style={[index === 0 ? type.text.strong : type.text.small, { color: index === 0 ? p.danger : p.ink }]}>{error}</Text>)}
          </View>
        ) : null}
        {scripts.custom.length > 0 ? (
          <View>
            {scripts.custom.map((c, index) => (
              <ScriptListRow
                key={c.saved.id}
                divided={index > 0}
                {...(c.logo === undefined ? {} : { logo: c.logo })}
                name={c.name}
                {...scriptDetails(scriptAuthor(c.saved.script), `${t('scripts.charactersCount', { count: c.count })} · ${c.edited}`)}
                accessibilityLabel={t('scripts.open', { name: c.name })}
                onPress={() => readSaved(c.saved)}
                onLongPress={() => edit(c.saved)}
                right={
                  <IconButton quiet icon="trash" label={t('scripts.deleteScript', { name: c.name })} onPress={() => setDeleting(c.saved)} surface="paper" />
                }
              />
            ))}
          </View>
        ) : null}

        <SectionTitle label={t('scripts.yourCharacters')} />
        <Button surface="paper" label={t('scripts.createCharacter')} icon="character" onPress={() => show({ kind: 'character' })} />
        {scripts.characters.length > 0 ? (
          <View>
            {scripts.characters.map((c, index) => (
              <ScriptListRow
                key={c.saved.character.id}
                divided={index > 0}
                leading={<Token size={64} character={c.saved.character.id} />}
                name={c.name}
                team={c.saved.character.team}
                detail={c.team}
                {...(c.scripts > 0 ? { detail2: t('scripts.onScripts', { count: c.scripts }) } : {})}
                accessibilityLabel={t('scripts.editCharacterNamed', { name: c.name })}
                onPress={() => show({ kind: 'character', character: c.saved.character })}
                right={
                  <IconButton quiet icon="trash" label={t('scripts.deleteCharacter', { name: c.name })} onPress={() => setDeletingCharacter(c.saved.character)} surface="paper" />
                }
              />
            ))}
          </View>
        ) : null}
        <Confirm page
          visible={deleting !== undefined}
          title={t('scripts.deleteTitle')}
          message={t('scripts.deleteMessage', { name: deleting?.script.name ?? '' })}
          confirmLabel={t('scripts.deleteConfirm')}
          cancelLabel={t('common.cancel')}
          danger
          onCancel={() => setDeleting(undefined)}
          onConfirm={() => {
            if (deleting) void scripts.remove(deleting.id)
            setDeleting(undefined)
          }}
        />
        <ImportScript
          // Never on the first render of a direct load, which has to match the exported page.
          visible={importOpen && ready}
          onClose={() => setImportOpen(false)}
          onFile={() => {
            setImportOpen(false)
            void importScript()
          }}
          onLink={async (link) => {
            const read = await readLink(link)
            if ('errors' in read) return read.errors
            setImportOpen(false)
            show({ kind: 'received', script: read.script })
            return undefined
          }}
        />
      </Screen>
      {confirmCharacterDelete}
    </>
  )
}

const styles = StyleSheet.create({
  create: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  createAction: { flexGrow: 1, flexShrink: 1, flexBasis: 216, minWidth: 0 },
  errors: { gap: space.xs, padding: space.lg, borderRadius: radius.tile },
})
