<script lang="ts">
  import { afterNavigate } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { onMount } from 'svelte';
  import { ArrowLeft, Crown, Medal, Gift } from '@lucide/svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import SocialDesk from '#lib/components/SocialDesk.svelte';
  import { api } from '#lib/api.js';
  import cup from '#lib/effects/copa.svg?url';
  import type { User } from '#lib/protocol.js';
  import DivisionBadge from './DivisionBadge.svelte';
  import Standings from './Standings.svelte';
  import Hall from './Hall.svelte';
  import Rewards from './Rewards.svelte';
  import { colors, dayLabel, type League } from './league.js';

  let hall = $state(false);
  let rewards = $state(false);
  let previous = $state(false);
  let players = $state<2 | 4>(2);
  let board = $state.raw<League>();
  let viewer = $state('');
  let failed = $state(false);
  let loading = $state(true);
  let request = 0;

  async function read(clear = false) {
    if (hall || rewards) return;
    const id = ++request;
    loading = true;
    failed = false;
    if (clear) board = undefined;
    try {
      const latest = await api<League>(
        '/league?players=' + players + '&season=' + (previous ? 'previous' : 'current'),
      );
      if (request !== id) return;
      board = latest;
      viewer = board.self?.name ?? '';
    } catch {
      if (request === id) failed = true;
    } finally {
      if (request === id) loading = false;
    }
  }

  afterNavigate(({ to }) => {
    const query = to?.url.searchParams;
    hall = query?.get('salon') === '1';
    rewards = !hall && query?.get('premios') === '1';
    if (hall || rewards) {
      const id = ++request;
      void api<User | null>('/session')
        .then((user) => {
          if (request === id) viewer = user?.registered ? user.name : '';
        })
        .catch(() => {});
    } else {
      players = query?.get('players') === '4' ? 4 : 2;
      previous = false;
      void read(true);
    }
  });

  function refresh() {
    if (!document.hidden && !hall && !rewards && !loading) void read();
  }
  onMount(() => {
    const timer = setInterval(refresh, 60000);
    return () => {
      request++;
      clearInterval(timer);
    };
  });
</script>

<svelte:document onvisibilitychange={refresh} />
<svelte:head>
  <title>
    {rewards ? 'Premios de temporada' : hall ? 'Salón de la fama' : 'Liga mensual'} — Retruco
  </title>
  <meta
    name="description"
    content="Clasificación mensual de truco venezolano. Compite en la liga individual o en parejas y descubre a los campeones de Retruco."
  />
</svelte:head>

