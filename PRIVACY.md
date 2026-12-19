# Privacy

BotC Grimoire keeps your games on your device. It counts nothing about how you use it and sends
nothing about you on its own.

## What stays on the device

Games, scripts, homebrew characters, notes and settings stay in the browser's storage on your
device, and a game never needs the network.

The Android app's data can also be part of the phone's own backup, to your Google account if you
have that switched on in Android.

## What you can send

A Storyteller can choose to send two things: sharing the town, so other screens follow the game,
and a custom script's short link. [SECURITY.md](SECURITY.md) and
[docs/model.md](docs/model.md#the-shared-town) say what each one sends and how long it is kept.

Your IP address reaches the site's server, as with any request on the web. The server uses it,
in memory, to count requests and open connections and turn away too many. It writes no access
log. The app loads no third-party script and sets no cookie.

A shared script stays on the server until the device that made it deletes it, or for 90 days after
it was last opened. A backup of the shared scripts may hold a deleted one for up to 14 days more,
and restoring a backup after a failure can bring such a script back. A shared town is forgotten
when the Storyteller stops sharing it, or 12 hours after their device was last connected.

In the Android app, sharing goes to the same server, and the camera is used only while you scan a
script's QR code: the picture never leaves the phone.

## Contact

Write to `botcgrim@cyclingbyte.de` with a question about this page.
