# ![BotC Grimoire](docs/cover.jpg)

BotC Grimoire is a digital grimoire for
[Blood on the Clocktower](https://bloodontheclocktower.com) Storytellers. Keep the seating circle,
character tokens, reminders and night order on one phone or tablet. You resolve abilities,
decide who dies and call the winner. The app records your choices.

Open [botcgrimoire.com](https://botcgrimoire.com) in your browser or
[install it for offline play](#playing-offline). You don't need an account.

This free, non-commercial fan project is unofficial. It is not affiliated with or endorsed by
The Pandemonium Institute.

## At the table

![Night 2 of Trouble Brewing with ten players around the bell tower and the night order open on the right](public/share.jpg)

In [Settings](https://botcgrimoire.com/settings), choose The village, The bell tower
(shown above) or The woodland. The same theme appears on Home, menus and the board.
You can turn background animations off while keeping the illustration.

- Run any edition or custom script, homebrew characters included, with up to twenty seats.
- Pass the phone around so each player can shake the bag and draw a token, or deal at random.
- Track characters, alignment, deaths, ghost votes, reminders and notes, plus Fabled, Loric and
  the Demon's bluffs.
- Open either night order beside the board. Tap a player's name to find their seat.
- Show a player an info card, their token or a written note.
- Time the discussion, record nominations and count votes. Replay the game from History.
- With a connection, share the town so players can follow along on their own screens.
- Write, save, import, share and print your own scripts.

It's available in English, French, German, Spanish (Spain and Latin America), Catalan, Polish,
Swedish, Finnish, Norwegian Bokmål, Hungarian, Russian, Japanese, Korean, Simplified Chinese and
Thai.

## Playing offline

Open the site once and leave it open for a minute so the offline copy can download. Use your
browser's install button or, on iPhone and iPad, choose Add to Home Screen from Safari's Share
menu. You can then run a whole game offline, including the illustrated backgrounds.

Updates arrive on their own when you're online, and your saved games stay. They live in your
browser, so clearing the site's data clears them too. The app counts nothing about how you use
it, as [PRIVACY.md](PRIVACY.md) says.

## Contributing

Found a bug or have an idea? [Open an issue](https://github.com/btroussel/botcgrimoire/issues/new/choose).
Pull requests are welcome too. A few easy ways in:

- Fix or improve the app's text in your language, in `src/content/locales/`. Character names and
  abilities come from the official [translation project](https://translation.botc.app), so fix
  those there.
- Make a screen nicer to use on a phone.
- Clear up something in the docs that confused you.

The one hard rule: the app never plays the game for the Storyteller, so no automating character
abilities. [CONTRIBUTING.md](CONTRIBUTING.md) has the rest, and [SECURITY.md](SECURITY.md) says how
to report a security issue privately.

## Running it locally

You need the Node version in `.nvmrc`. Then:

```sh
npm ci
npm start
```

`npm run check` runs the quick checks. To dig deeper, [the docs](docs/README.md) explain how the app
is built.

| Folder | What's in it |
| --- | --- |
| `src/` | The app itself |
| [`assets/`](assets/README.md) | Game data, fonts, token art, village panoramas and icon sources |
| `public/` | Board illustrations, app icons and images for search and sharing |
| `docs/` | How the app works and why |
| `tools/` | Build and maintenance scripts, listed in [tools/README.md](tools/README.md) |

## Data and art

Character data, game translations and character art come from The Pandemonium Institute's public
[botc-release](https://github.com/ThePandemoniumInstitute/botc-release) and
[botc-translations](https://github.com/ThePandemoniumInstitute/botc-translations) repositories,
bundled so a game never needs the internet. For rules and rulings, the
[official wiki](https://wiki.bloodontheclocktower.com) is the reference.

The village, the illustrated boards and the grimoire icon are original to this project.
[The UI guide](docs/ui.md#the-look) explains how they fit together.

## Licensing

The code and our own art are under the [MIT license](LICENSE). Blood on the Clocktower itself, its
name, art, ability text and other game content belong to The Pandemonium Institute (TPI), and the
MIT license doesn't cover them. That material lives in:

- `assets/data/raw/` and `assets/schema/`
- `assets/art/characters/`, `assets/art/editions/`, `assets/art/community/` and `assets/art/generic/`
- `src/content/generated/nightText.ts`
- The character art in `docs/cover.jpg`, `public/share.jpg` and `public/search.jpg`

Game text quoted in `src/content/locales/*/night.json` is theirs too, and
[assets/README.md](assets/README.md) lists where every file comes from. TPI shares this material for
community tools under its
[Community Created Content Policy](https://bloodontheclocktower.com/pages/community-created-content-policy),
which is why this project stays free, non-commercial and clearly unofficial.

## Support

BotC Grimoire is a fan project built in spare time. The best way to support Blood on the Clocktower is to
[buy a physical Grimoire](https://bloodontheclocktower.com/pages/buy) from The Pandemonium
Institute. If you would also like to thank the developer of this app, you can
[buy them a coffee on Ko-fi](https://ko-fi.com/btroussel). Nothing in the app depends on it.
