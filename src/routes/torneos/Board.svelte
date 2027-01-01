<script lang="ts">
  import { onMount } from 'svelte';
  import { resolve } from '$app/paths';
  import {
    ArrowRight,
    Check,
    Copy,
    Crown,
    Flag,
    RefreshCw,
    Share2,
    Shuffle,
    Swords,
    Trophy,
    UserRound,
    UserRoundPlus,
  } from '@lucide/svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import * as Dialog from '#lib/components/ui/dialog/index.js';
  import PlayerAvatar from '#lib/components/PlayerAvatar.svelte';
  import SocialDesk from '#lib/components/SocialDesk.svelte';
  import Banner from './Banner.svelte';
  import Bracket from './Bracket.svelte';
  import PartnerRoster from './PartnerRoster.svelte';
  import {
    canDraw,
    checkIn,
    myMatch,
    playerLimit,
    remaining,
    roundName,
    type Action,
    type Tournament,
  } from './tournament.js';

  let {
    tournament,
    name,
    busy,
    refreshing,
    onaction,
    onrefresh,
  }: {
    tournament: Tournament;
    name: string;
    busy: boolean;
    refreshing: boolean;
    onaction: (command: Action) => void;
    onrefresh: () => void;
  } = $props();

  const host = $derived(tournament.host === name);
  const member = $derived(tournament.players.includes(name));
  const doubles = $derived(tournament.teamSize === 2);
  const capacity = $derived(playerLimit(tournament));
  const missing = $derived(capacity - tournament.players.length);
  const qualified = $derived(
    tournament.public &&
      tournament.matches.some(
        (match) => match.winner === tournament.champion && match.reason === 'score',
      ),
  );
  const next = $derived(myMatch(tournament, name));
  const slots = $derived(
    Array.from({ length: tournament.size }, (_, i) => ({
      seat: i + 1,
      player: tournament.players[i],
    })),
  );
  let clock = $state(Date.now());
  const sampledAt = $derived({ server: Date.parse(tournament.serverNow), local: Date.now() });
  const now = $derived(sampledAt.server + Math.max(0, clock - sampledAt.local));
  const prompt = $derived(next && checkIn(next.match, now, name));

  const warnings = $derived({
    cancel: [
      'Cancelar torneo',
      'El torneo se cerrará para todos los inscritos. Esta acción no se puede deshacer.',
    ],
    leave: ['Salir del torneo', 'Tu cupo quedará libre. Podrás volver si aún quedan cupos.'],
    unpair: [
      'Separar dupla',
      'Los dos seguirán inscritos y podrán elegir a otro compañero antes del sorteo.',
    ],
    forfeit: [
      'Ceder la partida',
      doubles
        ? 'Tu dupla perderá el cruce. Tú y tu compañero quedarán fuera del torneo.'
        : 'Tu rival ganará este cruce y quedarás fuera del torneo.',
    ],
  });
  let confirmation = $state<
    | { action: 'cancel' | 'leave' }
    | { action: 'forfeit'; match: number }
    | { action: 'unpair'; partner: string }
  >();
  let canShare = $state(false);
  let copied = $state(false);
  let fallback = $state('');
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;

  onMount(() => {
    canShare = typeof navigator.share === 'function';
    const timer = setInterval(() => (clock = Date.now()), 1000);
    return () => {
      clearInterval(timer);
      clearTimeout(copiedTimer);
    };
  });

  async function share(native = false) {
    const url = new URL(resolve(`/torneos?c=${tournament.code}`), window.location.origin).href;
    fallback = '';
    copied = false;
    if (native) {
      try {
        const text =
          tournament.status === 'open'
            ? `Te invito a ${tournament.title} en Retruco. Código ${tournament.code}.`
            : `Mira los cruces de ${tournament.title} en Retruco.`;
        await navigator.share({ title: tournament.title, text, url });
        return;
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => (copied = false), 3000);
    } catch {
      fallback = url;
    }
  }

  function confirm() {
    if (!confirmation || busy) return;
    const command = confirmation;
    confirmation = undefined;
    onaction(command);
  }
</script>

<Banner {tournament} {name} />

