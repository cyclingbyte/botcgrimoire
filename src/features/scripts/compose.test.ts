import type { CustomScript, Homebrew, ScriptId } from '../../content'
import { asCharacterId, character, parseScript } from '../../content'
import type { SavedScript, SavedScriptId } from '../../store'
import { serializeScript } from '../../store'
import { everyCharacter, fullTarget, listed, unknownIds } from '../../store/scriptSheet'
import { composeRoster, copyOf, draftIds, draftNeedsBootlegger, draftOf, editionDraft, emptyDraft, fileName, fileOf, importLink, importText, matchesSearch, maxName, orderIds, recordsOf, restoreIds, searchCharacters, searchPick, shortfall, toggleId } from './compose'

const id = asCharacterId
const teensyIds = ['imp', 'poisoner', 'washerwoman', 'librarian', 'chef', 'butler', 'drunk', 'spy', 'empath', 'fortuneteller', 'undertaker'].map(id)

describe('the file a draft saves as', () => {
  test('is the official schema: _meta first, then the ids by team in official ability order', () => {
    const file = fileOf({ name: ' Teensy ', author: 'Ann', ids: teensyIds })
    expect(file.kind).toBe('custom')
    expect(file.name).toBe('Teensy')
    expect(file.items[0]).toEqual({ id: '_meta', name: 'Teensy', author: 'Ann' })
    const ids = file.items.slice(1) as string[]
    expect([...ids].sort()).toEqual([...teensyIds].sort())
    const rank = ['townsfolk', 'outsider', 'minion', 'demon'].map((team) => ids.filter((x) => character(id(x)).team === team))
    expect(rank.flat()).toEqual(ids)
    expect(ids).toEqual(['chef', 'washerwoman', 'librarian', 'empath', 'fortuneteller', 'undertaker', 'butler', 'drunk', 'poisoner', 'spy', 'imp'])
  })

  test.each(['en', 'fr'] as const)('the %s catalogue, draft and saved reader keep the same order', (locale) => {
    const roster = everyCharacter(locale)
    const selected = roster.filter((c) => teensyIds.includes(c.id)).map((c) => c.id)
    const file = fileOf({ name: 'Teensy', author: '', ids: [...teensyIds].reverse() })
    expect(file.items.slice(1)).toEqual(selected)
    expect(listed(file, locale).map((c) => c.id)).toEqual(selected)
    expect(orderIds(roster.map((c) => c.id).reverse())).toEqual(roster.map((c) => c.id))
  })

  test('leaves the author out when blank and lists an id once', () => {
    const file = fileOf({ name: 'X', author: '  ', ids: [id('imp'), id('imp')] })
    expect(file.items[0]).toEqual({ id: '_meta', name: 'X' })
    expect(file.items).toHaveLength(2)
  })

  test.each([0, 1, 4, teensyIds.length])('round-trips through the parser and serializer with %i characters', (count) => {
    const file = fileOf({ name: 'Teensy', author: 'Ann', ids: teensyIds.slice(0, count) })
    const parsed = parseScript(JSON.parse(serializeScript(file)))
    expect(parsed).toEqual(file)
  })
})

describe('draftOf', () => {
  test('reopens a saved script with its author, every id, and the homebrew records it carries', () => {
    const baker: Homebrew = { id: 'baker', name: 'Baker', team: 'outsider', ability: 'You bake.' }
    const script: CustomScript = {
      kind: 'custom',
      name: 'Home',
      items: [{ id: '_meta', name: 'Home', author: 'Bob' }, 'imp', baker, 'chef'],
    }
    const saved: SavedScript = { id: 's1' as SavedScriptId, script, updatedAt: 1 }
    expect(draftOf(saved)).toEqual({ id: 's1', name: 'Home', author: 'Bob', ids: ['imp', 'baker', 'chef'], homebrew: [baker] })
  })
})

