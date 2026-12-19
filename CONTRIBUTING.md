# Contributing

Thanks for wanting to help. BotC Grimoire is a grimoire for in-person Blood on the Clocktower
games: the Storyteller makes every call, and the app keeps the board. A good change makes that board
faster, clearer or more reliable to run.

## What fits

These limits come from The Pandemonium Institute's
[Community Created Content Policy](https://bloodontheclocktower.com/pages/community-created-content-policy),
so a pull request that crosses one won't be merged.

- No character automation: no resolving abilities, filtering legal targets, working out
  information, automatic deaths, expiring reminders or detecting a winner. The Storyteller rules on
  all of that. [docs/model.md](docs/model.md#character-support) says what character support can
  include.
- Free and non-commercial: no ads, paid features or sponsorship placements. The one exception is
  the voluntary tip link in About, which names no price and shows nowhere else in the app, and the
  repository's Sponsor button.
- One web app: it installs from the browser, and the Android app is the same export inside
  Capacitor. No feature is written twice for it.
- Clearly unofficial: nothing that could pass for a TPI product.
- Offline and private: a game never needs the network, so no requests to other sites and no
  external scripts. The app talks only to its own server, to share the town or a script when the
  Storyteller starts it, as [PRIVACY.md](PRIVACY.md) says. Usage counting, analytics, an
  identifier or a cookie won't be merged.

Open an issue first for a bigger change, a new dependency, font or large image, or anything that
touches the lockfile or `.github/workflows/`. Those end up on the server, so they get a closer
look.

## Game content and translations

Character data, ability text, game translations and official art come from TPI and are synced with
`node tools/sync-upstream.mjs`. Don't edit them by hand. A wrong character name or ability in
another language gets fixed in TPI's [translation project](https://translation.botc.app), and the
app picks it up at the next sync.

The app's own text lives in `src/content/locales/`, one folder per language, with English as the
reference. The tests check a few things:

- Every language has exactly the same keys as English, so a new string needs a value in each one.
  If you can't write some of them, say which in the pull request.
- A plural has exactly the forms its language's plural rule picks, plus `other`.
- No em or en dashes in strings: use a comma, colon or period.
- The browser tests find buttons by their English labels. If you reword one, search
  `tools/browser/` for the old text and update it too.

[docs/content.md](docs/content.md#ui-strings) has the details, including how to add a language.

## What's new

Home has a What's new page that tells players and Storytellers what changed. A change worth telling
them about adds its line in the same pull request: something new they can do, a screen they use
often that works differently, a bug they may have hit. Keep it to those, a few lines a week rather
than one per pull request. A small polish, a rename, a refactor, a test, the docs or CI adds
nothing, and neither does a change that only finishes one already listed.

The lines live in `src/content/locales/<tag>/news.json`, one per change, keyed by the day it goes
live, its kind and a short name: `"2026-12-05.new.longPress"`. The kind is one of three:

- `new`: something you could not do before.
- `better`: something that already existed and now works or reads better.
- `fix`: something that went wrong and no longer does.

Put the line at the top of the file, under today's date, or start a new date there. Write it in
English, then in every other language with that language's own labels, as any other string: key
parity tests hold each `news.json` to the English one.
[docs/content.md](docs/content.md#whats-new) has the format.

How to write the line:

- **Write for someone who plays, not someone who codes.** Say what they see or can do now, never how
  it was built: no component, file, function or pull request names.
- **Use the game's words and the app's own labels.** Storyteller, player, seat, token, reminder,
  night, nomination, vote, execution, on the block, script. Name a control as it reads on screen,
  such as Share the town or Hand up, and use the same words the language's other files use.
- **Start with where it happens** when that helps: On a phone, End of day, Settings, About.
- **A fix says what works now.** The page already heads it Fixed, so write "A game's play time is
  kept when the app is closed", not "Fixed: play time lost" or what the bug was in code.
- **One change, one or two short sentences**, under 160 characters in English, in the present
  tense. No dashes, exclamation marks or selling words such as easily, seamless or powerful.

| Kind | Write | Not |
| --- | --- | --- |
| `new` | On a phone or tablet, a long press on a character's token opens its reminders. | Add a hold grab to useBoardDrag that opens the reminder drawer. |
| `new` | Share the town: players follow the game on their own phone from a code or a QR code. | Online mode via a WebSocket relay. |
| `better` | End of day: Start night 2 with two short keys, No execution or Execute the player on the block. | Refactor the day footer into two buttons. |
| `fix` | The board no longer slides sideways on a phone. | Fixed overflow-x on body. |
| `fix` | A change made just before the page reloads is no longer lost. | IndexedDB writes now commit their own transaction. |

## Making a change

Use the Node version in `.nvmrc` (`nvm use` picks it up), then:

```sh
npm ci
npm start
```

`npm ci` prints a few warnings you can ignore. Don't run `npm audit fix --force`: it would
downgrade Expo, whose packages get upgraded together by hand.

- `npm run check` is the quick loop, about a minute: links, generated files, types, lint and unit
  tests.
- `npm run verify` is the full run before a pull request, about five minutes: it also builds the
  site and tests it offline and in a browser. Install that browser once with
  `npx playwright install --only-shell chromium`.

[The docs](docs/README.md) explain how the app is built, and [docs/ci.md](docs/ci.md#current-checks)
says what each check covers.

Whatever tools you use, you're the author of what you send. Read the whole diff, keep it to the
problem, and try the change yourself in the app, at phone width if it touches a screen. Saved games
must stay readable after your change, as [docs/store.md](docs/store.md#versions-and-migrations)
explains.

## Pull requests

Fork the repository, work on a branch and open the pull request against `main`. Keep it to one
change, with a [conventional commit](https://www.conventionalcommits.org) title such as
`fix(board): the seat sheet no longer swallows the first tap`, and say what was wrong, then what
you changed. A change worth telling players about carries its [What's new](#whats-new) line. For a UI change, attach before and after screenshots to the pull request rather than
committing them. The [template](.github/pull_request_template.md) walks you through it.

Bugs and ideas go through the [issue forms](https://github.com/btroussel/botcgrimoire/issues/new/choose).
Report a security issue privately, as [SECURITY.md](SECURITY.md) describes.

## License

Your contribution is licensed under the [MIT license](LICENSE), like the rest of the code. Game
content stays TPI's, as the [README](README.md#licensing) explains.
