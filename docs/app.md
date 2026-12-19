# App: the manual Storyteller grimoire

This file owns what the Storyteller can do: screens, edits, what asks first, how features fit
together, offline use and language. [UI](ui.md) owns how it looks, [Engine](engine.md) what a
recorded edit means and [Store](store.md) how games are saved and replayed.

The app records, the Storyteller rules. During play nothing reads a character's ability: no
target is legal or illegal, no information is calculated, no death, win or other consequence is
inferred ([Model](model.md) says why). The optional setup shuffle is the one place that knows what
characters do, and only to pick a bag. Editions and custom scripts get the same manual board.

## Layers

Six folders under `src/` import downward only, and `eslint.config.js` checks it.

- `app/` imports `features/` and composes routes.
- `features/` imports `ui/`, `store/`, `engine/` and `content/`, never another feature.
- `ui/` imports `content/` for types, character records and art, never Engine or Store. Shared
  visual pieces receive data and callbacks; transient display state may live here.
- `store/` imports `engine/` and `content/`.
- `engine/` imports `content/` and reduces recorded edits without I/O.
- `content/` imports none of the higher layers.

A saved operation two features share belongs in Store, a shared visual interaction in UI. No
feature rebuilds a character-rules interpreter above the reducer. The game route hands the board
the setup and day windows, the day timer and the history window, so the board never imports those
features.

## Screens

| Route | Feature | What it is |
| --- | --- | --- |
| `/`, `/[lang]` | `home` | Resume or start a game, join a shared town, scripts, history, settings, What's new; `/fr` and the like for search, `?join` opens the window that asks for a town's code |
| `/new` | `setup` | Script, seat count and optional bag; `?script=` opens on that script's bag, `?from=` seats a finished game's players |
| `/game/[id]` | `board`, `setup`, `day` | The board; `?draw=` and `?discovery=` hold a player's turn, `?replay=history` a replay opened from History, `?replay=1` the board’s own replay, where the older `/game/[id]/history` address redirects, and `?view=spectator` the spectator view, `?view=player3` the view of the player in the third seat |
| `/history`, `/history/[id]` | `history` | Saved games, optionally one opened |
| `/scripts` | `scripts` | Read, compose, import, share and print scripts; homebrew characters; `?import=1` opens the import window, a `#s=` or `#script=` link opens its script |
| `/settings` | `settings` | Language, grimoire theme and background motion, feedback and About |
| `/town` | `board` | A shared town followed from another screen; `?code=` names it, and without one the screen is sent to Home, which asks for it |
| any other address | `shell` | Page not found, in the chosen language, with the way back to Home; Expo's `/_sitemap` shows it too |

## The Storyteller's path

The screen stays awake while a game is open.

### Setup

Pick an edition or a saved custom script, choose its roles and set one to twenty seats. Nothing
blocks a manual setup: no distribution, adjacency or disguise rule. Any character can repeat, and
the bag can hold fewer tokens than seats, or none. Fabled, Loric, Lil' Monsta and the Marionette
take no seat.

New game and the script library link to each other. New game lists the scripts as the library
does and, for a script it does not have, opens the library on its import window. The script
sheet starts a game on the script it shows, an edition or one saved on the device, straight on
its bag; a script from a link or a file is saved first. New game stays its own page because it is
walked at the table, two taps from Home to the bag, with nothing on it to compose or delete.

Shuffle is optional. From five to fifteen seats it starts from the standard team counts and
applies the setup changes of the characters it picks:

- Outsiders: Baron plus two, Fang Gu plus one, Vigormortis minus one if there is one, Godfather
  one either way, Balloonist zero or plus one, Hermit zero or minus one. Xaan, Atheist, Legion,
  Kazali and Lord of Typhon allow any count, and Xaan overrides the others.
- Companions: the Huntsman brings the Damsel, the Choirboy the King.
- Teams: the Summoner replaces the Demon with a Townsfolk, Lil' Monsta with an extra Minion, the
  Marionette its own seat with an extra Townsfolk. Atheist has no evil, Kazali no starting Minions, Lord of Typhon one more Minion. Legion flips
  the split, the usual evil count becoming the good players. Village Idiot comes in one to three
  copies.

A good character that changes the setup is picked as often as any other character of its team.

Above fifteen seats shuffle adds the script's Travellers; below five it just draws primary roles.
It never picks Fabled or Loric, leaves the Marionette out of Summoner and Lil' Monsta games, and
keeps the old selection when no bag fits. Other jinxes, alignments, seating and granted abilities
stay with the Storyteller, and setup notes flag the roles that need a decision.