describe('a copy to edit', () => {
  const named = (name: string) => `${name} (copy)`

  test('of a saved script keeps everything but its id, so saving makes a second script', () => {
    const baker: Homebrew = { id: 'bakerq1', name: 'Baker', team: 'outsider', ability: 'You bake.' }
    const script: CustomScript = {
      kind: 'custom',
      name: 'Home',
      items: [{ id: '_meta', name: 'Home', author: 'Bob', background: 'https://example.com/bg.png', bootlegger: ['No whispers.'] }, 'imp', baker, 'chef'],
    }
    const copy = copyOf(draftOf({ id: 's1' as SavedScriptId, script, updatedAt: 1 }), named)
    expect(copy).toEqual({
      name: 'Home (copy)', author: 'Bob', kept: { background: 'https://example.com/bg.png' }, rules: ['No whispers.'],
      ids: ['imp', 'bakerq1', 'chef'], homebrew: [baker],
    })
  })

  test('of an edition lists every character its sheet shows, Travellers included', () => {
    const copy = copyOf(editionDraft('tb' as ScriptId, 'Trouble Brewing', 'en'), named)
    expect(copy.name).toBe('Trouble Brewing (copy)')
    expect(copy.id).toBeUndefined()
    expect(copy.ids).toEqual(listed('tb' as ScriptId, 'en').map((c) => c.id))
    expect(copy.ids).toContain('washerwoman')
    expect(copy.ids.some((x) => character(x).team === 'traveller')).toBe(true)
    expect(listed(fileOf(copy), 'en').map((c) => c.id).sort()).toEqual([...copy.ids].sort())
  })

  test('cuts the original name, never the pattern, to stay within the schema', () => {
    const long = copyOf({ ...emptyDraft, name: 'A'.repeat(48) }, named)
    expect(long.name).toBe(`${'A'.repeat(maxName - ' (copy)'.length)} (copy)`)
    expect([...long.name]).toHaveLength(maxName)
    expect(copyOf({ ...emptyDraft, name: `${'B'.repeat(42)} word` }, named).name).toBe(`${'B'.repeat(42)} (copy)`)
  })
})

