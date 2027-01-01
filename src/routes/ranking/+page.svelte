<script lang="ts">
  import { onMount } from 'svelte';
  import { resolve } from '$app/paths';
  import {
    ArrowLeft,
    CalendarDays,
    Check,
    ChevronDown,
    ChevronRight,
    Copy,
    HandHeart,
    RefreshCw,
    Share2,
    Swords,
    Trophy,
    Users,
  } from '@lucide/svelte';
  import { page } from '$app/state';
  import { modes, loadCup, periodLabel, resultShare, type Mode } from './cup.js';
  import { focusAlert } from '#lib/form-validation.js';
  import { Button } from '#lib/components/ui/button/index.js';
  import PlayerAvatar from '#lib/components/PlayerAvatar.svelte';
  import Card from '#lib/components/Card.svelte';
  import cup from '#lib/effects/copa.svg?url';
  import type { Leaderboard } from '#lib/protocol.js';
  import Standings from './Standings.svelte';
  import Partnerships from './Partnerships.svelte';
  import ChallengeDesk from '#lib/components/ChallengeDesk.svelte';
  import SocialDesk from '#lib/components/SocialDesk.svelte';
  import PlayerCard from './PlayerCard.svelte';

  let previous = $state(false);
  let mode = $state.raw<Mode>(modes[0]);
  let board = $state.raw<Leaderboard | null>(null);
  let loading = $state(true);
  let failed = $state(false);
  let canShare = $state(false);
  let copied = $state(false);
  let fallback = $state('');
  let expired = $state(false);
  let sharedStart: string | null = null;
  let request = 0;
  let challengeOpen = $state(false);
  let challengeTarget = $state('');
  let friendsOpen = $state(false);
  let friendName = $state('');
  let friendsOnly = $state(false);
  const formatLabel = $derived(friendsOnly ? 'Amigos · ' + mode.label : mode.label);
  let profileOpen = $state(false);
  const self = $derived(board?.self);
  const teams = $derived(mode.label === 'Duplas');
  const shareLabel = $derived(
    copied ? 'Resultado copiado' : canShare ? 'Compartir resultado' : 'Copiar resultado',
  );

  function challenge(name: string) {
    challengeTarget = name;
    challengeOpen = true;
  }

  async function refresh(change = false) {
    const current = ++request;
    if (change) {
      board = null;
      sharedStart = null;
    }
    loading = true;
    failed = copied = false;
    fallback = '';
    expired = false;
    try {
      const result = await loadCup(mode, previous, sharedStart, friendsOnly);
      if (current !== request) return;
      board = result.board;
      previous = result.previous;
      expired = result.expired;
      sharedStart = null;
    } catch {
      if (current === request) {
        board = null;
        failed = true;
      }
    } finally {
      if (current === request) loading = false;
    }
  }

  async function share() {
    if (!board || friendsOnly) return;
    const data = resultShare(board, mode, page.url.origin + page.url.pathname);
    if (!data) return;
    const current = request;
    if (canShare) {
      try {
        await navigator.share(data);
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    if (request !== current) return;
    const message = data.text + ' ' + data.url;
    try {
      await navigator.clipboard.writeText(message);
      if (request === current) copied = true;
    } catch {
      if (request === current) fallback = message;
    }
  }

  onMount(() => {
    canShare = typeof navigator.share === 'function';
    const players = page.url.searchParams.get('players');
    mode = modes.find((option) => String(option.players) === players) ?? modes[0];
    sharedStart = page.url.searchParams.get('start');
    void refresh().then(() => {
      if (self && page.url.searchParams.get('ficha') === 'mia') profileOpen = true;
    });
    // Keep an open cup on the selected week when Monday arrives.
    const rollover = setInterval(() => {
      if (!board || loading || document.hidden) return;
      const nextMonday = Date.parse(board.end) + (previous ? 7 * 86400000 : 0);
      if (Date.now() >= nextMonday) void refresh(true);
    }, 60000);
    return () => {
      clearInterval(rollover);
      request++;
    };
  });
</script>

<svelte:head>
  <title>Copa semanal — Retruco</title>
  <meta
    name="description"
    content="La clasificación semanal de truco venezolano. Consulta las victorias, los aplausos y tus duelos en mesas públicas de Retruco."
  />
</svelte:head>

<main class="page-shell cup">
  <header class="masthead">
    <a class="brand" href={resolve('/')} aria-label="Retruco, inicio">
      <span class="brand-mark">r.</span>
      retruco
    </a>
    <div class="tools">
      {#if self}
        {#key self.name}
          <SocialDesk
            name={self.name}
            compact
            bind:open={friendsOpen}
            bind:target={friendName}
            onchallenge={challenge}
            onfriendschange={() => {
              if (friendsOnly) void refresh();
            }}
          />
          <ChallengeDesk
            name={self.name}
            bind:open={challengeOpen}
            bind:target={challengeTarget}
            cup
          />
        {/key}
      {/if}
      <Button href={resolve('/')} variant="outline" aria-label="Volver a las mesas">
        <ArrowLeft />
        <span class="return-label">Volver a las mesas</span>
        <span class="short-return">Mesas</span>
      </Button>
    </div>
  </header>

  <section class="banner" aria-label="Copa semanal">
    <div class="intro">
      <h1>Copa semanal</h1>
      <p>Suma victorias en mesas públicas sin CPU.</p>
      <div class="dates" aria-live="polite">
        <CalendarDays size={17} />
        <span>
          {#if board}
            <span class="full-date">{periodLabel(board)}</span>
            <span class="short-date">{periodLabel(board, true)}</span>
          {:else}
            De lunes a domingo
          {/if}
          <span class="zone">Hora de Caracas</span>
        </span>
      </div>
    </div>
    <div class="art" aria-hidden="true">
      <div><Card card={{ suit: 'spades', number: 1 }} width={94} intro={false} /></div>
      <div><Card card={{ suit: 'coins', number: 7 }} width={94} intro={false} /></div>
      <img class="cup-image" src={cup} alt="" width="248" height="154" />
    </div>
  </section>

  <div class="toolbar">
    <div class="switch" role="group" aria-label="Semana">
      {#each [false, true] as last (last)}
        <Button
          variant="ghost"
          aria-pressed={previous === last}
          onclick={() => {
            if (previous === last) return;
            previous = last;
            void refresh(true);
          }}
        >
          {last ? 'Semana anterior' : 'Esta semana'}
        </Button>
      {/each}
    </div>
    <div class="switch" role="group" aria-label="Modalidad">
      {#each modes as option (option.label)}
        <Button
          variant="ghost"
          aria-pressed={mode === option}
          onclick={() => {
            if (mode === option) return;
            mode = option;
            if (option.label === 'Duplas') friendsOnly = false;
            void refresh(true);
          }}
        >
          {option.label}
        </Button>
      {/each}
    </div>
  </div>

  {#if expired}
    <p role="status" class="muted mb-4">
      Esa copa ya no está disponible. Estás viendo la de esta semana.
    </p>
  {/if}
  <div class="layout">
    <section class="panel ranking" aria-labelledby="standings-title" aria-busy={loading}>
      <div class="row spread heading">
        <div class="standing-title">
          <h2 id="standings-title">
            {teams ? 'Duplas' : friendsOnly ? 'Entre amigos' : 'Clasificación'}
          </h2>
          {#if board}
            <p class="muted" role="status">
              {#if teams}
                {#if (board.pairTotal ?? 0) > 10}
                  Las primeras 10 de {board.pairTotal} duplas
                {:else}
                  {board.pairTotal ?? 0}
                  {board.pairTotal === 1 ? 'dupla con victorias' : 'duplas con victorias'}
                {/if}
              {:else if board.total > board.leaders.length}
                Los primeros {board.leaders.length} de {board.total} jugadores
              {:else}
                {board.total}
                {board.total === 1 ? 'jugador con victorias' : 'jugadores con victorias'}
              {/if}
            </p>
          {/if}
        </div>
        {#if !teams && (self || friendsOnly)}
          <Button
            variant={friendsOnly ? 'secondary' : 'outline'}
            class="friends-filter"
            aria-pressed={friendsOnly}
            onclick={() => {
              friendsOnly = !friendsOnly;
              void refresh(true);
            }}
          >
            {#if friendsOnly}<Check />{:else}<Users />{/if}Solo amigos
          </Button>
        {/if}
        <Button
          variant="ghost"
          size="icon"
          aria-label="Actualizar clasificación"
          disabled={loading}
          onclick={() => void refresh()}
        >
          <RefreshCw />
        </Button>
      </div>
      {#if failed}
        <div class="message">
          <p class="error" role="alert" tabindex="-1" {@attach focusAlert}>
            No pudimos cargar la clasificación.
          </p>
          <Button variant="outline" onclick={() => void refresh()}>Volver a intentar</Button>
        </div>
      {:else if board && teams}
        <Partnerships {board} {previous} />
      {:else if board}
        <Standings
          {board}
          {previous}
          mode={formatLabel}
          onchallenge={challenge}
          onfriend={friendsOnly
            ? undefined
            : (name) => {
                friendName = name;
                friendsOpen = true;
              }}
        />
      {:else}
        <div class="message" role="status">Cargando la clasificación…</div>
      {/if}
    </section>

    <aside>
      {#if teams}
        <section class="panel join">
          <h2><Users size={20} />Haz equipo</h2>
          <p>
            Siéntense frente a frente en una mesa pública de 2 vs 2. Cada victoria juntos suma para
            la dupla si ambos juegan con cuenta.
          </p>
          <Button href={resolve('/')} class="w-full">Buscar una mesa</Button>
        </section>
      {:else if self}
        <section class="panel personal" aria-label="Tu resultado">
          <button
            class="identity"
            aria-label="Ver mi ficha de jugador"
            onclick={() => (profileOpen = true)}
          >
            <PlayerAvatar name={self.name} size={46} />
            <span class="profile-link">
              <strong>{self.name}</strong>
              <span class="place">
                {#if self.rank}
                  <Trophy size={16} />{friendsOnly ? 'Amigos ·' : 'Puesto'}
                  {self.rank} de {board?.total}
                {:else}
                  Sin clasificar
                {/if}
              </span>
            </span>
            <ChevronRight size={18} />
          </button>
          <dl>
            <div>
              <dt>Victorias</dt>
              <dd>{self.wins}</dd>
            </div>
            <div>
              <dt>Partidas</dt>
              <dd>{self.games}</dd>
            </div>
            <div>
              <dt>Aplausos</dt>
              <dd>{self.applause}</dd>
            </div>
          </dl>
          {#if friendsOnly}
            <p class="muted">
              Tu puesto entre amigos se calcula con las mismas victorias públicas de la copa.
            </p>
          {:else if self.rank}
            <Button
              class="w-full share-result"
              variant="secondary"
              onclick={share}
              aria-label={shareLabel}
              title={shareLabel}
            >
              {#if copied}<Check />
              {:else if canShare}<Share2 />
              {:else}<Copy />{/if}
              <span class="share-label">{shareLabel}</span>
            </Button>
            {#if fallback}
              <label class="manual">
                Copia tu resultado
                <textarea
                  readonly
                  value={fallback}
                  onclick={(event) => event.currentTarget.select()}></textarea>
              </label>
            {/if}
          {:else}
            <p class="muted">
              {previous
                ? 'No sumaste victorias en esta categoría.'
                : 'Entra en la clasificación con tu primera victoria.'}
            </p>
          {/if}
        </section>
      {:else if board}
        <section class="panel join">
          <h2><Trophy size={20} />Entra en la copa</h2>
          <p>
            Juega con tu cuenta para sumar victorias, recibir aplausos y ver tus duelos de la
            semana.
          </p>
          <Button href={resolve('/') + '#cuenta'} class="w-full">Crear una cuenta</Button>
        </section>
      {/if}
      {#if !teams && board?.duels.length}
        <section class="panel duels" aria-label="Tus duelos">
          <h2><Swords size={20} />Tus duelos</h2>
          <p>Victorias y derrotas frente a tus rivales más frecuentes.</p>
          <ul>
            {#each board.duels as duel (duel.name)}
              <li>
                <PlayerAvatar name={duel.name} size={30} />
                <strong>{duel.name}</strong>
                <span class="duel-score">
                  <b>{duel.wins}</b>
                  <span class="sr-only">victorias</span>
                  – {duel.losses}
                  <span class="sr-only">derrotas</span>
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={'Retar a ' + duel.name}
                  title={'Retar a ' + duel.name}
                  onclick={() => challenge(duel.name)}
                >
                  <Swords />
                </Button>
              </li>
            {/each}
          </ul>
        </section>
      {/if}
      <details class="panel rules">
        <summary>Cómo se puntúa <ChevronDown size={18} /></summary>
        <p>
          La copa empieza cada lunes a medianoche en Caracas. Cuenta la semana en que termina la
          partida.
        </p>
        <p>
          Suman las cuentas que ganan en mesas públicas sin CPU. Hay que llegar a 12 o 24 piedras.
          Los abandonos no cuentan.
        </p>
        <p>
          En parejas, cada integrante gana una victoria. Con las mismas victorias se comparte
          puesto.
        </p>
        <p>
          <HandHeart size={17} /> Al terminar, puedes aplaudir una vez al equipo rival. Cada rival recibe
          un aplauso. Los aplausos no cambian el puesto.
        </p>
      </details>
    </aside>
  </div>
  {#if profileOpen && self && board}
    <PlayerCard player={self} {board} mode={formatLabel} onclose={() => (profileOpen = false)} />
  {/if}
</main>

<style>
  .cup {
    max-width: 1080px;
    padding-bottom: 48px;
    font-variant-numeric: tabular-nums;
  }
  .masthead {
    min-height: 82px;
    border: 0;
  }
  .tools {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .short-return {
    display: none;
  }
  @media (max-width: 490px) {
    .tools {
      gap: 5px;
    }
    .return-label {
      display: none;
    }
    .short-return {
      display: inline;
    }
  }
  @media (max-width: 370px) {
    .masthead {
      gap: 4px;
    }
    .tools .short-return {
      display: none;
    }
    .tools :global(a) {
      min-width: 44px;
    }
  }
  .brand {
    font-size: 1.35rem;
  }
  .brand-mark {
    width: 28px;
    height: 36px;
    font-size: 1.25rem;
  }
  .banner {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    padding: 36px 40px;
    background:
      repeating-linear-gradient(115deg, #e7ffb805 0 1px, transparent 1px 5px),
      radial-gradient(ellipse 52% 140% at 81% 42%, #386144, transparent), #132d24;
    border-radius: 16px;
    border: 1px solid #405a48;
    box-shadow:
      inset 0 0 0 5px #0b1f1680,
      inset 0 0 0 6px #bcd5b025;
  }
  .intro {
    max-width: 58%;
  }
  h1 {
    letter-spacing: -0.045em;
    font-weight: 825;
    font-size: clamp(2rem, 4vw, 2.75rem);
    line-height: 1.15;
    color: #fff6df;
  }
  .intro p {
    margin-top: 7px;
    color: #d2e5d7;
    line-height: 1.5;
  }
  .dates {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 20px;
    font-size: 0.88rem;
    font-weight: 650;
    color: #f8db99;
  }
  .dates :global(svg) {
    flex-shrink: 0;
  }
  .zone {
    white-space: nowrap;
  }
  .short-date {
    display: none;
  }
  .zone::before {
    content: '· ';
  }
  .art {
    position: absolute;
    z-index: -1;
    top: 50%;
    right: 19%;
    transform: translate(50%, -50%);
    width: 228px;
  }
  .art::before {
    content: '';
    position: absolute;
    inset: -120% -80%;
    background: repeating-conic-gradient(from 3deg, #ffea9c16 0deg 5deg, transparent 5deg 16deg);
    mask-image: radial-gradient(ellipse, black 10%, transparent 67%);
  }
  .art > div {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-155%, -45%) rotate(-22deg);
  }
  .art > div:nth-child(2) {
    transform: translate(55%, -45%) rotate(22deg);
  }
  .cup-image {
    position: relative;
    width: 100%;
    filter: drop-shadow(0 6px 3px #0c1e1790);
  }
  .toolbar,
  .switch {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .toolbar {
    margin: 22px 0;
    justify-content: space-between;
    gap: 12px;
  }
  .switch {
    padding: 3px;
    border-radius: 12px;
    background: var(--surface);
    border: 1px solid var(--border);
  }
  .switch :global(button) {
    flex: 1 0 auto;
  }
  .switch :global([aria-pressed='true']) {
    color: var(--primary);
    background: #304036;
    box-shadow: inset 0 0 0 1px #4e6956;
  }
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 302px;
    gap: 22px;
    align-items: start;
  }
  .panel {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 16px;
    min-width: 0;
  }
  .heading {
    padding: 22px 24px;
    gap: 6px;
    flex-wrap: nowrap;
  }
  .standing-title {
    margin-right: auto;
    min-width: 0;
  }
  .heading :global(.friends-filter) {
    font-size: 0.84rem;
    padding-inline: 12px;
  }
  .heading :global(.friends-filter[aria-pressed='true']) {
    color: #d2ebda;
    border: 1px solid #56805f;
    background: #2f4734;
  }
  @media (max-width: 420px) {
    .heading p {
      font-size: 0.77rem;
    }
    .heading h2 {
      font-size: 1.13rem;
    }
    .heading :global(.friends-filter) {
      font-size: 0.76rem;
      padding-inline: 7px;
      gap: 4px;
    }
    .heading :global(.friends-filter svg) {
      display: none;
    }
  }
  .heading p {
    font-size: 0.85rem;
    margin-top: 3px;
  }
  h2 {
    display: flex;
    gap: 9px;
    align-items: center;
    font-size: 1.45rem;
    letter-spacing: -0.025em;
    line-height: 1.25;
  }
  .ranking {
    overflow: hidden;
  }
  .message {
    min-height: 275px;
    padding: 16px;
    display: grid;
    place-items: center;
    align-content: center;
    color: var(--muted-foreground);
    gap: 14px;
  }
  aside {
    display: grid;
    gap: 16px;
    min-width: 0;
  }
  aside .panel {
    padding: 21px;
  }
  aside h2 {
    font-size: 1.2rem;
    overflow-wrap: anywhere;
  }
  aside h2 :global(svg) {
    color: var(--primary);
  }
  aside p,
  .manual {
    font-size: 0.89rem;
    color: var(--muted-foreground);
    line-height: 1.55;
    margin-top: 10px;
  }
  .join p {
    margin-bottom: 16px;
  }
  .personal {
    background: #1e2c23;
    border-color: #3b5444;
  }
  .identity,
  .place,
  li {
    display: flex;
    gap: 12px;
    align-items: center;
  }
  .identity {
    text-align: left;
    cursor: pointer;
    width: 100%;
  }
  .identity:hover,
  .identity :global(svg) {
    color: var(--primary);
  }
  .identity :global(svg) {
    flex-shrink: 0;
  }
  .profile-link {
    min-width: 0;
    flex: 1;
    overflow-wrap: anywhere;
  }
  .profile-link strong {
    font-size: 1.2rem;
    font-weight: 800;
    line-height: 1.25;
  }
  .place {
    gap: 6px;
    margin-top: 4px;
    color: #ffd683;
    font-weight: 700;
  }
  dl {
    display: flex;
    gap: 8px;
    margin: 19px 0;
    justify-content: space-around;
    text-align: center;
  }
  dt {
    font-size: 0.8rem;
    color: var(--muted-foreground);
  }
  dd {
    font-size: 1.35rem;
    font-weight: 800;
  }
  .manual,
  textarea {
    display: block;
    width: 100%;
  }
  textarea {
    min-height: 140px;
    padding: 8px;
    background: var(--background);
    border-radius: 6px;
  }
  ul {
    margin: 12px 0 0;
  }
  li {
    gap: 8px;
    padding: 5px 0;
    font-size: 0.9rem;
    border-top: 1px solid var(--border);
  }
  li:last-child {
    padding-bottom: 0;
  }
  li strong {
    overflow-wrap: anywhere;
  }
  li :global(button) {
    color: var(--primary);
    margin-right: -9px;
  }
  .duel-score {
    margin-left: auto;
    white-space: nowrap;
    color: var(--muted-foreground);
    font-weight: 700;
    font-size: 1rem;
  }
  .duel-score b {
    color: var(--primary);
  }
  aside .rules {
    padding-block: 7px;
  }
  summary {
    display: flex;
    justify-content: space-between;
    align-items: center;
    cursor: pointer;
    min-height: 44px;
    list-style: none;
    font-weight: 700;
    font-size: 0.95rem;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  details[open] summary :global(svg) {
    transform: rotate(180deg);
  }
  details p:last-child {
    margin-bottom: 12px;
  }
  details p :global(svg) {
    display: inline;
    vertical-align: text-bottom;
    color: #e8c99b;
  }
  @media (max-width: 960px) {
    .zone {
      display: block;
    }
    .zone::before {
      content: none;
    }
    .layout {
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
    }
    aside {
      display: contents;
    }
    .personal {
      order: -1;
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(230px, 1fr) auto;
      align-items: center;
      gap: 14px;
    }
    dl {
      margin: 0;
    }
    .manual {
      grid-column: 1/-1;
    }
    .personal > p {
      grid-column: 1/-1;
      margin-top: 3px;
    }
    .art {
      right: 22%;
      transform: translate(50%, -50%) scale(0.82);
    }
  }
  @media (max-width: 690px) {
    .toolbar {
      display: grid;
      justify-content: stretch;
      gap: 8px;
      margin: 14px 0;
    }
    .switch :global(button) {
      padding-inline: 8px;
      font-size: 0.87rem;
      flex: 1 1 0;
    }
    .banner {
      padding: 26px 22px;
    }
    .intro {
      max-width: none;
    }
    .intro p {
      max-width: 56%;
      font-size: 0.88rem;
    }
    .dates {
      font-size: 0.8rem;
      margin-top: 18px;
    }
    .art {
      top: 41%;
      right: 20%;
      transform: translate(50%, -50%) scale(0.55);
    }
    aside .personal {
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 6px 12px;
      padding: 12px 16px;
    }
    .personal > :global(.share-result) {
      grid-area: 1/2/3/3;
      width: 44px;
      padding-inline: 0;
    }
    .share-label {
      display: none;
    }
    .personal dl {
      grid-area: 2/1/3/2;
      justify-content: space-between;
    }
    .personal .profile-link {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      flex: 1;
      gap: 4px;
      justify-content: space-between;
    }
    .personal .identity {
      gap: 8px;
    }
    .personal :global(.avatar) {
      width: 32px;
      height: 32px;
    }
    .heading,
    aside .panel {
      padding: 16px;
    }
    .profile-link strong {
      font-size: 1rem;
    }
    .place,
    dt {
      margin: 0;
      font-size: 0.75rem;
    }
    dd {
      font-size: 1.1rem;
    }
  }
  @media (max-width: 490px) {
    .masthead {
      min-height: 70px;
    }
    .brand {
      font-size: 1.1rem;
      gap: 8px;
    }
    .masthead :global(.cn-button) {
      padding-inline: 9px;
      font-size: 0.83rem;
    }
    .banner {
      padding: 18px;
    }
    .intro p {
      display: none;
    }
    .dates {
      margin-top: 10px;
      font-size: 0.77rem;
      max-width: 61%;
    }
    .dates :global(svg),
    .full-date {
      display: none;
    }
    .short-date {
      display: inline;
    }
    h1 {
      font-size: min(7.2vw, 1.75rem);
    }
    .art {
      top: 50%;
      right: 20%;
      transform: translate(50%, -50%) scale(0.37);
    }
  }
  @media (max-width: 360px) {
    .art {
      transform: translate(50%, -50%) scale(0.3);
    }
  }
</style>
