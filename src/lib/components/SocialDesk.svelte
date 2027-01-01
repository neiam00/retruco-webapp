<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import {
    ArrowRight,
    Check,
    Copy,
    Eye,
    EyeOff,
    Mail,
    RefreshCw,
    Send,
    Swords,
    Trophy,
    UserMinus,
    UserPlus,
    Users,
    X,
  } from '@lucide/svelte';
  import { api } from '#lib/api.js';
  import { usernameError } from '#lib/form-validation.js';
  import { SocialFeed, visibleFriends, type Invite, type Network } from '#lib/social.js';
  import { Button } from './ui/button/index.js';
  import { Input } from './ui/input/index.js';
  import * as Dialog from './ui/dialog/index.js';
  import PlayerAvatar from './PlayerAvatar.svelte';
  import FriendInvite from './FriendInvite.svelte';

  type Tab = 'Amigos' | 'Solicitudes' | 'Invitaciones';
  type Change = 'request' | 'accept' | 'decline' | 'withdraw' | 'remove';
  let {
    name,
    compact = false,
    table = '',
    tournament = '',
    members = [],
    onchallenge,
    onfriendschange,
    open = $bindable(false),
    target = $bindable(''),
  }: {
    name: string;
    compact?: boolean;
    table?: string;
    tournament?: string;
    members?: string[];
    onchallenge?: (name: string) => void;
    onfriendschange?: () => void;
    open?: boolean;
    target?: string;
  } = $props();

  let feed: SocialFeed | undefined;
  const summary = $props.id();
  let data = $state.raw<Network | null>(null);
  let failed = $state(false);
  let busy = $state(false);
  let tab = $state<Tab>('Amigos');
  let now = $state(Date.now());
  let error = $state('');
  let message = $state('');
  let removing = $state('');
  let link = $state('');
  let dismissed = $state('');
  let active = false;
  let offset = 0;
  const inviting = $derived(!!(table || tournament));
  const search = $derived(target.trim().replace(/^@/, '').toLowerCase());
  const friends = $derived(visibleFriends(data?.friends ?? [], search));
  const online = $derived(data?.friends.filter((f) => f.online).length ?? 0);
  const invites = $derived(data?.invites.filter((i) => Date.parse(i.expiresAt) > now) ?? []);
  const received = $derived(invites.filter((i) => !i.outgoing));
  const pending = $derived(received.length + (data?.incoming.length ?? 0));
  const notice = $derived(received[0]);
  const requested = $derived(data?.outgoing.includes(search));
  const incoming = $derived(data?.incoming.includes(search));
  const connected = $derived(friends.some((f) => f.name === search));
  const tabs = $derived([
    { title: 'Amigos', count: data?.friends.length },
    { title: 'Solicitudes', count: data?.incoming.length },
    { title: 'Invitaciones', count: received.length },
  ] as const);

  onMount(() => {
    active = true;
    feed = new SocialFeed(
      name,
      (value, offline) => {
        data = value;
        failed = offline;
        if (value) {
          offset = Date.parse(value.serverNow) - Date.now();
          now = Date.now() + offset;
        }
      },
      () => (open ? 5000 : 10000),
    );
    void feed.refresh();
    const timer = setInterval(() => {
      if (data?.invites.length && !document.hidden) now = Date.now() + offset;
    }, 1000);
    return () => {
      active = false;
      clearInterval(timer);
      feed?.stop();
    };
  });

  function reset() {
    error = message = removing = link = '';
  }

  function show(section: Tab) {
    reset();
    tab = section;
    open = true;
    void feed?.refresh();
  }

  function close() {
    open = false;
    tab = 'Amigos';
    target = '';
    reset();
  }

  async function run(action: () => Promise<void>) {
    if (busy) return;
    reset();
    busy = true;
    try {
      await action();
    } catch (err) {
      error = err instanceof Error ? err.message : 'No pudimos completar la acción.';
    } finally {
      if (active) await feed?.refresh(true);
      busy = false;
    }
  }

  function change(action: Change, other: string) {
    if (action === 'request') {
      error = usernameError(other) || (other === name ? 'Ese es tu propio usuario.' : '');
      if (error) return;
    }
    void run(async () => {
      await api('/friends', { name: other, action });
      if (active && (action === 'accept' || action === 'remove')) onfriendschange?.();
      if (action === 'request') {
        message = 'Solicitud enviada a ' + other + '.';
        target = '';
      } else if (action === 'accept') {
        message = other + ' y tú ya son amigos.';
        target = '';
        tab = 'Amigos';
      } else if (action === 'remove') {
        message = 'Eliminaste a ' + other + ' de tus amigos.';
      } else {
        message = action === 'decline' ? 'Solicitud rechazada.' : 'Solicitud cancelada.';
      }
    });
  }

  function invite(other: string) {
    void run(async () => {
      await api(
        '/invites',
        tournament ? { name: other, tournament } : { name: other, code: table },
      );
      message = 'Invitación enviada a ' + other + '. Tiene dos minutos para responder.';
    });
  }

  function answer(item: Invite, action: 'accept' | 'decline' | 'revoke', seat?: number) {
    void run(async () => {
      const result = await api<{ code?: string }>('/invites/' + encodeURIComponent(item.id), {
        action,
        seat,
        ranked: action === 'accept' && !item.tournament ? item.ranked : undefined,
      });
      if (action === 'accept') {
        if (!result.code) throw new Error('La invitación ya no está disponible.');
        if (!active) return;
        close();
        if (item.tournament) await goto(resolve(`/torneos?c=${encodeURIComponent(result.code)}`));
        else await goto(resolve('/mesa/[code]', { code: result.code }));
      } else {
        message = action === 'decline' ? 'Invitación rechazada.' : 'Invitación cancelada.';
      }
    });
  }

  async function copyLink() {
    reset();
    const url = new URL(resolve('/'), window.location.origin);
    url.searchParams.set('amigo', name);
    try {
      await navigator.clipboard.writeText(url.href);
      message = 'Enlace copiado. Compártelo para que te agreguen.';
    } catch {
      link = url.href;
    }
  }
