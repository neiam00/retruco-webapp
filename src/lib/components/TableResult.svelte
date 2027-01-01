<script lang="ts">
  import {
    ArrowLeft,
    BookOpen,
    RotateCcw,
    Check,
    HandHeart,
    Trophy,
    CirclePlay,
  } from '@lucide/svelte';
  import { resolve } from '$app/paths';
  import type { Snapshot, GameView } from '#lib/protocol.js';
  import { teamLabel, victoryLabel } from '#lib/team-labels.js';
  import cup from '#lib/effects/copa.svg?url';
  import PaperBurst from './PaperBurst.svelte';
  import SeriesScore from './SeriesScore.svelte';

  let {
    snapshot,
    game,
    seconds,
    immersive,
    fresh,
    onrecap,
    onrematch,
    onapplaud,
    rematchDisabled,
  }: {
    snapshot: Snapshot;
    game: GameView;
    seconds: number;
    immersive: boolean;
    fresh: boolean;
    onrecap: (event: MouseEvent) => void;
    onrematch: () => void;
    onapplaud: () => void;
    rematchDisabled: boolean;
  } = $props();
  let match = $derived(game.phase === 'match_over');
  let viewer = $derived(snapshot.seat);
  const replayCode = $derived(viewer >= 0 && snapshot.replayCode);
  let winner = $derived(match ? game.winner : game.handWinner);
  let won = $derived(viewer >= 0 && winner === viewer % 2);
  const series = $derived(snapshot.series);
  const seriesComplete = $derived(
    !!series && match && Math.max(...series.wins) > series.bestOf / 2,
  );
  const resultTitle = $derived(
    !seriesComplete
      ? victoryLabel(winner, viewer)
      : viewer < 0
        ? `¡El equipo ${winner + 1} ganó la serie!`
        : won
          ? '¡Ganamos la serie!'
          : '¡Ganaron la serie!',
  );
  let forfeit = $derived(match && game.lastHand?.reason === 'forfeit');
  let payments = $derived(forfeit ? [] : game.payouts);
  let points = $derived(
    payments.filter((p) => p.team === winner).reduce((sum, p) => sum + p.points, 0),
  );
  let humans = $derived(snapshot.seats.filter((seat) => seat.id && !seat.cpu).length);
  let votes = $derived(
    snapshot.seats.filter((seat, i) => seat.id && !seat.cpu && snapshot.rematchVotes?.includes(i))
      .length,
  );
  let voted = $derived(snapshot.rematchVotes?.includes(viewer) ?? false);
  let applauded = $derived(snapshot.applause?.includes(viewer) ?? false);
  let celebrate = $derived(fresh && won && !forfeit);
  let heading = $derived(
    winner < 0
      ? 'Fin de la mano'
      : viewer < 0
        ? 'Mano del equipo ' + (winner + 1)
        : won
          ? '¡Mano nuestra!'
          : 'Mano de ellos',
  );
  let winners = $derived(
    snapshot.seats
      .filter((p, i) => p.id && i % 2 === winner)
      .map((p) => p.name)
      .join(' y '),
  );
</script>

