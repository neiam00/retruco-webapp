<script lang="ts">
  import { Share2 } from '@lucide/svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import CantoFlash from './CantoFlash.svelte';
  import TrickPrize from './TrickPrize.svelte';
  import type { TableCue, TableOutcome } from '#lib/table3d/presentation.js';
  import Card from '#lib/components/Card.svelte';
  import PlayerSeat from '#lib/components/PlayerSeat.svelte';
  import { cantoName, commandLabel } from '#lib/command-labels.js';
  import { eventLabel, qualifiedEnvidoOpening } from '#lib/game-events.js';
  import { teamLabel } from '#lib/team-labels.js';
  import type { Snapshot } from '#lib/protocol.js';

  let {
    snapshot,
    seconds,
    myTurn,
    cue,
    prize,
    immersive = false,
    oninvite,
  }: {
    snapshot: Snapshot;
    seconds: number;
    myTurn: boolean;
    cue?: TableCue;
    prize?: TableOutcome;
    immersive?: boolean;
    oninvite: () => void;
  } = $props();

  let game = $derived(snapshot.state);
  let paused = $derived(snapshot.cpuPaused || snapshot.updating || snapshot.paused);
  let trick = $derived(prize?.type === 'trick' && !cue ? prize : undefined);
  let missingPlayers = $derived(
    snapshot.config.players - snapshot.seats.filter((seat) => seat.id).length,
  );
  let perspective = $derived(snapshot.seat < 0 ? snapshot.perspective : snapshot.seat);
  let respondingTeam = $derived(game?.pending ? 1 - game.pending.caller : undefined);
  let latestEvent = $derived(snapshot.events?.at(-1)?.event);

  let leyOpening = $derived(qualifiedEnvidoOpening(snapshot));
  let pendingLabel = $derived(
    game?.pending?.kind === 'truco'
      ? commandLabel({ type: 'call', kind: 'truco', amount: game.pending.value })
      : game?.pending
        ? (leyOpening?.label ?? cantoName(game.pending.kind))
        : '',
  );

  function seatName(seat: number) {
    return snapshot.seats[seat]?.name || 'Puesto libre';
  }

  function announcement(seat: number) {
    const events = snapshot.events ?? [];
    for (let index = events.length - 1; index >= 0; index--) {
      const item = events[index];
      if (item.event.automatic && item.event.type === 'respond') continue;
      if (item.event.seat === seat && item.hand === game?.handNumber) {
        if (['play', 'stack', 'burn'].includes(item.event.type)) {
          return item.event.automatic ? '' : eventLabel(item.event);
        }
        const label = eventLabel(item.event);
        if (label) return label;
      }
    }
    return '';
  }

  function position(seat: number) {
    const relative = (seat - perspective + snapshot.config.players) % snapshot.config.players;
    if (snapshot.config.players === 2) return relative === 0 ? 'bottom' : 'top';
    return ['bottom', 'right', 'top', 'left'][relative];
  }
</script>

<section
  class={[
    'felt-table',
    {
      'four-player': snapshot.config.players === 4,
      active: !!game,
      immersive,
      announcing: (!!cue || !!trick) && !immersive,
    },
  ]}
  aria-label="Mesa de truco"
