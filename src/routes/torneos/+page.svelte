<script lang="ts">
  import { onMount } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { ArrowLeft, LogIn, RefreshCw } from '@lucide/svelte';
  import { api, ApiError } from '#lib/api.js';
  import { Button } from '#lib/components/ui/button/index.js';
  import SocialDesk from '#lib/components/SocialDesk.svelte';
  import { focusAlert } from '#lib/form-validation.js';
  import type { User } from '#lib/protocol.js';
  import { inviteCode, playerLimit, type Action, type Tournament } from './tournament.js';
  import Banner from './Banner.svelte';
  import Hub from './Hub.svelte';
  import Board from './Board.svelte';

  let user = $state.raw<User | null>();
  let mine = $state.raw<Tournament[]>();
  let tournament = $state.raw<Tournament>();
  let code = $state('');
  let invalidLink = $state(false);
  let busy = $state(false);
  let refreshing = $state(false);
  let error = $state('');
  let updateError = $state('');
  let request = 0;
  const inviting = $derived(
    tournament?.status === 'open' &&
      tournament.host === user?.name &&
      tournament.players.length < playerLimit(tournament),
  );

  function signedOut(cause: unknown) {
    if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403)) {
      mine = tournament = undefined;
      user = null;
      return true;
    }
    return false;
  }

  // Ignore responses from previous URLs and pre-action polls. A slow read
  // must never replace a successful check-in or reopen a finished match.
  async function refresh() {
    if (busy || refreshing || !user?.registered) return;
    const id = ++request;
    refreshing = true;
    try {
      if (code) {
        const data = await api<Tournament>('/tournaments/' + code);
        if (id === request) tournament = data;
      } else {
        const data = await api<Tournament[]>('/tournaments');
        if (id === request) mine = data;
      }
      if (id === request) updateError = '';
    } catch (cause) {
      if (id === request && !signedOut(cause)) {
        updateError =
          cause instanceof ApiError ? cause.message : 'No pudimos actualizar los torneos.';
      }
    } finally {
      if (id === request) refreshing = false;
    }
  }

  async function load() {
    const id = ++request;
    busy = refreshing = false;
    error = updateError = '';
    mine = tournament = undefined;
    user = undefined;
    try {
      const session = await api<User | null>('/session');
      if (id !== request) return;
      user = session;
      await refresh();
    } catch {
      if (id === request) updateError = 'No pudimos verificar tu cuenta.';
    }
  }

  async function submit(command: Action) {
    if (busy || !tournament) return;
    const id = ++request;
    refreshing = false;
    busy = true;
    error = '';
    try {
      const result = await api<Tournament>('/tournaments/' + code, command);
      if (id !== request) return;
      tournament = result;
      updateError = '';
    } catch (cause) {
      if (id === request && !signedOut(cause)) {
        error =
          cause instanceof ApiError
            ? cause.message
            : 'No pudimos confirmar el cambio. Revisa el torneo.';
      }
    } finally {
      if (id === request) {
        busy = false;
        if (error) void refresh();
      }
    }
  }

  afterNavigate(({ to }) => {
    const param = to?.url.searchParams.get('c');
    code = inviteCode(param ?? '');
    invalidLink = !!param && !code;
    void load();
  });

  onMount(() => {
    const timer = setInterval(() => {
      if (document.hidden || !user?.registered) return;
      const following = tournament ? [tournament] : mine;
      if (following?.some((item) => item.status === 'playing' || item.status === 'open')) {
        void refresh();
      }
    }, 5000);
    return () => {
      ++request;
      clearInterval(timer);
    };
  });
</script>

<svelte:document
  onvisibilitychange={() => {
    if (!document.hidden) void refresh();
  }}
/>

<svelte:head>
  <title>{tournament ? tournament.title + ' · ' : ''}Torneos — Retruco</title>
  <meta
    name="description"
    content="Arma un torneo de truco venezolano con cuatro u ocho jugadores o duplas y sigue los cruces hasta la final."
  />
</svelte:head>

<main class="page-shell tournaments">
  <header class="masthead">
    <a class="brand" href={resolve('/')} aria-label="Retruco, inicio">
      <span class="brand-mark">r.</span>
      retruco
    </a>
    <div class="actions">
      {#if user?.registered && !inviting}
        {#key user.name}
          <SocialDesk name={user.name} compact />
        {/key}
      {/if}
      {#if code}
        <Button href={resolve('/torneos')} variant="outline" aria-label="Volver a torneos">
          <ArrowLeft />
          <span>Torneos</span>
        </Button>
      {:else}
        <Button href={resolve('/')} variant="outline" aria-label="Volver a las mesas">
          <ArrowLeft />
          <span>Mesas</span>
        </Button>
      {/if}
    </div>
  </header>

  {#if updateError}
    <div class="error row spread mb-4">
      <p role="alert">{updateError}</p>
      <Button
        variant="outline"
        disabled={refreshing}
        onclick={() => void (user ? refresh() : load())}
      >
        <RefreshCw />Reintentar
      </Button>
    </div>
  {/if}
  {#if error}
    <p class="error mb-4" role="alert" tabindex="-1" {@attach focusAlert}>{error}</p>
  {/if}

  {#if user === undefined}
    {#if !updateError}<p class="muted" role="status">Cargando torneos…</p>{/if}
  {:else if !user?.registered}
    <Banner />
    <section class="sign-in">
      <h2>{code ? 'Te invitaron a un torneo' : 'Juega con tu cuenta'}</h2>
      <p class="muted">
        {#if code}Entra para ver el torneo <strong>{code}</strong>
          y apuntarte si quedan cupos.
        {:else}Entra a Retruco para crear un torneo, inscribirte o seguir los cruces de tus amigos.{/if}
      </p>
      <Button href={resolve(`/?torneo=${code}`)}><LogIn />Entrar con mi cuenta</Button>
    </section>
  {:else if !code}
    <Banner />
    <Hub
      {mine}
      {invalidLink}
      name={user.name}
      {refreshing}
      onrefresh={refresh}
      onexpired={() => void load()}
    />
  {:else if tournament}
    {#key tournament.code}
      <Board
        {tournament}
        name={user.name}
        {busy}
        {refreshing}
        onaction={submit}
        onrefresh={refresh}
      />
    {/key}
  {:else if !updateError}
    <p class="muted" role="status">Buscando torneo…</p>
  {/if}
</main>

<style>
  .tournaments {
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
    align-items: center;
    gap: 10px;
  }
  .sign-in {
    display: grid;
    justify-items: center;
    gap: 12px;
    text-align: center;
    max-width: 490px;
    margin: 48px auto;
  }
  h2 {
    font-size: 1.5rem;
  }
  @media (max-width: 520px) {
    .masthead {
      min-height: 70px;
      gap: 5px;
    }
    .brand {
      font-size: 1.1rem;
      gap: 8px;
    }
    .actions {
      gap: 5px;
    }
    .actions :global(.cn-button) {
      min-width: 44px;
      padding-inline: 9px;
      font-size: 0.83rem;
    }
  }
  @media (max-width: 380px) {
    .actions span {
      display: none;
    }
  }
</style>