{#snippet countdown()}
  <div class="next">
    <span
      class="count"
      aria-label={seconds + ' segundos restantes'}
      style:--time={Math.min(seconds / 5, 1) * 100 + '%'}
    >
      {seconds}s
    </span>
    <h2>La próxima ya viene.</h2>
  </div>
{/snippet}

<div class={['result-stage', { immersive, match, won, celebrate, forfeit }]}>
  {#if immersive && !match}{@render countdown()}{/if}
  {#if celebrate}<PaperBurst grand={match} />{/if}
  <section
    class={['table-status', 'expanded', 'results', { 'hand-result': !match }]}
    aria-label={match ? 'Resultado de la partida' : 'Resultado de la mano'}
  >
    {#if match}
      <div class="final">
        <div class="crest" aria-hidden="true">
          <img src={cup} alt="" width="248" height="154" />
        </div>
        <div class="kicker">
          {forfeit
            ? 'Partida por abandono'
            : snapshot.tournament
              ? snapshot.config.players === 4
                ? 'Torneo de duplas'
                : 'Partida de torneo'
              : series
                ? 'Partida ' + (series.wins[0] + series.wins[1]) + ' de ' + series.bestOf
                : 'Fin de partida'}
        </div>
        <h1 aria-live="polite">{resultTitle}</h1>
        {#if winners}<p class="winners" title={winners}>{winners}</p>{/if}
        <div class="scores" aria-label="Marcador final">
          {#each game.scores as score, team (team)}
            {const applause = $derived(
              snapshot.applause?.filter((seat) => seat % 2 !== team).length ?? 0,
            )}
            {#if team === 1}<span aria-hidden="true">—</span>{/if}
            <div class={{ leading: winner === team }}>
              <span aria-live="polite">
                {teamLabel(team, viewer)}
                {#if applause}
                  <span class="applause">
                    <HandHeart size={14} />{applause}
                    <span class="sr-only">{applause === 1 ? 'aplauso' : 'aplausos'}</span>
                  </span>
                {/if}
              </span>
              <strong>{score}</strong>
            </div>
          {/each}
        </div>
        {#if forfeit}<p>La salida no suma piedras.</p>
        {:else if game.handWinner >= 0 && game.handWinner !== winner}
          <p>Ganó las cartas: {teamLabel(game.handWinner, viewer)}.</p>
        {/if}
      </div>
      {#if series}
        <SeriesScore {series} {viewer} />
      {/if}
    {:else}
      <div class="hand-title">
        <div class="medal" aria-hidden="true">
          <svg viewBox="0 0 100 100" fill="none" stroke-linejoin="round">
            <path
              d="M26 55L15 94L32 88L44 99L55 62L60 95L72 84L86 92L74 51Z"
              fill="#c33620"
              stroke="#421c11"
              stroke-width="4"
            />
            <path d="M31 64L24 87M68 59L78 86" stroke="#ff9c3d" stroke-width="4" />
            <path
              d="M50 2L60 9L73 7L78 19L91 24L89 37L97 48L87 58L86 71L72 73L65 84L51 80L39 86L31 75L17 74L16 61L6 52L11 39L8 25L22 21L27 9L40 10Z"
              fill="#ffbe38"
              stroke="#4c2918"
              stroke-width="3"
            />
            <circle cx="51" cy="43" r="31" fill="#a63820" stroke="#ffef91" stroke-width="5" />
            <path
              d="M51 16L58 34L78 35L63 48L67 67L51 56L34 67L39 48L23 35L44 34Z"
              fill="#ffdc5b"
              stroke="#702819"
              stroke-width="3"
            />
            <path d="M51 23L51 44L41 37L44 37ZM30 38L51 44L41 46Z" fill="#fff8bf" />
          </svg>
        </div>
        <div class="summary" role="status">
          <div class="kicker">Mano {game.handNumber}</div>
          <strong>{heading}</strong>
        </div>
        {#if points > 0}
          <div class="gain">
            <strong>+{points}</strong>
            <span>{points === 1 ? 'piedra' : 'piedras'}</span>
          </div>
        {/if}
      </div>
    {/if}
    {#if !match && payments.length}
      <div class="payments">
        {#each payments as payout, i (i)}
          <span class={{ extra: payout.team !== winner }}>
            {payout.team !== winner ? teamLabel(payout.team, viewer) + ' · ' : ''}{payout.kind}
            <b>+{payout.points}</b>
          </span>
        {/each}
      </div>
    {/if}
    {#if !forfeit && game.envidoResults?.length}
      <div class="envido-results" aria-label="Valores de envido">
        {#each game.envidoResults as result (result.seat)}
          <span>
            <span title={snapshot.seats[result.seat]?.name}>
              {snapshot.seats[result.seat]?.name}
            </span>
            <b>{result.eligible ? result.value : 'Flor inválida'}</b>
          </span>
        {/each}
      </div>
    {/if}
    {#if match}
      <div class="actions">
        {#if viewer >= 0}
          <div class="result-buttons">
            {#if snapshot.tournament}
              <a
                class="again"
                href={resolve(`/torneos?c=${encodeURIComponent(snapshot.tournament)}`)}
              >
                <Trophy size={18} />Ver torneo
              </a>
            {:else}
              <button class="again" disabled={rematchDisabled || voted} onclick={onrematch}>
                {#if voted}<Check size={18} />{:else}<RotateCcw size={18} />{/if}
                {voted
                  ? 'Ya estás listo'
                  : seriesComplete
                    ? 'Nueva serie'
                    : series
                      ? 'Siguiente partida'
                      : 'Revancha'}
              </button>
            {/if}
            {#if snapshot.applause}
              <button disabled={rematchDisabled || applauded} onclick={onapplaud}>
                {#if applauded}<Check size={17} />Aplaudiste
                {:else}<HandHeart size={17} />{humans === 2
                    ? 'Aplaudir al rival'
                    : 'Aplaudir a los rivales'}{/if}
              </button>
            {/if}
          </div>
          {#if snapshot.tournament}
            <p role="status">Torneo · {snapshot.tournament} · Eliminación directa</p>
          {:else}
            <p role="status">
              {humans > 1 ? votes + ' de ' + humans + ' jugadores listos · ' : ''}{seriesComplete
                ? 'La nueva serie empieza 0 a 0'
                : 'Mismos equipos y reglas'}
            </p>
          {/if}
        {/if}
        <div class={['links', { 'with-replay': replayCode }]}>
          {#if game.lastHand}<button aria-label="Ver resumen de la mano" onclick={onrecap}>
              <BookOpen size={15} />{replayCode ? 'Resumen' : 'Ver resumen'}
            </button>{/if}
          {#if replayCode}
            <a
              href={resolve(`/repeticiones?c=${encodeURIComponent(replayCode)}`)}
              aria-label="Ver repetición"
            >
              <CirclePlay size={15} />Repetición
            </a>
          {/if}
          {#if snapshot.options?.ranked}
            <a href={resolve(`/liga?players=${snapshot.config.players}`)}>
              <Trophy size={15} />Ver liga
            </a>
          {:else if snapshot.applause && !snapshot.private}
            <a href={resolve('/ranking')} aria-label="Copa semanal"><Trophy size={15} />Copa</a>
          {/if}
          <a href={resolve('/')} aria-label="Volver a las mesas">
            <ArrowLeft size={15} />{replayCode ? 'Mesas' : 'Volver a las mesas'}
          </a>
        </div>
      </div>
    {:else}
      <footer>
        {#if !immersive}{@render countdown()}{/if}
        {#if game.lastHand}<button aria-label="Ver resumen de la mano" onclick={onrecap}>
            <BookOpen size={15} />Resumen
          </button>{/if}
      </footer>
    {/if}
  </section>
</div>

<style>
  .result-stage {
    --gold: #ffd170;
    --paper: #fff4d6;
    --accent: #ffb87b;
    --thread: #e7a257;
    pointer-events: none;
    isolation: isolate;
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    z-index: 5;
    container-type: size;
    background: radial-gradient(ellipse at center, #06191788, transparent 72%);
    overflow: clip;
  }
  .won {
    --accent: #85edbd;
    --thread: #ffce68;
  }
  .match.immersive {
    background: radial-gradient(ellipse at 50% 40%, #173a2d44, #031713cf 92%);
  }
  .match:not(.immersive) {
    background: none;
  }
  .immersive:not(.match) {
    align-items: end;
    background: none;
  }
  .results {
    position: relative;
    text-align: center;
    width: min(380px, calc(100% - 22px));
    max-height: calc(100% - 12px);
    overflow: auto;
    overscroll-behavior: contain;
    pointer-events: auto;
    background:
      repeating-linear-gradient(110deg, #d2bd6206 0 1px, transparent 1px 4px),
      radial-gradient(ellipse at 50% 0%, #215143, #0b302b 67%, #0a2524);
    box-shadow:
      0 4px 0 #38251a,
      0 12px 32px #02110d75,
      inset 0 0 0 4px #0a2723,
      inset 0 0 0 5px #fcda8247;
    color: var(--paper);
    border-radius: 21px;
    border: 2px solid var(--thread);
    padding: 16px 18px 13px;
    font-weight: 600;
    font-size: 13px;
    line-height: 1.18;
    scrollbar-width: thin;
  }
  .immersive .hand-result {
    margin-bottom: calc(var(--view-bottom) + 5px);
    max-height: calc(100% - var(--view-top) - var(--view-bottom) - 50px);
    width: min(560px, calc(100% - var(--view-left) - var(--view-right) - 102px));
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0 12px;
    align-items: center;
    padding: 12px 17px;
  }
  .immersive .next {
    position: absolute;
    left: var(--view-left);
    top: calc(var(--view-top) + 51px);
    border: 1px solid #e9c57461;
    width: min(201px, calc(100% - 151px));
    padding: 5px 7px;
    gap: 6px;
    background: #09221ff2;
    border-radius: 11px;
  }
  .immersive footer {
    grid-area: 1/2;
    border: 0;
    margin: 0;
    padding: 0;
  }
  .immersive .payments,
  .immersive .envido-results {
    grid-column: 1/-1;
  }
  .immersive .envido-results {
    margin: 3px 0;
  }
  .immersive .medal {
    width: 52px;
  }
  .immersive .summary strong {
    font-size: 21px;
  }
  .immersive .gain strong {
    font-size: 31px;
  }
  .immersive .payments {
    margin-bottom: 0;
  }

  .hand-title,
  .next,
  footer,
  .payments,
  .links,
  .scores,
  button,
  a,
  .envido-results > span {
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .hand-title {
    gap: 11px;
    text-align: left;
    justify-content: space-between;
  }
  .medal {
    width: 68px;
    flex: none;
    transform: rotate(-9deg);
    filter: drop-shadow(0 3px 1px #12140988);
  }
  .summary {
    flex: 1;
    min-width: 0;
  }
  .summary strong,
  .gain strong,
  h1,
  .scores strong {
    line-height: 1;
    display: block;
    font-weight: 750;
    letter-spacing: -0.015em;
    text-shadow: 0 1px 2px #071a1680;
    color: var(--paper);
  }
  .summary strong {
    font-size: 24px;
    text-wrap: balance;
  }
  .kicker,
  .gain span,
  .scores div > span {
    display: block;
    color: var(--gold);
    font-weight: 700;
    font-size: 11px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    margin-bottom: 5px;
  }
  .gain {
    display: grid;
    justify-items: center;
    line-height: 1;
    border-left: 1px solid #ffce6b38;
    padding-left: 12px;
  }
  .gain strong {
    color: var(--accent);
    font-size: 39px;
    font-variant-numeric: tabular-nums;
  }
  .gain span {
    margin: 3px 0 0;
    letter-spacing: 0.02em;
    font-size: 11px;
    color: var(--accent);
  }
  .payments {
    gap: 5px;
    flex-wrap: wrap;
    margin-block: 5px;
  }
  .payments span {
    font-size: 12px;
    background: #061f1cc9;
    border-radius: 6px;
    padding: 4px 9px;
    text-transform: capitalize;
  }
  .results b {
    font-weight: 700;
  }
  .payments b {
    color: var(--accent);
  }
  .payments .extra b {
    color: var(--paper);
  }
  .envido-results {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 5px 12px;
    margin: 7px 0;
    font-size: 12px;
    color: #d5e4d7;
  }
  .envido-results > span {
    gap: 5px;
    min-width: 0;
  }
  .envido-results span span,
  .winners {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .envido-results b {
    color: var(--gold);
    white-space: nowrap;
  }
  footer {
    border-top: 1px solid #e5c6713d;
    margin-top: 10px;
    padding-top: 8px;
    gap: 4px;
  }
  .next {
    flex: 1;
    gap: 8px;
    justify-content: flex-start;
  }
  h2 {
    font-size: 12px;
    color: #ccddcf;
    font-weight: 600;
    line-height: 1.13;
    text-align: left;
    margin: 0;
  }
  .count {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    flex: none;
    color: var(--paper);
    font-size: 12px;
    border-radius: 50%;
    background:
      radial-gradient(closest-side, #0c2c25 82%, transparent 85%),
      conic-gradient(var(--gold) var(--time), #edffdf25 0);
  }
  button,
  a {
    min-height: 44px;
    color: var(--paper);
    font-size: 13px;
    line-height: 1.1;
    font-weight: 675;
    background: #133f36;
    border-radius: 10px;
    border: 1px solid #e8edd938;
    cursor: pointer;
    gap: 6px;
    padding: 5px 11px;
    text-decoration: none;
  }
  button:hover:enabled,
  a:hover {
    filter: brightness(1.2);
  }
  button:focus-visible,
  a:focus-visible {
    outline: 2px solid #ffea95;
    outline-offset: 2px;
  }
  button:disabled {
    cursor: default;
    opacity: 0.75;
  }
  .match .results {
    width: min(418px, calc(100% - 20px));
    padding: 16px 23px 20px;
    background:
      repeating-linear-gradient(108deg, #e7ffb807 0 1px, transparent 1px 4px),
      radial-gradient(ellipse at 50% -18%, #46865b 0%, #115041 38%, #0b332d 70%, #092520 100%);
  }
  .crest {
    isolation: isolate;
    position: relative;
    margin: 0 auto 6px;
    width: clamp(120px, 38cqh, 224px);
  }
  .crest img {
    position: relative;
    display: block;
    width: 100%;
    filter: drop-shadow(0px 4px 0px #092318aa);
  }
  .crest:before {
    content: '';
    position: absolute;
    inset: -18% -18%;
    background: repeating-conic-gradient(from -4deg, #ffe68946 0deg 5deg, transparent 5deg 17deg);
    mask-image: radial-gradient(ellipse, #000 17%, transparent 70%);
  }
  .match .kicker {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    letter-spacing: 0.21em;
  }
  .match .kicker::before,
  .match .kicker::after {
    content: '';
    width: 41px;
    height: 1px;
    background: var(--gold);
  }
  h1 {
    font-size: clamp(25px, 8.1cqw, 36px);
    margin: 8px 0 0;
    color: var(--paper);
    text-wrap: balance;
  }
  .winners {
    font-size: 15px;
    margin-top: 6px;
    color: #c9f7db;
  }
  .scores {
    gap: 8px;
    max-width: 330px;
    margin: 13px auto 7px;
    background: #031a18a1;
    border: 1px solid #fcf4c92b;
    border-radius: 13px;
    padding: 9px;
  }
  .scores > span {
    font-size: 17px;
    color: #e3bd6894;
  }
  .scores div {
    display: grid;
    justify-items: center;
    flex: 1;
  }
  .scores strong {
    font-size: 39px;
    color: #fff4d4;
    font-variant-numeric: tabular-nums;
  }
  .scores div > span {
    font-size: 10px;
    color: #dbdfcd;
    margin: 0 0 3px;
  }
  .scores .leading span,
  .scores .leading strong {
    color: var(--gold);
  }
  .again {
    width: 100%;
    background: linear-gradient(#ffdd89, #f8ba52);
    color: #2c2314;
    border: 1px solid #ffe4a3;
    box-shadow:
      inset 0 -3px #9d581c59,
      0 3px 0 #061c18;
    font-size: 17px;
    min-height: 48px;
  }
  .actions {
    display: grid;
    gap: 10px;
    margin-top: 13px;
  }
  .result-buttons {
    display: flex;
    gap: 7px;
  }
  .result-buttons button,
  .result-buttons a {
    flex: 1 1 0;
    padding-inline: 5px;
  }
  .applause {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    margin-left: 4px;
    vertical-align: middle;
    color: var(--gold);
    font-size: 12px;
    font-weight: 800;
  }
  .actions p {
    font-size: 11px;
    color: #c3d7ca;
    margin: 0;
  }
  .links {
    gap: 7px;
  }
  .links > * {
    flex: 1 auto;
    padding-inline: 4px;
  }
  .links a {
    background: #06282085;
  }
  .links.with-replay {
    gap: 4px;
  }
  .links.with-replay > * {
    padding-inline: 3px;
    font-size: 12px;
    gap: 4px;
  }
  @container (max-width:398px) {
    .links.with-replay :global(svg) {
      display: none;
    }
  }
  .actions :global(svg) {
    flex: none;
  }
  .forfeit .crest,
  .match:not(.won) .crest {
    width: min(130px, 25cqh);
  }
  .match:not(.won) .crest img,
  .forfeit .crest img {
    filter: saturate(0.66);
  }
  .immersive.match .results {
    max-height: calc(100% - 85px);
  }
  @container (max-width:630px) {
    .immersive .hand-result {
      display: flex;
      flex-direction: column;
      padding: 12px;
      gap: 5px;
      width: min(337px, calc(100% - var(--view-left) - var(--view-right) - 95px));
    }
    .immersive .hand-title {
      width: 100%;
      gap: 5px;
    }
    .immersive .payments {
      margin: 0;
      gap: 4px;
    }
    .immersive .payments span {
      font-size: 11px;
      padding: 3px 5px;
    }
    .immersive .medal {
      width: 43px;
    }
    .immersive .gain {
      padding-left: 6px;
    }
    .immersive .summary strong {
      font-size: 18px;
    }
    .immersive .kicker {
      font-size: 10px;
    }
    .immersive footer,
    .immersive footer button {
      width: 100%;
    }
    .immersive .gain strong {
      font-size: 26px;
    }
  }
  @container (max-width:353px) {
    .immersive .hand-result {
      width: calc(100% - 16px);
      margin-bottom: calc(var(--view-bottom) + 95px);
    }
    .immersive .next {
      width: calc(100% - 154px);
    }
    .immersive .next h2 {
      font-size: 11px;
    }
  }
  @container (max-width:374px) {
    .results,
    .match .results {
      padding: 12px 13px;
    }
    .medal {
      width: 48px;
    }
    .hand-title {
      gap: 6px;
    }
    .summary strong {
      font-size: 20px;
    }
    .gain strong {
      font-size: 30px;
    }
    .gain {
      padding-left: 6px;
    }
    button,
    a {
      font-size: 12px;
    }
    .links :global(svg) {
      display: none;
    }
  }
  @container (max-height:515px) {
    .match .results {
      padding-block: 11px;
    }
    .crest {
      width: clamp(105px, 31cqh, 157px);
      margin-bottom: 0;
    }
    .scores {
      margin: 9px auto 6px;
      padding: 6px;
    }
    .actions {
      gap: 7px;
      margin-top: 9px;
    }
  }
  @container (max-height:425px) {
    .match .results {
      padding-block: 11px;
    }
    .final {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
      gap: 0 6px;
    }
    .final .crest,
    .match:not(.won) .crest {
      width: 80px;
      grid-area: 1/1/4/2;
    }
    .final .kicker,
    .final h1,
    .final .winners {
      grid-column: 2;
    }
    .final .scores,
    .final > p:not(.winners) {
      grid-column: 1/-1;
    }
    .match .kicker::before,
    .match .kicker::after {
      width: 16px;
    }
    .final .kicker {
      margin-bottom: 0;
    }
    .final h1 {
      white-space: normal;
    }
    .final p {
      font-size: 11px;
    }
    .final .scores div > span {
      margin-bottom: 0;
    }
    .final h1 {
      font-size: 24px;
      margin: 3px 0;
    }
    .winners {
      font-size: 12px;
    }
    .scores {
      clear: both;
      padding: 5px 12px;
      margin-block: 6px;
      gap: 8px;
    }
    .scores div {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 9px;
    }
    .scores strong {
      font-size: 26px;
    }
    .scores div > span {
      margin: 0;
      letter-spacing: 0.03em;
    }
    .actions {
      margin-top: 7px;
    }
    .again {
      min-height: 44px;
    }
  }
  @container (max-height:375px) and (min-width:550px) {
    .immersive.match .results {
      max-height: calc(100% - 31px);
      width: min(409px, calc(100% - 158px));
    }
    .immersive .hand-result {
      max-width: calc(100% - 151px);
      padding-block: 8px;
    }
    .immersive .hand-title {
      gap: 9px;
    }
    .immersive .medal {
      width: 39px;
    }
    .immersive .next {
      width: 160px;
    }

    .medal {
      width: 46px;
    }
    .summary strong {
      font-size: 19px;
    }
    .gain strong {
      font-size: 29px;
    }
    .results {
      padding: 10px 12px;
    }
    footer {
      padding-top: 5px;
      margin-top: 5px;
    }
  }
  @container (max-height:335px) {
    .match .results {
      padding: 9px 12px;
    }
    .match .final h1 {
      font-size: clamp(18px, 5.9cqw, 24px);
      margin: 0 0 4px;
    }
    .match .kicker {
      font-size: 9px;
    }
    .match .crest {
      width: 74px;
    }
    .match .winners {
      margin: 2px 0 0;
    }
    .scores,
    .actions,
    .match .envido-results {
      margin-block: 4px;
      gap: 4px;
    }
    .match .actions p {
      font-size: 10px;
    }
    .match .actions {
      margin-bottom: 0;
    }
    .scores strong {
      font-size: 23px;
    }
    .links :global(svg) {
      display: none;
    }
    .scores div > span {
      font-size: 9px;
    }
    .match .links > * {
      font-size: 12px;
    }
  }
  @media (max-height: 500px) and (min-width: 520px) {
    .match:not(.immersive) {
      position: fixed;
      inset: 50px 58px 5px;
    }
  }
  @container (max-width:550px) and (max-height:730px) {
    .immersive.match .results {
      max-height: calc(100% - 170px);
      margin-bottom: 54px;
      padding: 10px 12px;
    }
    .immersive.match .crest {
      width: clamp(88px, 17cqh, 127px);
    }
    .immersive .scores {
      margin-block: 6px;
      padding: 6px;
      gap: 5px;
    }
    .immersive .scores div {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
    }
    .immersive .scores strong {
      font-size: 26px;
    }
    .immersive .scores div > span {
      margin: 0;
      letter-spacing: 0.02em;
    }
    .immersive .actions {
      margin-top: 8px;
      gap: 7px;
    }
    .immersive .kicker {
      font-size: 10px;
    }
    .immersive .winners {
      font-size: 13px;
    }
    .immersive .final h1 {
      margin-top: 3px;
    }
  }
  @container (max-width:350px) and (max-height:425px) {
    .final h1 {
      font-size: clamp(17px, 5.8cqw, 20px);
    }
    .final .crest,
    .match:not(.won) .crest {
      width: 65px;
    }
  }
  @container (max-height: 305px) {
    .match .results {
      padding: 8px 12px;
    }
    .match .crest {
      width: 58px;
    }
    .match .final h1 {
      margin: 0;
      font-size: 19px;
    }
    .match .kicker {
      margin: 0;
    }
    .match .scores {
      padding: 2px 5px;
      margin-block: 3px;
    }
    .match .envido-results {
      font-size: 11px;
      margin-block: 2px;
    }
    .match .actions {
      gap: 3px;
      margin-top: 4px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .celebrate .results {
      animation: arrival 420ms cubic-bezier(0.22, 0.84, 0.19, 1) both;
    }
    .celebrate .medal,
    .celebrate .crest img {
      animation: pop 640ms 70ms cubic-bezier(0.2, 0.7, 0.28, 1) both;
    }
    .celebrate .leading strong,
    .celebrate .gain strong {
      animation: hit 510ms 200ms both;
    }
    .celebrate .crest::before {
      animation: shine 3.5s ease-out;
    }
    .celebrate .payments span {
      animation: entry 330ms 195ms both;
    }
    .celebrate .payments span:nth-child(2) {
      animation-delay: 275ms;
    }
    .celebrate .payments span:nth-child(3) {
      animation-delay: 350ms;
    }
    .celebrate .again {
      animation: glint 560ms 670ms ease-out both;
    }
    @keyframes arrival {
      from {
        opacity: 0;
        transform: translateY(18px) scale(0.85);
      }
      65% {
        opacity: 1;
        transform: translateY(-3px) scale(1.02);
      }
    }
    @keyframes pop {
      0% {
        opacity: 0;
        transform: rotate(-14deg) scale(0.48);
      }
      53% {
        opacity: 1;
        transform: rotate(7deg) scale(1.1);
      }
      78% {
        transform: rotate(-5deg) scale(0.96);
      }
    }
    @keyframes hit {
      0% {
        transform: scale(0.7);
      }
      42% {
        transform: scale(1.21);
        color: white;
        text-shadow: 0 0 16px #ffe371c9;
      }
    }
    @keyframes entry {
      from {
        opacity: 0;
        transform: translateX(-9px);
      }
    }
    @keyframes glint {
      50% {
        filter: brightness(1.2);
        box-shadow: 0 0 16px #ffc55185;
      }
    }
    @keyframes shine {
      0% {
        transform: rotate(-16deg);
        opacity: 0.3;
      }
      35% {
        opacity: 1;
      }
      100% {
        transform: rotate(16deg);
        opacity: 0.7;
      }
    }
  }
</style>
