# Retruco frontend | [retru.co.ve](https://retru.co.ve)

A Spanish-language web client for Venezuelan Truco. Play one-on-one or in teams,
with guests, accounts, public or private tables, spectators, chat, voice, and CPU
opponents. The [Go backend](https://github.com/neiam00/retruco-backend) owns the
rules and match state.

The client uses SvelteKit, TypeScript, and Tailwind. See [DESIGN.md](DESIGN.md)
for interface guidance.

## Getting started

Install Node 26 and the pnpm version specified in `package.json`. Start the
backend with a migrated PostgreSQL database, then run:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open `http://127.0.0.1:5173`. The development server proxies `/api` and
WebSocket connections to `127.0.0.1:8080`. Copy `.env.example` to `.env` only if
you need to override the defaults. Account registration and login require
Turnstile keys configured on the backend; guest play does not.

## Amigos

Open Amigos in the lobby, on the cup page or in Torneos. Add a registered
player by username or from a player card. Mi enlace copies a personal link
that fills in the username for the recipient. Both players choose whether
to connect. Solicitudes lets players accept, decline or withdraw a request.

Friends appear online during a connected game or for 35 seconds after a
refresh. The app checks while the lobby, cup, tournaments or waiting room
is visible. Select Visible para amigos to switch to Invisible. This
preference survives sign-out and applies to all devices.

Use Invitar amigos at a waiting table to send an in-app invitation.
In a four-player game the recipient can choose to sit across from the
inviter or play against them. Both public and private tables work. Seats
remain open until claimed. Invitations expire after two minutes and can
be withdrawn under Invitaciones. No external message is sent.

## Torneos

Open `/torneos` to organize a knockout tournament, join with a code or
link, or revisit recent brackets. Choose four or eight singles players,
or four or eight fixed pairs. Each player joins individually. In doubles,
propose a partner and wait for acceptance. Players can separate before
the organizer starts the random draw. Partners sit across from each other.

Choose Estoy listo within ten minutes for each match. Every player must
check in. After two minutes, a fully ready side may claim a walkover.
Enter the private table within two minutes once it opens. Each round is
a single 12-point game with flor por derecho. Ver torneo returns to the
bracket. Both winners in a pair can download the shared 1080 × 1350
trophy card. Tournament games stay outside the league and weekly cup.

## Clubes

Open `/clubes` to find a public club or join with a link or eight-character
code. Each account can join one club of up to 24 players. Founders choose
a name, tag, colors, symbol and visibility. Members can copy an invitation
link and download the crest. Captains can transfer leadership, remove or
unblock players, and dissolve the club by confirming its tag.

Every eligible weekly cup win after joining contributes to the current
club. A winning pair from one club adds two victories. The tally uses
current members only. Private clubs stay out of the directory and rankings.
Sharing their code allows a signed-in player to preview and join the club.

### Guerra de clubes

Public club captains can use **Elegir rival** and the crossed swords in the
directory. The other captain has 24 hours to accept. Acceptance starts a
new 24-hour clock and locks the lineups. Switching clubs cannot move points
or enroll a player twice. Only the three highest contributions on each side
count. Each public win by score without CPU seats earns a point per winning
member. A win against someone on the opposing roster is worth two.

Open **Ver aportes de ambos clubes** to see individual wins and bonuses.
The club panel shows MVPs, a live countdown, the last five results and
total trophies. A tie earns neither side a trophy.

## Liga and Salón de la fama

Visit `/liga` to create a rated table, join an open one or view current
and previous standings. Ratings start at 1000 each calendar month in
Caracas. Singles and doubles have separate individual ratings. The first
three games determine placement. Bronce is below 980, Plata starts at 980,
Oro at 1040, Diamante at 1120 and Maestro at 1200. The personal panel
shows promotion progress and the six most recent rating changes.

Only public league tables with registered players, 12 points, flor por
derecho and no CPU seats are rated. A rematch counts separately. Leaving
after play starts counts as a loss for the entire side. Scored league
wins also count toward the weekly cup and eligible club totals.

Use **Buscar partida** in the current season to enter the automatic queue
alone. For 2 vs 2 the server finds three other players and balances the
teams. The rating range grows with waiting time. Keep the league open and
select **Estoy listo** within 25 seconds of a proposal. If a player misses
the check, confirmed players keep their place. A search expires after
15 seconds without contact. If everyone confirms, all players have up to
two minutes to enter the assigned table. A no-show before the game begins
costs no points. Ranked spectators see only public plays.

### Premios de temporada

Open **Premios** at `/liga?premios=1`. Each month has its own emblem and
dated card back. Play three ranked games and win at least one by score
in a single format. The best division reached after qualifying determines
the finish. First-place players with a scored win in that format also
unlock a crown when the month closes, including ties.

**Reclamar y usar** equips a set for the account. Claim old editions at
any time, upgrade after a promotion or select **Quitar conjunto** to return
to the default deck. The avatar emblem appears on the ladder and at the
table. New seats use the selected look for the whole series. The 3D view
uses one matching design across the player's entire deck.

### Repeticiones

Select **Ver repetición** on a result, in **Mi historial** or next to a
recent league result. Each rematch opens separately. Only signed-in players
who held a seat can reopen a recording. The timeline starts at the cut and
keeps the public plays, calls and scores. It excludes chat, team signals,
private hands and hidden card values. Earlier games without recordings and
abandoned tables have no replay link.

Use the slider, play at 0.5× to 3×, select a play or jump between hands.
Space toggles playback, arrow keys step through plays and Shift with an
arrow jumps between hands. Playback pauses when the tab is hidden.

### Salón de la fama

`/liga?salon=1` lists eligible first-place finishers from past seasons
and winners of tournaments that opted into publication at creation.
Entrants see the publication notice before joining. Search by player
or tournament name, or switch between league and tournament titles.
A title requires at least one win by score. Private draws and old
tournaments without publication consent stay out of the Hall.

## Copa semanal

Open the lobby trophy or visit `/ranking` to see this week's or last week's
wins across public human games. Switch between all games, singles and 2 vs 2.
Duplas ranks the ten winningest partnerships and shows your best pairing
even outside the top ten. Both partners must play with registered accounts.
Signed-in accounts also see their own position and weekly head-to-head
records. Sharing a result includes the selected format and week. Links older
than the previous week show the current standings with a notice.

Solo amigos ranks you among your current friends, including those outside
the public top 50. It works for both weeks across General, 1 vs 1 and 2 vs 2.
The private view uses the same eligible games as the public cup.

Select a player or open Mi ficha from the lobby to see recent form, streaks
and weekly cards for the selected format. Earn Siete de oros for seven wins,
Mano caliente for three consecutive wins, As de espadas for a shutout and
Ovación for five applause. Download your own card as a 1080 × 1350 PNG
generated in the browser.

After a scored human game, each player can applaud their opponents once
from the result screen. Private matches, CPU games and forfeits are excluded
from the cup. Quick reactions in chat are available to spectators and
players, preserve any draft and have no effect on applause.

## Series and challenges

Choose a single game, best of three or best of five when creating a table.
Human players vote to continue after each game or to start a new series
after a side wins. The history shows the series score after each game.

Signed-in players can challenge a cup rival from a player card or Tus duelos.
Check Retos in the lobby or cup to respond. Keep either page open while
waiting. Invitations expire after two minutes and are cleared on server
restart. Acceptance reserves a private 12-point singles table for up to two
minutes while both players connect. No points are awarded for a no-show.
Apply backend migrations through 00011 and deploy the matching API
before publishing the frontend.

## Checks

```sh
pnpm lint
pnpm check
pnpm test
pnpm build
pnpm exec playwright install chromium webkit
pnpm test:e2e
```

The browser suite needs the frontend and backend running and a **disposable**
database: it creates accounts and matches and performs game actions. Set
`TEST_API_ORIGIN` if the backend is not at `http://127.0.0.1:8080`. For account
tests, configure the backend with Cloudflare's [Turnstile test keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/),
`APP_ENV=development`, and the frontend origin in `ALLOWED_ORIGINS`.

## Deployment

Configure separate backend origins and proxy secrets for preview and production
in Cloudflare Pages. Set your production branch in the Pages project settings.
Deploy a compatible backend before enabling a new browser CPU protocol.

The Cloudflare Pages build command is `pnpm build`, with output in
`.svelte-kit/cloudflare`. Leave `API_ORIGIN` empty to use the same-origin
`/api` proxy. Set `BACKEND_ORIGIN` to the backend HTTPS origin and
`API_PROXY_SECRET` to the same private value used by the backend. Configure the
backend's allowed origins for the deployed frontend. Do not point the backend
origin at the frontend itself.

`CARD_ASSET_ORIGIN` optionally points to a CDN containing `/cards/`;
`GOOGLE_ANALYTICS_ID` enables analytics. See `.env.example` for all variables.
`SITE_ORIGIN` optionally sets the public origin at build time, for example
`https://cards.example.com`. When set, public pages, `robots.txt`, and
`sitemap.xml` are prerendered with that origin. Leave it empty to render them
per request using the current hostname; this also works on custom domains and
preview deployments without new configuration. The WebSocket security policy
allows the corresponding origin. Rebuild after changing `SITE_ORIGIN`.

Voice requires HTTPS outside localhost and a TURN relay for networks that
cannot establish direct connections; see the backend's
[voice guide](https://github.com/neiam00/retruco-backend/blob/master/deploy/VOICE.md).

## Assets and CPU engine

The 40 playable faces and the common back are original Retruco illustrations.
See the [artwork notice](static/cards/ATTRIBUTION.md). Edit `artwork/cards/*.svg` and
run `pnpm cards:build` to regenerate the WebP files and manifest. The build also
runs this conversion. Keep the generated content-hashed filenames when
publishing the deck to a CDN.

Edit `artwork/social-preview.html` and run `pnpm social:build` to regenerate the
social image; this requires Playwright Chromium. See
[the image license](static/og-image.LICENSE.md).

## 3D table

The v2 client renders the match and guided tutorial with Three.js and WebGL 2.
The scene fills the browser viewport. Scores, the turn timer, and actions sit
over the scene and stay within the device's safe area.
Players can switch between 3D and Classic in the same hand. The browser keeps
the selected view locally. The live game continues through a graphics failure.
Both views use the server's seat-specific snapshot, including card and signal
visibility.

The original room and rigged characters are in `artwork/table3d/`. The browser
loads the exports and card atlas from `static/table3d/` when entering 3D.
Use the wardrobe before taking a seat or in a waiting room. The server saves
changes for guests and registered players. Filling the last seat starts play.

To rebuild the artwork, install the frontend dependencies and run these from
the frontend root with Python, Node.js and Blender 5.3 on your path:

```sh
python3 artwork/cards/draw.py
pnpm cards:build
blender --background --python artwork/table3d/build.py
```

The first step draws two versions of each face in one editable SVG. They share
the illustration, with larger corner numbers for the angled 3D view. The second
step builds the Classic images and 3D atlas and checks the numbers and suit
markings at both ends of each print. Blender packs that atlas into the editable
deck and player preview.
For the [El Perico](DESIGN.md#3d-art-direction) set, Blender calls
`artwork/table3d/prints.mjs` to draw the wall prints, wood grain, sky,
ridges and felt with Sharp. The textures are packed into the scene and web export.
The valley and cable car paths are built in Blender. In `src/lib/table3d/`,
`seat-motion.ts` sets each model's posture and habits. `deck-motion.ts`
coordinates the riffle, cut, bottom deal and pickup with the rig. The cutter
sees the submitted split. Other seats see an even split because the public
event omits the cut point. The server determines the hands in every view.
`card-play.ts` drives a played card and its hand until release.
`collection.ts` uses the cards still on the table and in each player's grip
to gather the piles during the result pause. The outgoing dealer collects
the vira and stock. The incoming dealer squares all forty cards in the
starting position for the next riffle.
The sleeve and hand shading is stored on the player mesh. The renderer adds the linen
weave and projects the card shadows from the overhead lamp.

To rebuild just the room or the character, append `-- room` or `-- player`
to the Blender command. The room build also runs a Cycles diffuse bake for
the plaster, shutters, furnishings, floor and ceiling. Rebuild and ship
`room.glb`, `room-light.webp` and `room-light-small.webp` together. The first
UV set carries the original prints. The second places the baked light and
shadows over them. The wardrobe and low quality preset use the smaller map.
The table, players and cards keep their live lighting.

Development and preview builds default to 3D. The production Pages build on
`master` defaults to Classic until the mobile release check passes. Set
`VITE_TABLE_3D_DEFAULT=true` when enabling that release, or `false` to roll
back the default. Explicit player preferences take precedence.

For the release check, run a full 2v2 table with voice and a browser CPU seat
for 20 minutes on a physical budget Android phone in Chrome and an older
iPhone in Safari. Record cold load time, animation frame intervals, touch
errors, and whether the same hand remains playable after graphics context
loss. All 3D quality settings target 60 fps during play and camera motion.
Quiet matches use less frequent frames for breathing, blinks and glances.
Idle drawing stops when the tab is hidden, the match is paused or reduced
motion is enabled. Both mobile presets cap the render device
pixel ratio at 1. Exercise portrait at 360 CSS pixels and landscape, including
a canto interrupting card selection and a pegado.

## Browser CPU

A dedicated Web Worker selects legal moves and signals for CPU seats. The
server validates each action against the current game state. Local builds and
branch previews use the built-in TypeScript heuristic by default. The [backend ML project](https://github.com/neiam00/retruco-backend/tree/master/ml)
trains and exports optional learned policies.

Cloudflare Pages production builds load the approved CPU policy from
`/cpu/value-and-team-v19-e1d6dcb3/manifest.json`. The production build
variables below override that default. Set `VITE_CPU_ML_ENABLED=false` and
rebuild to switch back to the heuristic.

To serve an approved policy, set `VITE_CPU_ML_ENABLED=true` and point
`VITE_CPU_MODEL_MANIFEST` at its same-origin manifest when building. The bundle
contains `manifest.json`, `policy.bin` and `policy.wasm`. The worker checks
the approval flag, model format, encoder, choice policy and both SHA-256
digests. A loading or inference failure selects the heuristic for that session.

Recurrent policies keep separate hand memory for each CPU seat. The server
records the observations each seat was allowed to see, including off-turn
events. On reconnect or a controller handoff the worker replays that journal
in pages, then resumes decisions at the acknowledged cursor. The centralized
training critic stays on the training machine.

When the Go heuristic changes, regenerate the native parity fixture from the
backend checkout and run the frontend tests:

```sh
go run ./cmd/cpu-fixtures > ../frontend/src/lib/cpu/testdata/native-policy.json
```

The legacy Go WebAssembly build has its own
[manifest](src/lib/cpu/vendor/manifest.json) with the backend revision, Go version
and file hashes. Run `pnpm update:cpu ../backend` from the frontend checkout
to regenerate that build.

## Local CPU evaluation

Check out the backend beside this repository as `../backend`. Install Docker,
Go, the project dependencies and Playwright Chromium. Set `BUNDLE` to an exported
candidate bundle, then run from the frontend checkout:

```sh
pnpm exec playwright install chromium
node scripts/test-cpu-integration.mjs "$BUNDLE" output/cpu-review --human-review
```

The launcher starts a disposable PostgreSQL database, builds the local API,
and runs a loopback Vite server with the selected model. It finishes a 1v1 and
a 2v2 browser match before printing the address for interactive play. Use a
fresh output directory for each session. Ctrl+C stops its local services.

Omit `--human-review` to run the browser recovery tests, including controller
handoff, server restart, and fallback for damaged or unavailable assets.
`CPU_SOAK_MATCHES` sets the number of rematches per mode (default 2).
The development worker can load an evaluation bundle on loopback. Production
builds require an approved manifest even if the evaluation flag is set.

To exercise that production check or measure a candidate with its matching
benchmark cases:

```sh
VITE_CPU_ML_ENABLED=true VITE_CPU_EVALUATION=true VITE_CPU_MODEL_MANIFEST=/cpu/release/manifest.json pnpm build
node scripts/check-cpu-production.mjs
node scripts/benchmark-cpu.mjs "$BUNDLE" "$CASES_JSON" output/cpu-benchmark/report.json 200
```

The benchmark records startup, inference latency and memory use. Recurrent
cases include replay of a full hand journal. Device emulation is reported
separately from direct worker measurements. Build releases from a clean
checkout so local preview assets in `static/cpu-evaluation/` stay local.

## License

The project code is available under the [MIT License](LICENSE). The game
assets and third-party material have the following notices:

- The original game deck and Blender artwork use the project's MIT license.
  See the [card artwork notice](static/cards/ATTRIBUTION.md).
- The social preview image is licensed under CC BY-SA 3.0; see its
  [license and attribution](static/og-image.LICENSE.md).
- The vendored UI components have their own [MIT license](src/lib/components/ui/LICENSE.md).
- The bundled Go runtime is covered by the [Go license](src/lib/cpu/vendor/LICENSE.GO).
- Nunito Variable is distributed under the SIL Open Font License. Other
  dependencies are subject to their respective licenses.
