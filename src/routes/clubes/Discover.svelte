<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import {
    ArrowRight,
    ChevronRight,
    Plus,
    RefreshCw,
    Search,
    Swords,
    Ticket,
    Trophy,
    Users,
  } from '@lucide/svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { Label } from '#lib/components/ui/label/index.js';
  import { focusField } from '#lib/form-validation.js';
  import { clubCode, weekLabel, capacity, type Directory, type Club } from './club.js';
  import Crest from './Crest.svelte';
  import Create from './Create.svelte';
  import ClubWars from './ClubWars.svelte';

  let {
    directory,
    name,
    invalidLink,
    refreshing,
    onsearch,
    onexpired,
  }: {
    directory: Directory;
    name: string;
    invalidLink: boolean;
    refreshing: boolean;
    onsearch: (q: string) => void;
    onexpired: () => void;
  } = $props();
  let code = $state('');
  let badCode = $state(false);
  let search = $state('');
  let applied = $state('');
  let canChallenge = $state(false);
  let target = $state.raw<Club>();
  const showChallenge = $derived(
    canChallenge && directory.mine?.owner === name && !directory.mine.private,
  );
  function follow(event: SubmitEvent) {
    event.preventDefault();
    const id = clubCode(code);
    if (!id) {
      badCode = true;
      void focusField('club-code');
      return;
    }
    void goto(resolve(`/clubes?c=${id}`));
  }
  function filter(event: SubmitEvent) {
    event.preventDefault();
    applied = search.trim();
    onsearch(applied);
  }
</script>

