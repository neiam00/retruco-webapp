<script lang="ts">
  import { onMount } from 'svelte';
  import { resolve } from '$app/paths';
  import { Clock3, RefreshCw, Swords, Trophy } from '@lucide/svelte';
  import { api, ApiError } from '#lib/api.js';
  import { Button } from '#lib/components/ui/button/index.js';
  import * as Dialog from '#lib/components/ui/dialog/index.js';
  import { focusField } from '#lib/form-validation.js';
  import type { Club } from './club.js';
  import { matchup, warClock, type War, type WarBoard } from './war.js';
  import Crest from './Crest.svelte';
  import WarScore from './WarScore.svelte';

  type Action =
    | { action: 'challenge'; opponent: string }
    | { action: 'cancel' | 'accept' | 'decline'; id: string };
  let {
    club,
    name,
    target = $bindable(),
    onavailability,
  }: {
    club: Club;
    name: string;
    target?: Club;
    onavailability?: (available: boolean) => void;
  } = $props();
  let board = $state.raw<WarBoard>();
  let accepting = $state.raw<War>();
  let busy = $state(false);
  let reading = $state(false);
  let error = $state('');
  let updateError = $state(false);
  let now = $state(Date.now());
  let offset = 0;
  let nextRead = 0;
  let version = 0;
  let active = false;
  const captain = $derived(club.owner === name && club.member);
  const path = $derived('/clubs/' + club.code + '/wars');
  const pending = $derived(
    club.member ? (board?.pending.filter((w) => Date.parse(w.expiresAt) > now) ?? []) : [],
  );
  const rival = $derived(accepting?.home ?? target);
  const date = new Intl.DateTimeFormat('es-VE', {
    day: 'numeric',
    month: 'short',
    timeZone: 'America/Caracas',
  });

  async function read() {
    if (!active || busy || reading || document.hidden) return;
    reading = true;
    const id = ++version;
    try {
      const info = await api<WarBoard>(path);
      if (id !== version) return;
      board = info;
      now = Date.parse(info.serverNow);
      offset = now - Date.now();
      updateError = false;
      onavailability?.(!info.active && !info.pending.some((w) => w.home.code === club.code));
      if (accepting && !info.pending.some((item) => item.id === accepting?.id)) {
        accepting = undefined;
        error = 'El reto ya no está disponible.';
      }
    } catch (cause) {
      if (id !== version) return;
      if (cause instanceof ApiError && [401, 403, 404].includes(cause.status)) board = undefined;
      onavailability?.(false);
      updateError = true;
    } finally {
      if (id === version) {
        reading = false;
        nextRead = Date.now() + (board?.active || board?.pending.length ? 12000 : 20000);
      }
    }
  }

  function close() {
    target = accepting = undefined;
    error = '';
  }

  async function send(body: Action) {
    if (!captain || busy) return;
    const id = ++version;
    busy = true;
    reading = false;
    error = '';
    try {
      await api(path, body);
      if (id === version) close();
    } catch (cause) {
      if (id === version)
        error =
          cause instanceof ApiError
            ? cause.message
            : 'No pudimos confirmar el cambio. Revisa tus retos.';
    } finally {
      if (id === version) {
        busy = false;
        await read();
      }
    }
  }

  onMount(() => {
    active = true;
    void read();
    const timer = setInterval(() => {
      if (document.hidden) return;
      now = Date.now() + offset;
      if (Date.now() >= nextRead) void read();
    }, 1000);
    return () => {
      active = false;
      ++version;
      clearInterval(timer);
    };
  });
</script>

<svelte:document
  onvisibilitychange={() => {
    if (!document.hidden) void read();
  }}
