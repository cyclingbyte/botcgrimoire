# BotC Grimoire: assets

The app bundles the art and data it needs at the table. The script schema, upstream's English
translation and the logo drawings are build inputs. Upstream files keep their published names
unless a line says otherwise.

- [upstream.json](upstream.json): the ref and pinned commit of each upstream repository, and the
  game translations taken. `node tools/sync-upstream.mjs` writes it
  ([Tools](../tools/README.md) says how).
- [data/raw](data/raw): the official game data in `release/` (`roles`, `jinxes`, `nightsheet`) from
  [botc-release](https://github.com/ThePandemoniumInstitute/botc-release) `resources/data/`, and the
  translations in `translations/game/` from
  [botc-translations](https://github.com/ThePandemoniumInstitute/botc-translations) `game/`.
  Verbatim except the character flavor text, which no screen shows and the sync leaves out.
- [schema](schema): the official custom-script schema, botc-release's `script-schema.json`, saved as
  `script.schema.json`.
- [fonts](fonts): Atkinson Hyperlegible (400, 700) and Grenze (500, 600, 700) from Google Fonts
  (SIL Open Font License 1.1), converted losslessly to WOFF2.

## Art

### Official art from The Pandemonium Institute

- [art/characters](art/characters): character icons from botc-release `resources/characters/`, one
  folder per edition, with good (`_g`) and evil (`_e`) tints where upstream draws them. `generic/`
  holds upstream's team icons, for a seat with no art of its own. The sync crops their transparent
  edges, as [Character art](../docs/content.md#character-art) describes.
- [art/editions](art/editions): edition and custom-script logos from botc-release
  `resources/editions/<id>/logo.webp`, saved as `<id>.webp`.
- [art/community](art/community): the "Community Created Content" parchment from botc-release
  `resources/community/`, converted to WebP by hand. The sync skips it.
- [art/generic](art/generic): the night sheet markers (dusk, dawn, Minion info, Demon info), taken
  by hand from the official Blood on the Clocktower website. The sync skips them.

### Original art

- [art/tokens](art/tokens): token backgrounds, night, setup and count markers, and the back every
  role shares, `character_back.webp`, an original crescent engraving on the parchment disc.
- [art/village](art/village) holds the two panoramas Metro bundles. Home shows
  [the clocktower](art/village/clocktower.svg) and page headers use
  [the rooftops](art/village/rooftops.svg).
- [public/board](../public/board) holds the scenery used on Home, in menus and on the board.
  The village uses [its own skyline](../public/board/roofs.svg). The bell tower rises above
  [the street](../public/board/street.svg) in [the moonlight](../public/board/tower.svg).
  The woodland pairs [trees](../public/board/woodland.svg) with [lanterns](../public/board/lantern.svg).
  The sky needs to widen without stretching the drawings.
  Metro requires fixed image dimensions, so the browser loads these SVGs directly. The offline
  cache includes every layer.
- [public/print](../public/print) adapts the village and board illustrations to A4 headers,
  frames, reference sheets and illustrated backs. The preview uses the same SVGs offline.
- [art/paper](art/paper) contains the original SVG grain source (`grain.svg`) and its pre-rasterised 192px tile (`grain.png`) tiled over the paper and ink of the
  navigation pages, scripts and controls. The board keeps its AI-generated warm vellum texture.
- [art/velvet](art/velvet): AI-generated burgundy, forest, midnight and plum fabric textures, each
  cropped to cover the board or page. These WebPs are the only copies, so they are the sources.
- [art/velvet/bag.webp](art/velvet/bag.webp) and [art/velvet/drawstring.webp](art/velvet/drawstring.webp)
  form the draw bag. The shaded folds use grain from the burgundy velvet. The braided cord is a
  separate drawing so it stays gold in every colour.
- [art/logo](art/logo) holds the two SVG drawings of "Le beffroi".
- [public/icons](../public/icons) contains the [icons](#icons) drawn from that logo.

## Cover and board previews

These captures of the app include [official character art](../README.md#licensing). Use a
fictional game for both board images. Keep the game, player count and night in sync with
`home.boardAlt`, the description used by About and link previews in every language.

| Image | Where it appears | How to capture it |
| --- | --- | --- |
| [cover.jpg](../docs/cover.jpg) | Repository README only | Home's village, tokens and title, without the prompt or What's new. Keep it in `docs/` so it stays out of the offline download. |
| [share.jpg](../public/share.jpg) | README, About on Home and link previews | Trouble Brewing, ten players on Night 2, The bell tower. Open Other nights with In play selected. Capture at 1320 by 693 and export at 1200 by 630. |
| [search.jpg](../public/search.jpg) | Search results | Close the night sheet and capture the same game at 800 by 800. Export at 1200 by 1200 so the whole circle fits. |

Wait for the fonts and tokens to load and capture at double resolution before reducing the
images. Check that the phase and timer leave the last night step visible.
[Search and sharing](../docs/app.md#search-and-sharing) explains the two formats.

## Icons

[Le beffroi](art/logo/beffroi.svg) shows the village clocktower against the full moon.
The [favicon](art/logo/beffroi-favicon.svg) has thicker hands and fewer rooftops so the clock
stays legible at 16 pixels. Keep the two drawings in sync. After changing either, run
`node tools/build-icons.mjs` and `npm run build`. Browsers load the PNGs from `public/icons/`.

- `icon-192.png`, `icon-512.png`: the usual PWA icons. Search results use the 192 one
  ([App](../docs/app.md#search-and-sharing)).
- `icon-maskable-512.png` includes the extra sky outside the usual crop. The spire and windows
  fit inside the central safe circle, whose radius is 40% of the width.
- `apple-touch-icon.png`: 180px, without rounded corners baked in.
- `favicon.png`: 48px. Expo turns it into the 16, 32 and 48px `favicon.ico` through `web.favicon`
  in `app.json`.