describe('homebrew characters in a draft', () => {
  const baker: Homebrew = { id: 'bakerq1', name: 'Baker', team: 'outsider', ability: 'You bake.', reminders: ['Bread'], firstNight: 30.5, firstNightAfter: 'lleech' }
  const alchemist: Homebrew = { id: 'alchq2', name: 'Alchemist Two', team: 'townsfolk', ability: 'You brew.' }
  const draft = { name: 'Home', author: '', ids: [id('imp'), id('bakerq1'), id('chef'), id('alchq2'), id('drunk')] }

  test('save as full records after the official characters of their team, by name', () => {
    const file = fileOf(draft, [baker, alchemist])
    expect(file.items.slice(1)).toEqual(['chef', alchemist, 'drunk', baker, 'imp', 'bootlegger'])
  })

  test('the copy in the Storyteller\'s list replaces the one the script carried', () => {
    const file = fileOf({ ...draft, homebrew: [{ ...baker, ability: 'Old text.' }] }, [baker, alchemist])
    expect(file.items).toContainEqual(baker)
  })

  test('one carried only by the script is still offered and opens with its record, until an own copy replaces it', () => {
    const carried = recordsOf([baker], [alchemist])
    expect(carried.get('bakerq1')).toBe(baker)
    expect(composeRoster('en', carried).some((c) => c.id === 'bakerq1')).toBe(true)
    const edited = { ...baker, ability: 'You bake twice.' }
    const own = recordsOf([baker], [alchemist, edited])
    expect(own.get('bakerq1')).toBe(edited)
    expect(composeRoster('en', own).find((c) => c.id === 'bakerq1')?.ability).toBe('You bake twice.')
  })

  test('an id with no record anywhere stays as it came, like an official id this build does not know', () => {
    const file = fileOf(draft, [alchemist])
    expect(file.items.slice(1)).toEqual(['chef', alchemist, 'drunk', 'imp', 'bootlegger', 'bakerq1'])
    expect(unknownIds(file)).toEqual(['bakerq1'])
  })

  test('round-trip through the parser and the sheet', () => {
    const file = fileOf(draft, [baker, alchemist])
    expect(parseScript(JSON.parse(serializeScript(file)))).toEqual(file)
    expect(listed(file, 'fr').find((c) => c.id === 'bakerq1')).toMatchObject({ name: 'Baker', homebrew: true, reminders: ['Bread'], ordinals: { first: 30.5 } })
  })

  test('the composer offers them in the order the file will list them', () => {
    const records = recordsOf(undefined, [baker, alchemist])
    const roster = composeRoster('en', records)
    const selected = roster.filter((c) => draftIds(draft, records).includes(c.id)).map((c) => c.id)
    expect(selected).toEqual(fileOf(draft, [baker, alchemist]).items.slice(1).map((item) => (typeof item === 'string' ? item : item.id)))
    expect(orderIds([id('alchq2'), id('chef')], recordsOf(undefined, [alchemist]))).toEqual(['chef', 'alchq2'])
  })

  test('keeps the homebrew rules and what other apps read through an edit, dropping a blank rule', () => {
    const meta = { id: '_meta', name: 'Home', almanac: 'https://example.invalid/a', background: 'https://example.invalid/b', hideTitle: true, bootlegger: ['One rule.'] } as const
    const script: CustomScript = { kind: 'custom', name: 'Home', items: [meta, 'imp'] }
    const draft = draftOf({ id: 's1' as SavedScriptId, script, updatedAt: 1 })
    expect(draft.rules).toEqual(['One rule.'])
    expect(fileOf(draft).items[0]).toEqual(meta)
    expect(fileOf({ ...draft, rules: ['  ', ' Two. '] }).items[0]).toEqual({ ...meta, bootlegger: ['Two.'] })
    const { bootlegger: _gone, ...without } = meta
    expect(fileOf({ ...draft, rules: [''] }).items[0]).toEqual(without)
  })

  test('homebrew characters or rules bring the Bootlegger, once', () => {
    const records = recordsOf(undefined, [baker])
    expect(draftNeedsBootlegger(draft, records)).toBe(true)
    expect(draftIds({ ...draft, ids: [...draft.ids, id('bootlegger')] }, records).filter((x) => x === 'bootlegger')).toHaveLength(1)
    const official = { name: 'Plain', author: '', ids: [id('imp'), id('chef')] }
    expect(draftIds(official, records)).toEqual(official.ids)
    expect(draftIds({ ...official, rules: ['  '] }, records)).toEqual(official.ids)
    expect(draftIds({ ...official, rules: ['No whispering.'] }, records)).toEqual([...official.ids, 'bootlegger'])
  })

  test('keeps an imported logo through an edit', () => {
    const logo = 'https://example.invalid/logo.png'
    const script: CustomScript = { kind: 'custom', name: 'Home', items: [{ id: '_meta', name: 'Home', logo }, 'imp'] }
    const draft = draftOf({ id: 's1' as SavedScriptId, script, updatedAt: 1 })
    expect(draft.logo).toBe(logo)
    expect(fileOf(draft).items[0]).toEqual({ id: '_meta', name: 'Home', logo })
  })

  test('writes the image chosen as the logo into the file, and none once it is removed', () => {
    const logo = 'data:image/webp;base64,AA'
    const draft = { ...emptyDraft, name: 'Home', logo, ids: [id('imp')] }
    const script = fileOf(draft)
    expect(script.items[0]).toEqual({ id: '_meta', name: 'Home', logo })
    expect(draftOf({ id: 's1' as SavedScriptId, script, updatedAt: 1 }).logo).toBe(logo)
    const { logo: _logo, ...removed } = draft
    expect(fileOf(removed).items[0]).toEqual({ id: '_meta', name: 'Home' })
  })
})

test('toggleId adds an absent id and removes a present one', () => {
  expect(toggleId([], id('imp'))).toEqual(['imp'])
  expect(toggleId([id('imp'), id('chef')], id('imp'))).toEqual(['chef'])
})