<div class="toolbar">
  <div class="code">
    Código <strong>{tournament.code}</strong>
  </div>
  <div class="row">
    {#if tournament.status !== 'cancelled'}
      {#if canShare}
        <Button
          variant="ghost"
          size="icon"
          aria-label="Compartir torneo"
          onclick={() => share(true)}
        >
          <Share2 />
        </Button>
      {/if}
      <Button
        variant="outline"
        aria-label={copied ? 'Enlace copiado' : 'Copiar enlace'}
        onclick={() => share()}
      >
        {#if copied}<Check />
          <span>Copiado</span>{:else}<Copy />
          <span>Copiar enlace</span>{/if}
      </Button>
    {/if}
    <Button
      variant="ghost"
      size="icon"
      disabled={refreshing || busy}
      aria-label="Actualizar torneo"
      onclick={onrefresh}
    >
      <RefreshCw />
    </Button>
  </div>
</div>
{#if fallback}
  <label class="field mb-4">
    Copia el enlace del torneo
    <Input readonly value={fallback} onclick={(e) => e.currentTarget.select()} />
  </label>
{/if}

{#if tournament.status === 'open'}
  <section class="panel signup">
    {#if tournament.public}
      <p class="publication">
        <Trophy size={18} />
        <span>
          El Salón de la fama mostrará el título del torneo y los nombres de quienes ganen si
          consiguen al menos una victoria por puntos.
        </span>
      </p>
    {/if}
    <div class="row spread">
      <div>
        <h2>Jugadores · {tournament.players.length} de {capacity}</h2>
        <p class="muted" role="status">
          {#if !missing && !canDraw(tournament)}Cupos completos. Faltan duplas por confirmar.
          {:else if missing === 0}Cupos completos. {host
              ? 'Ya puedes hacer el sorteo.'
              : 'Esperando que comience el sorteo.'}
          {:else if missing === 1}Falta una persona para el sorteo.
          {:else}Faltan {missing} personas para el sorteo.{/if}
        </p>
      </div>
      {#if host && missing > 0}
        <SocialDesk {name} tournament={tournament.code} members={tournament.players} />
      {:else if !member && missing > 0}
        <Button
          disabled={busy}
          onclick={() =>
            onaction(tournament.public ? { action: 'join', public: true } : { action: 'join' })}
        >
          <UserRoundPlus />Unirme al torneo
        </Button>
      {/if}
    </div>
    {#if doubles}
      <PartnerRoster
        {tournament}
        {name}
        {busy}
        {onaction}
        onseparate={(partner) => (confirmation = { action: 'unpair', partner })}
      />
    {:else}
      <ul class="roster">
        {#each slots as slot (slot.seat)}
          <li class={['slot', { vacant: !slot.player, mine: slot.player === name }]}>
            {#if slot.player}
              <PlayerAvatar name={slot.player} size={48} />
              <span>
                <strong>{slot.player}</strong>
                {#if slot.player === tournament.host}
                  <small><Crown size={14} />{host ? 'Organizas tú' : 'Organiza'}</small>
                {:else if slot.player === name}<small><Check size={14} />Tú</small>{/if}
              </span>
            {:else}
              <span class="placeholder"><UserRound size={20} /></span>
              Cupo libre
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    <div class="footer-row">
      <p>
        El sorteo es al azar. Los cruces son de {doubles ? '2 vs 2' : '1 vs 1'} a 12 piedras, con flor
        por derecho. Al empezar, todos tienen 10 minutos para confirmar su partida.
      </p>
      {#if host}
        <Button
          disabled={busy || !canDraw(tournament)}
          onclick={() => onaction({ action: 'start' })}
        >
          <Shuffle />Sortear e iniciar
        </Button>
      {:else if member}
        <Button
          variant="outline"
          disabled={busy}
          onclick={() => (confirmation = { action: 'leave' })}
        >
          Salir del torneo
        </Button>
      {/if}
    </div>
  </section>
  {#if host}
    <div class="row mt-3 justify-end">
      <Button variant="ghost" disabled={busy} onclick={() => (confirmation = { action: 'cancel' })}>
        Cancelar torneo
      </Button>
    </div>
  {/if}
{:else if tournament.status === 'completed'}
  <div class="row spread publication">
    <p>
      {#if qualified}Esta victoria se publicó en el Salón de la fama.
      {:else if tournament.public}Para figurar en el Salón de la fama hace falta al menos una
        victoria por puntos.
      {:else}Este torneo se jugó sin publicar su resultado en el Salón de la fama.{/if}
    </p>
    <Button variant="secondary" href={resolve('/liga?salon=1')}>
      <Trophy />Salón de la fama<ArrowRight />
    </Button>
  </div>
{:else if tournament.status === 'cancelled'}
  <section class="panel">
    <h2>Torneo cancelado</h2>
    <p class="muted">Se cerró sin ganador. Puedes volver a tus torneos para organizar otro.</p>
  </section>
{:else if tournament.status === 'playing'}
  {#if next}
    {const match = $derived(next.match)}
    <section class="panel matchup">
      <div class="row">
        {#if next.partner}<PlayerAvatar name={next.partner} size={46} />
        {:else if next.opponent}<PlayerAvatar name={next.opponent} size={46} />{/if}
        <div class="versus">
          <div class="eyebrow">{roundName(tournament.size, match.round)} · Cruce {match.id}</div>
          <h2 aria-live="polite">
            {#if !next.opponent}{doubles
                ? 'Ya avanzaron. Esperando rivales…'
                : 'Ya avanzaste. Esperando rival…'}
            {:else if match.table}Tu mesa está lista
            {:else if next.partner && next.ready && !next.teamReady}Esperando a {next.partner}
            {:else if next.partner && !next.ready}Tu dupla con {next.partner}
            {:else if next.ready}Esperando a {next.opponent}
            {:else}Te toca contra {next.opponent}{/if}
          </h2>
          {#if next.partner && next.opponent}
            <p>Rivales · {next.opponent}</p>
          {/if}
        </div>
      </div>
      {#if match.table}
        <p>
          {#if next.partner}
            Entra con <strong>{next.partner}</strong>
            antes de dos minutos. Solo una dupla completa puede avanzar por ausencia.
          {:else}
            Tienes a <strong>{next.opponent}</strong>
            como rival. Entra ahora para evitar una derrota por ausencia.
          {/if}
        </p>
        <Button href={resolve('/mesa/[code]', { code: match.table })}>
          <Swords />Entrar a la mesa<ArrowRight />
        </Button>
      {:else if next.opponent && prompt}
        <div class="notes">
          {#if next.partner}
            <p><strong>{match.checkedIn?.length ?? 0} de 4 confirmados</strong></p>
            <p>
              {#if prompt.action === 'claim'}
                La otra dupla no confirmó a tiempo. Ya pueden reclamar la victoria.
              {:else if match.deadline && next.teamReady}
                En <strong>{remaining(match.deadline, now)}</strong>
                podrán reclamar la victoria si faltan rivales.
              {:else if match.deadline && next.opponentReady}
                {#if prompt.seconds}En <strong>{remaining(match.deadline, now)}</strong>
                  sus rivales podrán reclamar la victoria.
                {:else}Sus rivales ya pueden reclamar la victoria. Falta que confirmen los dos
                  integrantes de tu dupla.{/if}
              {:else if match.checkInBy}
                La mesa se abre cuando confirmen los cuatro. Quedan <strong>
                  {remaining(match.checkInBy, now)}
                </strong>
                para hacerlo.
              {/if}
            </p>
          {:else if prompt.action === 'claim'}
            <p>Tu rival no confirmó en dos minutos. Ya puedes reclamar la victoria.</p>
          {:else if match.deadline}
            {#if next.ready}
              <p>
                Ya confirmaste. En <strong>{remaining(match.deadline, now)}</strong>
                podrás reclamar la victoria si tu rival no llega.
              </p>
            {:else if next.opponentReady}
              <p>
                Tu rival ya confirmó. {#if prompt.seconds}En <strong>
                    {remaining(match.deadline, now)}
                  </strong>
                  podrá reclamar la victoria.{:else}Confirma ahora, antes de que reclame la
                  victoria.{/if}
              </p>
            {/if}
          {:else if match.checkInBy}
            <p>
              Confirma en <strong>{remaining(match.checkInBy, now)}</strong>
              para conservar tu lugar. La mesa se abre cuando ambos estén listos.
            </p>
          {/if}
        </div>
        <div class="match-actions">
          {#if prompt.action === 'ready'}
            <Button disabled={busy} onclick={() => onaction({ action: 'ready', match: match.id })}>
              <Check />Estoy listo
            </Button>
          {:else if prompt.action === 'claim'}
            <Button disabled={busy} onclick={() => onaction({ action: 'claim', match: match.id })}>
              <Trophy />Reclamar victoria
            </Button>
          {/if}
          <Button
            variant="ghost"
            disabled={busy}
            onclick={() => (confirmation = { action: 'forfeit', match: match.id })}
          >
            <Flag />Ceder la partida
          </Button>
        </div>
      {:else if next.opponent}
        <p role="status">Actualizando el cruce…</p>
      {:else}
        <p>El torneo se actualiza automáticamente al terminar el otro cruce.</p>
      {/if}
    </section>
  {:else}
    <p class="muted">
      {member ? 'Quedaste fuera de la competencia.' : 'Estás viendo el torneo.'} Sigue los cruces en vivo
      hasta la final.
    </p>
  {/if}
{/if}

{#if tournament.matches?.length}
  <Bracket {tournament} {now} {name} />
{/if}

{#if confirmation}
  <Dialog.Root
    open={true}
    onOpenChange={(open) => {
      if (!open) confirmation = undefined;
    }}
  >
    <Dialog.Content>
      <Dialog.Header>
        <Dialog.Title>{warnings[confirmation.action][0]}</Dialog.Title>
        <Dialog.Description>{warnings[confirmation.action][1]}</Dialog.Description>
      </Dialog.Header>
      <Dialog.Footer>
        <Button variant="outline" onclick={() => (confirmation = undefined)}>Volver</Button>
        <Button variant="destructive" disabled={busy} onclick={confirm}>
          {warnings[confirmation.action][0]}
        </Button>
      </Dialog.Footer>
    </Dialog.Content>
  </Dialog.Root>
{/if}

<style>
  .toolbar,
  .footer-row,
  .matchup,
  .match-actions {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    align-items: center;
  }
  .toolbar {
    padding: 14px 0;
    flex-wrap: wrap;
    gap: 6px;
  }
  .publication {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 0.9rem;
    padding: 14px 16px;
    border: 1px solid #675632;
    border-radius: 12px;
    background: #342d1b;
    color: #f6e0ad;
    margin-bottom: 16px;
  }
  .publication :global(svg) {
    flex: none;
  }
  .toolbar .row {
    gap: 6px;
  }
  .code {
    color: var(--muted-foreground);
    font-size: 0.86rem;
  }
  .code strong {
    color: var(--foreground);
    letter-spacing: 0.12em;
    font-size: 1rem;
    margin-left: 6px;
  }
  .panel {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 24px;
  }
  h2 {
    font-size: 1.25rem;
    font-weight: 800;
    letter-spacing: -0.025em;
  }
  p {
    overflow-wrap: anywhere;
    line-height: 1.5;
    font-size: 0.94rem;
  }
  .roster {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    margin-block: 24px;
    gap: 12px;
  }
  .slot {
    display: flex;
    gap: 10px;
    align-items: center;
    border-radius: 12px;
    border: 1px solid var(--border);
    background: #141917;
    padding: 16px;
    font-weight: 700;
    overflow-wrap: anywhere;
  }
  .slot.mine {
    background: #22382b;
    border-color: #4e765a;
  }
  .vacant {
    border-style: dashed;
    background: #12171355;
    font-size: 0.9rem;
    color: #a1afa6;
  }
  .placeholder {
    flex-shrink: 0;
    display: grid;
    place-items: center;
    width: 48px;
    height: 48px;
    border-radius: 50%;
    border: 1px dashed #546459;
  }
  .slot small {
    color: #f2cd89;
    font-size: 0.8rem;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .footer-row {
    padding-top: 18px;
    border-top: 1px solid var(--border);
  }
  .footer-row p {
    color: #b4c4b9;
    max-width: 650px;
  }
  .matchup {
    background: #1b3026;
    border-color: #497458;
    gap: 18px;
  }
  .matchup .row {
    flex: 1 1 30%;
    flex-wrap: nowrap;
  }
  .matchup .eyebrow {
    color: #ffdc94;
  }
  .versus {
    overflow-wrap: anywhere;
  }
  .matchup p {
    color: #c4d6c8;
  }
  .matchup p strong {
    color: #fff0c9;
  }
  .notes,
  .matchup > p {
    flex: 1 1 35%;
  }
  .match-actions {
    gap: 4px;
    flex-wrap: wrap;
  }
  @media (max-width: 900px) {
    .roster {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .matchup {
      flex-direction: column;
      align-items: stretch;
      gap: 12px;
    }
    .match-actions {
      justify-content: flex-start;
    }
  }
  @media (max-width: 640px) {
    .panel {
      padding: 16px;
    }
    .footer-row {
      flex-direction: column;
      align-items: stretch;
    }
    .roster {
      gap: 8px;
      margin-block: 16px;
    }
    .slot {
      flex-direction: column;
      padding: 12px 8px;
      gap: 6px;
      text-align: center;
      font-size: 0.9rem;
    }
    .slot small {
      justify-content: center;
    }
    .match-actions {
      flex-direction: column;
      align-items: stretch;
    }
    .toolbar span {
      display: none;
    }
    .toolbar :global(.cn-button) {
      min-width: 44px;
      padding-inline: 8px;
    }
    .code strong {
      display: block;
      margin: 0;
      font-size: 0.94rem;
    }
  }
</style>
