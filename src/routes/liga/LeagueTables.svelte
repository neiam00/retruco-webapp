<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { ArrowRight, Plus, Swords } from '@lucide/svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import { LobbyFeed } from '#lib/lobby-stream.js';
  import { api } from '#lib/api.js';
  import type { Listing } from '#lib/protocol.js';
  import Queue from './Queue.svelte';

  let { players, name }: { players: 2 | 4; name: string } = $props();
  let tables = $state.raw<Listing[]>([]);
  let loading = $state(true);
  let busy = $state(false);
  let failed = $state(false);
  let error = $state('');
  let feed: LobbyFeed | undefined;
  let active = false;
  const available = $derived(
    tables.filter(
      (t) => t.ranked && t.capacity === players && !t.started && t.players < t.capacity,
    ),
  );
  onMount(() => {
    active = true;
    feed = new LobbyFeed(
      (rows) => {
        tables = rows;
        failed = false;
        loading = false;
      },
      () => {
        failed = true;
        loading = false;
      },
    );
    feed.start();
    return () => {
      active = false;
      feed?.stop();
    };
  });
  async function create() {
    if (busy) return;
    busy = true;
    error = '';
    try {
      const match = await api<{ code: string }>('/matches', {
        private: false,
        config: { players, target: 12, florRequired: true },
        options: { ranked: true },
      });
      if (active) await goto(resolve('/mesa/[code]', { code: match.code }));
    } catch {
      error = 'No pudimos crear la mesa. Comprueba tu cuenta e inténtalo de nuevo.';
    } finally {
      busy = false;
    }
  }
</script>

<section aria-label="Jugar en la liga">
  <h2><Swords size={20} /> Jugar en la liga</h2>
  <p>
    Mesa pública · {players === 2 ? '1 vs 1' : '2 vs 2'} · 12 piedras · Flor por derecho. Si abandonas
    en juego, tu equipo pierde puntos.
  </p>
  {#key name}
    <Queue {players} disabled={busy}>
      {#if loading}
        <p role="status">Buscando mesas…</p>
      {:else if failed}
        <Button variant="outline" onclick={() => void feed?.refresh()}>Volver a buscar</Button>
      {:else if available.length}
        <div class="tables">
          {#each available as table (table.code)}
            <a href={resolve('/mesa/[code]', { code: table.code })}>
              <strong>{table.host === name ? 'Volver a mi mesa' : table.host}</strong>
              <span>{table.players}/{table.capacity}</span>
              <ArrowRight size={16} />
            </a>
          {/each}
        </div>
      {:else}<p>No hay mesas libres en esta modalidad.</p>{/if}
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <Button onclick={create} disabled={busy}>
        <Plus />{busy ? 'Creando mesa…' : 'Crear mesa de liga'}
      </Button>
    </Queue>
  {/key}
</section>

<style>
  section {
    display: grid;
    gap: 13px;
    padding: 20px;
    border-radius: 16px;
    border: 1px solid #385262;
    background: #1b2b33;
  }
  h2,
  a {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  h2 {
    font-size: 1.14rem;
    color: #cae9ff;
  }
  p {
    font-size: 0.87rem;
    color: #b9cdd7;
    line-height: 1.5;
  }
  .tables {
    display: grid;
    max-height: 220px;
    overflow: auto;
    gap: 6px;
  }
  a {
    background: #10212b;
    border: 1px solid #314c5a;
    border-radius: 10px;
    min-height: 46px;
    padding: 8px 12px;
    color: #d6e9ee;
  }
  strong {
    overflow-wrap: anywhere;
    margin-right: auto;
  }
  a:hover {
    background: #263c48;
  }
</style>
