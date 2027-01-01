<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { ArrowRight, Check, Radar, RefreshCw, Swords, Timer, Users } from '@lucide/svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import { api, ApiError } from '#lib/api.js';

  type Action = 'join' | 'cancel' | 'ready';
  interface QueueState {
    status: 'idle' | 'searching' | 'ready' | 'opening' | 'matched';
    players: 2 | 4;
    waiting: number;
    serverNow: string;
    ticket?: string;
    proposal?: string;
    since?: string;
    deadline?: string;
    radius: number;
    confirmed: number;
    ready: boolean;
    code?: string;
  }
  let { players, disabled, children }: { players: 2 | 4; disabled: boolean; children: Snippet } =
    $props();

  let queue = $state.raw<QueueState>();
  let busy = $state(false);
  let error = $state('');
  let notice = $state('');
  let now = $state(0);
  let offset = 0;
  let active = false;
  let reading = false;
  let nextPoll = 0;
  let version = 0;
  let accepted = '';
  const idle = $derived(!queue || queue.status === 'idle');
  const size = $derived(idle ? players : queue?.players);
  const format = $derived(size === 4 ? '2 vs 2' : '1 vs 1');
  const elapsed = $derived(
    queue?.since ? Math.max(0, Math.floor((now - Date.parse(queue.since)) / 1000)) : 0,
  );
  const seconds = $derived(
    queue?.deadline ? Math.max(0, Math.ceil((Date.parse(queue.deadline) - now) / 1000)) : 0,
  );
  const slots = $derived(size === 4 ? [1, 2, 3, 4] : [1, 2]);

  // A response from a pre-click poll must never undo a cancellation or a
  // confirmation. Only the tab which accepted this proposal auto-navigates.
  async function sync(action?: Action) {
    if (!active || busy || (!action && (reading || document.hidden))) return;
    const old = queue;
    const id = ++version;
    reading = true;
    if (action) {
      busy = true;
      notice = '';
      if (action === 'ready') accepted = old?.proposal ?? '';
    }
    try {
      const result = action
        ? await api<QueueState>('/matchmaking', {
            action,
            players,
            ticket: old?.ticket,
            proposal: old?.proposal,
          })
        : await api<QueueState>('/matchmaking?players=' + players);
      if (id !== version) return;
      error = '';
      offset = Date.parse(result.serverNow) - Date.now();
      now = Date.now() + offset;
      queue = result;
      if (result.status === 'matched' && result.code && accepted && !document.hidden) {
        accepted = '';
        await goto(resolve('/mesa/[code]', { code: result.code }));
      } else if (result.status === 'searching' && old?.status === 'ready') {
        notice = 'Alguien salió. Conservas tu puesto en la cola.';
      } else if (result.status === 'idle' && old?.ticket && action !== 'cancel') {
        notice = 'La búsqueda expiró. Puedes volver a entrar sin perder puntos.';
      } else if (result.status !== 'searching' && result.status !== 'idle') {
        notice = '';
      }
      if (result.status !== 'matched' && accepted !== result.proposal) accepted = '';
    } catch (cause) {
      if (id !== version) return;
      if (cause instanceof ApiError && [401, 403].includes(cause.status)) {
        queue = undefined;
        accepted = '';
      }
      error = cause instanceof ApiError ? cause.message : 'No pudimos actualizar la cola.';
    } finally {
      if (id === version) {
        reading = busy = false;
        const delay = error
          ? 3000
          : idle
            ? 10000
            : queue?.status === 'searching'
              ? 3000
              : queue?.status === 'matched'
                ? 8000
                : 2000;
        nextPoll = Date.now() + delay;
      }
    }
  }

  onMount(() => {
    active = true;
    void sync();
    const tick = setInterval(() => {
      if (document.hidden) return;
      now = Date.now() + offset;
      if (Date.now() >= nextPoll) void sync();
    }, 1000);
    return () => {
      active = false;
      version++;
      clearInterval(tick);
    };
  });
</script>

<svelte:document
  onvisibilitychange={() => {
    if (!document.hidden) void sync();
  }}
/>

<div
  class={[
    'queue',
    {
      searching: queue?.status === 'searching',
      found: queue?.status === 'ready' || queue?.status === 'opening',
    },
  ]}