test('restoreIds puts removed ids back where they were, the last removed first', () => {
  const ids = [id('chef'), id('empath'), id('fortuneteller'), id('imp')]
  // Empath leaves from 1, then Fortune Teller, which slid into its place, also from 1.
  const removed = [{ id: id('empath'), index: 1 }, { id: id('fortuneteller'), index: 1 }]
  expect(restoreIds([id('chef'), id('imp')], removed)).toEqual(ids)
  expect(restoreIds([id('chef')], [{ id: id('monk'), index: 3 }])).toEqual(['chef', 'monk'])
  const kept = [id('chef'), id('empath')]
  expect(restoreIds(kept, [{ id: id('chef'), index: 1 }])).toBe(kept)
})

test('shortfall names each team under its usual count, in sheet order', () => {
  expect(shortfall({ townsfolk: 11, outsider: 4, minion: 5 }, fullTarget)).toEqual([
    { team: 'townsfolk', missing: 2 },
    { team: 'demon', missing: 4 },
  ])
  expect(shortfall({ townsfolk: 13, outsider: 4, minion: 4, demon: 4, traveller: 2 }, fullTarget)).toEqual([])
})

test('orderIds puts Travellers after the Demons', () => {
  expect(orderIds([id('scapegoat'), id('imp'), id('chef')])).toEqual(['chef', 'imp', 'scapegoat'])
})

