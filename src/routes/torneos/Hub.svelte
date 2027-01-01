<script lang="ts">
  import { onDestroy } from 'svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import {
    ArrowRight,
    ChevronRight,
    Crown,
    ListTree,
    Plus,
    RefreshCw,
    Ticket,
    Trophy,
    Users,
  } from '@lucide/svelte';
  import { api, ApiError } from '#lib/api.js';
  import { Button } from '#lib/components/ui/button/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { Label } from '#lib/components/ui/label/index.js';
  import { focusAlert, focusField } from '#lib/form-validation.js';
  import {
    canDraw,
    inviteCode,
    myMatch,
    playerLimit,
    statusLabel,
    winners,
    type Tournament,
  } from './tournament.js';

  let {
    mine,
    invalidLink,
    name,
    refreshing,
    onrefresh,
    onexpired,
  }: {
    mine: Tournament[] | undefined;
    invalidLink: boolean;
    name: string;
    refreshing: boolean;
    onrefresh: () => void;
    onexpired: () => void;
  } = $props();

  let code = $state('');
  let title = $state('');
  let size = $state<4 | 8>(4);
  let teamSize = $state<1 | 2>(1);
  let publish = $state(false);
  let codeError = $state('');
  let titleError = $state('');
  let creating = $state(false);
  let error = $state('');
  let active = true;
  onDestroy(() => {
    active = false;
  });

  const sizes = [4, 8] as const;
  const current = $derived(
    mine?.filter((t) => t.status === 'open' || t.status === 'playing') ?? [],
  );
  const past = $derived(
    mine?.filter((t) => t.status === 'completed' || t.status === 'cancelled') ?? [],
  );

  function join(event: SubmitEvent) {
    event.preventDefault();
    const id = inviteCode(code);
    if (!id) {
      codeError = 'Usa las ocho letras o números del código o pega el enlace del torneo.';
      void focusField('tournament-code');
      return;
    }
    void goto(resolve(`/torneos?c=${id}`));
  }

  async function create(event: SubmitEvent) {
    event.preventDefault();
    if (creating) return;
    const clean = title.trim();
    if (!clean) {
      titleError = 'Ponle nombre a tu torneo.';
      void focusField('tournament-title');
      return;
    }
    creating = true;
    error = '';
    try {
      const result = await api<Tournament>('/tournaments', {
        title: clean,
        size,
        teamSize,
        public: publish,
      });
      if (active) await goto(resolve(`/torneos?c=${result.code}`));
    } catch (cause) {
      if (!active) return;
      if (cause instanceof ApiError && cause.status === 401) onexpired();
      else {
        error =
          cause instanceof ApiError
            ? cause.message
            : 'No pudimos confirmar la creación. Revisa tus torneos antes de volver a intentarlo.';
        onrefresh();
      }
    } finally {
      creating = false;
    }
  }
</script>

