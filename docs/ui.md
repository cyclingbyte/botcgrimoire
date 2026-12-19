# UI: presentation and interaction

This file covers how the app looks and how you operate it, for the screens under `features/` and
the shared pieces under `ui/`. [App](app.md) owns what each action does, and
[App](app.md#layers) owns which folder may import which.

It keeps the rules a change must not break. How a screen looks today lives in the code and in the
before and after images a UI pull request carries. Keep that look unless the task is to change it.

## The look

The [cover](cover.jpg) shows the default village at dusk. Each theme fills Home with its
landscape and leaves room for the words. Show more of the street on wide screens so the
clock stays round. Use a shallower view on navigation pages.

On a phone, the paper reaches both edges. Give text one gutter and cap its width for reading on
larger screens. Tile the same fine grain over the paper, the village and the ink of the controls.
Keep it behind the words and character art. The edges darken only at the sides of the page, even
on a sticky team heading in a narrower column. Primary controls use the theme’s dark ink on paper and cream
on dark surfaces.

The [board](../public/share.jpg) follows the physical grimoire. Round parchment tokens carry
the official art, reminders sit against their seats and the dead fade. Keep warm highlights for
seats, votes and other marks that must stand out on every background. Use the character art for
quick recognition. Give each icon a name for screen readers and hover, and print the name where
players need it to tell characters apart.

One theme sets the scenery, cloth, paper and ink throughout the app. Preserve the contrast of
text on both surfaces. Never tint character art, whose blue and red tell the two sides apart.

The logo is for the favicon and the installed icon, never on app screens.
[The icon notes](../assets/README.md#icons) hold its sources.

## Type

Two faces, both bundled, since the app runs offline. Grenze for display: a serif with blackletter
bones that reads as the game's world. Atkinson Hyperlegible for everything you read: it was drawn
for low vision, and a Storyteller reading ability text in a dim room is that case. Counts, tallies
and clocks use its tabular figures.

Both faces cover Latin script only. Cyrillic, Chinese, Japanese, Korean and Thai text falls back to
the device's own fonts, which every phone and computer reading those languages has: bundling faces
for them would add megabytes to the offline download. The name printed on a token's arc counts a
Han, kana or Hangul character a full em wide and a combining mark as nothing, so it still fits.

Wherever an ability shows, its setup change in square brackets, like the Baron's `[+2 Outsiders]`,
is bold with its brackets, as the official Script Tool prints it, so the Storyteller sees what to
change before play. Nothing else in an ability is bold, and the bold is only how it looks: no rule
is read from the brackets.

## Controls

- Touch targets are at least 44 points. A mis-tap on a phone records an edit.
- A quick second tap never zooms the page.
- A press shows at once, without moving the control. Labels may wrap.
- Keyboard focus always shows: a brass outline on felt, an ink outline on paper.
- Escape closes only the topmost layer. A phone's Back does the same while anything is open, and
  leaves the page only once nothing is: where the browser has a CloseWatcher, Back plays Escape.
  A screen drawn inside its route with its own back arrow, such as a script open over the
  library, New game's second step or a turn of the draw, takes Back to where that arrow goes
  (useBackStep). Where a player may still hold the phone, Back does nothing, so it never opens
  the grimoire. A window with a way back, such as scanning a code, steps back on Escape too.
- Icon buttons carry a translated name, for hover and for screen readers.
- Selection never relies on colour alone: a selected token gets a check as well as an outline.
- A choice among a few options is a set of native radios under a group label, one tab stop.
- A field keeps a visible label, which the heading right above it can be. The one exception is a
  note's field, which is the card's own words: the card is the player's preview, so it carries
  only a placeholder on screen and a name for screen readers. A field with a length limit shows
  its count, such as `231/250`, once the text is in the last fifth of the limit, in the danger
  colour at the limit, and never announces it as you type.
- Delete sits apart from the actions you use often.

Editing windows float in the centre with a margin on every side, phones included. They never stick
to an edge. Their content scrolls and their actions stay inside the window. Close, Escape and a tap
outside dismiss one. There are two exceptions, both where what is being filled must stay in view.

The tokens on a card are typed from keys docked at the foot of an upright window, where a device's
keyboard lives, or in a panel down the right of a wide one, which has no height to give. The card
stays in view above or beside them as its own preview, so the Storyteller sees exactly what the
player will, and its bar stays under the card either way. The card's words are typed on the card in
the card's own type, so the field is the preview too. The token keys and the device's keyboard take
the same place in turn, and the card follows the visible viewport so its bar stays above the
keyboard. The swap never drops the card to the foot between the two: going to the letters, the
keys stay under the rising keyboard and give up only the height it covers, then fold away what
still shows once it settles; going to the keys, they lie at the foot of the page, uncovered as the
keyboard goes down. The card's keys take up to half an upright window, sized from the page and not
the view above the keyboard, and scroll past that.

Token keys are laid out for reading wherever they appear: as many across as keep each key large
enough for the name on its arc, four or five on a phone and seven on a tablet, grown to fill the
row. Seven small keys across showed a whole script at once but no name could be read, and a
Storyteller who does not know the art by heart needs the name. The keys scroll instead.

The token sheets, a seat's character, a reminder, the bluffs, the Fabled and Loric, the bag and what
a Drunk or Lunatic sees, are a drawer of the same keys that comes up from the foot, since a centred
window would cover the seats it changes. It is full width up to a readable maximum, never so tall
that the board is gone, over a light scrim that leaves the board readable. A seat it changes keeps
the brass ring, and the drawer stops short of that seat while it can still list a few rows of keys.
A seat lower than that is covered while the drawer is up, and the title names it: keys that came
down from the top edge instead read as a keyboard upside down, out of the thumb's reach. Reminders
are keys too, under the same rule labels as the characters. Everything read rather than scanned
keeps the centred window: notes, language and history.

A drawer's keys fill their row, and its dock is never wider than the keys, so its buttons stand
under their columns. A chosen key draws a little smaller inside its ink ring, so two chosen
neighbours never run their rings together. Keys carry no wake or setup marks: on a key they only
cover the name.

A drawer that picks one key closes on it. One that picks a set records nothing until Save at its
foot, and a tap outside discards. The header holds the title and the cross, and at most one action
that changes nothing by itself: clearing a seat's character, or what a disguise shows, records on
one tap, so it sits at the foot, apart from the cross. The bluffs drawer docks its count beside
Show and Save, and Shuffle sits in its top row, away from Save. The bag's drawer works as the bluffs
drawer does: the ticked keys are the bag, with its count beside Save, and a tap puts a character in
or takes it out. A long press puts in one more copy, as on the new game sheet, and the key's badge
shows the number in place of the tick. Once the bag is full the keys not ticked dim.

## Motion

Changes of state animate instead of snapping. Animation never delays an accepted action or hides
the current state, and a closing window takes no taps. Three moments get a real show: revealing a
token to a player, dealing the tokens and the win.

Reduced motion removes all movement and keeps only short fades. The background motion switch
controls the scenery on Home, in headers, in the Settings previews and on the board. Move small
details within the illustration and keep the controls and words still. Pause the scenery behind
another page or a dialog, since Home can stay mounted throughout a game. The board pauses during
votes and while seats are being arranged so the only movement to follow is the count or the seat
in hand.

## The device

The floor is a phone in portrait, held in one hand by a Storyteller walking around a table in a dim
room. Pointer and keyboard are extra ways in: every action is still a tap. Layout follows the
window width, never the device name, so a phone on its side and a narrow browser window get the
same layout.

- Everything fits a 320-point-wide phone, with the longest translated labels.
- Text fields use at least 16 CSS pixels, or phones zoom in on focus.
- The page cannot zoom out below its fitted size. Pinch zoom in stays available.
- The on-screen keyboard resizes only the visible viewport, never the page, so layout choices such
  as orientation do not flip while you type. With the keyboard open, the focused field stays
  reachable and the actions stay above the keyboard.
- The page asks to cover the whole screen, under the notch and the home indicator, everywhere but
  Android. Chrome there draws such a page under the gesture bar, and with its keyboard up reports
  the visible viewport too tall by that bar's height, so a control standing on the keyboard was cut
  off behind it. Without the request the page ends above the bar and the viewport is right.
- Let the paper and scenery reach the edges. Only text and controls need the safe area. Fade
  a page and its header together so the paper never flashes behind the status icons. Where the
  phone paints its own bars, the theme colour follows the felt as a window dims it.
- The installed app on Android ends above a bar that Chrome paints with the manifest's theme
  colour, read once at installation, so it cannot follow the chosen theme. The manifest gives it
  one near-black, `phoneBar`, and there every felt surface sinks into that colour at its foot,
  through `--ground`. A browser tab's bar takes the page's background, so it keeps the cloth.
- Scrollbars are hidden, and text outside text fields cannot be selected.

The exported page paints before its script runs, and a tap before React has hydrated it is lost:
the layout shifts and moves the control from under your finger. So until the first page has
hydrated, its controls look disabled and take no taps. Its text stays at full strength for readers
and search engines ([App](app.md#search-and-sharing)).

The app is meant to run installed or full screen, since the browser bars take space the board needs.
It lays out from the safe area. [App](app.md#offline-and-installation) owns installation.

## Tokens and art

One piece of art is drawn three ways: the icon alone in lists, the disc on parchment at small
sizes, and the printed token with the name curved along its bottom edge on seats and cards. The
name is text on an SVG arc, so it stays sharp at any size and in print. Art is cropped as
[Content](content.md#character-art) describes.

Alignment is the tint of the art and nothing else: blue for good, red for evil, no extra ring or
badge. A dead token fades toward grey but keeps a trace of its tint. A small skull sits on its rim
until the ghost vote is spent. Both are drawn in code. An empty seat is an outlined circle with the
player's name and no number.

Loading art never delays navigation or holds a screen until its images arrive.

## Shared pieces

Editions and custom scripts share one presentation. A shared piece gets its choices and callbacks
from the feature: it never checks impairment, previews a consequence or reads a character id for a
rule, as [Model](model.md) explains. The script sheet names two ids, the Djinn and the Bootlegger,
only to put the jinxes and the homebrew rules under them. A piece only one feature uses starts in
that feature and moves to `ui/` when a second one needs it.

## Home

The tokens and actions stay hidden until they are ready, so nothing changes size and New game
never turns into Resume game under your finger. The actions stay on screen without scrolling,
phone on its side included, and the first-visit prompt covers no control. The filled play triangle
marks the main action. With a game to resume, its script and phase sit under the label and New
game takes a plus on the next line. Only Join a town and Scripts have a line of explanation when
there is room.
[App](app.md#search-and-sharing) owns when the prompt and the About card appear and what they say.

On wide screens every theme centres the menu in the window. Scripts, History and Settings
share one row beneath the game actions. Keep the clock and lanterns clear of the buttons.

Join a town leads the navigation rows where the window has the height for one more row, laid out
as a window that much shorter would be. It opens a window over Home that asks for the town's code
([App](app.md#the-shared-town)). The shortest windows leave the row out, as they do the badge: a
player there still joins by the link, the QR code or the town's address, which opens that window.

The badge's row shows only where it fits and always holds About. Once there are games Feedback
joins it ([App](app.md#feedback)) and About keeps only its glyph, so both fit beside the badge on a
phone.

## Settings

The language picker stays beside the page title as the page scrolls. Show all three themes
together as wide panoramas, each in its own colours, with a check and an outline on the
chosen one. Selecting a panorama updates the whole app immediately. Keep background motion
as a separate switch. Reduced motion takes priority without changing the saved preference.

On wide screens Feedback sits beside the themes. Feedback
opens the mail app. Copying the address and opening the bug form have separate touch targets
below it. Group headings sit one level below the page title for
screen readers.

About keeps the physical Grimoire and coffee side by side even on a narrow phone. Each drawing
and its underlined label form one link. The page turns and steam rises once when the drawings
come into view. Hovering or focusing either link replays its animation. Both stay still with
reduced motion. Credits opens a drawer with the ownership notice.
[App](app.md#attribution) owns what About says.

## Setup

Each team's band fills toward the usual count for the chosen number of players. The counts are
advisory. A chosen character has its art at full strength, its name in bold and its ability in
black. An unchosen one has faint art, a regular name and muted ink. The weight of the name carries
the choice, since a faded row alone is easy to misread in a dim room, and no badge sits on the art.
Shuffle and Open grimoire stay at the foot of the sheet, clear of its last row when scrolled
to the end.

Discovery hands the phone from player to player, so it must never leak a role. The neutral back is
the same for everyone. Hiding removes the face at once, with no closing animation that could leave
a role readable. The board is unmounted during discovery, not just covered.

The draw is the same turn with a bag of face-down tokens first. Nothing on the bag names a character
or an alignment, and a token's place in the bag says nothing, since the bag is shuffled when it is
filled. Twenty tokens stay big enough to tap. A drag takes the token under the finger only on
release past the rim. The velvet stretches slightly where the token crosses the rim, but the
release boundary stays fixed. Sliding back inside or cancelling lets the cloth settle and leaves
the token face down. The hint says when to release and keeps its space so the bag stays in place.
Once the token turns, the pass button names the next player.

Start asks for motion access on phones that require it when there is more than one token.
The draw opens without waiting for permission. The hint appears after a sensor reading.
Ordinary handling stays below the shake threshold, and the bag ignores motion while a
finger holds a token. With reduced motion the tokens lie still for a tap and the app
skips the permission request.

## The board

The ring is an oval that fills the available space. Tokens share the largest size that fits, never
below the touch target, and no disc or name overlaps another seat. Only when the smallest tokens
cannot fit does the seating area scroll, and the controls stay put.

Each device keeps its own theme, including when following a shared town. Board illustrations
sit over the cloth and stay out of the tap order. Keep the rooftops at the foot of the board and
the lanterns at the top. Centre the bell tower on the ring when a reference sheet opens.
Changing the phase keeps the same light behind the names.

A player's name prints larger under a large token, whose name box then holds the longest default
name in every language. A small token keeps the label size, so a crowded or short board keeps its
token size and no default name loses its number.

The seat menu opens beside its token, wherever it covers the fewest other seats, so a neighbour
stays tappable to move the menu there. It has no backdrop. On a seat with a token, Show a card
comes first and turns the menu in place to the two cards about a player, so You are, shown to every
player on the first night, is three taps from the board. Add a reminder follows, then by day
Nominate a player or a call for exile. A line separates these actions from changes to the seat's
character, alignment, life and ghost vote. While the nominee is picked the nominator stays marked,
as a seat being moved does. [App](app.md#board-edits) owns the actions.

A reminder grows with its seat's token, so its words read on a tablet as on a phone, and never
outgrows that token on a crowded board. A pale rim keeps the dark disc visible on every background.
Reminders stack toward the inside of the ring, nearer their own seat than any other and on their own
side of the ring. On a tall ring the line to the centre runs steeply down from a shoulder seat, so a
stack there leans toward level rather than hang beside the next seat down.

Stacked reminders always show each one's rim and name, or for a note under another its first two
letters, and spread out on hover or tap. With a mouse or keyboard, a plus for adding a reminder
appears on the seat you point at. Touch screens never show it.

A note's text stays within its disc's slot, three lines at most, on the board and in the drawer, so
a long note never runs over a neighbour or a name. A tap opens the whole text in its window.

A placed reminder drags to another seat. Touch lifts it after a long press, so a tap still takes it
off and a pan or a pinch that starts on it still moves the board; a mouse lifts it once it moves.
Lifted, it rides above the finger, the seat it would land on wears the brass ring and the board
holds still. Letting go anywhere else, a second finger or Escape puts it back. No reminder drags
while the seats are being arranged, and nothing drags while a panel or a vote is asking for seats,
or in replay.

While the seats are being arranged, a seat drags the same way and its reminders and menu rest.
Lifted, its disc rides above the finger a little smaller, so the marks of the seat under it still
show, and its own place fades. Every other seat wears the broken brass ring, and every gap that
would change the order shows an empty dashed brass slot. The seat under it takes the solid ring
and a swap badge; over a slot, the slot gives way and the seats either side step apart, so the
place it will take opens up. A gap marker, a slot or an add-seat plus, sits halfway between its two seats
and shrinks where its full size would cover a token, never below a size a finger can find. Let go, it glides in from where it was dropped while the others glide to their new places. A
tap opens the seat's arrangement menu instead, beside its token as the seat menu opens. Its Move
picks the seat up with the same marks, so a keyboard or screen reader arranges the ring too: a tap
on another seat swaps the two, on a slot moves it, and on itself or the background puts it down.
Its Swap characters picks the seat up with no slots, and the next seat tapped trades tokens with it. The
two tokens then cross the board to each other's seat, rising a little halfway and passing over its
controls, while the names stay put; under reduced motion they are simply there.
A tap on the background closes an open menu or puts a seat down. Only Done or Escape ends
the arrangement, so a stray touch cannot end it mid-way. Escape first closes an open menu,
then puts a seat down. The arrangement's controls
all stand in the toolbar's corner, where Show a card and More stand otherwise, so they never move
and nothing of theirs sits on the ring: the two turns, Back to the circle while a seat is laid out,
and after a rule Done, a check filled in cream, the one way out. Done once sat between the turns
in the ring's middle, drawn like them, and read as one more tool; a capsule there also went to the
foot whenever a laid-out room had no clear middle. While a seat is in hand, a short line in the
ring's middle names it and says what the next tap does, narrow enough that it never reaches a
name. With nothing in hand there is no line: the tour's cards say how, once.

Let go over the background and the seat stays there. Until the finger has come a third of a token from
where it pressed, letting go puts the seat back whatever it is over, since on touch it rides above
the finger and a long press let go in place would otherwise move it. It keeps the circle's token
size, so laying one out never shrinks the rest. Dropped over another token or name, or under a corner control, it moves to
the nearest clear spot; with none within a token and a half it may cover a token, since a long jump
would surprise more, but never a control. On a laid-out board each seat's reminders stack toward
the middle of the room, a gap marker sits halfway between its two seats wherever they are, and the
count starts in the gap after the nominee as on the circle. The arrangement's line, the vote controls and the
result leave the seats in place. Each uses the free space across the
room's middle, and the line and the vote dock at the foot when there is none, over the bluffs and
the plaque, which neither needs. Back to the circle moves every laid-out token at once, and the
tokens glide home.

The status plaque is also the phase control, in thumb reach at the lower right. A phone has no
hover to show it is a button, so a pale border and a chevron mark it. By day a line separates
the phase from the discussion timer. The whole timer row takes a tap, including the time itself.
The floating controls, Show a card then More, keep that order in every phase and width. Their
first tap always acts. The arrangement controls take their place while the seats are arranged.
At the end of the game the result has its own actions. More stays in the corner for opening a
second window or sharing the town.
Undo is a small arrow alone in the top left corner, the one corner with no other control, so a
tap aimed at Show a card or More never lands on it. The ring keeps clear of it as it does of the
toolbar.

References are drawers you drag between closed, compact and full, and a drawer opens at the width
last dragged to. Compact shows names only, so a tap on one of its rows unfolds that row's text
under its name and a second tap folds it: one ability is read without the paper covering the
board, and only a drag opens the drawer full. Nothing dims behind a drawer, the ring never jumps
during a drag, and wider than a phone a fully open drawer leaves some board in reach.

A drawer's tabs are cut from its paper, like the index tabs of a ledger. The open tab is the
sheet's own vellum and joins it with no line between them. The others lie under an ink wash, a
shade darker, and tuck under the sheet's edge while it is out. There is no drag handle: a paper
tab is already the thing to pull. The resize separator is for the keyboard, and draws only while
focused. A sheet carries no title: its open tab names it.

The three sheets share one row: the art, the name with its players under it, and the text beside.
No line runs between rows, since spacing sets them apart and lines made a table of the open sheet.
In the night order the character's name and the player's name each take half the height of the
art beside them. Long names and additional players can take extra lines. On the live board
each player's name has its own touch target. Hovering over the row lights the matching seats.
Tapping the name closes the drawer and lights that seat for two seconds.

On every sheet an ink wash marks the whole row being read, name and text together.
A tap lays the wash at either width, a tap on another row moves it and a second tap on the
same row takes it away. At the compact width the row's text unfolds with the wash, so one row is
open at a time. Each sheet keeps its own row, and no row is washed until one is tapped. The filter
between what is in play and the whole script heads every sheet and stays while the rows scroll. A
team's name is the word alone, in its colour.

The board gives its spare width to the drawer down to a minimum, and past that the paper covers the
board without moving the seats. An upright window keeps a board 520 points wide, so from 752 points
the compact drawer docks beside it and covers no seat. A window on its side is short, so its ring
needs the width or a big game would scroll: it keeps 760.

While the paper covers seats, a tap on the board closes the drawer. A plain tap on a seat also opens
its menu, so reaching past the paper costs no extra tap. A tap that would record something, such as
on a reminder, a gap or a seat during a vote, only closes the drawer: a tap meant to put the paper
away must not change the game.

A card fills the screen and hides the grimoire. Its words and tokens are one block centred in the
window, laid out from the words' measured height, since they wrap differently in every language. A
lone token takes as much as fits with a margin either side; several stand in a row or a column,
whichever draws them larger, and never run off the side: past the smallest size they wrap and scroll
down. Three under long words stand two and one, where a column has no height and a row no width. A
name too small to read on the arc moves to a caption under its token. The top corner stays clear
for the cross, and a block that cannot fit scrolls. On a card about a player, the player's name
under the token is set as large as the words: who it is about is half of what the card says. The
count of a note's length shows only while the letters are up, never on the card a player reads.

The card and Share the town are the two screens turned to the table, and they stand on one
ground: the board's own scenery, held still so the words are the only thing to look at, under a
shade that rises from the foot, with a soft shadow under words set straight on it.

The card has no second state for showing: the Storyteller puts the keyboards away with a tap on
the felt and turns the device round. Its only controls are then the cross in the top corner and
the keyboard switch centred at the foot, as wide as the presets, which on a phone is the whole
width. Neither says anything about the game. The cross closes on a
tap, as Escape does. The keys are printed tokens grouped under their team's label, a chosen one
ringed and checked.

A card about a player starts from that player's seat. The first row of the seat's menu turns in
place to the two such cards, so showing one needs no pick mode on the ring, no banner and no dimmed
control, and the ring does not shift. A nomination still picks its nominee on the ring and keeps
its own marks; that pick ends on a tap off the seats or Escape, since a phone has no Escape key.

During a vote the controls sit inside the ring, or dock at the foot when the gap is too small, so no
voter is covered. An upright phone always docks them at the foot, so the keys are under the thumbs
in every game whatever the table's size. The heading says who nominates whom in the language of
the board. Each name shortens separately so one long name can never hide the other. The count's two
keys take the two sides, No hand in the dark fitting on the left and Hand up in cream on the right,
each taller than any other key with its icon above its word, so a thumb finds them without a look
at the screen. Between them the current voter's name sits over the tally. The column keeps the
same width as the name changes, so neither key moves. The tally stands over the count it is
measured against, "of 5", and under that the count that ties where a player is already on the
block. The number turns brass once the hands reach the count that executes. A
portrait board's status band is as tall as the dock, so docked there it covers no seat. The double
arrow at the end of the heading ends the vote where it stands, as the nominee's answer would.
The seats not reached keep their hands down. Undo reopens the count. A cream ring moves around
the board to the seat being asked. A brass ring marks a recorded hand.
No line is drawn round the ring: each recorded hand's badge shows its place in the count, from the
seat after the nominee round to the nominee, the number the Storyteller says out loud, and a brass
compass needle in the gap after the nominee shows where the count starts and which way it goes. The
thresholds and the numbers are references only: an answer is all that moves the count, and nothing times it.
In the ring's centre, where the card is narrower, the tally takes a line of its own under the names.

When the last seat has answered, the two keys give way to the result. A vote that put its nominee
on the block shows the tally beside the names and offers two keys. Undo block change puts the
skull back. The cream key says "Chloé is on the block" and puts the result away. Any other vote
shows Done alone. The result's keys take no tap for their first half second, so a tap still meant
for the count cannot move the skull. The seats open their menus as soon as the vote closes.

The day's list is a ledger: one line of names per nomination and its count in a column on the
right, where the eye compares the day's votes. The row that put a player on the block carries the
skull's chip, so the list and the board say the same thing; no other row is singled out.

By day a pointing hand on brass marks the nominator low on the left of the rim. A cream pin with
a player's outline marks the nominee low on the right. The shapes differ so the marks read even
without colour.
They come from the day's recorded nominations, exiles aside, and go at nightfall. Like the
vote's thresholds they are references only: a second nomination records as the first did.

End game asks its question directly on the board. The background goes almost dark and the two
sides sit on it as tokens over their words, since two tokens stand wider than the ring's middle.
The cross, Escape and a tap on the background leave without a result. A tap on a token records the
result at once, and the rest is only the way out: the loser greys as a dead token does, the winner
glides to where the result shows and fades as its words rise.

The result of End game shows at the ring's centre without covering any token or name, and never
blocks or dims the board. In replay the seats are read only. Play again, Replay and Home sit
under the result where the middle holds them as well. On a phone they always dock at the foot in
a compact row, Play again first, so they are in the same place every game whatever the table's
size, and the bluffs and the plaque step aside for them. On a wider screen they dock there only
when the middle is too small, and a board on its side then gives its foot up to them, as a
portrait one always keeps it.

The spectator view keeps the chosen background, the ring in the Storyteller's layout, the
bluff tray's empty wells and the plaque. Only Home and the reference tabs take taps on the
board. A seat whose character is hidden shows a face-down token, the bare disc, so
a death still greys it as it does a dealt token. The count sits in the ring's middle, or where a
laid-out room leaves space, with the nomination above a large total and the votes it needs below.
Raised hands keep the brass ring and their numbers. The result shows as it does on the board. A
token turned up flips where it lies, the back turning to its edge and the face turning in from it,
and its reminders come with its face. Tokens turned up together flip one after another around the
ring.

On the Storyteller's finished board a token still to be shown to the table wears the dashed
brass ring, the one that marks a seat to tap during a pick, and so does each saved bluff still
hidden; neither is greyed: the grimoire
reads the same whether or not anyone is watching.

## The tour

Some of the board's controls have no visible sign: a long press on a token, a reminder that drags,
paper tabs that pull, the plaque that is also the phase control, the bluffs that a tap chooses and
a long press shows, the eye. A short tour points at
them on a live board at a quiet moment, by day or before the first night, with every window, vote
and drawer closed and tokens on the seats, so it never lands on a tap in progress or over the
night's reading. The board darkens by half around one lit control and a sheet of paper beside it
names the gesture in a title and one line. The words follow the pointer: a mouse has hover and no
long press.

Each step is shown once on a device, so a card has nothing to turn off: Got it is the end of it. A
tour of several steps counts them in the title's corner, and Skip shares the foot with Next. Nothing
plays the tour again: each card says its gesture once. Arranging the seats has two steps of its own
as the arrangement opens, the tap for a seat's menu and the drag onto the board, and they are all
the help that screen gives. The reference has one the first time a sheet is out, since it opens
narrow and pulls wider. The new game's sheet has one too, the long press that puts one more copy of a
character in the bag, since a tap there only chooses. A player's screen following a town has its own tour of their
grimoire: a tap on a token notes a guess, the long press, the drag, the tabs and the eye. A step
the board and a player's screen share is shown once on a device, whichever came first. A step added later is shown alone, with a New seal for someone
whose first game on the device is older than the gesture, so an update shows only what changed.
A browser driven by a script never sees the tour.

## History

The list is for finding a game and a game's page for reading one, so a row never unfolds: a list
that grows a page inside it loses its place, and the game its name. A row is a link and, beside
it, one button, Resume while the game runs and Replay once it is over. It names who played, which
is what tells two nights of one script apart. The games still running come first, then the
finished ones under the month they were played. Back keeps the search and returns to the row
that opened the game. A successful import clears the search so the new game is visible.

A game's page is paper, with the script's name in the bar. It reads in one scroll and hides
nothing behind a tab: how the game stands or ended, the players, then the days and nights. A
player is one row with the same things in the same places: the token, the name, the character,
and at the end of the name's line when they died, a skull and the phase in ink. The living carry
no label, so life is never told by green against red. On a phone the rows are one column, read
top to bottom. A row keeps the reminders dealt during setup, beside the character, where they
cannot be read as the next player's. One placed in play belongs to its night or day. Nothing on
the page is set under 14 pixels: it is the screen turned round to the table after a game.

A player with a history mark opens their entries from anywhere on the row. The vote table
folds away between the players and the days. Its first column holds the voters in place
while the nominations scroll sideways. A skull beside a hand means a ghost vote.

Days and nights shows each player as they were at the time, and reads in order at any width.
[App](app.md#saved-games-and-replay) owns the facts shown. It is a timeline: a rail runs down
each phase from its sun or moon, and every line hangs off it by a dot, so a phase needs no box to
stand apart. A phase's reminders are one wrapped row of pills on an open dot, never a line each,
so a busy night stays as short as a quiet one. A vote is one line, as in the day window: who
nominated whom, as many of the voters' tokens as the line holds, tinted by side, and the tally. A tap opens the voters'
names under it in columns, three on a phone, greyed under a skull for a hand raised while dead.
Filtering by a voter opens those names and puts that player's name in bold so the match is visible.
A name too long for its column is cut short on one line: the vote's own line gives names in
full. An execution and the death recorded right after it are one line, paired before filtering.
The full timeline ends on a flag and the result when the game is over. The board's History
window lists the same lines in one column under the newest phase, which is the one a Storyteller
asks about mid-game, so it opens on the answer with no scrolling.

## Replay

The board shrinks so the timeline at the bottom never covers a seat, and lays its ring out round
its corners as live play does: Exit replay where the toolbar was, the bluffs and the plaque at the
foot. No vote docks in replay, so even upright the seats come down between those two, as on a board
on its side. Only a full table on a small upright phone still needs more height and scrolls.

Previous, Play or Pause, and Next stay together beside the slider. On a narrow screen the
phase selector and the current step sit above them. On a wide screen they share one row to
leave the board its height. The selector reaches even a phase with no entries in History.
Each phase is its glyph and number over the step that opens it (setup, the moon,
the sun, a flag for the end), and a mark under the track shows every step it can stop on, longer
and brass where a phase opens. The marks are not buttons: a tap on one lands the slider there. They
never overlap: the track scrolls sideways when it gets crowded, and steps too close to tell apart
keep no mark of their own. Exit replay sits apart from the timeline. A step is one action, as undo counts them, so a moved reminder
is never seen off the board.

Every action that changes what the board draws is a step, compared on the whole seat view, so a mark
added to the seats later is a step without anyone listing it. A replay always rests on a step,
however it was opened, so the slider, the arrows and the board agree. The step shows its position, the time if recorded
and a short caption that a screen reader hears. Tapping the caption opens all changes in
full. Where the ring leaves enough space, the first change also appears in the middle for
the table to read. A brass ring marks each seat changed. A phase alone rings no seat.

## The script sheet

The official player sheet is the model, kept where it works and adapted where paper and phone
differ. Teams come in a fixed order: Townsfolk, Outsiders, Minions, Demons, then Travellers, Fabled
and Loric. The sheet keeps the distribution table and the two night orders.
The line explaining the asterisk is always there, as on the official sheet, since nearly every
script has one. The Storyteller's night instructions stay off the sheet. Jinxes follow, once per
pair, indented under the Djinn, whose rule they are, whether or not the script lists it. Homebrew
rules sit under the Bootlegger, whose ability says the script has them, and are written there in
compose; the board's reference lists them the same way. The Fabled and Loric take one column, so the
rules keep the sheet's width.

On screen, team headers stick while their team scrolls past. Below the characters, the
distribution table shows every player count at once, even on a phone. The two night orders sit
side by side below it. Only characters have icons in these lists. The four night markers keep
their discs in print.

Play sits in the toolbar, away from Open grimoire at the foot of the bag it opens. A second tap
in the same spot must never open a board nobody dealt.

Play pairs its triangle with a word. On a received script the labelled action is Save. The
pencil edits a saved script and, on an edition, edits a copy, its only way to edit. A phone has
no hover to name a glyph, so a saved script's copy and Print go in a More menu that writes them
out. Play, the pencil and Share stay in the bar.

In compose the sheet lists only what the script holds, so every row is drawn as chosen, and a
band says its count against the usual number in words: only the deal's band fills. A band at its
usual count adds a tick, so a finished team reads at a glance. Every band carries its team's add
control, a ringed plus so it reads as a button and not as part of the tally, which opens the
catalogue on that team. Travellers, Fabled and Loric have no usual count, so while they are empty
they share one line of add controls under the teams and the empty sheet fits a phone. A homebrew
row's words open its record, marked by a pencil after the name, so the row keeps one control at its
end and stands no taller than the others. That control is the remove cross, small and muted since
it repeats down every row. A slip while scrolling is harmless: a line at the foot names what was
removed for five seconds, waiting while a pointer or focus is on it, and its Undo puts it back
where it was. Removing a row slides the next cross under the finger, so everything removed while
the line shows comes back with one Undo, the names joined as the language joins a list. A screen
reader hears the line. A row removed from the keyboard hands focus to the next row's cross, else
the one before, else the team's add control, and Undo hands it to the row it brought back.

Save sits beside the composer title. A new script, a copy or a change fills the button, even
with no characters. An outline means the script is already saved as it stands. The usual team
counts are suggestions. The character editor keeps Save below its own scrolling form, so the
last field can scroll clear of both the button and the keyboard.

The token, name, type and ability come first. A reminder takes one tap to add. Each night and
the jinx open separately. Folded, they name the preceding step or the other character. Leave
out the jinx when a new character has no partner on the script. Preview reads the draft without
saving it, with its reminder tokens and the instructions for nights it actually wakes on.
Returning to the editor keeps the choices open and the draft intact.

A blank script opens with the catalogue alongside, or at half height on a phone that can show
both. Leave the name field and search unfocused so the keyboard stays down. A copy, an edit,
a resumed draft or a window too short for half height starts with the catalogue closed.

On a phone the catalogue rests at the foot of the sheet. Closed, the bar suggests how many
characters to add per team. Let the line wrap and measure the bar. That line remains the
toggle's accessible description when open. At half height the sheet above keeps its taps,
with no scrim. Adding a character scrolls it into view on the sheet and marks it briefly.
Half height is available where the window can fit the grip, search and two typical rows.
Only the window decides, so a change of count never moves the drawer between stops.

Full height stops under the toolbar so Back and Save stay in reach. Focusing search leaves
the drawer in place. If a keyboard takes away half height, keep the active side in view, the
catalogue for search or the sheet for writing. Half returns when it fits. Only the grip and toggle drag, so a
finger can still select text. The drawer settles on the nearest stop the release speed carries
it to. A cancelled drag returns to the previous stop. A tap opens the bar, then the chevron
and arrow keys move between stops. Done or Escape closes the drawer and returns focus to the
opener. While closed, nothing below the bar takes focus. The sheet's last row scrolls clear of
the drawer. Wide windows keep the catalogue beside the sheet.

Search, Filters and Done share one row on a phone. The team and edition menus open on request,
then fold away after a choice or on Escape. The filter button shows how many filters apply and
the empty search shows their names. Both menus stay visible beside the script on a wide screen.
The team menu carries each team's count. Writing a new character waits at the end of the list
and where a search found nothing. Carry the chosen type into the editor and use the query as
a name only when the search found nothing. From a script, the save button says that the new
character also joins the script.

A script is listed the same way wherever it is listed, its author then its character count, so
the list to play from and the library read as one list.

The share QR code stays black on white with the standard quiet zone in every colour scheme so
a camera can read it.

A custom script shows the bundled custom logo until it has its own. In compose the logo is a
button, marked by a pencil on a parchment disc at its corner: quieter than the burgundy one on the
character editor's token, since a logo is chosen rarely. A tap picks an image; once the
script has one, the tap opens a menu to choose another or remove it, so the head of the sheet
never grows a control. The image is cropped to its visible pixels and keeps its shape, since a
logo is often wide lettering. A logo given as a web address, as other
tools write it, shows on the sheet only, and only when the network reaches it; otherwise the
bundled art stands in, so the sheet works offline. A list draws a logo the script carries and
never a linked one, which would ask every script's host each time the list opens.

Print opens an A4 preview. The preview scales the very pages the browser prints. The browser's
print shortcut on the reader still prints the plain sheet. Both use the same characters, night
orders and counts. Art on paper uses images because browsers can leave backgrounds off.

The script's logo sits to the left of its title and author. A team with one character keeps the
left column's width and position. An illustrated back follows each sheet of roles. With the
reference back, the roles come first, then the night orders in the outer columns, read from top
to bottom. Between them are the jinxes, Fabled, Loric with the Bootlegger's rules, Travellers
and the count table. A short credit and the meaning of the asterisk sit below the text.

Measure the pages with their fonts loaded. Keep each ability with its character, the count
table together and ability text at least 8 pt. Roles and references can each continue over
several pages. Leave room outside the border for a printer's unprintable edges.

## The theme

`theme.ts` holds the palette, type, spacing and touch sizes. Lower layers never import it.
`themes.css` sets the colours on the document so sheets and dialogs follow the same theme.
Keep the manifest and static page colours in step with the default felt. The browser’s theme
colour follows the saved choice after startup. The print layout and QR code stay independent.

The team colours are fixed, because players know them from the official material: they come from
the official Script Tool's stylesheet. Everything else, the felt, the parchment and the accent, is
the design's to choose.