The Drunk and Lunatic never see their own token. The bag gives the Drunk a Townsfolk not in play
to show, and the Lunatic a Demon in play, and no two disguises show the same character. While
choosing the characters, the Storyteller may pick what each disguise in the bag shows, under its
setup note: a Townsfolk not in the bag, or for the Lunatic any Demon. Left alone, the bag picks. The setup window offers no such choice: refilling the bag there keeps a
choice the new bag still leaves free, and the bag picks for any new disguise. The deal records the
disguise as a paper grimoire would ([Model](model.md#identity-survives-changes-to-the-ring)).

The Marionette must neighbor the Demon, and no draw can promise that. As in the paper rules, its
token stays out of the bag: selecting it adds a Townsfolk to the target, and the Marionette starts
off the ring like Lil' Monsta. After the deal the Storyteller puts Is The Marionette on a good
neighbor of the Demon and makes them evil, two ordinary board edits. Until then the off-ring token
and the first night's Marionette row are the reminder.

Open grimoire saves the game with every seat empty and the bag face down. In Let players draw,
players can shake the phone to mix the remaining tokens. Each player takes one by tapping it or pulling
it out of the bag. The Storyteller deals the drawn tokens after the last player. A refill
replaces only the face-down tokens, since a player who drew has seen theirs. Deal at random keeps
what players drew and spreads the rest. Dealt Minions and Demons start evil, everyone else good.

Discovery is for boards set by hand: each player in turn sees their token and its side, the shown
character when one is saved. A seat sitting as the token its player believes in shows that
token's side, so a Marionette sitting as the Chef sees a good Chef. A player may hold the device
on these screens, so they have no close control and the way back warns that it reveals everything.

Once a seat holds a character, the Setup window also lists what the first night wants out
before anyone wakes: the Demon's bluffs, from seven players, as a row that opens their drawer, and
each in-play character's reminders that its first-night text names (the Washerwoman's Townsfolk
and Wrong, the Fortune Teller's red herring), read from the upstream sheet, never written per
character. A reminder's tap puts the window aside for a seat pick and places it; one whose every
copy is out moves instead, as one undo. Each names the seats it lies on and greys out once out,
which shows the board and records nothing. Nothing is chosen for the Storyteller.

Start the first night is never blocked, whatever the bag, deal, bluffs or reminders.

### Board edits

The Storyteller adds, renames and removes seats, gives or clears characters, sets alignment and
life, spends and restores ghost votes, places reminders and notes, chooses bluffs and adds Fabled
and Loric. A seat's character comes from the script and its Travellers, an edition's own included.
Changing a character keeps its alignment. Alignment, life and ghost vote edits keep the seat menu
open for the next one. Removing a seat lives in the arrangement's seat menu, since it changes
the table rather than the game, and asks first. No board control edits a shown character
or an ability annotation: only the deal records the first, nothing records the second, and those
already saved stay readable.

Arrange the seats, in More, is where seats are added and the only way to move them. It turns the
whole ring one place at a time, so every player keeps their neighbours, or moves one seat: onto
another seat the two swap, into a gap the seat takes that place while the seats between close
up, and anywhere else on the board the token stays where it was let go. A seat moves with its
player, character, states and reminders. The order changes by `moveSeat` edits, a swap two of them
recorded as one action, so one undo puts the ring back as it was. Outside the arrangement nothing
moves a seat, so a layout cannot shift during play.

While the seats are arranged a tap on a seat opens its own menu: rename it, swap characters, move
it, or remove it. Swap characters trades two players' tokens and leaves both players seated, as
when a deal is put right or a Barber or Snake Charmer has acted. The character, the character the
player believes they are, its side and an Is The marker such as Is The Drunk go across; the name,
life, ghost vote and every other reminder stay with the player. It is `setCharacter`, `setShown`
and reminder moves recorded as one action, so one undo puts both back, and History tells it as one
line. Move picks the seat up for the next tap, which is how a keyboard or a screen reader arranges
the ring.

Letting a token go on the board lays the board out like the room, sofas and armchairs included: a
`placeSeat` edit records where it lies, as a share of the board, so the layout survives a turned
phone or another screen. Placing a seat never changes the order. Who sits next to whom, and so who
votes after whom, changes only by a swap or a gap, since a token dropped across a half-arranged
room would otherwise take its neighbours from wherever the others happen to be. Once the board is
laid out, a swap or a turn moves players between its spots, as on the circle, and a seat moved or
added into a gap sits between its new neighbours. Back to the circle, beside the turns, puts every
token back on the circle as one action.

A placed reminder or note moves to another seat by dragging it. The move is one action that takes
it off and places it again, with no new kind of edit, so one undo puts it back where it was.

Any seat, an empty one too, takes any reminder from the script or its loose characters, recorded
characters first, with no ability source to pick. The seat menu opens the reminder drawer, as does
the plus a mouse finds on a token's rim and, on touch, a long press on the token wherever a tap
would open its menu. A note needs text, and this game's notes come back
in the reminder drawer. Bluffs are up to three Townsfolk or Outsiders not in play, hidden below
seven players unless saved, since the Demon gets none there. Their drawer opens with the saved
bluffs ticked on its keys, or none, never a random draw that a hand pick would first have to undo.
A saved bluff that has since come into play keeps its key, still ticked, so showing the bluffs
again never quietly drops what the Demon was shown; only new picks and Shuffle keep to the
characters not in play.
The ticked keys are the picks, with a count beside Save for a pick scrolled out of view. With three
ticked the other keys dim, so a fourth is never taken in place of one unasked, and a swap is two
keys and Save. Shuffle fills what is missing and never replaces a hand pick, until three are ticked,
when it draws all three afresh. The drawer also shows them: Show saves the set on screen and opens the not-in-play card with
it, so the tray and the log hold the set the card came up with. The not-in-play phrase opens that
same drawer while no bluffs are saved, so there is one surface for the job, and there Show is the
drawer's leading button, since the Demon is awake and waiting for the card.

There is one card, and it is always its own editor: what the Storyteller sees on it is what the
player will read, so nothing separates filling a card from showing it. The card is words, tokens or
both. A tap on its words raises the device's keyboard, and its switch or a tap on a token raises
the token keys, where a second tap on a key takes its token back off. It takes any number of
tokens, so the tokens alone, which the night sheet asks for more often than any info token, are the
card with no words. A tap on the felt, or on the keyboard that is up, puts the keyboards away
before the device is turned to the player. The cross closes the card on a tap.

Show a card opens the card blank, with neither keyboard up, so everything it offers is in view.
While it is empty and at rest it offers first the answers a night asks for most after tokens, each
one tap: Yes and No, then the counts 0 to 5. A larger number is typed. Under them it offers, one
line each, the official phrases in the order a first night uses them, This is the Demon, These are
your Minions, These characters are not in play and This character selected you, then the script's
own character cards ([Content](content.md#homebrew-characters)). Picking one only writes the card,
in capitals for a word or an official phrase as the printed info tokens are, and it can still be
changed. The not-in-play phrase writes the saved bluffs under its words, and This character
selected you brings up the token keys, since it is about a character. Nothing is kept from one
card to the next. The prompt to write shows only on the empty card at rest and while the letters
are up, so a card of tokens alone never shows it to the player.

You are and This player is start from a seat's menu, under Show a card, and from nowhere else: each
is about one player, and the seat is that player. So showing a card never puts the ring in a pick.
They open the same card with their words and their token written, and what makes each safe there,
the side You are tells and the name under This player is.

Only You are tells a side, as the official app sends one with a thumb. It starts from the
character its player believes and shows the side they believe, read from the board, so a side
change is recorded before the card goes out. Every other card keeps each token in its team's
colours, as the printed token is, so no card tells one player another's side. This player is
starts from the seat's character, or from nothing on a disguised seat, where the token keys come
up for the Storyteller to type it: the Demon must learn a real Marionette or Lunatic, but a Drunk's
real token must never go out on a hasty tap.

The Storyteller can change any card's words and characters, since a poisoned player may be shown
something false. The keys are the whole script, since a Lunatic may be shown any good characters.
Changing the not-in-play card changes only what this card shows, never the saved bluffs. A card's
tokens leave out the night and reminder marks, as the setup reveal does. Showing a card records
nothing.

The character and night references open from the board's edge. Whether they are open is a
display choice, never a game event ([UI](ui.md#the-board)). The character reference opens on the
whole script, since a bluff is looked up as often as a seat, and can be narrowed to what is in
play, counted as the nights count it. Each character names the players who hold it.

### Night

The night references follow the bundled night order and show what is in play by default, dead
seats, loose characters and recorded characters off the script included, or the whole script.
Below seven players, Travellers not counted, the Minion and Demon info rows drop out; an empty
seat counts as a player. There is no checklist: reading a row records nothing. The wash on the
row being read is a display choice like the filter, never saved. Each sheet keeps its own, and a
new phase clears the nights' rows, since a place in one night says nothing about the next.
On the live board a tap on a player's name in the night order closes the drawer and focuses
their token. Finding a seat opens no menu and records nothing.

Start the day is the second tap on the plaque, under the night's deaths: every player alive when
the night began and dead now, so the Storyteller reads them out before confirming. It reads the
recorded edits only, so a death taken back during the night is not listed and nothing is inferred.

### Day

The upper part of the plaque opens the day window, where the Storyteller can set or reset the
discussion timer. Tapping the countdown itself starts, pauses or resumes it. At zero that same
tap starts another 15 seconds. A nomination pauses the countdown by default. The Storyteller
resumes it when discussion starts again.

Nominate a player in the nominator's seat menu, then tap the nominee, who may be the nominator
themselves; a tap off the seats lets it go. A tap on another seat while a menu is open only moves
the menu, so a day edit never records a nomination by accident. Nothing
limits who nominates or is nominated, or how often: the day's list shows who already has, and the
Storyteller rules on a second nomination, as a Banshee or Riot allows.

The vote is counted round the ring as the Storyteller says it out loud: from the seat after the
nominee, clockwise, with the nominee last. Two keys answer for the seat being asked, No hand and
Hand up, and each moves the count to the next seat. A tap on a token answers too. On the seat
being asked, or one further round, it raises that hand and moves the count past it, and the seats
it jumped kept their hands down. On a seat the count has passed it only corrects that hand. There
is no countdown, and a dead player with no ghost vote left still votes, as a Voudon allows. The
threshold shown is the larger of half the living players, rounded up, and one more than the day's
best tally, with a tie once that tally reaches the minimum. It counts living Travellers and adjusts
for no character.

The nominee's answer closes the vote, with nothing to confirm. The tally is recorded and each dead
voter who held a ghost vote spends it. The skull follows the tally: onto the nominee when it
reaches the threshold, off the board when it ties the day's best, and left where it was otherwise.
The skull is a mark, never an execution, and the count adjusts for no character. So when the
skull has just landed the result offers Undo block change, which puts it back and keeps the
vote, for the day an ability overrules the count. Undo takes back one answer at a time, a hand
kept down like one raised, and undoing the nominee's reopens the count where it stood. Escape closes a
count early, and the seats it had not reached kept their hands down. Cancelling a nomination gives
back the ghost votes it spent. The browser tab remembers an open nomination, so a reload reopens it
on the seat it had reached.

With the skull on a player, the day ends with Execute or No execution. Execute records the
execution and that player's death and starts the night, one undo step; No execution only starts the
night. The app draws no line between an execution and a death: a player an execution spares, as a
Zombuul or Tea Lady can, is revived like any other correction. With nobody on the block the day
ends with Start the next night.

A Traveller's seat menu calls for their exile, which anyone may do, so it names no caller. The
exile opens the same vote, where every hand counts and none spends a ghost vote. Its threshold is
half the living players, rounded up, and it never sets or reaches the execution's threshold or the
block. It marks no one: the Storyteller records the death.

### Ending

End game asks who won, good or evil. The app never detects a win.

A finished game offers three things under the result: Play again, Replay and Home. Show a card, in
the toolbar and in a seat's menu, goes, since nothing is left to show, and Undo stays, the way back
from a wrong winner. More goes too, except where [the spectator view](#the-spectator-view) can be
opened in a second window or the town is shared: there it holds Share the town and the reveal,
and nothing else. Home leaves without asking, as there is nothing to resume. While a spectator
window is open on the game or the town is shared, a tap on a token shows it to the table before
it opens the seat's menu, as that section says.

Play again is how a group plays its next game without typing its names again. It opens New game
on the script list with the finished game's players in the seats, in the order they sat and as
many seats as they took, so the Storyteller picks a script and goes on as usual. A default name
is a place rather than a player, so it takes the number of its new seat, and a bigger table
numbers its extra seats. A shared town goes on to the new game ([The shared
town](#the-shared-town)). Nothing carries over from a game the Storyteller did not ask to repeat:
New game alone still starts every seat at its number.

### The spectator view

The spectator view is the town as the table may see it. It has one way in, Share the town in More
after History, whose window puts it on other devices ([the shared town](#the-shared-town)) and,
with Open a window, in a window of its own on this device, which the Storyteller drags to a screen
the table watches. That window needs no network. It keeps one name, so asking again, in this game
or the next, loads the game into the window already on that screen. Open a window shows only on a
device with a mouse or a trackpad: a device with a touch screen alone shows one page at a time,
and mirroring it would put the grimoire on the table's screen.

The view shows what [Model](model.md#the-spectator-view) allows: the seats as face-down tokens,
deaths and ghost votes, Travellers in grey, the day's nominations and the block, and the open count with its hands numbered as on the
Storyteller's screen and the votes it needs. The count is the one the Storyteller has open, from
the nomination until its result is put away, which their window tells the others on the device as it
changes. A death recorded at night shows once Start the day is tapped, the moment the Storyteller
reads the night's deaths out. Its plaque reads as the Storyteller's does: the phase, how long the
game has run, how many are alive and the discussion timer once it is started. Where a game this
size has bluffs, the Demon's Bluffs tray sits in its corner as three empty wells. Like the shared
town's page, it has Home in the Storyteller's top right corner and the Storyteller's reference at
the right edge, with the whole script and no In play filter. The window records
no play time itself, so the reading ticks on from the Storyteller's last save and stops when their
clock is paused.

After the ending the view shows the result over the same face-down tokens, the dead still dead
and the ghost votes where the game left them, and the Storyteller turns them up one at a time. While a spectator window is open on the game or the town is shared, each token not yet
shown wears the ring of a seat to tap next on the Storyteller's board, which stays in its colours,
and a line under the result says a tap reveals a token. A tap shows that token to the table,
with its side and the reminders beside it and never a note, and its ring goes; from then on a tap
opens the seat's menu as ever. The bluff tray wears the same rings while the bluffs the
Storyteller saved are still hidden, and a tap on it shows all three at once. Reveal all,
in the finished game's More, shows all that are left, bluffs included. With no spectator window open and nothing shared the finished board has no ring and no line, and a tap
opens the menu. The reveal is not an edit ([Model](model.md#the-spectator-view)).

The window follows the game as any other window of the app does, and edits nothing: its only
controls are Home and the reference, it records no play time and never writes, so it can never put an older copy back.

A player's view, at `?view=player1` for the first seat round the ring, is the spectator view with
that player's own token turned up as they believe it and a ring round their seat. No menu opens
it on the Storyteller's device, where a player has no use for it: a player's own device reaches
it through the shared town.

### The shared town

Share the town, in More, works on any device and puts the spectator view on other screens
([Model](model.md#the-shared-town)). The setup window offers it too, first, so the players can
take their seats on their phones before the tokens go out. Asking for its window is asking to share, so it opens on the
town's code with no step before it. It is turned to the table to be scanned, so it fills the screen
and the grimoire never shows around it: on the board's own sky and village, Join a town over a QR
code as large as the screen allows (beside the rest when the screen lies on its side), the code, Copy link, Open a window where a second
window can be had, how many screens are connected, the seats players hold with whether each is
connected and a way to free one, and Stop sharing. Stop sharing asks first by turning the window
into the question: the code struck through, how many screens lose the town, which seats are freed,
then Stop sharing and Keep sharing. Stopping closes the window. The
code is kept with the game on the device, so a reload or the next
evening shares under the same code and the players' screens follow on. Play again takes the town
on to the new game: the same code and link, each place keeping its seat, so a player's phone sits
them in the same place and each screen starts its grimoire of the town again. A seat held from a
phone that the board no longer has, removed or left over from a bigger table, is freed. The town is sent while the
board is open, whatever the Storyteller looks at in it, replay included: it always shows the game
as it stands. Leaving the board leaves the other screens on the last town they had.

Joining is the sharing window from the other side: Join a town, on Home, opens a window over Home
with the code to type, as large as the Storyteller's screen shows it, and Join. Case, spaces and
dashes in what is typed or pasted do not matter. It is not a page, since one field alone on a page
looked like no other screen of the app. `/town` with no code, or with one that is not a code, goes
to Home with that window open, and so does Type another code after a code no town has. The town
then takes that address's place, so Back from a town never reopens the window.

`/town` opens the town on any screen. A screen is asked once whether it holds a seat or only
watches, and it remembers the answer for that code. A seat is taken once. The chooser offers the
seats no screen holds, asks the name again before the token shows, with a field where the player
may type their own name for the seat, which renames it on the Storyteller's board. From then on
that screen has no way to another seat: a player who could change seats could look at every token in turn.
Only the Storyteller frees a seat, from the sharing window, and a screen that only watches may
still sit later. The page draws the town as the spectator window does, with the Storyteller's top
right corner holding Show a card and Home, and between them the seat chooser while the screen only
watches, and the Storyteller's reference at the right edge. The reference lists the whole script
with no In play filter, since nobody but the Storyteller knows what is in play, and names beside a
row only the seats that screen has seen turned up. A player who holds a seat sees their own token
with a ring round it.

The ring on that page is the player's own grimoire of the town, worked as the Storyteller works
the board: the same seat menu, character picker, reminder picker, notes, long press and drag. The
menu has every row but the death and the ghost vote, and the page has no arrangement, since the seats and their deaths
are the Storyteller's. It starts with every token face
down but the player's own. When the Storyteller adds, moves, renames, kills or revives a seat,
spends a ghost vote, turns a token up for everyone or moves the clock, the player's grimoire
follows; anything else the player set stays as they set it. All of it stays on that device. The
page connects again by itself after a drop and says so meanwhile.

The corner also holds the Storyteller's eye, Show a card, on every screen that follows a town. It
brings up the same card ([Board edits](#board-edits)) for that screen to show: a character chosen
at night turned to the Storyteller, or a token or a few words turned to another player in private.
It comes up blank with neither keyboard up, and takes typed words and the script's tokens as the
Storyteller's does. It offers nothing written: the answers, the official phrases and a script's
cards are the Storyteller's. Any token can go on it, so it proves nothing about the player holding
it. What is shown is never sent or kept.

## Saved games and replay

Every edit saves at once. Undo takes back the last action, whatever it was: an edit, a hand, a
phase, the deal or the ending, and stops at the table the game opened with. It is there for what
no other edit reaches, a phase begun too early or the wrong winner. There is no Redo: stepping
back and forth through a game is an easy way to lose track of it, so an undone action is made
again by hand. That makes a stray Undo costly, which is why the control stands apart from the
others ([UI](ui.md#the-board)). On a keyboard, Ctrl or Cmd with Z undoes, except in a text field
or under an open window. [Store](store.md#the-cursor) owns the operations.

History searches the saved games on this device by script, player, date or result. A game
resumes or replays in one tap from the list and opens on a page of its own, the place to read
or delete it. Game files import as JSON.

History tells what the Storyteller recorded in each phase, including deaths and revivals,
changes of character, side or name, arrivals, departures, nominations and votes. The time beside
a day or night is when it began, if recorded. A phase keeps the reminders and notes placed or
edited in it that were still on their seat when it ended. A reminder moved twice appears only
where it came to rest. A note keeps its wording at the end of each phase that changed it, and
the marks dealt before the first night stay with the player as they were at the deal.

On the saved game, tapping a player with entries shows their days and nights. The vote table
compares nominations across the whole game. It shows the recorded hands and ghost votes, and
keeps the Storyteller's tally even if it differs from the number of hands.

Each day or night listed on that page opens the replay at the start of the phase. Leaving
replay returns to where it opened, with the same filters. Playback starts only on request,
pauses for a manual step, a phase choice or the full account of a step, and stops at the last
step or when the replay goes out of view.

The same filters work on a game's page and on the board. A player keeps their entries through a
rename or a change of seat. A vote belongs to the nominator, nominee and everyone whose hand
stayed up. Filtering never changes the tally or hides the other voters. During a game, History in More
opens the same days and nights in a window over the board, the latest phase first, so who voted
yesterday is two taps away without leaving the game or showing a past board to mistake for the
live one. Until something is recorded there is nothing to open. Deleting a game asks first and is
permanent ([Store](store.md#where-it-lives)). Replay never changes the saved log
([Store](store.md#the-cursor)). The clock runs only while the live board is open and visible
([Store](store.md#recorded-time)).

## Scripts

The script sheet reads, composes, imports, shares and prints scripts ([UI](ui.md#the-script-sheet)).
Print previews the roles, the night reference or both, or pairs the roles with an illustrated
back. A logo or picture chosen in the preview lasts until it closes and leaves the script intact.
A custom script can use every character the app knows, homebrew ones included, listed in the
official order within each team, and up to ten homebrew rules ([Content](content.md#script-data)).
It can take any image as its logo, shown wherever the script is listed and on the games played on
it; removing the image brings the bundled custom logo back. An edition keeps its own logo, and a
copy of one starts with the custom logo, so a variant never passes for the official script.
Unsaved scripts and characters survive a reload or a closed tab ([Store](store.md#drafts)), and
leaving with changes asks first. Custom scripts live on the device
([Store](store.md#custom-scripts-and-settings)). An account may come later; nothing may assume it.

Most custom scripts are variants of another, so an edition or a saved script opens as a copy to
edit: every character its sheet shows, an edition's Travellers included, and a saved script's
homebrew records, rules and kept `_meta`. The copy is unsaved under the original's name marked as a
copy, and saving it adds a script beside the original. A script received and not yet saved has
no copy, since saving it is the first step.

Import takes a link, pasted JSON, a QR code or a file. A short link needs
the network to open; a link that carries the whole script, from this app or from the official
Script Tool, opens offline. An imported script opens unsaved, and
opening the same one twice keeps one copy. A different script under the name of a saved one,
case aside, is most often that script edited on another device: it offers Replace, which puts
it in the saved one's place (the most recently edited, if several share the name), beside Keep
both, which a phone puts in More. A script file carries no id that other tools keep, so the name is what matches. Games
played on the replaced script keep their own copy. The paste field and the scanner exist because on an
iPhone a tapped link opens in Safari, whose storage is not the installed app's.

Share opens on the script's link ([Model](model.md#short-script-links)): opening the window
deposits the script on the site, with nothing to press or read first, and shows a QR code, the
link, Copy the link and the share sheet. It opens on the same link from then on. Delete this
link ends the link for everyone, with the links made before the script was edited, and leaves a
Create the link button in its place. The link keeps the script's images, and an edited script
gets a link of its own. The link needs a connection, and without one the window says so over the
same button ([Store](store.md#script-links)). The file is always offered and needs none, and a
script with a logo or icons of its own also offers it to the share sheet where the browser can
share one.
The script editor has Share too: it saves the draft, since a link is made from a saved script,
and opens the saved script on the share window. On a phone it takes the toolbar title's place. A script still being written is handed between
a phone and a tablet as often as a finished one.
Editions have no Share, since every device already has them.

### Homebrew characters

A Storyteller can write their own characters, with art, reminders, a setup mark and night wakes. A
character can carry a second image for the side opposite its team, since the tint of the art is the
only mark of alignment on the board ([UI](ui.md#tokens-and-art)). Saving one updates the scripts
that carry it; games keep their own copy. A homebrew character on a script being composed opens from
its row, so a typo is fixed without leaving the script. Saving it there adds it to the
Storyteller's list under the same id. A character that came inside an imported script, or was
deleted from the list while a script kept it, then becomes theirs to use on every script.

A homebrew character can be jinxed with one other character, with a reason the Storyteller
writes. Opened from a script, the form offers that script's characters, since a jinx shows only
when both are on it; from the list, every character the app knows. The jinx shows wherever the
script's jinxes do, and an official jinx for the same pair is shown instead. A file can carry more
than one: the form edits the first and keeps the others.

Each night offers a few moments around its fixed points, on one rule: whatever makes a player
drunk or poisoned wakes before the characters it can disable, and information wakes after all of
it but before the Chambermaid and Mathematician, who count the night. The chosen moment names the two
steps it falls between. The Storyteller can also pick an exact place in the official order. Opened
from a script being composed, both read that script's own order, the one run at the table, and the
exact place also lists the script's other homebrew characters where they wake, so the Storyteller
sets the order between them. Tapping a row wakes the character directly under it. Choosing a moment
wakes it after the homebrew characters already given that moment, so they wake in the order they
were given it. Nothing orders them by team or ability.

## Search and sharing

Search engines ignore the browser's language, so each language has its own Home: English at the
root, the others at their lower-case locale tag, such as `/fr` or `/es-419`. Each Home is wholly
in its language and lists every Home as an `hreflang` alternate, the root as `x-default`. Every
other route is `noindex, follow`: they are working screens for games on one device. That is an
indexing rule, not access control. The sitemap lists every Home.

A visitor with no saved game gets a prompt that opens a short About card, which the button beside
Home's badge opens for anyone. The card is a native dialog, so its text stays in the exported page:
text nobody could open would count as hidden. It never opens by itself, since a dialog covering the
page on load counts against it on phones.
Home never redirects to match the visitor's language. Search results use the 192-pixel icon,
since they show a site icon only at a multiple of 48 pixels. [UI](ui.md#home) owns the look.

Each Home names `search.jpg` as its primary image. A square capture keeps the whole ring in the
thumbnail. Without it, search picked a blank token disc. Only crawlers need the square image,
so the offline download leaves it out.

Link previews and the About card on Home share the wide `share.jpg` and its translated
description. The card must open offline, so this image goes in the cache.
[Assets](../assets/README.md#cover-and-board-previews) describes how to refresh both captures.

Search shows one site name for every Home, the English one, so a language that names the app its
own way gives that name as an alternate.

## Attribution

The app is unofficial and non-commercial. The official Community Created Content badge ends Home
where it fits and always shows in About, in Settings. About states that the project is independent
of The Pandemonium Institute. The Credits drawer names Steven Medway and The Pandemonium
Institute as the owners of the game, its characters, art and ability text. It explains that the
MIT license covers the app's code and excludes official game content. About links directly to the
source repository on GitHub, even before the app knows its version.
The search text calls it an unofficial grimoire for games at a table, never a free app, so it
never reads as an alternative to the official one, and nothing mentions a price. About invites
players to buy a physical Grimoire from the official shop. A smaller link beside it lets players
buy the developer a coffee on Ko-fi. The coffee link appears only here and never during a game.
The contact address belongs to Feedback, apart from the notice that names The Pandemonium
Institute, so nobody takes it for theirs. [UI](ui.md#settings) owns the presentation.

## Feedback

Most Storytellers have no GitHub account, so feedback goes by email first: Send feedback opens the
device's mail app with a subject and, below room to write, one line with the app version, language,
browser and system by name, window size, and whether it is the installed app. The person reads it
before sending, so it stays a footnote rather than a form. Copy the address serves a device with no
mail app set up. Anyone with a GitHub account can open the bug form with the same facts filled in.
Feedback sends nothing itself and has no server for it. The person sees every word in their mail
app or on GitHub before it leaves, and nothing about a game goes with it.

The version is the build's own, as its service worker names it: the first seven characters of the
precache version, which changes exactly when the bundled files do. About shows it centred at its
foot. A page no worker controls yet, the very first load, has none, and the email leaves it out.

Home offers Feedback beside the badge and About to someone who has played, and opens Settings on
its group. Settings always has it.

## What's new

Home's top corner holds What's new: a window listing, newest day first, what changed for the people
who use the app, each day grouped as new, improved and fixed. It is out of Home's column, so it
costs no height at any window size, and a first visit's prompt takes the top of the screen instead.
It carries no unread mark: the page is there for whoever wants it.
The page is written for players and Storytellers, not developers, in every language, and holds only
the changes worth telling them, each added by its own pull request:
[Contributing](../CONTRIBUTING.md#whats-new) has the rules and [Content](content.md#whats-new) the format.

## Offline and installation

Everything a game needs is bundled, so after the first full download a game runs with no signal
and no account. Installing is left to the browser's own controls.

The app checks for an update on launch, when it becomes visible and every minute while visible.
A fully downloaded build waits, with no prompt, until a window of the app is hidden or not on a
game or a shared town, then takes over and refreshes every open window. Every edit is already saved, but a reload in
the middle of a game would close a card being shown to a player or an open sheet. A second window
open beside the game can still let the build in. A failed download keeps the current build.
[Store](store.md#offline-build-recovery) owns caches and recovery.

## The Android app

The Android app is the web export inside Capacitor, so it has the same screens and works offline
from the first start, with no service worker. Its page is its own, not the site's: sharing the town
and script links go to the site, and every link and QR code it shows is a web link that opens
anywhere. A link to the site's town or scripts page, tapped on a phone with the app, opens in the
app, closing any window that was open. The QR scanner is offered there too. Back closes the newest
window or step as it does in a browser, then goes back a page, then leaves the app. There is no
second window, so no spectator window.

What a browser does and Android's web view does not is not yet covered: saving a script or a game
as a file, and printing.

## Language

The language chosen in Settings wins on every screen, whatever the URL. On first use a translated
Home sets it; anywhere else, the root included, the browser's language does, or else English. That
first choice is saved, and only Settings changes it. Spanish outside Spain gets the Latin American
translation, any Norwegian Bokmål. Game text falls back to English where an upstream translation is
missing. [Content](content.md#ui-strings) owns the translations.
