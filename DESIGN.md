# Retruco design system

Retruco is a place to play Venezuelan truco. The lobby should look like a card
room: a name, a way to sit down, and tables to join. Spanish cards provide the
personality. Keep the interface direct, familiar, and useful.

## Lobby layout

Place the table-creation form beside the public-table browser on desktop and
above it on mobile. Use the Spanish deck for the card fan and background motion.
Keep the controls stable while cards move, and keep the footer credit readable
at both sizes.

## Typography and copy

Keep **Nunito Variable** throughout, including headings, buttons, numbers,
metadata, and dialogs. Do not introduce Georgia or another display font.

- Body: 14–16px, with 1.5–1.65 line height for explanatory text.
- Main lobby title: about 34px, weight 750, slightly tight letter spacing.
- Panel titles: 24–26px, weight 700–750.
- Labels: 13–14px, weight 650; keep secondary text readable.
- Buttons: 14–16px, weight 650–750.

Use sentence case and concise Spanish. Prefer “Crear una mesa”, “Opciones de
mesa”, and “Todavía no hay mesas abiertas” over promotional copy. Explain the
next action only when it is not obvious. Avoid all-caps captions and strings of
pills. Source identifiers remain English.

## Palette and surfaces

The lobby, rules, credits, settings, and account dialogs use a dark palette:

| Role                   | Color     |
| ---------------------- | --------- |
| Page                   | `#101312` |
| Panel                  | `#1a1e1c` |
| Text                   | `#edf0ec` |
| Secondary text         | `#a6b0a9` |
| Primary action         | `#bad9c2` |
| Text on primary action | `#172b1e` |
| Secondary control      | `#29312c` |
| Border                 | `#354039` |
| Input border           | `#455149` |
| Input error            | `#ffb4a9` |

Use the shared CSS variables, including in secondary pages. Panels use a thin
border and 12–16px corners. Controls use 8–9px corners. Inputs have a solid dark
surface. Selected options use a visible fill and `aria-pressed`; do not rely on
color alone. Use flat buttons without a thick simulated bottom edge. Keep card
faces opaque and preserve their original white paper and artwork.

## Lobby composition

On desktop, use a centered layout up to 1320px wide. A small top bar holds account,
rules, settings, and animation controls. Below it, a roughly 360px setup panel
sits beside the flexible table browser with a 24px gap.

The setup panel contains:

1. Retruco's card mark, title, and one-line description.
2. Display name or current identity.
3. Player count and target score.
4. A native “Opciones de mesa” disclosure for CPU seats, flor, spectator voice,
   and public/private settings. Values survive closing the disclosure.
5. The primary create action.
6. An invitation-code field and join action.
7. An unobtrusive account link.

The table browser contains its title and count, refresh, name search, sort,
hide-full and hide-CPU filters, then real table rows. Rows prioritize the host,
occupancy, rules, CPU presence, and join/watch controls. An empty list has a small
Spanish-card fan, a plain explanation, and room to breathe. Do not turn empty
space into another marketing section.

At 760px and below, stack setup before the table browser. Use 14–20px outer
margins, allow normal vertical scrolling, and never introduce horizontal
scrolling. At very narrow widths, filters become a single column. Controls and
text retain their size rather than shrinking the whole lobby.

## Background cards and motion

Use a bounded set of eight randomly selected Spanish cards, chosen once per
lobby visit. They fall slowly over 30–48 seconds with small lateral drift and
rotation. At mobile widths, display only four. Keep them dim and behind the
panels, never above inputs or text. The small empty-state card fan is stationary.

- Render existing content-hashed WebP assets through `cardURL`; no runtime SVG
  card rendering. Keep original SVG files as editable artwork sources, then
  regenerate WebP when artwork changes.
- Animate only transforms. No per-frame Svelte updates, JavaScript animation
  loops, filters, large blurred layers, or repeated randomization/decoding.
- Pause while the document is hidden or an account/history dialog is open.
- Provide a visible pause/resume control. With reduced motion enabled, remove
  ambient animation entirely.
- Decorative cards are hidden from assistive technology and ignore pointer
  events. They must not affect layout, tab order, or document scroll bounds.
- Hover feedback stays immediate: about 80ms for control colors. Do not add
  spring effects or moving hit targets to buttons.

