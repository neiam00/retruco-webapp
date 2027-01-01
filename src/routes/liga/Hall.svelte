<script lang="ts">
  import { onMount } from 'svelte';
  import { resolve } from '$app/paths';
  import { ArrowDown, Crown, Search, Swords, Trophy, X } from '@lucide/svelte';
  import PlayerAvatar from '#lib/components/PlayerAvatar.svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { api } from '#lib/api.js';
  import { dayLabel, seasonTitle, type Hall, type Honor } from './league.js';

  const filters = [
    { value: '', label: 'Todos' },
    { value: 'season', label: 'Liga' },
    { value: 'tournament', label: 'Torneos' },
  ];
  let kind = $state('');
  let text = $state('');
  let query = $state('');
  let loading = $state(true);
  let error = $state('');
  let honors = $state.raw<Honor[]>([]);
  let more = $state(false);
  let version = 0;

  async function load(append = false) {
    const request = ++version;
    loading = true;
    error = '';
    if (!append) {
      honors = [];
      more = false;
    }
    const params = new URLSearchParams({ kind, q: query, offset: String(honors.length) });
    try {
      const data = await api<Hall>('/hall?' + params.toString());
      if (request !== version) return;
      honors = [...honors, ...data.honors];
      more = data.more;
    } catch {
      if (request === version) error = 'No pudimos cargar el salón de la fama.';
    } finally {
      if (request === version) loading = false;
    }
  }
  function search() {
    query = text.trim();
    void load();
  }
  onMount(() => {
    void load();
    return () => {
      version++;
    };
  });
</script>