{#snippet row(club: Club)}
  <a class={['entry', { mine: club.member }]} href={resolve(`/clubes?c=${club.code}`)}>
    <span class={['rank', { top: club.rank === 1 }]}>{club.rank || '–'}</span>
    <Crest {...club} size={52} />
    <span class="identity">
      <strong>{club.name}</strong>
      <span>
        {club.tag} · {club.count} de {capacity}
        {#if club.member}· Tu club{/if}
      </span>
    </span>
    <strong class="total">{club.wins}</strong>
    {#if !showChallenge}<ChevronRight size={17} />{/if}
  </a>
  {#if showChallenge && !club.member}
    <div class="launch">
      <Button
        variant="secondary"
        size="icon"
        title={'Retar a ' + club.name}
        aria-label={'Retar a ' + club.name}
        onclick={() => (target = club)}
      >
        <Swords />
      </Button>
    </div>
  {/if}
{/snippet}

{#if directory.mine && !directory.mine.private}
  {#key directory.mine.code}
    <ClubWars
      club={directory.mine}
      {name}
      bind:target
      onavailability={(value) => (canChallenge = value)}
    />
  {/key}
{/if}

<div class="club-grid">
  <aside>
    {#if directory.mine}
      {const mine = $derived(directory.mine)}
      <a class="club-panel my-club" href={resolve(`/clubes?c=${mine.code}`)}>
        <div class="row spread">
          <h2>Mi club</h2>
          <ArrowRight size={19} />
        </div>
        <div class="profile">
          <Crest {...mine} size={74} />
          <div>
            <strong>{mine.name}</strong>
            <p>{mine.tag} · {mine.count} de {capacity}</p>
          </div>
        </div>
        <div class="row spread">
          <span>
            {mine.private ? 'Privado' : mine.rank ? 'Puesto ' + mine.rank : 'Sin clasificar'}
          </span>
          <span>{mine.wins} {mine.wins === 1 ? 'victoria' : 'victorias'}</span>
        </div>
      </a>
    {/if}
    <form class="club-panel invite" onsubmit={follow} novalidate>
      <Label for="club-code"><Ticket size={18} /> Tengo una invitación</Label>
      <div class="line">
        <Input
          id="club-code"
          placeholder="Código o enlace"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck={false}
          bind:value={code}
          oninput={() => (badCode = false)}
          aria-invalid={badCode || (invalidLink && !code)}
        />
        <Button type="submit" variant="secondary">Ver club<ArrowRight /></Button>
      </div>
      {#if badCode || (invalidLink && !code)}<p role="alert" class="field-error">
          Usa el código de ocho caracteres o pega un enlace de club.
        </p>{/if}
    </form>
    {#if !directory.mine}
      <div class="jump">
        <Button class="w-full" variant="secondary" onclick={() => void focusField('club-name')}>
          <Plus />Fundar un club
        </Button>
      </div>
      <Create {onexpired} />
    {/if}
  </aside>
  <div class="board">
    <section class={['club-panel results', { challenge: showChallenge }]} aria-busy={refreshing}>
      <div class="heading row spread">
        <div>
          <h2><Trophy size={20} />Clasificación semanal</h2>
          <p class="muted">{weekLabel(directory.start, directory.end)} · Hora de Caracas</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Actualizar clubes"
          disabled={refreshing}
          onclick={() => onsearch(applied)}
        >
          <RefreshCw />
        </Button>
      </div>
      <form class="line search" onsubmit={filter}>
        <Input
          id="club-search"
          aria-label="Buscar clubes públicos"
          placeholder="Buscar por nombre o sigla"
          bind:value={search}
          maxlength={40}
          type="search"
        />
        <Button type="submit" aria-label="Buscar" disabled={refreshing} variant="outline">
          <Search />
          <span>Buscar</span>
        </Button>
      </form>
      {#if applied}
        <div class="row spread filtered">
          <span>Resultados para “{applied}”</span>
          <Button
            variant="ghost"
            onclick={() => {
              search = applied = '';
              onsearch('');
            }}
          >
            Ver todos
          </Button>
        </div>
      {/if}
      {#if directory.clubs.length}
        <div class="head">
          <span>#</span>
          <span>Club público</span>
          <span>Victorias</span>
        </div>
        <ol>
          {#each directory.clubs as club (club.code)}
            <li>{@render row(club)}</li>
          {/each}
        </ol>
        {#if directory.clubs.length === 50}<p class="muted limit">
            Se muestran los primeros 50 clubes. Usa el buscador para encontrar otros.
          </p>{/if}
      {:else}
        <div class="empty">
          <Users size={32} />
          <h3>{applied ? 'No encontramos ese club' : 'Aún no hay clubes públicos'}</h3>
          <p>
            {applied
              ? 'Prueba con su sigla. Si es privado, necesitas una invitación.'
              : 'Funda el primero o usa un código para entrar en un club privado.'}
          </p>
        </div>
      {/if}
    </section>
    <section class="club-panel rules">
      <h2>Cómo se puntúa</h2>
      <p>
        Cada miembro suma una victoria al ganar en una mesa pública sin CPU. Si dos miembros ganan
        en dupla, suman dos. Las partidas por abandono quedan fuera.
      </p>
      <p>
        Solo cuentan las victorias de los miembros actuales desde su ingreso. Cada lunes comienza
        una nueva clasificación.
      </p>
    </section>
  </div>
</div>

<style>
  .club-grid {
    grid-template-areas: 'board actions';
  }
  aside,
  .board {
    display: grid;
    align-content: start;
    gap: 16px;
    min-width: 0;
  }
  aside {
    grid-area: actions;
  }
  .board {
    grid-area: board;
  }
  .my-club {
    display: grid;
    gap: 16px;
    text-decoration: none;
    overflow-wrap: anywhere;
    background: linear-gradient(120deg, #243d2e, #1c2821);
    border-color: #486c51;
  }
  .profile,
  .line {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .profile strong {
    font-size: 1.2rem;
    font-weight: 900;
  }
  .profile p,
  .heading p {
    font-size: 0.83rem;
    margin-top: 4px;
  }
  .my-club .row:last-child {
    font-weight: 800;
    font-size: 0.9rem;
    color: #f7d893;
  }
  .invite :global(label) {
    display: flex;
    gap: 8px;
    font-size: 1rem;
    align-items: center;
    font-weight: 850;
    margin-bottom: 12px;
  }
  .line :global(input) {
    min-width: 0;
    flex: 1;
  }
  .results {
    padding: 0;
    overflow: hidden;
  }
  .heading {
    padding: 20px 22px 16px;
    flex-wrap: nowrap;
  }
  .heading h2 {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .heading :global(svg),
  .empty :global(svg) {
    color: #f5d48d;
  }
  .search,
  .filtered {
    padding: 0 22px 18px;
  }
  .filtered {
    font-size: 0.9rem;
    color: var(--ring);
    overflow-wrap: anywhere;
  }
  .head,
  .entry {
    display: grid;
    align-items: center;
    grid-template-columns: 26px 52px minmax(0, 1fr) 70px 18px;
    gap: 10px;
    padding: 14px 22px;
  }
  .head {
    font-size: 0.8rem;
    background: #101512;
    color: var(--muted-foreground);
    font-weight: 700;
    padding-block: 10px;
  }
  .head span:nth-child(2) {
    grid-column: 2/4;
  }
  .head span:nth-child(3),
  .total {
    text-align: right;
  }
  .entry {
    text-decoration: none;
    border-top: 1px solid var(--border);
    transition: background 0.14s;
  }
  .entry:hover,
  .my-club:hover {
    background: var(--accent);
  }
  .entry.mine {
    background: #243c2f;
    box-shadow: inset 3px 0 #bad9c2;
  }
  li {
    position: relative;
  }
  .launch {
    position: absolute;
    right: 15px;
    top: 50%;
    transform: translateY(-50%);
    color: #ffd58a;
  }
  .launch :global(svg) {
    color: #ffd58a;
  }
  .challenge .head,
  .challenge .entry {
    padding-right: 69px;
    grid-template-columns: 26px 52px minmax(0, 1fr) 70px;
  }
  .identity {
    display: grid;
    gap: 2px;
    overflow-wrap: anywhere;
  }
  .identity strong {
    font-weight: 850;
    line-height: 1.25;
  }
  .identity span,
  .rules p,
  .empty p,
  .limit {
    font-size: 0.86rem;
    color: var(--muted-foreground);
  }
  .total {
    font-size: 1.2rem;
    font-weight: 900;
  }
  .rank {
    color: #acb8b0;
    font-size: 0.92rem;
    font-weight: 900;
  }
  .rank.top {
    color: #ffd268;
  }
  .empty {
    display: grid;
    justify-items: center;
    gap: 9px;
    text-align: center;
    padding: 48px 24px;
  }
  .empty p {
    max-width: 280px;
  }
  .rules p {
    line-height: 1.55;
    margin-top: 9px;
  }
  .limit {
    padding: 14px 22px;
  }
  .jump {
    display: none;
  }
  @media (max-width: 820px) {
    .jump {
      display: block;
      order: -2;
    }
    aside {
      display: contents;
    }
    .invite,
    .my-club {
      order: -1;
    }
    .my-club {
      order: -2;
    }
    .club-grid {
      grid-template-areas: none;
    }
    .board {
      grid-area: auto;
      order: 0;
    }
    aside :global(.build) {
      order: 1;
    }
  }
  @media (max-width: 540px) {
    .heading,
    .search,
    .filtered {
      padding-inline: 14px;
    }
    .heading h2 {
      font-size: 1.05rem;
    }
    .head,
    .entry {
      padding-inline: 12px;
      grid-template-columns: 18px 40px minmax(0, 1fr) 56px 12px;
      gap: 6px;
    }
    .head {
      font-size: 0.73rem;
    }
    .launch {
      right: 8px;
    }
    .challenge .head,
    .challenge .entry {
      padding-right: 58px;
      grid-template-columns: 16px 35px minmax(0, 1fr) 51px;
      gap: 5px;
    }
    .search span {
      display: none;
    }
    .identity span {
      font-size: 0.78rem;
    }
    .total {
      font-size: 1.05rem;
    }
    .entry {
      font-size: 0.95rem;
    }
    .line {
      gap: 6px;
    }
    .line :global(.cn-button) {
      padding-inline: 10px;
    }
    .empty {
      padding: 24px 18px;
    }
  }
</style>
