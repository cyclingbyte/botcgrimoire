# CI

What the checks cover, what they miss, and how the site is served.

## Current checks

The [workflow](../.github/workflows/ci.yml) runs on every pull request, on every push to `cb_main` or `main`
that changes more than Markdown or the license, and when started by hand. It uses the Node version
in [.nvmrc](../.nvmrc) and a clean install. `npm run verify` runs the lot:

- Types and lint: `npm run typecheck` and `npm run lint`, which also enforces the import layers.
  The typecheck covers the server in `server/` against Node's types.
- Unit tests: `npm test` covers content, the engine, saved games, the UI and features, the locale
  rules [Content](content.md#ui-strings) lists included.
- Generated files: `npm run content -- --check` makes sure they're up to date.
- Links: `node tools/check-links.mjs` checks every relative link and `#anchor` in the Markdown.
- Art: `node tools/normalize-character-art.mjs --check` and its unit test make sure no character
  icon keeps empty edges, and `node tools/fit-evil-tint.mjs --check` that the homebrew evil tint
  was learned from the art in the tree.
- Build: `npm run build` exports the site and its service worker. After changing `app.json` or
  `metro.config.js`, export once with `npx expo export --platform web --clear`, since Metro's cache
  doesn't notice those.
- Offline: `npm run test:pwa` checks the manifest, icons, sharing and search tags and font
  preloads, then runs the service worker in a simulated browser: offline routes, updates, failed
  downloads, and the API always left to the network.
- Browser: `npm run test:browser` drives Chromium through the real export, one case per risk the
  other checks can't reach: offline use, a full game to Replay, phone layout and keyboard, long
  translated labels, scripts across devices by a link the site keeps and by an older one that carries
  the script, two windows on one game, a town shared with another browser through the relay, what a
  printed sheet shows. The tests run the export on the real server; `npm start` has no relay, so
  to try sharing by hand, run `npm run build`, then `npm run serve`. The browser tests start the
  bundled server, so after changing `server/` run `npm run build:server` first.
  Each page waits for React to hydrate first ([UI](ui.md#the-device)), or a check could pass on the
  static export instead of the app.

While working, `npm run check` is the quick loop: links, generated files, types, lint and unit
tests. Before a pull request, run `npm run verify`. A change to Markdown alone only needs
`node tools/check-links.mjs`.

Install the test browser once with `npx playwright install --only-shell chromium` (on Linux,
`npx playwright install-deps chromium` adds its libraries). The browser tests use port 4173, so keep
it free.

For a second browser, install WebKit once with `npx playwright install webkit` and run
`npm run test:webkit` after a build. It runs the History, Undo and two-window tests
against the same export, including phone layouts and touch input. It uses the same port as the
Chromium run, so run them in turn.

[Dependabot](../.github/dependabot.yml) proposes new major versions of the workflow's actions once a
month. Its version updates leave npm alone: Expo's packages move together and get upgraded by hand.
Its security updates are a repository setting, not that file, so an advisory on an npm package still
opens a pull request, and its lockfile change is reviewed like any code that ends up on the
server.
When a fix sits outside the range a package asks for, `overrides` in `package.json` forces it for
that one parent. `@expo/fingerprint` gets minimatch 11, past an advisory its own `^10` range can't
reach: it only fingerprints native builds, never runs in a web export, and builds its matchers with
an API minimatch 11 kept. Drop the entry once Expo's own range allows a fixed minimatch.

## Serving

One Node process ([server](../server/main.ts)) serves the export and, under `/api/`, the shared
town's relay and the short script links. `npm run build` writes the site to `dist/` and bundles
the server with its one dependency into `build/server.cjs`, which runs without `node_modules`.
`npm run serve` starts it.

It reads its settings from the environment: `PORT` (3000), `HOST`, `DIST` (`dist`), `DATA_DIR`
(`data`, where `library.db` and `towns.db` live), and `TRUST_PROXY=1` behind a reverse proxy, so
limits count the caller's address and not the proxy's. `DEPOSITS_PER_MINUTE` and
`READS_PER_MINUTE` change the limits per address. It writes no access log.

The server reads `dist/` into memory when it starts, so restart it after a build. `public/_redirects`
and `public/_headers` hold the rules for addresses and response headers, each with its reasons.

Two exports of the same sources are identical, so a release that changes nothing the app bundles
leaves installed apps alone. The build step logs the precache version, and Settings shows its
first seven characters, so a bug report's version names the build it came from. A commit hash
would not do: it would change the bundle on every push.

## Deploy

The site runs as one container behind a Traefik that is already there, with its databases on the
`data` volume. It needs Docker Engine 25 or later with the Compose plugin. The image is built on
the server, which takes about 2 GB of free memory, or swap. Nothing deploys it from CI: on the
server, in a checkout of the repository,

```bash
git pull && docker compose build --pull && docker compose up -d && docker image prune -f
```

builds the image on a fresh Node base image, replaces the container and drops the old image.
Docker's build cache grows with each build; `docker builder prune` empties it. Screens sharing a
town reconnect by themselves.

To go back, check out an earlier commit that has `compose.yaml` and run
`docker compose up -d --build`. Switch back to the branch before the next update, since `git pull`
does nothing on a checked-out commit.

The first time, the domain's DNS must point at the server, and `.env`, copied from
[.env.example](../.env.example), must name the site in `DOMAIN`, which has no default. It also
names Traefik's network and certificate resolver where they differ from the defaults in
[compose.yaml](../compose.yaml). Redirecting
plain HTTP to HTTPS is Traefik's own setting. The [Dockerfile](../Dockerfile) runs no package's
install script, and the running image holds the exported site and the bundled server alone.

The server trusts the last address in `X-Forwarded-For`, which Traefik writes. So no port is
published, and everything on Traefik's network is trusted. A CDN or a second proxy in front of
Traefik is not supported: the server would count its address, not the caller's. The same happens
to IPv6 visitors if Docker cannot pass their addresses to Traefik, so publish an AAAA record only
once Traefik's log shows real IPv6 addresses.

## The Android app

`npm run build:android` builds the site and copies it into the Android project, which Android
Studio or `./gradlew` in `android/` then builds. Nothing in CI builds it. The app asks the site
named in [server.ts](../src/store/server.ts), so the site must run a server that knows the app:
one from the same release or later. Installed apps update when their owner updates them, so the
server keeps understanding their requests.

For the site's links to open in the app, Android fetches `/.well-known/assetlinks.json` when the
app is installed, and the server answers it from `ANDROID_CERT_SHA256` in `.env`: the SHA-256 of
each certificate that signs the app, separated by commas. For a debug build,
`keytool -list -v -keystore ~/.android/debug.keystore -storepass android` prints it. For an app
from the Play Store it is the app signing key's, shown in Play Console. After installing,
`adb shell pm get-app-links de.cyclingbyte.botcgrim` should say `verified`.

The app keeps saved games under its page's address, `https://localhost`. Changing it in
[capacitor.config.ts](../capacitor.config.ts) would lose them on every installed phone.

## Backups

The shared scripts are the one thing worth keeping: a town lasts an evening.
[deploy/backup.sh](../deploy/backup.sh) copies them to `BACKUP_DIR` and deletes copies before they
are 14 days old, which [PRIVACY.md](../PRIVACY.md) promises. Run it daily from cron, have cron
mail its output to someone, since a failed backup is otherwise silent, and copy that folder off
the server without keeping files longer than it does. The shared scripts can grow to 3 GB, so
`BACKUP_DIR` to fourteen times that.

Restoring a copy also brings back the scripts deleted since it was made. To restore one:

```bash
docker compose stop app
docker compose run --rm --no-deps -T app sh -c 'rm -f /data/library.db-wal /data/library.db-shm && cat > /data/library.db' < backups/library-YYYY-MM-DD.db
docker compose up -d
```

## What the checks miss


- Nothing builds or runs the Android app. A browser test stands in for its native side.
- Nothing builds the Docker image or reads `compose.yaml` before it reaches the server.
- CI runs Chromium. The separate WebKit run covers a subset of those tests.
  Safari, a real phone keyboard, the QR scanner and sharing still need a manual try. The print
  tests check the A4 preview, including long scripts and night orders. Check page breaks and
  margins in the printer's output by hand.
- After an Expo upgrade, export twice with `--clear` and compare with `diff -r`: nothing checks that
  two builds still match.
- Green means the app records what the Storyteller enters. It says nothing about rulings.
- Upstream changes are checked by hand with `node tools/sync-upstream.mjs --check`.