Card dealing and play animations in a match remain meaningful game feedback.
They must show the authoritative state promptly and never delay legal actions.

## 3D art direction

**El Perico** is a neighborhood card room in Caracas. A crooked enamel sign,
an old radio, coffee cups and the tally board suggest a place the regulars
know. A band of evening light reaches the wall through the shutters.
Keep the broad ink shadows and grain in the wall prints. Repeat the parakeet
as a faint stamp in the felt, leaving the four play lanes clear.
Keep the shutters open to the valley. The wires, rooftops, teleférico
and mountain ridges sit at different distances so the near edges move
across the skyline as a player turns. The last warm sunlight catches the
shutters and the players’ hair. The pendant lights the hands and the felt.

Give the seated players human proportions, rounded features and warm light.
Shape each face around the eyes, nose, cheeks and jaw. Keep the eyes legible
in profile and at phone size. Test hats and glasses with the full range of
head turns. Keep the original Spanish deck and its white paper.

Players breathe and glance down at their own cards on independent schedules.
Natural blinks are brief and bilateral. A deliberate seña takes priority.
The caller leans in on Truco and raises, and the listeners turn to the caller
a beat later. When a card is played, the others glance toward the playing
hand and follow the card down to the table. These gestures use public events
and never imply hand strength.
Manual look takes priority. Keep hands anchored to the fan as shoulders move.
With reduced motion, keep the players and teleférico still and use the canto captions.

## Match screen

In 3D, the room fills the entire browser viewport in portrait, landscape, and
desktop. Keep the score, timer, turn controls, and tutorial coach over the
scene. Draw the canvas to all four edges and inset the touch controls around
display cutouts. Returning to the lobby restores the normal page layout.

On touchscreens, tap a held card or a control once to choose it. Swipe one
finger across the table to look around, including from the held cards. Tapping
the exposed face of a played card or the vira gives a brief close-up of its print.

Riffle the two halves between the dealer's thumbs, square the pack and slide
it to the player on the left to cut. Draw each card from the bottom, including
the two private partner passes in a four-player hand and the face-up vira.
Leave each delivery face down until its owner gathers the three cards.
Let the forearm turn with the palm while the fingers stay on the paper.

Unplayed cards stay in the player's grip, fanned toward their owner. Looking
up lowers the wrists while keeping the cards tilted and visibly above the
felt. The thumbs press the faces and the fingers wrap across the backs.
Keep the first-person fan steady. Other players carry their cards in the
style of their chosen model. One peers over a low fan, another rests a
free hand on the rail. Leave bare upper arm below the cuff so the sleeve
can move clear of the elbow.

During a play, keep the pinch on the selected paper until release. The free
edge flexes slightly, then settles flat as its shadow sharpens. Open
the fingers as the card drops, sound the landing at first contact and let
it slide to a stop. For pegado, gather both cards before the throw and
let the top card slide slightly farther.

Leave the last trick in view for the players' reactions. Keep the hand
result to one side while each player closes any unplayed cards face down,
pulls the outside cards in with their fingertips and turns the pile over.
Stagger the reaches. The outgoing dealer uncovers the vira and returns it
to the stock. Slide the piles to the next dealer, who brings the edges
flush between both hands before the shuffle.

Frame the held fan in the lower center above the controls. When a card is
played, close its gap and keep the remaining ranks legible. Hovering shows the
card's name while its position stays fixed. Leave open felt for each seat's
played cards. Tuck the vira face up under the dealer's deck with enough of
the card exposed to recognize it. Keep its rank and suit readable in the HUD.
Align the hand heading, envido value and actions on the same centerline.

On a playable turn, tilt toward the local hand after the last card lands.
Once the player adjusts the view, leave turn framing under their control.
The camera briefly turns toward a canto caller, then returns to the previous
table or hand view. Manual look takes priority throughout.
Players can turn off canto camera movement in the table menu. Reduced motion
uses a visual cue for the caller.

Give the room code its own copy control and keep the menu button beside it.
Anchor the open menu to its button on desktop and keep every setting within
reach on a phone.

Every face of the Spanish deck carries its suit's _pinta_ on both horizontal
inner borders. Oros has a continuous line, copas has one break, espadas has
two, and bastos has three. Preserve the breaks on the courts and at the
smallest displayed hand size. Print serif ranks in opposite corners, small in
Classic and taller and bolder on the 3D table. Keep the numbers on the paper
so they turn and catch the light with the card. Use the same two-way red back
for every hidden card.