<main class="page-shell">
  <header class="masthead">
    <a href={resolve('/')} class="brand" aria-label="Retruco, inicio">
      <span class="brand-mark">r.</span>
      retruco
    </a>
    <div class="tools">
      {#if viewer}
        {#key viewer}<SocialDesk name={viewer} compact />{/key}
      {/if}
      <Button href={resolve('/')} variant="outline" aria-label="Volver a las mesas">
        <ArrowLeft />Mesas
      </Button>
    </div>
  </header>
  {#if rewards}
    <div class="collection-title">
      <div class="caption"><Gift size={18} /> Colección de liga</div>
      <h1>Premios de temporada</h1>
    </div>
  {:else}
    <section class={['banner', { hall }]}>
      <div class="headline">
        <div class="caption">
          {#if hall}<Crown size={18} />Campeones{:else}<Medal size={18} />Temporada mensual{/if}
        </div>
        <h1>{hall ? 'Salón de la fama' : 'Liga de Retruco'}</h1>
        {#if hall}
          <p>Los títulos de liga y de torneos que hicieron historia.</p>
        {:else}
          <p>Dos modalidades, cinco divisiones. Una nueva temporada cada mes.</p>
          {#if board}<div class="date">
              {previous ? 'Finalizó el' : 'Cierra el'}
              {dayLabel(new Date(Date.parse(board.end) - 1).toISOString())} · Caracas
            </div>{/if}
        {/if}
      </div>
      <div class="badges" aria-hidden="true">
        {#if hall}
          <img src={cup} width={248} height={154} alt="" />
        {:else}
          {#each Object.keys(colors) as name, i (name)}
            <div style:--i={i - 2}><DivisionBadge division={name} size={128} /></div>
          {/each}
        {/if}
      </div>
    </section>
  {/if}
  <nav aria-label="Liga y campeonatos">
    <a href={resolve('/liga')} aria-current={!hall && !rewards ? 'page' : undefined}>
      <Medal size={19} />Clasificación
    </a>
    <a href={resolve('/liga?premios=1')} aria-current={rewards ? 'page' : undefined}>
      <Gift size={19} />Premios
    </a>
    <a href={resolve('/liga?salon=1')} aria-current={hall ? 'page' : undefined}>
      <Crown size={19} />Salón de la fama
    </a>
  </nav>
  {#if rewards}
    <Rewards name={viewer} />
  {:else if hall}
    <Hall />
  {:else}
    <div class="toolbar">
      <div class="switch" role="group" aria-label="Modalidad">
        {#each [2, 4] as count (count)}
          <Button
            variant="ghost"
            aria-pressed={players === count}
            onclick={() => {
              if (players !== count) {
                players = count === 4 ? 4 : 2;
                void read(true);
              }
            }}
          >
            {count === 2 ? '1 vs 1' : '2 vs 2'}
          </Button>
        {/each}
      </div>
      <div class="switch" role="group" aria-label="Temporada">
        {#each [false, true] as last (last)}
          <Button
            variant="ghost"
            aria-pressed={previous === last}
            onclick={() => {
              if (previous !== last) {
                previous = last;
                void read(true);
              }
            }}
          >
            {last ? 'Mes anterior' : 'Este mes'}
          </Button>
        {/each}
      </div>
    </div>
    {#if failed}<p class="error" role="alert">
        No pudimos actualizar la liga. <Button variant="outline" onclick={() => void read()}>
          Reintentar
        </Button>
      </p>{/if}
    {#if board}
      <Standings {board} {previous} refreshing={loading} refresh={() => void read()} />
    {:else if loading}
      <p role="status" class="muted">Cargando la clasificación…</p>
    {/if}
  {/if}
</main>

<style>
  main {
    max-width: 1080px;
    padding-bottom: 52px;
  }
  .masthead {
    min-height: 82px;
    border: none;
  }
  .collection-title {
    --glow: #a6e7ce;
    padding-top: 12px;
  }
  nav a:nth-child(2)[aria-current] {
    color: #9cf2d1;
  }
  .tools,
  nav,
  nav a,
  .toolbar,
  .switch,
  .caption,
  .badges {
    display: flex;
    align-items: center;
    gap: 9px;
  }
  .banner {
    --glow: #81ccea;
    --field: #112a39;
    min-height: 190px;
    position: relative;
    isolation: isolate;
    overflow: hidden;
    border: 1px solid #426478;
    background:
      repeating-linear-gradient(115deg, #f9ffff06 0 1px, transparent 1px 6px),
      radial-gradient(ellipse 53% 150% at 79% 50%, #49769470, transparent), var(--field);
    border-radius: 16px;
    padding: 32px clamp(22px, 4vw, 40px);
    box-shadow:
      inset 0 0 0 5px #0c1f2380,
      inset 0 0 0 6px #b3d3d924;
    display: flex;
    align-items: center;
  }
  .hall {
    --glow: #ffe2a1;
    --field: #302717;
    border-color: #806a41;
    background:
      repeating-linear-gradient(115deg, #ffe88e06 0 1px, transparent 1px 6px),
      radial-gradient(ellipse 53% 150% at 79% 50%, #9e762e77, transparent), var(--field);
  }
  .headline {
    max-width: 54%;
    position: relative;
    z-index: 2;
  }
  h1 {
    font-weight: 900;
    font-size: clamp(2rem, 4.5vw, 2.85rem);
    line-height: 1.05;
    letter-spacing: -0.04em;
    color: #fff6dd;
    margin: 8px 0 12px;
  }
  .caption,
  .date {
    font-weight: 750;
    color: var(--glow);
    font-size: 0.86rem;
  }
  .date {
    margin-top: 10px;
  }
  .headline p {
    font-size: 1rem;
    line-height: 1.4;
    color: #e1ece7;
  }
  .badges {
    justify-content: center;
    width: 41%;
    position: absolute;
    right: 2%;
    top: 50%;
    transform: translateY(-50%);
    height: 100%;
    pointer-events: none;
  }
  .badges::before {
    content: '';
    position: absolute;
    width: 150%;
    aspect-ratio: 1;
    top: 50%;
    transform: translateY(-50%);
    background: repeating-conic-gradient(from -5deg, #f4eea210 0 5deg, transparent 5deg 15deg);
    mask-image: radial-gradient(circle, black, transparent 70%);
  }
  .badges div {
    position: absolute;
    transform: translateX(calc(var(--i) * 56%)) translateY(calc(var(--i) * var(--i) * 4%))
      rotate(calc(var(--i) * 8deg));
    z-index: calc(5 - var(--i) * var(--i));
  }
  .badges img {
    position: relative;
    width: min(62%, 207px);
    filter: drop-shadow(0 7px 5px #1309034d);
  }
  nav {
    border-bottom: 1px solid var(--border);
    gap: 20px;
    margin: 12px 0 20px;
  }
  nav a {
    justify-content: center;
    min-height: 52px;
    color: var(--muted-foreground);
    font-weight: 800;
    border-bottom: 3px solid transparent;
    padding: 0 8px;
  }
  nav a[aria-current] {
    color: #bee2f3;
    border-color: currentColor;
  }
  nav a:last-child[aria-current] {
    color: #ffda88;
  }
  .toolbar {
    justify-content: space-between;
    margin: 0 0 16px;
  }
  .switch {
    background: var(--surface);
    border: 1px solid var(--border);
    padding: 3px;
    border-radius: 11px;
    gap: 3px;
  }
  .switch :global([aria-pressed='true']) {
    background: #233948;
    color: #c6e7fa;
    box-shadow: inset 0 0 0 1px #406379;
  }
  .switch :global(button) {
    min-width: 92px;
  }
  @media (max-width: 1040px) {
    .badges div {
      width: 30%;
    }
    .badges div :global(svg) {
      width: 100%;
      height: auto;
    }
  }
  @media (max-width: 700px) {
    .banner {
      min-height: 156px;
      padding: 24px 20px;
    }
    .headline p {
      display: none;
    }
    .headline {
      max-width: 58%;
    }
    .badges {
      right: 1%;
      width: 40%;
    }
    .badges img {
      width: 88%;
    }
    h1 {
      font-size: clamp(1.5rem, 5.8vw, 2rem);
      margin-bottom: 5px;
    }
    .date,
    .caption {
      font-size: 0.76rem;
    }
    .caption {
      gap: 4px;
    }
    nav {
      gap: 4px;
    }
    nav a {
      flex: auto;
      gap: 5px;
      font-size: 0.9rem;
      padding-inline: 0;
    }
    .toolbar {
      gap: 8px;
    }
    .switch :global(button) {
      min-width: 0;
      padding-inline: 10px;
      font-size: 0.83rem;
    }
  }
  @media (max-width: 450px) {
    .masthead {
      min-height: 68px;
      gap: 4px;
    }
    .masthead .brand {
      font-size: 1.12rem;
      gap: 7px;
    }
    .tools :global(a) {
      padding-inline: 9px;
    }
    .toolbar {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
    }
    .switch :global(button) {
      flex: 1;
    }
    .banner {
      padding: 20px 16px;
      min-height: 140px;
    }
    nav a {
      font-size: 0.82rem;
    }
    .badges {
      right: 4%;
      width: 35%;
    }
    .badges div {
      width: 33%;
    }
  }
  @media (max-width: 410px) {
    nav a :global(svg) {
      display: none;
    }
    .caption :global(svg) {
      display: none;
    }
  }
</style>