>
  {#if queue?.status === 'matched' && queue.code}
    <strong><Swords size={18} /> Tu mesa de liga · {format}</strong>
    <Button href={resolve('/mesa/[code]', { code: queue.code })}>
      Volver a la mesa <ArrowRight />
    </Button>
  {:else if queue?.status === 'ready' || queue?.status === 'opening'}
    <div class="line">
      <strong role="status"><Swords size={18} /> Partida encontrada</strong>
      {#if queue.status === 'ready'}<span class="timer"><Timer size={15} />{seconds} s</span>{/if}
    </div>
    <p role="status">{format} · {queue.confirmed} de {size} listos</p>
    <div class="seats" aria-hidden="true">
      {#each slots as seat (seat)}
        <span class={{ ready: seat <= queue.confirmed }}></span>
      {/each}
    </div>
    {#if queue.status === 'opening'}
      <p role="status">Preparando la mesa…</p>
    {:else if queue.ready}
      <strong class="accepted"><Check size={17} /> Confirmaste. Esperando al resto…</strong>
    {:else}
      <Button disabled={busy || !seconds} onclick={() => void sync('ready')}>
        <Check />
        {seconds ? 'Estoy listo' : 'Comprobando…'}
      </Button>
    {/if}
  {:else if queue?.status === 'searching'}
    <div class="line">
      <strong role="status"><Radar size={19} /> Buscando · {format}</strong>
      <span class="timer">{Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}</span>
    </div>
    <p>
      {queue.waiting} en cola · {queue.radius
        ? 'Margen de ±' + queue.radius + ' pts'
        : 'Todos los niveles'}
    </p>
    {#if queue.players !== players}
      <p>Para cambiar de modalidad, sal de la cola y vuelve a buscar.</p>
    {:else}
      <p>Mantén esta página abierta. Tendrás 25 segundos para confirmar.</p>
    {/if}
  {:else}
    <div class="line">
      <strong><Radar size={19} /> Cola automática</strong>
      {#if queue}<span class="count"><Users size={15} />{queue.waiting} en cola</span>{/if}
    </div>
    <p>
      {players === 4
        ? 'Entra sin pareja. Armamos dos equipos equilibrados por nivel.'
        : 'Buscamos un rival de tu nivel y ampliamos el margen cada 15 segundos.'}
    </p>
    <Button onclick={() => void sync('join')} disabled={busy || disabled || !queue}>
      <Radar />
      {busy ? 'Entrando…' : 'Buscar partida'}
    </Button>
  {/if}
  {#if notice}<p role="status">{notice}</p>{/if}
  {#if queue?.status === 'searching' || queue?.status === 'ready'}
    <Button variant="outline" disabled={busy} onclick={() => void sync('cancel')}>
      Salir de la cola
    </Button>
  {/if}
  {#if error}
    <p class="error" role="alert">{error}</p>
    <Button variant="outline" disabled={busy} onclick={() => void sync()}>
      <RefreshCw /> Reintentar
    </Button>
  {/if}
</div>
{#if idle && !busy}
  <div class="or">O elige una mesa</div>
  {@render children()}
{/if}

<style>
  .queue {
    display: grid;
    gap: 11px;
    min-width: 0;
    border: 1px solid #42647a;
    padding: 14px;
    border-radius: 13px;
    background: radial-gradient(ellipse at top left, #21527155, transparent 75%), #12232f;
    color: #d6efff;
    font-size: 0.91rem;
    font-variant-numeric: tabular-nums;
  }
  .line,
  .count,
  .timer,
  strong,
  .seats,
  .or {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .line {
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 6px 10px;
  }
  strong {
    font-weight: 850;
  }
  .count,
  .timer {
    color: #b0dcfa;
    font-size: 0.81rem;
    font-weight: 750;
  }
  p {
    margin: 0;
    color: #c3d7e3;
    line-height: 1.4;
    font-size: 0.84rem;
  }
  p.error {
    color: #ffc7ae;
  }
  .found {
    border-color: #b59045;
    background: radial-gradient(ellipse at top left, #a3791936, transparent 80%), #24281f;
    color: #ffdf8f;
  }
  .found .timer {
    color: #ffdf8f;
  }
  .accepted {
    color: #caeecb;
    font-size: 0.82rem;
  }
  .seats span {
    flex: 1;
    height: 6px;
    background: #101c1a;
    border: 1px solid #606b5b;
    border-radius: 999px;
  }
  .seats .ready {
    border-color: #ffd86a;
    background: #ffd86a;
  }
  .or {
    color: #a5c0cf;
    gap: 10px;
    font-size: 0.79rem;
    font-weight: 750;
  }
  .or::before,
  .or::after {
    content: '';
    flex: 1;
    height: 1px;
    background: #395261;
  }
  @media (prefers-reduced-motion: no-preference) {
    .searching strong :global(svg) {
      animation: scan 2.2s linear infinite;
    }
  }
  @keyframes scan {
    to {
      transform: rotate(360deg);
    }
  }
</style>