</script>

<svelte:window onfocus={() => void feed?.refresh()} />
<svelte:document onvisibilitychange={() => void feed?.refresh()} />

<span id={summary} class="sr-only">
  {pending ? pending + ' avisos pendientes' : online + ' en línea'}
</span>
<button
  class={['social-trigger', { compact, inviting }]}
  aria-label={inviting ? 'Invitar amigos' : 'Mis amigos'}
  aria-describedby={summary}
  aria-haspopup="dialog"
  onclick={() =>
    show(
      inviting
        ? 'Amigos'
        : received.length
          ? 'Invitaciones'
          : data?.incoming.length
            ? 'Solicitudes'
            : 'Amigos',
    )}
>
  {#if inviting}<UserPlus size={18} />Invitar amigos{:else}<Users size={18} />
    <span class="caption">Amigos</span>{/if}
  {#if pending}
    <b class="counter">{pending}</b>
  {:else if online}
    <span class="online" title={online + ' en línea'}>
      <i></i>
      {online}
    </span>
  {/if}
</button>

{#if !open && !table && notice && notice.id !== dismissed}
  <div class="invite-notice" role="status">
    <button onclick={() => show('Invitaciones')}>
      <PlayerAvatar name={notice.name} size={38} />
      <span>
        <strong>{notice.name}</strong>
        <small>{notice.tournament ? 'Te invita a un torneo' : 'Te invita a su mesa'}</small>
      </span>
      <ArrowRight size={17} />
    </button>
    <Button
      size="icon"
      variant="ghost"
      aria-label="Ocultar invitación"
      onclick={() => (dismissed = notice.id)}
    >
      <X />
    </Button>
  </div>
{/if}

<Dialog.Root
  {open}
  onOpenChange={(v) => {
    if (!v) close();
  }}
>
  <Dialog.Content class="social-desk">
    <div class="hero">
      <div class="me">
        <PlayerAvatar {name} size={52} />
        <div class="headline">
          <Dialog.Title>{inviting ? 'Invitar amigos' : 'Mis amigos'}</Dialog.Title>
          <Dialog.Description>
            {#if tournament}Torneo · {tournament}
            {:else if table}Mesa · {table}
            {:else if data}{online} en línea · {data.friends.length} en total
            {:else}{name}{/if}
          </Dialog.Description>
        </div>
      </div>
      {#if data}
        <div class="utilities">
          <button
            disabled={busy}
            aria-pressed={data.hidden}
            title="Solo tus amigos pueden ver si estás en línea"
            onclick={() => {
              const hidden = !data?.hidden;
              void run(async () => {
                await api('/social/presence', { hidden });
                message = hidden
                  ? 'Apareces sin conexión para tus amigos.'
                  : 'Tus amigos pueden ver si estás en línea.';
              });
            }}
          >
            {#if data.hidden}<EyeOff size={15} />Invisible{:else}<Eye size={15} />Visible para
              amigos{/if}
          </button>
          <button onclick={copyLink}><Copy size={15} />Mi enlace</button>
        </div>
      {/if}
    </div>
    <div class="body">
      <div class="switch" role="group" aria-label="Secciones de amigos">
        {#each tabs as item (item.title)}
          <button
            aria-pressed={tab === item.title}
            aria-label={item.title + (item.count ? ' ' + item.count : '')}
            onclick={() => {
              tab = item.title;
              reset();
            }}
          >
            {item.title}{#if item.count}<span>{item.count}</span>{/if}
          </button>
        {/each}
      </div>
      {#if error}<p role="alert" class="error">{error}</p>{/if}
      {#if message}<p role="status" class="success"><Check size={16} />{message}</p>{/if}
      {#if link}<Input
          readonly
          aria-label="Tu enlace de amistad"
          value={link}
          onclick={(e) => e.currentTarget.select()}
        />{/if}
      {#if failed}
        <p role="alert">
          No pudimos actualizar tus amigos. Si cambiaste de cuenta, recarga la página.
        </p>
        <Button variant="outline" onclick={() => void feed?.refresh()}>
          <RefreshCw />Reintentar
        </Button>
      {:else if !data}
        <p role="status" class="hint">Buscando a tus amigos…</p>
      {:else if tab === 'Amigos'}
        <form
          onsubmit={(e) => {
            e.preventDefault();
            if (!requested && !connected) change(incoming ? 'accept' : 'request', search);
          }}
        >
          <Input
            placeholder="Usuario exacto o @usuario"
            maxlength={25}
            autocomplete="off"
            autocapitalize="none"
            spellcheck="false"
            aria-label="Usuario de tu amigo"
            bind:value={target}
            oninput={reset}
          />
          <Button type="submit" disabled={busy || requested || connected}>
            {#if incoming}<Check />Aceptar{:else if requested}Enviada{:else if connected}<Check
              />Amigos{:else}<UserPlus />Agregar{/if}
          </Button>
        </form>
        {#if inviting}
          <p class="hint">
            {tournament
              ? 'Invita a tus amigos a inscribirse. Cada uno confirma su plaza en el torneo.'
              : 'Tu amigo elige un puesto libre al aceptar. La invitación dura dos minutos.'}
          </p>
        {/if}
        <div class="list">
          {#each friends as friend (friend.name)}
            {const sent = $derived(
              invites.find(
                (i) =>
                  i.outgoing &&
                  i.name === friend.name &&
                  (i.tournament ? i.code === tournament : i.code === table),
              ),
            )}
            <div class="entry">
              <div class="peer">
                <div class="portrait">
                  <PlayerAvatar name={friend.name} size={42} />
                  <i class={{ live: friend.online }}></i>
                </div>
                <div>
                  <strong>{friend.name}</strong>
                  <p class={{ 'live-text': friend.online }}>
                    {friend.online ? 'En línea' : 'Sin conexión'}
                  </p>
                </div>
              </div>
              <div class="actions">
                {#if inviting}
                  {#if members.includes(friend.name)}
                    <span class="member">
                      <Check size={16} />{tournament ? 'En el torneo' : 'En la mesa'}
                    </span>
                  {:else if sent}
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onclick={() => show('Invitaciones')}
                    >
                      <Check />Enviada
                    </Button>
                  {:else}
                    <Button
                      disabled={busy}
                      aria-label={'Invitar a ' + friend.name}
                      onclick={() => invite(friend.name)}
                    >
                      <Send />Invitar
                    </Button>
                  {/if}
                {:else if onchallenge}
                  <Button
                    variant="outline"
                    aria-label={'Retar a ' + friend.name}
                    onclick={() => {
                      close();
                      onchallenge?.(friend.name);
                    }}
                  >
                    <Swords />Retar
                  </Button>
                {/if}
                {#if !inviting}
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={'Eliminar a ' + friend.name}
                    title="Eliminar de amigos"
                    onclick={() => (removing = removing === friend.name ? '' : friend.name)}
                  >
                    <UserMinus />
                  </Button>
                {/if}
              </div>
              {#if removing === friend.name}
                <div class="confirm">
                  <p>¿Eliminar a {friend.name} de tus amigos?</p>
                  <Button variant="outline" onclick={() => (removing = '')}>Cancelar</Button>
                  <Button
                    variant="destructive"
                    disabled={busy}
                    onclick={() => change('remove', friend.name)}
                  >
                    Eliminar
                  </Button>
                </div>
              {/if}
            </div>
          {:else}
            <div class="blank">
              {#if search}
                <UserPlus size={28} />
                <strong>
                  {requested
                    ? 'Ya enviaste una solicitud'
                    : incoming
                      ? 'Te envió una solicitud'
                      : 'Agrega a ' + search}
                </strong>
                <p>
                  {incoming
                    ? 'Acepta para ver cuándo está en línea.'
                    : 'La amistad se confirma cuando ambos aceptan.'}
                </p>
              {:else}
                <Users size={32} />
                <strong>Reúne a tu gente</strong>
                <p>
                  Escribe un usuario, comparte tu enlace o agrega rivales desde la Copa semanal.
                </p>
                <Button variant="outline" href={resolve('/ranking')} onclick={close}>
                  <Trophy />Ver la copa
                </Button>
              {/if}
            </div>
          {/each}
        </div>
        {#if !inviting && data.friends.length}
          <p class="hint">
            Para invitar a tus amigos, crea una mesa o un torneo y elige «Invitar amigos».
          </p>
        {/if}
      {:else if tab === 'Solicitudes'}
        {#each [data.incoming, data.outgoing] as names, group (group)}
          {#if names.length}
            <h3>{group ? 'Enviadas' : 'Recibidas'}</h3>
            <div class="list">
              {#each names as other (other)}
                <div class="entry">
                  <div class="peer">
                    <PlayerAvatar name={other} size={38} />
                    <strong>{other}</strong>
                  </div>
                  <div class="actions">
                    {#if group}
                      <Button
                        variant="outline"
                        disabled={busy}
                        onclick={() => change('withdraw', other)}
                      >
                        Cancelar
                      </Button>
                    {:else}
                      <Button disabled={busy} onclick={() => change('accept', other)}>
                        Aceptar
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={busy}
                        onclick={() => change('decline', other)}
                      >
                        Rechazar
                      </Button>
                    {/if}
                  </div>
                </div>
              {/each}
            </div>
          {/if}
        {/each}
        {#if !data.incoming.length && !data.outgoing.length}
          <div class="blank">
            <UserPlus size={32} />
            <strong>Sin solicitudes pendientes</strong>
            <Button variant="outline" onclick={() => show('Amigos')}>Agregar amigos</Button>
          </div>
        {/if}
      {:else}
        {#each [...received, ...invites.filter((i) => i.outgoing)] as invite (invite.id)}
          <FriendInvite {invite} {now} disabled={busy} {answer} />
        {:else}
          <div class="blank">
            <Mail size={32} />
            <strong>Sin invitaciones activas</strong>
            <p>Las invitaciones a mesas y torneos duran dos minutos.</p>
          </div>
        {/each}
      {/if}
      {#if data}
        <Button
          variant="ghost"
          class="refresh-social"
          disabled={busy}
          onclick={() => void feed?.refresh()}
        >
          <RefreshCw />Actualizar
        </Button>
      {/if}
    </div>
  </Dialog.Content>
</Dialog.Root>

<style>
  .social-trigger,
  .utilities button,
  .invite-notice button,
  .me,
  .success,
  .online,
  .actions,
  .peer {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .social-trigger {
    justify-content: center;
    position: relative;
    font-weight: 750;
    font-size: 0.9rem;
    min-height: 44px;
    min-width: 44px;
    border: 1px solid #3c5846;
    background: #203428;
    color: #c3e6c9;
    border-radius: 10px;
    cursor: pointer;
    padding: 8px 12px;
  }
  .social-trigger:hover,
  .utilities button:hover {
    background: #2b4733;
  }
  .compact {
    background: var(--background);
    border-color: var(--border);
    color: var(--foreground);
  }
  .online {
    font-size: 0.8rem;
    gap: 4px;
  }
  i {
    display: block;
    background: #778078;
    border-radius: 50%;
    height: 7px;
    width: 7px;
  }
  i.live,
  .online i {
    background: #70e8a5;
  }
  .counter {
    background: #ffda8d;
    color: #30250e;
    font-size: 0.75rem;
    min-width: 20px;
    height: 20px;
    display: grid;
    place-items: center;
    border-radius: 12px;
    padding: 0 4px;
  }
  .invite-notice {
    position: fixed;
    right: 14px;
    top: calc(12px + env(safe-area-inset-top));
    z-index: 36;
    width: min(340px, calc(100vw - 28px));
    display: flex;
    align-items: center;
    background: #18352a;
    border: 1px solid #8ab694;
    border-radius: 14px;
    box-shadow: 0 8px 36px #0008;
    padding: 5px;
  }
  .invite-notice button {
    cursor: pointer;
    flex: 1;
    min-width: 0;
    padding: 6px;
    text-align: left;
  }
  .invite-notice span {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .invite-notice small {
    display: block;
    color: #ffda8d;
  }
  :global(.cn-dialog-content.social-desk) {
    width: min(530px, calc(100vw - 24px));
    max-height: 92dvh;
    padding: 0;
    background: #161c18;
    --inset: clamp(12px, 4vw, 22px);
    overscroll-behavior: contain;
  }
  .hero {
    background:
      repeating-linear-gradient(110deg, #ffea8605 0 1px, transparent 1px 5px),
      linear-gradient(125deg, #254f3b, #16291f);
    padding: var(--inset) var(--inset) 6px;
    border-bottom: 1px solid #395342;
  }
  .me {
    gap: 14px;
    padding-right: 24px;
  }
  .headline {
    min-width: 0;
  }
  .headline :global(.cn-dialog-title) {
    font-size: clamp(1.25rem, 5vw, 1.75rem);
    font-weight: 850;
    letter-spacing: -0.03em;
    color: #fff4da;
  }
  .headline :global(.cn-dialog-description) {
    color: #c2dfcb;
    font-size: 0.87rem;
  }
  .utilities,
  .switch,
  form {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .utilities {
    justify-content: space-between;
    margin-top: 6px;
  }
  .utilities button {
    min-height: 44px;
    font-size: 0.82rem;
    color: #d4eddb;
    cursor: pointer;
    padding: 4px;
    border-radius: 8px;
    font-weight: 700;
    gap: 5px;
  }
  .body {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 14px;
    padding: var(--inset) var(--inset) 10px;
  }
  .switch {
    border: 1px solid var(--border);
    background: var(--background);
    border-radius: 10px;
    padding: 3px;
    gap: 2px;
  }
  .switch button {
    font-size: 0.85rem;
    min-height: 44px;
    border-radius: 7px;
    color: var(--muted-foreground);
    flex: 1 1 auto;
    font-weight: 750;
    cursor: pointer;
    white-space: nowrap;
  }
  .switch button[aria-pressed='true'] {
    color: #d7f0db;
    background: #304036;
  }
  .switch span {
    margin-left: 5px;
    color: #ffda8d;
    font-size: 0.78rem;
  }
  form :global(input) {
    min-width: 0;
    flex: 1;
    height: 44px;
    font-size: 1rem;
  }
  form :global(button),
  .actions :global(button) {
    padding-inline: 10px;
    font-size: 0.85rem;
  }
  .list {
    display: grid;
    gap: 8px;
  }
  .entry {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    padding: 10px 12px;
    background: #212a24;
    border: 1px solid var(--border);
    border-radius: 12px;
  }
  .peer {
    min-width: 0;
    overflow-wrap: anywhere;
    flex: 1 1 140px;
    gap: 11px;
  }
  .portrait {
    position: relative;
    flex: none;
  }
  .portrait i {
    position: absolute;
    bottom: 0;
    right: 0;
    width: 13px;
    height: 13px;
    border: 2px solid #212a24;
  }
  .peer p,
  .hint,
  .blank p {
    color: var(--muted-foreground);
    font-size: 0.84rem;
    line-height: 1.5;
  }
  .member {
    display: inline-flex;
    color: var(--primary);
    align-items: center;
    gap: 5px;
    font-size: 0.85rem;
    font-weight: 700;
  }
  .peer .live-text,
  .success {
    color: #8fdfae;
  }
  .actions {
    margin-left: auto;
    gap: 3px;
  }
  .confirm {
    width: 100%;
    border-top: 1px solid var(--border);
    padding-top: 10px;
  }
  .confirm p {
    margin-bottom: 8px;
    overflow-wrap: anywhere;
  }
  .success {
    font-size: 0.9rem;
    overflow-wrap: anywhere;
  }
  .blank {
    display: grid;
    justify-items: center;
    gap: 8px;
    text-align: center;
    padding: 18px 8px;
    overflow-wrap: anywhere;
  }
  .blank :global(svg) {
    color: var(--primary);
  }
  .blank p {
    max-width: 310px;
  }
  .body :global(.refresh-social) {
    justify-self: center;
    color: var(--muted-foreground);
    font-size: 0.85rem;
  }
  @media (max-width: 620px) {
    .compact .caption,
    .compact .online {
      display: none;
    }
    .compact {
      padding: 0;
    }
    .compact .counter,
    .social-trigger:not(.compact) .counter {
      position: absolute;
      right: -6px;
      top: -6px;
    }
  }
  @media (max-width: 400px) {
    .switch button,
    .utilities button,
    .switch span {
      font-size: 0.73rem;
    }
    .switch span {
      margin-left: 2px;
    }
    .social-trigger {
      font-size: 0.82rem;
      padding-inline: 7px;
      gap: 5px;
    }
    form :global(button) {
      padding-inline: 8px;
    }
    .entry {
      padding: 8px;
    }
    .peer {
      flex-basis: 118px;
      gap: 7px;
    }
    .peer strong {
      font-size: 0.88rem;
    }
    .actions :global(button) {
      padding-inline: 8px;
    }
  }
</style>