>
  {#if trick}
    <TrickPrize outcome={trick} name={seatName(trick.seat)} viewer={snapshot.seat} {immersive} />
  {/if}
  {#if latestEvent?.automatic && latestEvent.type === 'respond'}
    <div class="team-response" role="status">
      {teamLabel(latestEvent.seat % 2, snapshot.seat)}: {eventLabel(latestEvent)}
    </div>
  {/if}
  {#if !immersive}
    {#if cue}<CantoFlash {cue} />{/if}
    <div class="table-outline" aria-hidden="true">
      {#if game}
        {#each ['nw', 'ne', 'sw', 'se'] as corner (corner)}
          <svg class={corner} viewBox="0 0 102 64" fill="none" stroke="currentColor">
            <path d="M1 63V19Q1 1 19 1H101M7 45V20Q7 7 20 7H73M15 36V24Q15 15 24 15H46" />
            <path
              fill="currentColor"
              stroke="none"
              d="M28 22l3 5 7 2-7 2-3 6-3-6-6-2 6-2zM81 7l4-2 6 2-6 2z"
            />
          </svg>
        {/each}
      {/if}
    </div>
  {/if}
  <div class="scoreboard" aria-label="Marcador">
    {#each [0, 1] as team (team)}
      {const score = $derived(game?.scores[team] ?? 0)}
      {#if team === 1}<span class="score-target">A {snapshot.config.target}</span>{/if}
      <div
        class={{
          ours: team === (snapshot.seat < 0 ? 0 : snapshot.seat % 2),
          paid: prize?.type === 'result' && team === prize.winner,
        }}
      >
        <span>
          {teamLabel(team, snapshot.seat)}{#if game?.privando?.[team]}<small>Privando</small>{/if}
        </span>
        {#key score}<strong>{score}</strong>{/key}
        <i
          class="progress"
          aria-hidden="true"
          style:--portion={Math.min(1, score / snapshot.config.target)}
        ></i>
      </div>
    {/each}
  </div>

  {#if !immersive}
    {#each Array.from({ length: snapshot.config.players }, (_, seat) => seat) as seat (seat)}
      <div class={['seat', 'seat-' + position(seat)]} data-seat={seat}>
        <PlayerSeat
          emblem={snapshot.seats[seat]?.emblem}
          name={seatName(seat)}
          team={teamLabel(seat % 2, snapshot.seat)}
          remaining={game?.seats[seat].remaining ?? 3}
          self={seat === snapshot.seat}
          mano={seat === game?.mano}
          showAvatar={!!game}
          announcement={announcement(seat)}
          active={game?.turn === seat && !game.pending && game.phase === 'playing'}
          answering={respondingTeam === seat % 2}
        />
        {#if game?.vira && seat !== perspective}
          <div class="seat-hand" aria-hidden="true">
            {#each Array.from({ length: game.seats[seat].remaining }, (_, index) => 3 - game.seats[seat].remaining + index) as card (card)}
              <span data-card-back={card}>
                <Card hidden width={20} intro={false} emblem={snapshot.seats[seat]?.emblem} />
              </span>
            {/each}
          </div>
        {/if}
      </div>
    {/each}

    <div class="play-zone">
      <svg class="direction-ring" viewBox="0 0 360 360" fill="none" aria-hidden="true">
        <circle cx="180" cy="180" r="174" stroke-dasharray="3 13" />
        <circle cx="180" cy="180" r="156" />
        <path d="M 306 92 A 154 154 0 0 0 64 82 M 64 82 l 2 -25 M 64 82 l 26 -1" />
        <path d="M 54 268 A 154 154 0 0 0 296 278 M 296 278 l -2 25 M 296 278 l -26 1" />
      </svg>
      <div class="table-watermark" aria-hidden="true">
        <svg viewBox="0 0 120 120" fill="currentColor">
          <circle cx="60" cy="60" r="55" fill="none" stroke="currentColor" stroke-width="1.5" />
          <circle cx="60" cy="60" r="51" fill="none" stroke="currentColor" stroke-dasharray="1 5" />
          <path
            fill-rule="evenodd"
            d="M26 91Q34 71 39 55C44 38 48 21 66 21Q78 21 86 33C75 32 68 36 67 43Q66 54 80 55C78 75 57 79 44 76L35 92L42 78ZM55 52Q40 59 37 78Q52 73 64 58L46 71L66 51ZM60 29a4 4 0 1 0 .01 8a4 4 0 1 0-.01-8"
          />
          <path
            d="M71 45Q76 31 89 36Q98 39 96 53Q93 45 86 45Q77 53 71 45M25 97L95 68L92 73L25 99Z"
          />
        </svg>
      </div>
      {#if game}
        {#each game.seats as seat, index (index)}
          <div
            class={['played-group', 'played-' + position(index)]}
            aria-label={'Cartas de ' + seatName(index)}
          >
            {#each seat.plays as play, round (round)}
              {#if play.present}
                <div
                  class={[
                    'played-card',
                    {
                      burned: play.burned,
                      'took-trick': trick?.round === round && trick.seat === index,
                    },
                  ]}
                  data-play-seat={index}
                  data-play-round={round}
                  style:--tilt={round * 7 - 7 + 'deg'}
                >
                  <Card
                    card={play.card}
                    hidden={!play.card}
                    width={70}
                    intro={false}
                    emblem={snapshot.seats[index]?.emblem}
                  />
                  <span>{play.burned ? 'Quemada' : round + 1 + '.ª'}</span>
                </div>
              {/if}
            {/each}
          </div>
        {/each}
      {/if}
    </div>

    {#if game}
      <div class={['deck', 'dealer-' + position(game.dealer)]}>
        <div class="deck-back" data-deck>
          <Card hidden width={54} emblem={snapshot.seats[perspective]?.emblem} />
        </div>
        {#if game.vira}
          <div class="vira">
            <Card card={game.vira} width={72} />
            <span>LA VIRA</span>
          </div>
        {/if}
      </div>
    {/if}
  {/if}

  {#if !game || game.phase === 'playing' || paused}
    <div
      class={[
        'table-status',
        {
          expanded: !game || (game.phase !== 'playing' && !paused),
          live: !paused && game?.phase === 'playing',
          yours: myTurn || (snapshot.seat >= 0 && respondingTeam === snapshot.seat % 2),
          challenge: !!game?.pending,
          paused: paused,
        },
      ]}
    >
      {#if !game}
        <span class="status-eyebrow">La mesa está puesta</span>
        <h1>
          {missingPlayers === 1 ? 'Falta' : 'Faltan'}
          {missingPlayers} para repartir.
        </h1>
        <p>Invita a tus panas. Aquí los esperamos.</p>
        <Button onclick={oninvite}><Share2 size={16} />Invitar a mis amigos</Button>
      {:else if paused}
        <div class="turn-message" role="status">
          <span class="turn-dot"></span>
          <strong>Partida en pausa</strong>
        </div>
        <p>{snapshot.updating ? 'Actualización en curso.' : 'Esperando a los jugadores.'}</p>
      {:else}
        <div class="turn-message">
          <span class="turn-dot"></span>
          {#if game.pending}
            <strong title={pendingLabel}>{pendingLabel}</strong>
            {#if game.pending.value !== 100 || game.pending.kind !== 'truco'}
              <span class="wager-value">
                {game.pending.value === 100 ? 'Vale partida' : game.pending.value + ' piedras'}
              </span>
            {/if}
          {:else}
            <strong title={myTurn ? 'Tu turno' : 'Juega ' + seatName(game.turn)}>
              {myTurn ? 'Tu turno' : 'Juega ' + seatName(game.turn)}
            </strong>
          {/if}
          <span
            class={['timer', { urgent: seconds <= 10 }]}
            style:--clock={Math.min(100, Math.max(0, (seconds / 30) * 100)) + '%'}
            aria-label={seconds + ' segundos restantes'}
          >
            {seconds}s
          </span>
        </div>
        {#if game.pending}
          <p>
            {#if leyOpening?.speaker !== undefined}
              {seatName(leyOpening.speaker)} dijo «A ley» ·
            {/if}
            Responde: {teamLabel(1 - game.pending.caller, snapshot.seat)}{game.suspended
              ? ' · Truco en espera'
              : ''}
          </p>
        {:else}
          <p>
            {game.round + 1}.ª vuelta{game.mandatoryStack
              ? ' · Todos juegan pegado'
              : game.trucoValue > 1
                ? game.trucoValue === 100
                  ? ' · Vale partida'
                  : ' · ' + game.trucoValue + ' piedras'
                : ''}
          </p>
        {/if}
      {/if}
    </div>
  {/if}
</section>

<style>
  .felt-table {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    /* Reserve space for the deck on either side of the central playing area.
       Only the row containing the deck grows; player panels never cover it. */
    grid-template-rows: 140px auto var(--side-seat-height, 0px) auto minmax(280px, 1fr) auto 80px;
    padding-bottom: 20px;
    color: #f1f0e6;
    overflow: hidden;
  }
  .team-response {
    position: absolute;
    top: 4px;
    left: 50%;
    transform: translateX(-50%);
    padding: 8px 12px;
    background: #e9e2bd;
    color: #20372b;
    border-radius: 8px;
    font-size: 10px;
    z-index: 8;
  }
  .table-outline {
    position: absolute;
    inset: 10% 4% 12%;
    border: 1px solid #9bbfab0d;
    border-radius: 50%;
    box-shadow:
      0 0 0 35px #90b9a103,
      0 0 0 80px #90b9a102;
  }
  .scoreboard {
    position: absolute;
    top: 22px;
    left: 28px;
    display: flex;
    align-items: center;
    gap: 20px;
    padding: 12px 20px;
    border: 1px solid #b9c6b91c;
    border-radius: 14px;
    background: #10251c80;
  }
  .scoreboard > div {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .scoreboard span {
    font-size: 9px;
    color: #9eb6a6;
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }
  .scoreboard strong {
    font-size: 22px;
    font-weight: 600;
  }
  .scoreboard small {
    display: block;
    margin-top: 3px;
    font-size: 8px;
    color: #e6d59c;
  }
  .score-target {
    border-inline: 1px solid #92ac9826;
    padding-inline: 14px;
  }
  .seat {
    position: absolute;
    z-index: 3;
  }
  .seat-hand {
    position: absolute;
    bottom: 2px;
    left: 9px;
    display: flex;
    pointer-events: none;
  }
  .seat-hand span + span {
    margin-left: -11px;
  }
  .seat-hand span:first-child {
    transform: rotate(-12deg);
  }
  .seat-hand span:last-child {
    transform: rotate(12deg);
  }
  @media (max-width: 650px) {
    .seat-hand {
      left: 5px;
    }
    .seat-hand :global(img) {
      width: 14px;
      height: auto;
    }
    .seat-hand span + span {
      margin-left: -8px;
    }
  }
  .seat-top {
    top: 50px;
    left: 50%;
    transform: translateX(-50%);
  }
  .seat-left {
    position: relative;
    grid-column: 1;
    grid-row: 3;
    place-self: center start;
    margin-left: 5%;
    transform: rotate(-3deg);
  }
  .seat-right {
    position: relative;
    grid-column: 1;
    grid-row: 3;
    place-self: center end;
    margin-right: 5%;
    transform: rotate(3deg);
  }
  .seat-bottom {
    position: relative;
    grid-column: 1;
    grid-row: 7;
    place-self: center;
  }
  .four-player {
    --side-seat-height: 100px;
  }
  .play-zone {
    position: relative;
    grid-column: 1;
    grid-row: 5;
    place-self: center;
    width: min(460px, calc(100% - 24px));
    height: 280px;
  }
  .direction-ring {
    position: absolute;
    width: 100%;
    height: 100%;
    stroke: #a1c6ae;
    stroke-width: 1;
    opacity: 0.14;
  }
  .table-watermark {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    font:
      italic 70px 'Nunito Variable',
      sans-serif;
    opacity: 0.06;
  }
  .played-group {
    position: absolute;
    display: flex;
    justify-content: center;
    min-width: 70px;
  }
  .played-top {
    top: 10px;
    left: 50%;
    transform: translateX(-50%);
  }
  .played-bottom {
    bottom: 10px;
    left: 50%;
    transform: translateX(-50%);
  }
  .played-left {
    left: 0;
    top: 50%;
    transform: translateY(-50%) rotate(-8deg);
  }
  .played-right {
    right: 0;
    top: 50%;
    transform: translateY(-50%) rotate(8deg);
  }
  .played-card {
    position: relative;
    transform: rotate(var(--tilt));
  }
  .played-card + .played-card {
    margin-left: -35px;
  }
  .played-card span {
    display: block;
    text-align: center;
    font-size: 8px;
    color: #b8c9b8;
    margin-top: 5px;
  }
  .burned {
    opacity: 0.4;
  }
  .deck {
    position: relative;
    grid-column: 1;
    display: flex;
    align-items: flex-start;
    gap: 12px;
    /* Leave room for the next seat's canto bubble as well as its panel. */
    margin: 20px 28px 40px;
    z-index: 1;
  }
  /* Right is from the dealer's seat, facing the centre of the table. */
  .dealer-top {
    grid-row: 2;
    justify-self: start;
  }
  .dealer-right {
    grid-row: 2;
    justify-self: end;
  }
  .dealer-bottom {
    grid-row: 6;
    justify-self: end;
  }
  .dealer-left {
    grid-row: 6;
    justify-self: start;
  }
  .deck-back {
    border-radius: 5px;
    box-shadow:
      -2px 2px #d6d5bd,
      -4px 4px #263a2c,
      -6px 6px #b0b4a0;
  }
  .vira span {
    display: block;
    text-align: center;
    font-size: 8px;
    letter-spacing: 0.12em;
    margin-top: 7px;
    color: #b4c7ae;
  }
  .table-status {
    position: relative;
    grid-column: 1;
    grid-row: 4;
    place-self: center;
    margin-bottom: 16px;
    z-index: 4;
    text-align: center;
  }
  .turn-message {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 15px;
    border: 1px solid #a5b5a62b;
    border-radius: 11px;
    background: #122a24e8;
    white-space: nowrap;
    box-shadow: 0 8px 20px #081b1726;
  }
  .turn-message strong {
    font-size: 12px;
  }
  .table-status.paused {
    max-width: 180px;
  }
  .table-status.paused p {
    font-size: 10px;
    margin-top: 4px;
  }
  .turn-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #d9cd94;
    box-shadow: 0 0 12px #d9cd9440;
  }
  .wager-value {
    font-size: 10px;
    color: #c5cfb3;
  }
  .timer {
    font-size: 10px;
    color: #9db8a4;
    border-left: 1px solid #b1c6ac26;
    padding-left: 12px;
  }
  .timer.urgent {
    color: #ffc297;
  }
  .table-status p {
    color: #a7bfaa;
    font-size: 10px;
    margin-top: 9px;
  }
  .expanded {
    position: absolute;
    grid-row: auto;
    top: 36%;
    left: 50%;
    transform: translateX(-50%);
    width: min(440px, 88%);
    padding: 24px;
    background: #142e26f2;
    border: 1px solid #a5b5a62b;
    border-radius: 20px;
    box-shadow: 0 15px 70px #071a1640;
  }
  .expanded h1 {
    font-size: 28px;
    margin-top: 12px;
    line-height: 1.2;
  }
  .expanded p {
    font-size: 12px;
    margin: 12px 0;
  }
  .expanded :global(button) {
    margin-top: 12px;
  }
  .status-eyebrow {
    font-size: 9px;
    letter-spacing: 0.13em;
    color: #c5ccac;
    text-transform: uppercase;
  }
  @media (max-height: 800px) and (min-width: 651px) {
    .felt-table {
      grid-template-rows: 115px auto var(--side-seat-height, 0px) auto minmax(240px, 1fr) auto 80px;
      padding-bottom: 16px;
    }
    .seat-top {
      top: 36px;
    }
    .play-zone {
      height: 240px;
    }
    .played-card :global(img) {
      width: 56px;
      height: auto;
    }
    .expanded {
      top: 32%;
    }
  }
  @media (max-width: 650px) {
    .felt-table {
      grid-template-rows: 140px auto var(--side-seat-height, 0px) auto minmax(220px, 1fr) auto 0px;
    }
    .felt-table.four-player {
      --side-seat-height: 80px;
    }
    .scoreboard {
      top: 8px;
      left: 12px;
      padding: 8px 10px;
      gap: 10px;
    }
    .scoreboard > div {
      gap: 6px;
    }
    .scoreboard span {
      font-size: 7px;
    }
    .scoreboard strong {
      font-size: 17px;
    }
    .score-target {
      padding-inline: 8px;
    }
    .seat-top {
      top: 80px;
    }
    .seat-left {
      margin-left: 10px;
    }
    .seat-right {
      margin-right: 10px;
    }
    .seat-bottom {
      display: none;
    }
    .play-zone {
      width: min(330px, calc(100% - 24px));
      height: 220px;
    }
    .played-card :global(img) {
      width: 51px;
      height: auto;
    }
    .played-card + .played-card {
      margin-left: -30px;
    }
    .deck :global(img) {
      width: 34px;
      height: auto;
    }
    .deck {
      margin: 16px 16px 40px;
    }
    .vira :global(img) {
      width: 52px;
    }
    .turn-message {
      padding: 9px 11px;
      gap: 8px;
    }
    .turn-message strong {
      font-size: 10px;
    }
    .table-status p {
      font-size: 9px;
    }
    .expanded {
      top: 35%;
      padding: 20px;
    }
    .expanded h1 {
      font-size: 25px;
    }
  }

  /* A bounded tabletop keeps the four corner spaces and all player positions
     stable. TableViewport fits this stage into the space above the controls. */
  .felt-table.active {
    display: block;
    height: clamp(420px, 100cqh, 520px);
    padding: 0;
  }
  .active .seat {
    position: absolute;
    margin: 0;
  }
  .active .seat-top {
    top: 45px;
    left: 50%;
  }
  .active .seat-left,
  .active .seat-right {
    top: 47%;
  }
  .active .seat-left {
    left: 20px;
  }
  .active .seat-right {
    right: 20px;
  }
  .active .seat-bottom {
    bottom: 12px;
    left: 20px;
  }
  .active .table-status:not(.expanded) {
    position: absolute;
    top: 120px;
    left: 50%;
    transform: translateX(-50%);
    margin: 0;
  }
  .active .play-zone {
    position: absolute;
    top: max(190px, 38%);
    left: 50%;
    transform: translateX(-50%);
    width: 460px;
    height: 52%;
  }
  .active .played-card :global(img) {
    width: 56px;
    height: auto;
  }
  .active .turn-message {
    max-width: 180px;
    padding: 8px 10px;
    gap: 8px;
  }
  .active .turn-message strong {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .active .deck {
    position: absolute;
    margin: 0;
    transform: none;
  }
  .active .dealer-top,
  .active .dealer-left {
    left: calc(50% - 230px);
  }
  .active .dealer-right,
  .active .dealer-bottom {
    right: calc(50% - 230px);
  }
  .active .dealer-top,
  .active .dealer-right {
    top: 110px;
  }
  .active .dealer-bottom,
  .active .dealer-left {
    bottom: 10px;
  }
  .active .table-status.expanded {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    margin: 0;
  }
  .immersive .table-status.expanded,
  .immersive .table-status.paused {
    pointer-events: auto;
  }
  .felt-table.active.immersive {
    height: 100%;
  }
  .active.immersive .scoreboard {
    top: var(--view-top);
    left: var(--view-left);
    min-height: 44px;
    max-width: calc(100% - 113px);
    padding: 4px 8px;
    gap: 6px;
    border-radius: 9px;
    background: #10231ae9;
  }
  .active.immersive .scoreboard > div {
    gap: 3px;
  }
  .active.immersive .scoreboard span {
    font-size: 9px;
  }
  .active.immersive .scoreboard strong {
    font-size: 19px;
  }
  .active.immersive .score-target {
    padding-inline: 6px;
    white-space: nowrap;
  }
  .active.immersive .table-status:not(.expanded) {
    top: calc(var(--view-top) + 51px);
    left: var(--view-left);
    transform: none;
    text-align: left;
    max-width: 190px;
    background: #10231af2;
    border: 1px solid #a5b5a62b;
    border-radius: 9px;
  }
  .active.immersive .turn-message {
    padding-block: 5px 0;
    background: transparent;
    border: 0;
    box-shadow: none;
  }
  .active.immersive .table-status:not(.expanded) p {
    color: #c1d6c5;
    margin: 0;
    padding: 0 10px 5px;
  }
  .active.immersive .team-response {
    top: calc(var(--view-top) + 96px);
    max-width: calc(100% - 34px);
  }
  @container (min-width: 901px) and (max-height: 519px) {
    .active .seat-bottom {
      display: none;
    }
    .active .dealer-bottom {
      right: calc(50% - 390px);
    }
    .active .dealer-left {
      left: calc(50% - 390px);
    }
  }
  @container (max-width: 900px) {
    .announcing .seat-top {
      opacity: 0;
    }
    .felt-table.active {
      height: 420px;
    }
    .active .scoreboard {
      top: 8px;
      left: 8px;
      padding: 6px 8px;
      gap: 8px;
    }
    .active .scoreboard strong {
      font-size: 19px;
    }
    .active .scoreboard span {
      font-size: 9px;
    }
    .active .seat-top {
      top: 52px;
    }
    .active .seat-left,
    .active .seat-right {
      top: 240px;
    }
    .active .seat-left {
      left: 10px;
    }
    .active .seat-right {
      right: 10px;
    }
    .active .seat-bottom {
      display: none;
    }
    .active .seat :global(.player-seat) {
      width: 90px;
      min-width: 0;
      padding: 6px;
      gap: 5px;
    }
    .active .seat :global(.identity strong) {
      max-width: 48px;
      font-size: 11px;
    }
    .active .seat :global(.identity > span) {
      font-size: 9px;
      gap: 2px;
    }
    .active .seat :global(.identity svg),
    .active .seat :global(.identity i) {
      display: none;
    }
    .active .seat :global(.avatar) {
      width: 22px;
      height: 22px;
    }
    .active .seat :global(.seat-tag) {
      font-size: 8px;
      right: 0;
    }
    .active .seat :global(.speech-bubble) {
      font-size: 9px;
      padding: 4px 6px;
      width: max-content;
      max-width: 130px;
    }
    .active .seat-right :global(.speech-bubble) {
      left: auto;
      right: 0;
    }
    .active .seat-top :global(.speech-bubble) {
      left: calc(100% + 6px);
      bottom: auto;
      top: 0;
      width: max-content;
      max-width: 130px;
    }
    .active .table-status:not(.expanded) {
      top: 106px;
    }
    .active .turn-message {
      padding: 6px 10px;
      gap: 8px;
      max-width: 190px;
    }
    .active .turn-message strong {
      font-size: 13px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .active .table-status p {
      margin-top: 4px;
      font-size: 10px;
    }
    .active .play-zone {
      top: 160px;
      width: 190px;
      height: 230px;
    }
    .active .played-top {
      top: 0;
    }
    .active .played-bottom {
      bottom: 0;
    }
    .active .played-card :global(img) {
      width: 42px;
      height: auto;
    }
    .active .played-card + .played-card {
      margin-left: -32px;
    }
    .active .deck {
      gap: 6px;
    }
    .active .deck-back :global(img) {
      width: 30px;
      height: auto;
    }
    .active .vira :global(img) {
      width: 56px;
      height: auto;
    }
    .active .dealer-top,
    .active .dealer-left {
      left: 10px;
    }
    .active .dealer-right,
    .active .dealer-bottom {
      right: 10px;
    }
    .active .dealer-top,
    .active .dealer-right {
      top: 80px;
    }
    .active .dealer-bottom,
    .active .dealer-left {
      bottom: 4px;
    }
  }

  /* The fine gold lines stay inside the felt, behind the played cards. */
  .active:not(.immersive) .table-outline {
    inset: 4px clamp(5px, 1.2vw, 22px) 6px;
    color: #f4ce813e;
    border: 1px solid #daca8c32;
    border-radius: 28px;
    background: radial-gradient(ellipse at 50% 56%, #51bd912e 0%, #1764510e 58%, #001b150d);
    box-shadow:
      inset 0 0 0 5px #08241e40,
      inset 0 0 0 6px #ffe9a21c,
      inset 0 0 68px #011f1754;
    pointer-events: none;
  }
  .active .table-outline svg {
    position: absolute;
    left: 10px;
    top: 10px;
    width: clamp(56px, 8vw, 108px);
  }
  .active .table-outline .ne,
  .active .table-outline .se {
    left: auto;
    right: 10px;
    scale: -1 1;
  }
  .active .table-outline .sw,
  .active .table-outline .se {
    top: auto;
    bottom: 10px;
  }
  .active .table-outline .sw {
    scale: 1 -1;
  }
  .active .table-outline .se {
    scale: -1 -1;
  }
  .table-watermark {
    color: #ffe79a;
    opacity: 0.17;
  }
  .table-watermark svg {
    width: min(105px, 30%);
  }
  .direction-ring {
    stroke: #e3da96;
    opacity: 0.18;
  }
  .played-card span,
  .vira span {
    color: #d7e3cf;
    font-weight: 650;
    font-size: 10px;
  }
  .vira span {
    color: #ffe29b;
    margin-top: 4px;
  }
  .played-card :global(img) {
    box-shadow:
      0 4px 7px #071b166b,
      0 1px 0 #e0d5b7;
  }
  .active .scoreboard {
    --score-width: 238px;
    width: var(--score-width);
    height: 52px;
    background: #0b221ff2;
    border-color: #f9e3ab44;
    border-radius: 12px;
    padding: 4px 14px 6px;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    gap: 12px;
    box-shadow: 0 3px 8px #04191430;
  }
  .active .scoreboard > div {
    --side: #ffb778;
    position: relative;
    align-self: stretch;
    justify-content: space-between;
    gap: 5px;
    min-width: 0;
    padding-bottom: 2px;
  }
  .active .scoreboard > .ours {
    --side: #78e0b7;
  }
  .active .scoreboard span {
    color: #f2f4e8;
    font-weight: 600;
    text-transform: none;
    font-size: 12px;
    letter-spacing: 0;
  }
  .active .scoreboard > .score-target {
    font-size: 10px;
    color: #ddceac;
    padding: 0;
    border: 0;
    white-space: nowrap;
  }
  .active .scoreboard strong {
    font-variant-numeric: tabular-nums;
    font-weight: 725;
    line-height: 1;
    color: var(--side);
    font-size: 23px;
  }
  .progress {
    position: absolute;
    left: 0;
    right: 0;
    height: 3px;
    bottom: 0;
    background: #ebf6d923;
    border-radius: 3px;
    overflow: hidden;
  }
  .progress::after {
    content: '';
    display: block;
    height: 100%;
    background: var(--side);
    transform-origin: left;
    transform: scaleX(var(--portion));
    transition: transform 360ms ease-out;
  }
  .active .table-status.live {
    --mark: #f5d484;
    display: grid;
    padding: 6px 9px;
    gap: 1px;
    text-align: left;
    width: max-content;
    min-width: 155px;
    max-width: 184px;
    border-radius: 12px;
    background: #0a231ff0;
    border: 1px solid #e9e5bc3d;
    color: #fffbec;
    box-shadow: 0 3px 8px #081b1729;
  }
  .active .table-status.live.yours {
    --mark: #91f2c2;
    border-color: #78d3a493;
  }
  .active .table-status.live.challenge {
    --mark: #ffca72;
    border-color: #f8bd6c9c;
    background: #302419f7;
  }
  .active .live .turn-message {
    max-width: none;
    background: none;
    box-shadow: none;
    border: 0;
    padding: 0 39px 0 0;
    gap: 5px;
    line-height: 1.18;
  }
  .active .live .turn-message strong {
    font-size: 14px;
    font-weight: 725;
    color: var(--mark);
  }
  .active .live .turn-dot {
    background: var(--mark);
    height: 6px;
    width: 6px;
    flex: none;
  }
  .active .live .wager-value {
    font-size: 11px;
    color: #fff4dc;
    font-weight: 650;
  }
  .active .live .timer {
    font-size: 11px;
    color: #fffcf4;
    font-weight: 675;
    border: 0;
    padding: 0;
    position: absolute;
    right: 7px;
    top: 50%;
    transform: translateY(-50%);
    display: grid;
    place-items: center;
    width: 33px;
    height: 33px;
    border-radius: 50%;
    font-variant-numeric: tabular-nums;
    background:
      radial-gradient(circle closest-side, #0d201c 84%, transparent 88%),
      conic-gradient(var(--mark) var(--clock), #fff3 0);
  }
  .active .live .timer.urgent {
    --mark: #ff7953;
    color: #ffad84;
  }
  .active .table-status.live p {
    margin: 0;
    padding: 0 34px 0 11px;
    color: #d4e1d4;
    font-size: 11px;
    font-weight: 650;
    line-height: 1.25;
  }
  .active.immersive .table-status.live {
    width: 238px;
    max-width: calc(100% - 176px);
    min-width: 0;
    top: calc(var(--view-top) + 55px);
    padding: 7px 10px;
  }
  .active.immersive .live .turn-message strong {
    font-size: 15px;
  }
  .active.immersive .live .wager-value {
    font-size: 12px;
  }
  .active.immersive .scoreboard {
    height: 50px;
    gap: 12px;
    padding: 3px 12px 6px;
    border-radius: 12px;
    border-color: #e0dbac40;
  }
  .active.immersive .scoreboard strong {
    font-size: 22px;
  }
  .active.immersive .scoreboard span {
    font-size: 12px;
  }
  .active.immersive .scoreboard .score-target {
    font-size: 10px;
    padding: 0;
  }
  .active.immersive .scoreboard > div {
    gap: 5px;
  }
  .active.immersive .scoreboard .ours {
    color: #84debe;
  }
  .active.immersive .table-status.live {
    border-radius: 12px;
  }
  .active .table-status.expanded {
    border-color: #f6da9366;
  }
  @media (prefers-reduced-motion: no-preference) {
    .active .scoreboard > .paid strong {
      animation: score 510ms 120ms ease-out;
    }
    @keyframes score {
      0% {
        transform: scale(0.92);
      }
      40% {
        transform: scale(1.24);
        color: #fff8cd;
      }
      100% {
        transform: none;
      }
    }
    .live.yours .turn-dot {
      animation: ring 900ms ease-out 2;
    }
    @keyframes ring {
      from {
        box-shadow: 0 0 0 0 var(--mark);
      }
      to {
        box-shadow: 0 0 0 7px transparent;
      }
    }
  }
  @container (min-width: 901px) {
    .active:not(.immersive) .seat-left {
      left: clamp(30px, 10%, calc(50% - 316px));
    }
    .active:not(.immersive) .seat-right {
      right: clamp(30px, 10%, calc(50% - 316px));
    }
    .active:not(.immersive) .scoreboard {
      left: clamp(36px, 4.6vw, 86px);
      top: 28px;
    }
    .active:not(.immersive) .seat-bottom {
      left: clamp(36px, 4.6vw, 86px);
      bottom: 32px;
    }
    .active:not(.immersive) .turn-message {
      padding-right: 38px;
    }
  }
  @container (max-width: 900px) {
    .active .scoreboard {
      --score-width: 206px;
      gap: 8px;
      padding: 2px 10px 5px;
      height: 42px;
    }
    .active .scoreboard strong {
      font-size: 20px;
    }
    .active .scoreboard span {
      font-size: 10.5px;
    }
    .active:not(.immersive) .scoreboard {
      top: 5px;
      left: 50%;
      transform: translateX(-50%);
    }
    .active:not(.immersive) .table-outline {
      inset: 1px;
      border-radius: 20px;
    }
    .active:not(.immersive) .table-status.live {
      width: 172px;
      top: 104px;
      padding: 4px 7px;
    }
    .active:not(.immersive) .live .turn-message strong {
      font-size: 13px;
    }
    .active:not(.immersive) .table-status.live p {
      font-size: 10px;
    }
    .active:not(.immersive) .live .timer {
      width: 30px;
      height: 30px;
    }
    .active.immersive .table-status.live {
      top: calc(var(--view-top) + 48px);
      width: 206px;
    }
    .active.immersive .scoreboard {
      height: 44px;
      gap: 8px;
      padding: 3px 9px 5px;
    }
    .active.immersive .scoreboard strong {
      font-size: 20px;
    }
    .active.immersive .scoreboard span {
      font-size: 10px;
    }
    .active:not(.immersive) .seat-top :global(.seat-tag) {
      right: auto;
      left: calc(100% + 6px);
      top: 8px;
    }
    .active:not(.immersive) .seat-top :global(.speech-bubble) {
      right: calc(100% + 6px);
      left: auto;
      top: 0;
      max-width: 120px;
    }
    .played-card span {
      margin-top: 2px;
    }
  }
  @container (max-width: 560px) {
    .active.immersive .table-status.live {
      padding: 5px 7px;
      max-width: calc(100% - 153px);
    }
    .active.immersive .live .turn-message strong {
      font-size: 13px;
    }
    .active.immersive .live .wager-value {
      font-size: 10px;
    }
    .active.immersive .table-status.live p {
      font-size: 10px;
    }
    .active.immersive .scoreboard {
      --score-width: 200px;
    }
    .active.immersive .table-status.live {
      width: 200px;
    }
  }
  @container (max-width: 350px) {
    .active.immersive .scoreboard {
      max-width: calc(100% - 118px);
      padding-inline: 6px;
      gap: 4px;
    }
    .active.immersive .scoreboard span {
      font-size: 9px;
    }
    .active.immersive .scoreboard > div {
      gap: 3px;
    }
    .active.immersive .scoreboard strong {
      font-size: 16px;
    }
  }

  .active .took-trick :global(img) {
    outline: 3px solid #ffd056;
    outline-offset: 2px;
    box-shadow: 0 0 24px #ffc133bb;
  }
  @media (prefers-reduced-motion: no-preference) {
    .took-trick::after {
      content: '';
      pointer-events: none;
      position: absolute;
      inset: -5px -5px 10px;
      border: 3px solid #ffdd73;
      border-radius: 8px;
      animation: ripple 720ms ease-out both;
    }
    @keyframes ripple {
      to {
        opacity: 0;
        transform: scale(1.55);
      }
    }
  }
</style>
