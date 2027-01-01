<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { ArrowRight, Check, Clock3, LockKeyhole, RefreshCw, Swords, X } from '@lucide/svelte';
  import * as Dialog from './ui/dialog/index.js';
  import { Button } from './ui/button/index.js';
  import PlayerAvatar from './PlayerAvatar.svelte';
  import { api, ApiError } from '#lib/api.js';
  import type { Challenge } from '#lib/protocol.js';

  let {
    name,
    open = $bindable(false),
    target = $bindable(''),
    cup = false,
  }: { name: string; open?: boolean; target?: string; cup?: boolean } = $props();
  let challenges = $state.raw<Challenge[]>([]);
  let bestOf = $state<3 | 5>(3);
  let now = $state(Date.now());
  let busy = $state(false);
  let error = $state('');
  let offline = $state(false);
  let ready = $state(false);
  let hidden = $state.raw<string[]>([]);
  let offset = 0;
  let version = 0;
  let reading = false;
  let nextRead = 0;
  let active = false;
  const items = $derived(challenges.filter((item) => Date.parse(item.expiresAt) > now));
  const outgoing = $derived(items.find((item) => item.status === 'pending' && item.outgoing));
  const notices = $derived(items.filter((item) => !hidden.includes(item.id + item.status)));
  const notice = $derived(
    notices.find((item) => item.status === 'accepted') ??
      notices.find((item) => item.status === 'pending' && !item.outgoing) ??
      notices.find((item) => item.status !== 'pending'),
  );

  function syncClock(item?: Challenge) {
    if (!item) return;
    const time = Date.parse(item.serverNow);
    if (!Number.isFinite(time)) return;
    offset = time - Date.now();
    now = time;
  }

  function clearIfSignedOut(cause: unknown) {
    if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
      challenges = [];
      hidden = [];
    }
  }

  function heading(item: Challenge) {
    if (item.status === 'accepted') return '¡Reto aceptado!';
    if (item.status === 'declined') return 'Reto rechazado';
    if (item.status === 'cancelled') return 'Reto cancelado';
    return item.outgoing ? 'Esperando respuesta' : '¡Te han retado!';
  }

  function clock(item: Challenge) {
    const seconds = Math.max(0, Math.ceil((Date.parse(item.expiresAt) - now) / 1000));
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  }

  async function read() {
    if (!active || reading || busy || document.hidden) return;
    const current = version;
    reading = true;
    try {
      const result = await api<Challenge[]>('/challenges');
      if (!Array.isArray(result)) throw new Error('Invalid response');
      if (current !== version) return;
      syncClock(result[0]);
      hidden = hidden.filter((key) => result.some((entry) => entry.id + entry.status === key));
      challenges = result;
      offline = false;
    } catch (cause) {
      if (current === version) {
        clearIfSignedOut(cause);
        offline = true;
      }
    } finally {
      reading = false;
      if (current === version) {
        ready = true;
        nextRead = Date.now() + (outgoing || open ? 4000 : 9000);
      }
    }
  }

  onMount(() => {
    active = true;
    void read();
    const timer = setInterval(() => {
      now = Date.now() + offset;
      if (Date.now() >= nextRead) void read();
    }, 1000);
    return () => {
      active = false;
      version++;
      clearInterval(timer);
    };
  });

  function showInbox() {
    error = target = '';
    open = true;
    void read();
  }

  function close() {
    open = false;
    error = target = '';
    bestOf = 3;
  }

  async function update(item?: Challenge, action?: 'accept' | 'decline' | 'cancel' | 'dismiss') {
    if (busy) return;
    const current = ++version;
    busy = true;
    error = '';
    try {
      const result = item
        ? await api<Challenge>('/challenges/' + encodeURIComponent(item.id), { action })
        : await api<Challenge>('/challenges', { name: target, bestOf });
      if (version !== current) return;
      syncClock(result);
      challenges = challenges.filter((other) => other.id !== result.id);
      target = '';
      if (!action || action === 'accept') challenges = [result, ...challenges];
      if (action === 'accept' && result.code) {
        await goto(resolve('/mesa/[code]', { code: result.code }));
      }
    } catch (cause) {
      if (version === current) {
        clearIfSignedOut(cause);
        error = cause instanceof Error ? cause.message : 'No pudimos actualizar el reto.';
      }
    } finally {
      if (version === current) {
        busy = false;
        nextRead = 0;
        void read();
      }
    }
  }
</script>

<svelte:window onfocus={() => void read()} />
<svelte:document onvisibilitychange={() => void read()} />