/>
<section class="club-panel wars" aria-label="Guerra de clubes">
  <div class="heading row spread">
    <h2><Swords size={21} />Guerra de clubes</h2>
    <div class="tools">
      {#if board}<span class="cups">
          <Trophy size={15} />
          {board.trophies}
          {board.trophies === 1 ? 'copa' : 'copas'}
        </span>{/if}
      <Button
        variant="ghost"
        size="icon"
        disabled={busy || reading}
        aria-label="Actualizar guerras"
        onclick={() => void read()}
      >
        <RefreshCw />
      </Button>
    </div>
  </div>
  {#if updateError}<p class="error" role="alert">
      No pudimos actualizar las guerras. Vuelve a intentarlo.
    </p>{/if}
  {#if error && !rival}<p class="error" role="alert">{error}</p>{/if}
  {#if board?.active}
    <WarScore war={board.active} code={club.code} {name} {now} />
  {:else if board}
    {#if !pending.length}
      <div class="row spread intro">
        <p>
          {#if captain}Reta a otro club público.{:else}Los capitanes pueden retar a otros clubes
            públicos.{/if} Gana quien sume más puntos en 24 horas.
        </p>
        {#if captain}
          {#if onavailability}
            <Button variant="secondary" onclick={() => void focusField('club-search')}>
              <Swords />Elegir rival
            </Button>
          {:else}
            <Button variant="secondary" href={resolve('/clubes')}><Swords />Elegir rival</Button>
          {/if}
        {/if}
      </div>
    {/if}
    {#each pending as war (war.id)}
      {const opponent = $derived(matchup(war, club.code).rival)}
      {const outgoing = $derived(war.home.code === club.code)}
      <div class="invitation">
        <div class="opponent">
          <Crest {...opponent} size={50} />
          <div>
            <strong>{opponent.name}</strong>
            <p>{outgoing ? 'Reto enviado' : 'Nos han retado'} · {opponent.tag}</p>
          </div>
        </div>
        <span class="clock"><Clock3 size={15} />Vence en {warClock(war.expiresAt, now)}</span>
        {#if captain}
          <div class="controls">
            {#if outgoing}
              <Button
                variant="outline"
                disabled={busy}
                onclick={() => void send({ action: 'cancel', id: war.id })}
              >
                Cancelar reto
              </Button>
            {:else}
              <Button
                disabled={busy}
                onclick={() => {
                  accepting = war;
                  error = '';
                }}
              >
                Aceptar
              </Button>
              <Button
                variant="ghost"
                disabled={busy}
                onclick={() => void send({ action: 'decline', id: war.id })}
              >
                Rechazar
              </Button>
            {/if}
          </div>
        {/if}
      </div>
    {/each}
  {:else if !updateError}<p class="muted" role="status">Buscando retos…</p>{/if}

  {#if board?.history.length}
    <details class="history">
      <summary>Últimas guerras · {board.history.length}</summary>
      <ol>
        {#each board.history as war (war.id)}
          {const result = $derived(matchup(war, club.code))}
          <li>
            <Crest {...result.rival} size={42} />
            <div class="event">
              <strong>vs. {result.rival.name}</strong>
              <span>
                {date.format(new Date(war.expiresAt))}{#if result.ours.players[0]?.points}
                  · MVP de {result.ours.tag} · {result.ours.players[0].name}{/if}
              </span>
            </div>
            <div class={['final', { win: result.outcome === 'Victoria' }]}>
              <strong>{result.ours.score} – {result.rival.score}</strong>
              <span>{result.outcome}</span>
            </div>
          </li>
        {/each}
      </ol>
    </details>
  {/if}
  <details class="rules">
    <summary>Cómo se juega</summary>
    <p>
      El capitán tiene 24 horas para aceptar un reto. Al aceptar, comienza una guerra de 24 horas y
      se cancelan los otros retos pendientes de ambos clubes.
    </p>
    <p>
      Cada victoria pública sin CPU vale 1 punto por jugador ganador. Si enfrentas a alguien del
      club rival, vale 2. Los abandonos no suman. Solo cuentan los tres mejores aportes de cada
      club. En caso de empate no se entrega copa.
    </p>
    <p>
      El equipo se fija al empezar. Aunque cambies de club, sigues sumando para el original hasta el
      final. Solo puedes participar en una guerra a la vez.
    </p>
  </details>
</section>

{#if rival && captain}
  <Dialog.Root
    open={true}
    onOpenChange={(open) => {
      if (!open && !busy) close();
    }}
  >
    <Dialog.Content>
      <Dialog.Header>
        <Dialog.Title>{accepting ? '¿Empezar la guerra?' : 'Retar a otro club'}</Dialog.Title>
        <Dialog.Description>
          {accepting
            ? 'El reloj empieza ahora y los demás retos de ambos clubes se cancelan.'
            : 'Su capitán tiene 24 horas para responder. La guerra comienza al aceptar.'}
        </Dialog.Description>
      </Dialog.Header>
      <div class="face">
        <div>
          <Crest {...club} size={82} />
          <strong>{club.name}</strong>
        </div>
        <Swords size={32} />
        <div>
          <Crest {...rival} size={82} />
          <strong>{rival.name}</strong>
        </div>
      </div>
      <p class="conditions">
        Compiten durante 24 horas los miembros que estén al iniciar y no estén en otra guerra. Suman
        los tres mejores. Cada victoria pública sin CPU vale 1 punto, o 2 si fue contra el club
        rival.
      </p>
      {#if error}<p role="alert" class="error mb-4">{error}</p>{/if}
      <Dialog.Footer>
        <Button variant="ghost" disabled={busy} onclick={close}>Volver</Button>
        <Button
          disabled={busy}
          onclick={() =>
            void send(
              accepting
                ? { action: 'accept', id: accepting.id }
                : { action: 'challenge', opponent: rival.code },
            )}
        >
          <Swords />{accepting ? 'Empezar guerra' : 'Enviar reto'}
        </Button>
      </Dialog.Footer>
    </Dialog.Content>
  </Dialog.Root>
{/if}

<style>
  .wars {
    margin-top: 18px;
    background: linear-gradient(114deg, #272720 0%, #1c211e 48%);
    border-color: #504a35;
    padding-block: 12px;
  }
  h2,
  .tools,
  .cups,
  .opponent,
  .clock,
  .controls {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  h2 {
    color: #ffebc8;
  }
  h2 :global(svg),
  .cups,
  .clock,
  .face > :global(svg) {
    color: #ffd78b;
  }
  .cups,
  .clock {
    font-size: 0.82rem;
    font-weight: 800;
  }
  .intro {
    margin-block: 8px;
  }
  .intro p,
  .rules p,
  .conditions {
    color: #c8d2c9;
    font-size: 0.91rem;
    line-height: 1.55;
  }
  .invitation {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 12px 0;
    flex-wrap: wrap;
    border-top: 1px solid #ffffff1f;
  }
  .opponent {
    flex: 1;
    min-width: min(100%, 190px);
    overflow-wrap: anywhere;
  }
  .opponent p,
  .event span,
  .final span {
    font-size: 0.8rem;
    color: var(--muted-foreground);
  }
  details summary {
    cursor: pointer;
    font-size: 0.85rem;
    font-weight: 800;
    color: var(--primary);
    padding: 8px 0;
  }
  .rules p + p {
    margin-top: 6px;
  }
  .rules[open] {
    padding-bottom: 10px;
  }
  .history {
    border-top: 1px solid #ffffff18;
    margin-top: 8px;
  }
  li {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 0;
    border-top: 1px solid #ffffff10;
  }
  .event,
  .final {
    display: grid;
  }
  .event {
    flex: 1;
    overflow-wrap: anywhere;
  }
  .final {
    text-align: right;
  }
  .final.win,
  .final.win span {
    color: #ffdd91;
  }
  .face {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 12px;
    border-radius: 14px;
    background: linear-gradient(130deg, #204432, #16281d);
    padding: 18px 10px;
  }
  .face div {
    display: grid;
    justify-items: center;
    gap: 8px;
    text-align: center;
    overflow-wrap: anywhere;
    min-width: 0;
  }
  .face strong {
    max-width: 100%;
    font-weight: 900;
  }
  .conditions {
    margin: 16px 0 22px;
  }
  @media (max-width: 610px) {
    .controls {
      width: 100%;
      justify-content: flex-end;
    }
    .controls :global(.cn-button) {
      flex: 1;
    }
    .intro :global(.cn-button) {
      width: 100%;
    }
    .heading {
      gap: 4px;
    }
    h2 {
      font-size: 1.05rem;
      gap: 5px;
    }
    .tools {
      gap: 4px;
    }
    .cups {
      font-size: 0.76rem;
    }
    .clock {
      margin-left: auto;
    }
  }
  @media (max-width: 390px) {
    .heading {
      align-items: center;
      flex-wrap: nowrap;
    }
    .cups :global(svg) {
      display: none;
    }
    h2 {
      font-size: 0.98rem;
    }
    .tools {
      flex-shrink: 0;
    }
  }
</style>
