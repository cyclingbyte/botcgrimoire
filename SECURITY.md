# Security

BotC Grimoire runs in the browser, with no account, no third-party script and no cookie. Games,
scripts, homebrew characters and settings stay in the browser's storage on the device.
botcgrim.cyclingbyte.de serves static files, and runs server code for two things only, both started by the
Storyteller:

- Sharing the town sends the board as the table may see it through a relay to the screens that
  follow it. The relay forgets a town nobody pushes to for 12 hours.
- Opening Share on a custom script stores that script file, with its images, on the site, and
  gives its link. Anyone who has the link can read it. The device that made it can delete it,
  and it is forgotten 90 days after it was last opened.

A script's file, exported from the device, goes through no server of ours.

## Reporting a vulnerability

Report it privately, not in a public issue: use
[Report a vulnerability](https://github.com/cyclingbyte/botcgrimoire/security/advisories/new) on the
repository's Security tab, or write to `botcgrim@cyclingbyte.de`. Say what an attacker could do
and how to reproduce it, for example with the script file, link or QR code that triggers it.

Only the current version is supported. Fixes land on `cb_main` and reach the site with its next
release, which an app installed from the browser takes at its next update check. The Android app
gets them when its owner installs a new version.