describe('importText', () => {
  test('a good file becomes a script, an official character written in full kept as its id', () => {
    const text = JSON.stringify([{ id: '_meta', name: 'Mine' }, { id: 'imp', name: 'Imp', team: 'demon', ability: '...' }, 'chef', 'Fortune_Teller', 'spy', 'butler'])
    const read = importText(text)
    expect('script' in read && read.script.items).toEqual([{ id: '_meta', name: 'Mine' }, 'imp', 'chef', 'fortuneteller', 'spy', 'butler'])
  })

  test('every problem is reported, and text that is not JSON says so', () => {
    expect(importText('{')).toEqual({ errors: ['not JSON'] })
    const read = importText(JSON.stringify([7, 'imp', { id: 'x', name: 'X' }]))
    expect('errors' in read && read.errors.length).toBe(3)
  })

  test('the file\'s own text pasted where a link goes reads as the file', async () => {
    const text = JSON.stringify([{ id: '_meta', name: 'Mine' }, 'imp', 'chef', 'spy', 'butler', 'monk'])
    expect(await importLink(`  ${text}\n`)).toEqual(importText(text))
    expect(await importLink('not a script')).toBe('none')
  })

  test('a short link reads the file the site keeps, and says why when it cannot', async () => {
    const text = JSON.stringify([{ id: '_meta', name: 'Mine' }, 'imp', 'chef', 'spy', 'butler', 'monk'])
    const asked: string[] = []
    const site = (answer: Response | Error) => vi.stubGlobal('fetch', async (url: string) => {
      asked.push(url)
      if (answer instanceof Error) throw answer
      return answer.clone()
    })
    try {
      site(new Response(text))
      expect(await importLink('https://botcgrim.cyclingbyte.de/scripts#s=K7M2XQ9R')).toEqual(importText(text))
      expect(await importLink('Our next game: https://botcgrim.cyclingbyte.de/scripts#s=K7M2XQ9R. See you there')).toEqual(importText(text))
      expect(asked).toEqual(['/api/scripts/K7M2XQ9R', '/api/scripts/K7M2XQ9R'])
      const link = 'https://botcgrim.cyclingbyte.de/scripts#s=K7M2XQ9R'
      site(new Response(null, { status: 404 }))
      expect(await importLink(link)).toBe('gone')
      site(new TypeError('offline'))
      expect(await importLink(link)).toBe('offline')
      site(new Response(null, { status: 500 }))
      expect(await importLink(link)).toBe('failed')
      site(new Response('not a script'))
      expect(await importLink(link)).toEqual({ errors: ['not JSON'] })
      // A code alone is not a link, and nothing but a link asks the site anything.
      asked.length = 0
      expect(await importLink('K7M2XQ9R')).toBe('none')
      expect(asked).toEqual([])
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

test('fileName is the slug of the name', () => {
  expect(fileName('Sects & Violets')).toBe('sects-violets.json')
  expect(fileName('Élan nocturne')).toBe('elan-nocturne.json')
  expect(fileName('   ')).toBe('script.json')
})

describe('the picker search', () => {
  const fortuneTeller = { name: 'Voyante', englishName: 'Fortune Teller' }

  test('finds a character by its name or its English name, ignoring case and accents', () => {
    expect(matchesSearch({ name: 'Légionnaire', englishName: 'Legion' }, 'LEGIONN')).toBe(true)
    expect(matchesSearch(fortuneTeller, 'voy')).toBe(true)
    expect(matchesSearch(fortuneTeller, 'teller')).toBe(true)
    expect(matchesSearch(fortuneTeller, 'imp')).toBe(false)
  })

  test('every word must match, and an empty query matches everyone', () => {
    expect(matchesSearch(fortuneTeller, ' fortune  tel ')).toBe(true)
    expect(matchesSearch(fortuneTeller, 'fortune imp')).toBe(false)
    expect(matchesSearch(fortuneTeller, '   ')).toBe(true)
  })

  const english = everyCharacter('en')
  const ids = (query: string, roster = english) => searchCharacters(roster, query).shown.map(c => c.id)

  test('lists the name matches first, then the characters whose ability holds every word', () => {
    const found = ids('poison')
    expect(found[0]).toBe('poisoner')
    expect(found.length).toBeGreaterThan(1)
    const rest = english.filter(c => c.id !== 'poisoner' && c.ability.toLowerCase().includes('poison')).map(c => c.id)
    expect(found.slice(1)).toEqual(rest)
    // A word can come from the name and another from the ability.
    expect(ids('poisoner tomorrow')).toEqual(['poisoner'])
  })

  test('one or two letters match names only', () => {
    expect(ids('po')).toEqual(english.filter(c => matchesSearch(c, 'po')).map(c => c.id))
    expect(ids(' p ')).toEqual(english.filter(c => matchesSearch(c, 'p')).map(c => c.id))
    expect(ids('dr')).toEqual(english.filter(c => matchesSearch(c, 'dr')).map(c => c.id))
    expect(ids('dru').length).toBeGreaterThan(english.filter(c => matchesSearch(c, 'dru')).length)
  })

  test('folds case and accents in abilities too', () => {
    const roster = [
      { id: 'a', name: 'Chef', englishName: 'Chef', ability: 'Tu apprends combien de paires de joueurs Maléfiques il y a.' },
      { id: 'b', name: 'Baker', englishName: 'Baker', ability: 'Nothing here.' },
    ]
    expect(searchCharacters(roster, 'MALEFIQUES').shown.map(c => c.id)).toEqual(['a'])
  })

  test('the English name still matches in another locale', () => {
    expect(ids('fortune teller', everyCharacter('fr'))[0]).toBe('fortuneteller')
  })

  test('Enter takes the one name match, else the one result, else nothing', () => {
    const pick = (query: string) => searchPick(searchCharacters(english, query))?.id
    expect(pick('chef')).toBe('chef')
    expect(pick('poisoner')).toBe('poisoner')
    expect(pick('librarian')).toBeUndefined() // the Librarian and Hell's Librarian
    expect(pick('po')).toBeUndefined()
    const abilityOnly = searchCharacters([{ id: 'a', name: 'Chef', englishName: 'Chef', ability: 'Learn pairs.' }], 'pairs')
    expect(searchPick(abilityOnly)?.id).toBe('a')
  })

  test('every official name typed in full adds that character, unless it is part of another name', () => {
    for (const c of english) {
      const named = english.filter(other => matchesSearch(other, c.englishName))
      expect(searchPick(searchCharacters(english, c.englishName))?.id).toBe(named.length === 1 ? c.id : undefined)
    }
  })
})
