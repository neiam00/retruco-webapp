<script lang="ts">
  import { onDestroy } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { ArrowLeft, History, LockKeyhole, RefreshCw } from '@lucide/svelte';
  import { api, ApiError } from '#lib/api.js';
  import { Button } from '#lib/components/ui/button/index.js';
  import type { Replay } from '#lib/protocol.js';
  import Player from './Player.svelte';

  let replay = $state.raw<Replay>();
  let error = $state('');
  let retry = $state(false);
  let code = '';
  let request = 0;
  const date = new Intl.DateTimeFormat('es-VE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  async function load() {
    const token = ++request;
    replay = undefined;
    error = '';
    retry = false;
    if (!/^[A-Z]{4}-\d{4}$/.test(code)) {
      error = 'Abre una partida terminada desde tu historial.';
      return;
    }
    try {
      const data = await api<Replay>('/replays/' + code);
      if (token !== request) return;
      if (data?.frames?.length) replay = data;
      else error = 'Esta partida no tiene una repetición disponible.';
    } catch (cause) {
      if (token !== request) return;
      if (cause instanceof ApiError && cause.status === 401) {
        error = 'Entra con la cuenta que usaste en esta partida y abre tu historial.';
      } else if (cause instanceof ApiError && [400, 403, 404].includes(cause.status)) {
        error = 'Solo los participantes pueden ver una repetición disponible en su historial.';
      } else {
        error = 'No pudimos cargar la repetición.';
        retry = true;
      }
    }
  }

  afterNavigate(({ to }) => {
    code = to?.url.searchParams.get('c')?.toUpperCase() ?? '';
    void load();
  });
  onDestroy(() => {
    ++request;
  });
</script>

<svelte:head>
  <title>Repetición de partida — Retruco</title>
  <meta name="robots" content="noindex,nofollow" />
  <meta name="referrer" content="no-referrer" />
</svelte:head>

<main class="page-shell playback">
  <header class="masthead">
    <a class="brand" href={resolve('/')} aria-label="Retruco, inicio">
      <span class="brand-mark">r.</span>
      retruco
    </a>
    <Button href={resolve('/?historial=1')} variant="outline"><ArrowLeft />Mi historial</Button>
  </header>
  {#if replay}
    <div class="intro">
      <div>
        <h1>
          Repetición <span>· {replay.roomCode}</span>
        </h1>
        <p class="muted">
          {replay.ranked ? 'Liga · ' : ''}{replay.config.players === 2 ? '1 vs 1' : '2 vs 2'} · A {replay
            .config.target} piedras
          {#if replay.gameNumber > 1}
            · Partida {replay.gameNumber}{/if}
          <span>· {date.format(new Date(replay.updatedAt))}</span>
        </p>
      </div>
      <div class="privacy"><LockKeyhole size={15} />Solo participantes</div>
    </div>
    {#key replay.code}
      <Player {replay} />
    {/key}
    <p class="notice">
      <LockKeyhole size={14} /> Solo se ven las jugadas públicas. Las cartas tapadas y quemadas siguen
      ocultas.
    </p>
  {:else if error}
    <section class="message">
      <History size={32} />
      <h1>Repetición no disponible</h1>
      <p class="muted" role="alert">{error}</p>
      {#if retry}<Button onclick={load} variant="outline"><RefreshCw />Reintentar</Button>
      {:else}<Button href={resolve('/')}>Volver a las mesas</Button>{/if}
    </section>
  {:else}
    <p class="muted" role="status">Cargando repetición…</p>
  {/if}
</main>

<style>
  .playback {
    max-width: 1120px;
    padding-bottom: 32px;
    font-variant-numeric: tabular-nums;
  }
  .masthead {
    min-height: 76px;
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
  .intro {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 10px 0 18px;
    gap: 10px;
  }
  h1 {
    font-size: clamp(1.65rem, 3.2vw, 2.1rem);
    font-weight: 850;
    letter-spacing: -0.04em;
    line-height: 1.15;
  }
  h1 span {
    color: #c3d8c9;
    font-weight: 680;
  }
  .intro p {
    font-size: 0.9rem;
    margin-top: 5px;
  }
  .privacy,
  .notice {
    display: flex;
    gap: 6px;
    align-items: center;
    font-size: 0.82rem;
    color: #b5c1b9;
  }
  .notice {
    margin-top: 16px;
  }
  .notice :global(svg) {
    flex: none;
  }
  .message {
    display: grid;
    gap: 16px;
    justify-items: center;
    margin: 80px auto 0;
    text-align: center;
    max-width: 500px;
  }
  @media (max-width: 640px) {
    .masthead {
      min-height: 64px;
    }
    .brand {
      font-size: 1.1rem;
      gap: 8px;
    }
    .masthead :global(.cn-button) {
      font-size: 0.84rem;
      padding: 8px 10px;
    }
    .intro {
      margin: 4px 0 12px;
    }
    h1 {
      font-size: clamp(1.34rem, 6.4vw, 1.65rem);
    }
    .intro p {
      font-size: 0.79rem;
    }
    .privacy {
      display: none;
    }
  }
  @media (max-height: 480px) and (min-width: 520px) {
    .masthead {
      min-height: 56px;
    }
    .intro {
      margin: 0 0 10px;
    }
    h1 {
      font-size: 1.25rem;
    }
    .intro p,
    .privacy {
      display: none;
    }
  }
</style>