<Button
  class={cup ? 'cup-retos' : 'lobby-retos'}
  variant={cup ? 'outline' : 'ghost'}
  onclick={showInbox}
  aria-label="Mis retos"
>
  <Swords />
  <span>Retos</span>
  {#if items.length}<b class="number">{items.length}</b>{/if}
</Button>

{#if !open && notice}
  <div class="challenge-notice" role="status">
    <button class="open-notice" onclick={showInbox}>
      <PlayerAvatar name={notice.name} size={34} />
      <span>
        <strong>{heading(notice)}</strong>
        <small>{notice.name} · Mejor de {notice.bestOf}</small>
      </span>
      <ArrowRight size={16} />
    </button>
    <Button
      variant="ghost"
      size="icon"
      aria-label="Ocultar aviso"
      onclick={() => (hidden = [...hidden, notice.id + notice.status])}
    >
      <X />
    </Button>
  </div>
{/if}

<Dialog.Root
  {open}
  onOpenChange={(value) => {
    if (!value) close();
  }}
>
  <Dialog.Content class="challenge-dialog">
    <Dialog.Header>
      <Dialog.Title>{target ? 'Lanza un reto' : 'Mis retos'}</Dialog.Title>
      <Dialog.Description>
        {target ? 'Un duelo privado, mano a mano.' : 'Los retos llegan aquí y duran dos minutos.'}
      </Dialog.Description>
    </Dialog.Header>
    {#if target}
      <div class="faceoff">
        <div>
          <PlayerAvatar {name} size={62} />
          <strong>{name}</strong>
        </div>
        <Swords size={34} />
        <div>
          <PlayerAvatar name={target} size={62} />
          <strong>{target}</strong>
        </div>
      </div>
      {#if outgoing}
        <p class="hint">
          Ya tienes un reto pendiente con {outgoing.name}. Puedes cancelarlo antes de enviar otro.
        </p>
        <Button class="w-full" onclick={showInbox}>Ver reto pendiente</Button>
      {:else}
        <div class="formats" role="group" aria-label="Duración de la serie">
          {#each [3, 5] as length (length)}
            <button
              aria-pressed={bestOf === length}
              disabled={busy}
              onclick={() => (bestOf = length as 3 | 5)}
            >
              <strong>Mejor de {length}</strong>
              <small>Gana {length === 3 ? 2 : 3} partidas</small>
            </button>
          {/each}
        </div>
        <p class="hint">
          <LockKeyhole size={16} /> A 12 piedras, con flor por derecho. El resultado queda fuera de la
          copa.
        </p>
        <Button class="w-full" disabled={busy} onclick={() => void update()}>
          <Swords />{busy ? 'Enviando…' : 'Enviar reto'}
        </Button>
      {/if}
    {:else}
      {#if offline}
        <div class="row spread" role="alert">
          No pudimos actualizar los retos.<Button variant="outline" onclick={() => void read()}>
            Reintentar
          </Button>
        </div>
      {/if}
      {#each items as item (item.id)}
        <article class={['challenge', { accepted: item.status === 'accepted' }]}>
          <div class="opponent">
            <PlayerAvatar name={item.name} size={44} />
            <div>
              <p class="status" role="status">{heading(item)}</p>
              <strong>{item.name}</strong>
            </div>
            {#if item.status === 'pending'}
              <span class="clock"><Clock3 size={15} />{clock(item)}</span>
            {/if}
          </div>
          <p class="terms">Mejor de {item.bestOf} · 12 piedras · Flor por derecho · Privada</p>
          {#if item.status === 'pending' && item.outgoing}
            <p class="hint">
              Quédate en la copa o en el inicio para poder entrar cuando acepte tu rival.
            </p>
            <Button variant="outline" disabled={busy} onclick={() => void update(item, 'cancel')}>
              Cancelar reto
            </Button>
          {:else if item.status === 'pending'}
            <div class="row">
              <Button disabled={busy} onclick={() => void update(item, 'accept')}>
                <Check />Aceptar y jugar
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onclick={() => void update(item, 'decline')}
              >
                Rechazar
              </Button>
            </div>
          {:else}
            <div class="row">
              {#if item.status === 'accepted' && item.code}
                <Button href={resolve('/mesa/[code]', { code: item.code })}>
                  Entrar a la mesa <ArrowRight />
                </Button>
              {/if}
              <Button variant="ghost" disabled={busy} onclick={() => void update(item, 'dismiss')}>
                Descartar
              </Button>
            </div>
          {/if}
        </article>
      {:else}
        {#if !ready}<p role="status">Buscando retos…</p>
        {:else if !offline}
          <div class="quiet">
            <Swords size={40} />
            <h3>Sin retos pendientes</h3>
            <p>Abre la ficha de un jugador en la copa y rétalo a una serie de 3 o 5 partidas.</p>
            {#if cup}<Button onclick={close}>Ver clasificación</Button>
            {:else}<Button href={resolve('/ranking')}>Buscar rival <ArrowRight /></Button>{/if}
          </div>
        {/if}
      {/each}
      {#if items.length}
        <Button class="w-full mt-3" variant="ghost" disabled={busy} onclick={() => void read()}>
          <RefreshCw />Actualizar retos
        </Button>
      {/if}
    {/if}
    {#if error}<p class="error mt-3" role="alert">{error}</p>{/if}
  </Dialog.Content>
</Dialog.Root>

<style>
  :global(.cn-button.lobby-retos) {
    padding: 0 4px 0 0;
    justify-self: start;
    color: var(--primary);
    font-size: 0.86rem;
  }
  .number {
    border-radius: 50%;
    padding: 1px 5px;
    min-width: 20px;
    font-size: 0.8rem;
    color: #372408;
    background: #ffd170;
  }
  .challenge-notice {
    position: fixed;
    z-index: 35;
    right: 16px;
    bottom: calc(16px + env(safe-area-inset-bottom));
    display: flex;
    align-items: center;
    border: 1px solid #9cab81;
    border-radius: 14px;
    background: #20382d;
    width: min(338px, calc(100vw - 32px));
    padding: 6px;
    box-shadow: 0 10px 32px #0007;
  }
  .open-notice {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    padding: 6px;
    gap: 12px;
    text-align: left;
    cursor: pointer;
  }
  .open-notice span {
    min-width: 0;
    flex: 1;
  }
  .open-notice small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--primary);
  }
  :global(.cn-dialog-content.challenge-dialog) {
    width: min(460px, calc(100vw - 28px));
    padding: 26px;
  }
  .faceoff {
    display: grid;
    align-items: center;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    padding: 24px 12px;
    background: radial-gradient(ellipse at 50% 0%, #355941, #142e24);
    border: 1px solid #42624d;
    box-shadow:
      inset 0 0 0 5px #112b21,
      inset 0 0 0 6px #779a7452;
    border-radius: 14px;
    gap: 6px;
    color: #ffd170;
  }
  .faceoff div {
    display: grid;
    justify-items: center;
    overflow-wrap: anywhere;
    text-align: center;
    gap: 10px;
    color: var(--foreground);
  }
  .formats {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin-top: 20px;
  }
  .formats button {
    padding: 14px 4px;
    border-radius: 10px;
    background: var(--surface);
    border: 1px solid var(--border);
    cursor: pointer;
    font-size: 0.95rem;
  }
  .formats button[aria-pressed='true'] {
    background: #253a2e;
    color: var(--primary);
    border-color: var(--primary);
  }
  .formats small {
    display: block;
    color: var(--muted-foreground);
    margin-top: 3px;
  }
  .challenge {
    padding: 16px;
    border: 1px solid var(--border);
    background: var(--surface);
    border-radius: 14px;
    overflow-wrap: anywhere;
  }
  .challenge + .challenge {
    margin-top: 12px;
  }
  .accepted {
    border-color: var(--primary);
  }
  .opponent,
  .clock {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .opponent div {
    min-width: 0;
  }
  .clock {
    margin-left: auto;
    color: var(--muted-foreground);
    gap: 5px;
    font-variant-numeric: tabular-nums;
    font-size: 0.85rem;
  }
  .status {
    font-size: 0.85rem;
    color: #f7d68e;
  }
  .hint,
  .terms,
  .quiet p {
    font-size: 0.88rem;
    line-height: 1.5;
    color: var(--muted-foreground);
    margin: 14px 0;
  }
  .hint :global(svg) {
    display: inline;
    vertical-align: text-bottom;
  }
  .quiet {
    display: grid;
    justify-items: center;
    padding: 26px 12px 8px;
    text-align: center;
  }
  .quiet :global(svg) {
    color: var(--primary);
  }
  h3 {
    margin-top: 10px;
    font-size: 1.1rem;
  }
  @media (max-width: 490px) {
    :global(.cn-button.cup-retos) {
      padding: 0 9px;
      gap: 4px;
    }
    :global(.cn-dialog-content.challenge-dialog) {
      padding: 18px;
    }
    .challenge {
      padding: 12px;
    }
  }
</style>