<section aria-label="Campeones">
  <div class="toolbar">
    <div class="switch" role="group" aria-label="Tipo de campeonato">
      {#each filters as filter (filter.value)}
        <Button
          variant="ghost"
          aria-pressed={filter.value === kind}
          onclick={() => {
            kind = filter.value;
            search();
          }}
        >
          {filter.label}
        </Button>
      {/each}
    </div>
    <form
      onsubmit={(event) => {
        event.preventDefault();
        search();
      }}
    >
      <Input
        aria-label="Buscar por jugador o torneo"
        maxlength={40}
        placeholder="Jugador o torneo"
        bind:value={text}
      />
      {#if query}
        <Button
          variant="ghost"
          size="icon"
          aria-label="Borrar búsqueda"
          onclick={() => {
            text = '';
            search();
          }}
        >
          <X />
        </Button>
      {/if}
      <Button variant="secondary" size="icon" type="submit" aria-label="Buscar en el salón">
        <Search />
      </Button>
    </form>
  </div>
  <div class="gallery">
    {#each honors as honor, index (honor.date + honor.names.join(',') + index)}
      <article class={{ season: honor.kind === 'season' }}>
        <div class="label">
          <span>
            {#if honor.kind === 'season'}<Crown size={16} />Liga mensual{:else}<Trophy
                size={16}
              />Torneo{/if}
          </span>
          <span>{honor.players === 4 ? '2 vs 2' : '1 vs 1'}</span>
        </div>
        <h2>{honor.kind === 'season' ? seasonTitle(honor.title) : honor.title}</h2>
        <div class="people">
          {#each honor.names as name (name)}
            <div class="winner">
              <PlayerAvatar {name} size={72} />
              <strong>{name}</strong>
            </div>
          {/each}
        </div>
        <footer>
          {#if honor.kind === 'season'}
            {honor.rating} pts · {honor.wins} {honor.wins === 1 ? 'victoria' : 'victorias'}
          {:else}
            {honor.size} {honor.players === 4 ? 'duplas' : 'jugadores'} · {dayLabel(honor.date)}
          {/if}
        </footer>
      </article>
    {/each}
  </div>
  {#if error}
    <div class="empty">
      <p role="alert">{error}</p>
      <Button variant="outline" onclick={() => void load(!!honors.length)}>Reintentar</Button>
    </div>
  {:else if loading}
    <p class="empty muted" role="status">Buscando campeones…</p>
  {:else if !honors.length}
    <div class="empty">
      <Crown size={42} color="#ffd587" />
      <h2>{query ? 'No hay coincidencias' : 'El primer título está en juego'}</h2>
      {#if query}<p>Prueba con otro nombre o cambia de categoría.</p>
      {:else}
        <p>
          Al finalizar cada mes se reconoce a quienes lideran la liga. También puedes organizar un
          torneo que publique a sus campeones.
        </p>
        <Button href={resolve('/torneos')}><Swords />Ir a torneos</Button>
      {/if}
    </div>
  {:else if more}
    <div class="more">
      <Button variant="outline" onclick={() => void load(true)}>Ver más <ArrowDown /></Button>
    </div>
  {/if}
  <p class="criteria">
    La liga premia a quienes comparten el primer puesto al cierre del mes. Los torneos solo aparecen
    si sus participantes aceptaron publicar el resultado. En ambos casos se necesita al menos una
    victoria por puntos.
  </p>
</section>

<style>
  .toolbar,
  .switch,
  form,
  .label,
  .label span,
  .people,
  .more {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .toolbar {
    justify-content: space-between;
    margin-bottom: 18px;
    flex-wrap: wrap;
  }
  .switch {
    background: var(--surface);
    padding: 3px;
    border: 1px solid var(--border);
    border-radius: 12px;
    gap: 2px;
  }
  .switch :global([aria-pressed='true']) {
    color: #ffde94;
    background: #47391e;
    box-shadow: inset 0 0 0 1px #70603b;
  }
  form :global(input) {
    min-width: 0;
    flex: 1;
  }
  .gallery {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(315px, 100%), 1fr));
    gap: 16px;
  }
  article {
    --tint: #ffdb8d;
    --glow: #49391d;
    --edge: #635335;
    display: flex;
    flex-direction: column;
    border: 1px solid var(--edge);
    border-radius: 16px;
    background: radial-gradient(ellipse at 50% 60%, var(--glow), transparent 72%), #1d211d;
    box-shadow:
      inset 0 0 0 5px #151915,
      inset 0 0 0 6px #ffdd7c18;
    text-align: center;
    overflow: hidden;
    min-width: 0;
  }
  .season {
    --glow: #1e4149;
    --tint: #afe4f2;
    --edge: #365d66;
  }
  .label {
    justify-content: space-between;
    color: var(--tint);
    font-size: 0.83rem;
    font-weight: 750;
    padding: 18px 20px 0;
  }
  h2 {
    font-weight: 850;
    font-size: 1.32rem;
    line-height: 1.2;
    letter-spacing: -0.025em;
    overflow-wrap: anywhere;
  }
  article h2 {
    margin: 20px 16px 16px;
    color: #fff4da;
  }
  .people {
    justify-content: center;
    align-items: flex-start;
    gap: 12px;
    flex: 1;
    padding: 0 18px 20px;
  }
  .winner {
    display: grid;
    justify-items: center;
    gap: 14px;
    min-width: 0;
    flex: 1;
  }
  .winner :global(img) {
    outline: 2px solid var(--tint);
    outline-offset: 3px;
    box-shadow: 0 4px 20px #0006;
  }
  strong {
    overflow-wrap: anywhere;
    max-width: 100%;
    font-weight: 850;
    color: var(--tint);
  }
  footer {
    padding: 14px 8px 18px;
    font-size: 0.84rem;
    color: #e1e0cb;
    background: #070f0c45;
    font-weight: 650;
  }
  .empty,
  .more {
    justify-content: center;
    margin: 24px 0;
  }
  .empty {
    display: grid;
    justify-items: center;
    text-align: center;
    gap: 14px;
    padding: 44px 18px;
    border: 1px solid var(--border);
    border-radius: 16px;
    background: var(--surface);
  }
  .empty p,
  .criteria {
    color: var(--muted-foreground);
    max-width: 600px;
    font-size: 0.9rem;
    line-height: 1.6;
  }
  .criteria {
    text-align: center;
    margin: 26px auto 0;
  }
  @media (max-width: 650px) {
    form,
    .switch {
      width: 100%;
    }
    .switch :global(button) {
      flex: 1;
      padding-inline: 7px;
    }
  }
</style>