{#snippet list(items: Tournament[])}
  <ul class="events">
    {#each items as tournament (tournament.code)}
      {const next = $derived(myMatch(tournament, name))}
      {const champions = $derived(winners(tournament))}
      {const won = $derived(champions.includes(name))}
      <li>
        <a href={resolve(`/torneos?c=${tournament.code}`)}>
          <span class={['symbol', { gold: won }]}>
            {#if won}<Crown size={20} />
            {:else if tournament.status === 'open'}<Users size={19} />
            {:else}<ListTree size={19} />{/if}
          </span>
          <span class="event-name">
            <strong>{tournament.title}</strong>
            <span>
              {tournament.code} · {tournament.players.length}/{playerLimit(tournament)} jugadores {tournament.teamSize ===
              2
                ? '· 2 vs 2'
                : ''}
            </span>
          </span>
          <span class={['state', { live: tournament.status === 'playing' }]}>
            {#if champions.length}
              <Trophy size={15} />{won ? 'Ganaste' : champions.join(' y ')}
            {:else if next?.match.table}Mesa lista
            {:else if next?.opponent && !next.ready}Confirma tu partida
            {:else if tournament.partnerOffers?.length}Propuesta de dupla
            {:else if tournament.host === name && canDraw(tournament)}Listo para empezar
            {:else}{statusLabel[tournament.status]}{/if}
          </span>
          <ChevronRight size={18} />
        </a>
      </li>
    {/each}
  </ul>
{/snippet}

<div class="hub">
  <form class="panel create" onsubmit={create} novalidate>
    <h2><Trophy size={21} /> Crear torneo</h2>
    <div class="field">
      <Label for="tournament-title">Nombre del torneo</Label>
      <Input
        id="tournament-title"
        placeholder="Copa de los panas"
        maxlength={40}
        autocomplete="off"
        bind:value={title}
        disabled={creating}
        aria-invalid={!!titleError}
        aria-describedby={titleError ? 'title-error' : undefined}
        oninput={() => (titleError = '')}
      />
      {#if titleError}<p id="title-error" class="field-error">{titleError}</p>{/if}
    </div>
    <fieldset disabled={creating}>
      <legend>Modalidad</legend>
      <div class="sizes format">
        <button type="button" aria-pressed={teamSize === 1} onclick={() => (teamSize = 1)}>
          1 vs 1
        </button>
        <button type="button" aria-pressed={teamSize === 2} onclick={() => (teamSize = 2)}>
          2 vs 2
        </button>
      </div>
    </fieldset>
    <fieldset disabled={creating}>
      <legend>Participantes</legend>
      <div class="sizes">
        {#each sizes as capacity (capacity)}
          <button type="button" aria-pressed={size === capacity} onclick={() => (size = capacity)}>
            <strong>{capacity} {teamSize === 2 ? 'duplas' : 'jugadores'}</strong>
            <span>
              {teamSize === 2
                ? capacity * 2 + ' jugadores'
                : capacity === 4
                  ? 'Desde semifinales'
                  : 'Desde cuartos'}
            </span>
          </button>
        {/each}
      </div>
    </fieldset>
    <label class="publication">
      <input type="checkbox" bind:checked={publish} disabled={creating} />
      <span>
        <strong>Publicar en el Salón de la fama</strong>
        <span>
          Se verán el título y los nombres de quienes ganen si consiguen al menos una victoria por
          puntos.
        </span>
      </span>
    </label>
    {#if error}<p class="error" role="alert" tabindex="-1" {@attach focusAlert}>{error}</p>{/if}
    <Button type="submit" disabled={creating} class="w-full">
      <Plus />{creating ? 'Creando…' : 'Crear torneo'}
    </Button>
  </form>
  <div class="right">
    <form class="panel join" onsubmit={join} novalidate>
      <h2><Ticket size={21} /> Tengo una invitación</h2>
      <div class="field">
        <Label for="tournament-code">Código o enlace del torneo</Label>
        <div class="search">
          <Input
            id="tournament-code"
            placeholder="ABCD1234"
            autocomplete="off"
            autocapitalize="characters"
            spellcheck={false}
            aria-invalid={!!codeError}
            aria-describedby={codeError ? 'code-error' : undefined}
            bind:value={code}
            oninput={() => (codeError = '')}
          />
          <Button type="submit" variant="secondary" aria-label="Ver torneo">
            <span>Ver torneo</span>
            <ArrowRight />
          </Button>
        </div>
        {#if codeError || (invalidLink && !code)}
          <p id="code-error" class="field-error" role="alert">
            {codeError || 'Enlace incompleto. Pega el código de ocho caracteres.'}
          </p>
        {/if}
      </div>
    </form>
    <section class="panel guide">
      <h2><ListTree size={21} /> Cómo se juega</h2>
      <p>
        Cada cruce se decide en una partida a 12 piedras con flor por derecho. El sorteo se hace al
        completar los cupos.
      </p>
      <p>
        En 2 vs 2, elige a otro inscrito y propón una dupla. Cuando acepte, jugarán juntos hasta el
        final.
      </p>
      <p>
        Tienes 10 minutos para confirmar cada cruce. Si nadie confirma, el cruce queda desierto. Las
        victorias del torneo no suman para la copa semanal.
      </p>
      <Button variant="secondary" class="mt-4" href={resolve('/liga?salon=1')}>
        <Crown /> Salón de la fama <ArrowRight />
      </Button>
    </section>
  </div>
  <section
    class={['panel personal', { first: current.length }]}
    aria-labelledby="my-events"
    aria-busy={refreshing}
  >
    <div class="row spread">
      <h2 id="my-events"><Users size={21} /> Mis torneos</h2>
      <Button
        variant="ghost"
        size="icon"
        disabled={refreshing}
        aria-label="Actualizar mis torneos"
        onclick={onrefresh}
      >
        <RefreshCw />
      </Button>
    </div>
    {#if current.length}
      {@render list(current)}
    {:else if mine}
      <p>No tienes torneos en curso. Crea uno o abre una invitación.</p>
    {/if}
  </section>
  {#if past.length}
    <section class="panel personal">
      <h2><Trophy size={21} /> Torneos recientes</h2>
      {@render list(past)}
    </section>
  {/if}
</div>

<style>
  .hub,
  .right,
  form {
    display: grid;
    gap: 18px;
  }
  .hub {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
    margin-top: 20px;
  }
  .panel {
    min-width: 0;
    padding: 24px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 16px;
  }
  .right {
    min-width: 0;
    grid-template-rows: auto 1fr;
  }
  .create {
    align-content: space-between;
  }
  h2 {
    display: flex;
    gap: 10px;
    align-items: center;
    font-size: 1.25rem;
    font-weight: 800;
    letter-spacing: -0.03em;
  }
  h2 :global(svg) {
    color: #eac37e;
    flex: none;
  }
  legend {
    font-weight: 650;
    font-size: 0.85rem;
    margin-bottom: 10px;
  }
  fieldset {
    min-width: 0;
  }
  .sizes {
    display: flex;
    gap: 8px;
  }
  .sizes button {
    flex: 1;
    display: grid;
    text-align: left;
    cursor: pointer;
    gap: 3px;
    padding: 15px;
    background: var(--background);
    border: 1px solid var(--border);
    border-radius: 10px;
  }
  .sizes button:hover {
    background: var(--accent);
  }
  .format button {
    text-align: center;
    padding: 10px;
    font-size: 0.92rem;
    font-weight: 750;
  }
  .publication {
    display: flex;
    align-items: start;
    gap: 10px;
    cursor: pointer;
    font-size: 0.9rem;
  }
  .publication input {
    margin-top: 2px;
    width: 18px;
    height: 18px;
    flex: none;
    accent-color: var(--primary);
  }
  .publication span span {
    display: block;
    margin-top: 3px;
    color: #b6c2ba;
    font-size: 0.82rem;
    line-height: 1.4;
  }
  .sizes button[aria-pressed='true'] {
    border-color: #8ec99e;
    background: #253d30;
    color: #d6eedb;
  }
  .sizes span,
  .event-name span {
    color: #aebcb3;
    font-size: 0.8rem;
  }
  .search {
    display: flex;
    gap: 8px;
  }
  .search :global(input) {
    flex: 1 1 0;
  }
  p:not(.field-error, .error) {
    color: #bac4bd;
    line-height: 1.5;
    font-size: 0.94rem;
    margin-top: 8px;
  }
  .personal {
    grid-column: 1 / -1;
    padding-top: 15px;
  }
  .personal.first {
    order: -1;
  }
  .events {
    margin-top: 8px;
  }
  .events a {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 12px;
    padding: 12px 6px;
    border-top: 1px solid var(--border);
    text-decoration: none;
  }
  .events a:hover {
    background: #222e26;
  }
  .event-name {
    display: grid;
    gap: 2px;
    overflow-wrap: anywhere;
  }
  .symbol {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    color: var(--primary);
    background: #26392d;
  }
  .symbol.gold {
    color: #ffcf76;
    background: #443822;
  }
  .state {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.87rem;
    color: #aebcb3;
    font-weight: 700;
    overflow-wrap: anywhere;
    max-width: 260px;
  }
  .state.live {
    color: #90d7a4;
  }
  .state :global(svg) {
    color: #ffcf76;
    flex: none;
  }
  @media (max-width: 800px) {
    .hub {
      grid-template-columns: minmax(0, 1fr);
    }
    .hub,
    .right,
    form {
      gap: 14px;
    }
  }
  @media (max-width: 570px) {
    .panel {
      padding: 16px;
    }
    h2 {
      font-size: 1.1rem;
    }
    .events a {
      grid-template-columns: auto minmax(0, 1fr) auto;
      gap: 4px 10px;
    }
    .events a > :global(svg) {
      grid-area: 1/3/3/4;
    }
    .symbol {
      grid-area: 1/1/3/2;
    }
    .state {
      grid-area: 2/2;
    }
    .sizes button {
      padding: 10px;
    }
    .sizes strong {
      font-size: 0.92rem;
    }
    .sizes span {
      font-size: 0.74rem;
    }
    .search span {
      display: none;
    }
  }
</style>
