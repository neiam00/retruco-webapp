<script lang="ts">
  import { afterNavigate, goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { onMount } from 'svelte';
  import { ArrowLeft, LogIn, RefreshCw } from '@lucide/svelte';
  import { api, ApiError } from '#lib/api.js';
  import { Button } from '#lib/components/ui/button/index.js';
  import SocialDesk from '#lib/components/SocialDesk.svelte';
  import type { User } from '#lib/protocol.js';
  import { clubCode, type Club, type Directory, type Change } from './club.js';
  import Banner from './Banner.svelte';
  import Discover from './Discover.svelte';
  import Room from './Room.svelte';

  let user = $state.raw<User | null>();
  let directory = $state.raw<Directory>();
  let club = $state.raw<Club>();
  let code = $state('');
  let invalidLink = $state(false);
  let error = $state('');
  let busy = $state(false);
  let refreshing = $state(false);
  let request = 0;
  let query = '';

  function signedOut() {
    user = null;
    directory = club = undefined;
  }
  async function refresh(q = query) {
    if (!user?.registered || busy) return;
    query = q;
    const id = ++request;
    refreshing = true;
    try {
      if (code) {
        const result = await api<Club>('/clubs/' + code);
        if (id === request) club = result;
      } else {
        const result = await api<Directory>('/clubs?q=' + encodeURIComponent(query));
        if (id === request) directory = result;
      }
      if (id === request) error = '';
    } catch (cause) {
      if (id !== request) return;
      if (cause instanceof ApiError && [401, 403].includes(cause.status)) signedOut();
      else {
        if (cause instanceof ApiError && cause.status === 404) club = undefined;
        error = cause instanceof ApiError ? cause.message : 'No pudimos actualizar los clubes.';
      }
    } finally {
      if (id === request) refreshing = false;
    }
  }
  async function load() {
    const id = ++request;
    user = directory = club = undefined;
    query = error = '';
    busy = refreshing = false;
    try {
      const session = await api<User | null>('/session');
      if (id !== request) return;
      user = session;
      await refresh();
    } catch {
      if (id === request) error = 'No pudimos comprobar tu sesión.';
    }
  }
  async function change(command: Change) {
    if (!club || busy) return '';
    const id = ++request;
    busy = true;
    refreshing = false;
    try {
      await api('/clubs/' + club.code, command);
      if (id === request && ['leave', 'dissolve'].includes(command.action))
        await goto(resolve('/clubes'));
    } catch (cause) {
      if (id !== request) return '';
      if (cause instanceof ApiError && cause.status === 401) signedOut();
      return cause instanceof ApiError
        ? cause.message
        : 'No pudimos confirmar el cambio. Revisa el estado del club.';
    } finally {
      if (id === request) {
        busy = false;
        await refresh();
      }
    }
    return '';
  }
  afterNavigate(({ to }) => {
    const raw = to?.url.searchParams.get('c');
    code = clubCode(raw ?? '');
    invalidLink = !!raw && !code;
    void load();
  });
  onMount(() => {
    const timer = setInterval(() => {
      if (club && !document.hidden && !refreshing) void refresh();
    }, 30000);
    return () => {
      ++request;
      clearInterval(timer);
    };
  });
</script>

<svelte:document
  onvisibilitychange={() => {
    if (!document.hidden && !refreshing) void refresh();
  }}
/>
<svelte:head>
  <title>{club ? club.name + ' · ' : ''}Clubes — Retruco</title>
  <meta
    name="description"
    content="Crea tu club de truco venezolano, elige un escudo y compite en la clasificación semanal con tus amigos."
  />
</svelte:head>

<main class="page-shell clubes">
  <header class="masthead">
    <a class="brand" href={resolve('/')} aria-label="Retruco, inicio">
      <span class="brand-mark">r.</span>
      retruco
    </a>
    <div class="actions">
      {#if user?.registered}
        {#key user.name}<SocialDesk name={user.name} compact />{/key}
      {/if}
      <Button
        href={resolve(code ? '/clubes' : '/')}
        variant="outline"
        aria-label={code ? 'Volver a clubes' : 'Volver a las mesas'}
      >
        <ArrowLeft />
        <span>{code ? 'Clubes' : 'Mesas'}</span>
      </Button>
    </div>
  </header>

  {#if error}
    <div class="error row spread mb-4">
      <p role="alert">{error}</p>
      <Button
        disabled={refreshing}
        variant="outline"
        onclick={() => void (user ? refresh() : load())}
      >
        <RefreshCw />Reintentar
      </Button>
    </div>
  {/if}
  {#if user === undefined}
    {#if !error}<p role="status" class="muted">Cargando clubes…</p>{/if}
  {:else if !user?.registered}
    <Banner />
    <section class="club-panel login">
      <h2>{code ? 'Te invitaron a un club' : 'Defiende tus colores'}</h2>
      <p class="muted">
        {code
          ? 'Entra a tu cuenta para ver el club y aceptar la invitación.'
          : 'Entra con tu cuenta para crear un club o sumarte al de tus amigos.'}
      </p>
      <Button href={resolve(`/?club=${code || '1'}`)}><LogIn />Entrar con mi cuenta</Button>
    </section>
  {:else if code && club}
    {#key club.code}
      <Room
        {club}
        name={user.name}
        {busy}
        {refreshing}
        onchange={change}
        onrefresh={() => void refresh()}
      />
    {/key}
  {:else if !code && directory}
    <Banner />
    <Discover
      {directory}
      name={user.name}
      {invalidLink}
      {refreshing}
      onsearch={refresh}
      onexpired={signedOut}
    />
  {:else if !error}
    <p class="muted" role="status">Cargando clubes…</p>
  {/if}
</main>

<style>
  .clubes {
    max-width: 1080px;
    padding-bottom: 48px;
    font-variant-numeric: tabular-nums;
  }
  .masthead {
    min-height: 82px;
    border: 0;
  }
  .brand {
    font-size: 1.35rem;
  }
  .brand-mark {
    width: 28px;
    height: 36px;
    font-size: 1.25rem;
  }
  .actions {
    display: flex;
    gap: 10px;
    align-items: center;
  }
  .login {
    margin-top: 18px;
    display: grid;
    gap: 13px;
    justify-items: start;
  }
  :global(.club-grid) {
    display: grid;
    gap: 20px;
    grid-template-columns: minmax(0, 1fr) minmax(340px, 37%);
    align-items: start;
    margin-top: 20px;
  }
  :global(.club-panel) {
    padding: 22px;
    border-radius: 16px;
    border: 1px solid var(--border);
    background: var(--surface);
    min-width: 0;
  }
  :global(.club-panel h2) {
    font-size: 1.22rem;
    letter-spacing: -0.035em;
    font-weight: 850;
  }
  @media (max-width: 820px) {
    :global(.club-grid) {
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
      margin-top: 16px;
    }
  }
  @media (max-width: 520px) {
    .masthead {
      min-height: 70px;
      gap: 5px;
    }
    .actions {
      gap: 6px;
    }
    .actions :global(.cn-button) {
      padding-inline: 10px;
      font-size: 0.85rem;
    }
    .brand {
      font-size: 1.1rem;
      gap: 7px;
    }
    :global(.club-panel) {
      padding: 16px;
    }
  }
  @media (max-width: 370px) {
    .actions span {
      display: none;
    }
  }
</style>