The Classic match retains green felt, the established seat geometry, and its
viewport-fitting table/hand/action dock. The lobby's ambient cards do not run in
a match. Preserve the measured Safari rendering improvements.

In Classic, keep deck and vira to the dealer's right, large enough to recognize, clear of
player badges and played cards. Countdown and turn text must not obscure card
values. Gameplay cards are opaque; hand labels stay below end-of-game overlays.
Cards on the table and cards in hand have distinct spaces.

In either mode, identify a new canto with a brief printed banner showing
the speaker and their words. Use red for Truco, gold for Envido and Flor,
mint for Quiero and a dark coral outline for No quiero. Pair the colors
with labels and icons. Keep the wager, remaining time and legal replies
readable after the banner clears. Sound one wooden knock for Truco and two
for a raise. Give Envido, Flor, Quiero and No quiero distinct cues.
Joining a hand or reconnecting should never replay a call.

Keep deals softer than plays. Vary the paper sounds between cards and pan
them gently toward the seat. A pegado lands with one heavier tap. Keep
private signals silent. At ten seconds, give one quiet reminder only to a
player who can act. Honor reduced motion and keep the volume and mute for
table effects independent of voice chat.

A vuelta marks its winning card on the felt once the last card lands.
Use the next lead only for a completed open vuelta. An emparde or a hidden
pegado can pass the turn without settling that vuelta. Keep the next play
available while the card and its ribbon are highlighted.

Give the hand result precedence over a vuelta and the match result precedence
over both. A hand shows the winning team's total, a breakdown of the stones,
and the time to the next cut. Leave the middle of the 3D table clear for the
players to gather their cards. The final score and rematch controls accompany
the Perico cup. Use the match winner even if the other team took the cards.

Reserve confetti and the sound of stones for a fresh win by the seated player
or their partner. The room applauds only a match win. Keep outcomes readable
with reduced motion, with effects muted, or on return to an ended match.
Never celebrate a departure as a scored hand.

Primary canto replies stay visible. Secondary raises, chat, voice, and history
can use expandable panels on small screens. Long menus scroll within their own
panels, not by pushing the hand or reply buttons outside the viewport. Clear a
player's canto bubble when their card turn ends; retain the full canto history.
Reserve stable rows for card actions and canto replies so switching between them
does not resize the tabletop. Place history, card sound, signals, and chat in a
vertical toolbar on the right, clear of the hand, with at least 44px touch targets.
Keep connection status separate below the play area.

Team labels are “Nosotros” and “Ellos” for seated players and “Equipo 1” and
“Equipo 2” for spectators. Declarations remain explicit choices; presentation
must not silently change a legal action or conceal a legal omission.

## Accessibility, errors, and states

Use the existing shadcn-svelte primitives and native elements where appropriate.
Keep visible keyboard focus, labels, at least 44px interaction targets, and
accessible names for icon buttons. Native disclosures must work with keyboard
and touch. Dialogs trap focus, restore it on dismissal, and remain readable on
short screens.

Place input-related errors directly below their fields, associate them with
`aria-describedby`, focus the first invalid field, and clear errors on editing.
General failures use a focused, readable alert. A failed table request is an
error with retry, never an empty list. Background refreshes must not steal focus.
Loading, no tables, and no filter matches are separate states.

## Footer and attribution

The lobby footer appears after the content, centered and readable. On short or
mobile pages it follows the normal document flow; it never covers controls.
Use exactly:

Desarrollado por [neiam00](https://github.com/neiam00) @ [Hyaxe](https://hyaxe.com) | 2026

Keep “Créditos y cartas” available beside or below this credit. Credit the
original Retruco deck and preserve the separate attribution for the social
preview. Use local DiceBear avatars in the lobby, seated human models at the
3D table, and Lucide functional icons.

## Verification

Inspect desktop and mobile screenshots, with empty and populated tables. Check
keyboard access, account dialogs, expanded room options, filtering, invitation
codes, and inline errors. Verify ambient motion, pause/resume, reduced motion,
and navigation away from the lobby in WebKit as well as Chromium. Run Svelte
checks, ESLint, formatting, and relevant existing browser tests. No background
redesign may regress active-match layout or card rendering performance.
