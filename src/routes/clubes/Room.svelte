<script lang="ts">
  import { resolve } from '$app/paths';
  import {
    Check,
    Copy,
    Crown,
    Download,
    Flag,
    LogOut,
    MoreHorizontal,
    RefreshCw,
    ShieldBan,
    ShieldCheck,
    Trash2,
    UserPlus,
  } from '@lucide/svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { Label } from '#lib/components/ui/label/index.js';
  import * as Dialog from '#lib/components/ui/dialog/index.js';
  import PlayerAvatar from '#lib/components/PlayerAvatar.svelte';
  import { capacity, joinStatus, type Club, type Change } from './club.js';
  import Banner from './Banner.svelte';
  import ClubWars from './ClubWars.svelte';
  let {
    club,
    name,
    busy,
    refreshing,
    onchange,
    onrefresh,
  }: {
    club: Club;
    name: string;
    busy: boolean;
    refreshing: boolean;
    onchange: (change: Change) => Promise<string>;
    onrefresh: () => void;
  } = $props();
  let selected = $state('');
  let pending = $state<Change>();
  let confirm = $state('');
  let error = $state('');
  let copied = $state(false);
  let manual = $state('');
  let downloading = $state(false);
  let downloadFailed = $state(false);
  const crestId = $props.id();
  const owner = $derived(club.member && club.owner === name);
  const blocked = $derived(joinStatus(club));
  const latest = $derived(club.roster?.find((member) => member.name === name));
  const date = new Intl.DateTimeFormat('es-VE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'America/Caracas',
  });
  const prompts = {
    leave: 'Salir del club',
    dissolve: 'Disolver el club',
    remove: 'Expulsar del club',
    transfer: 'Ceder la capitanía',
    allow: 'Permitir el regreso',
    join: 'Unirme al club',
  };
  function choose(value?: Change) {
    pending = value;
    error = confirm = '';
  }
  async function submit(command: Change) {
    if (busy) return;
    error = '';
    const result = await onchange(command);
    if (result) error = result;
    else {
      selected = '';
      choose();
    }
  }
  async function copy() {
    const link = new URL(resolve(`/clubes?c=${club.code}`), window.location.origin).href;
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
      manual = '';
    } catch {
      copied = false;
      manual = link;
    }
  }
  async function download() {
    if (downloading || !club.member) return;
    downloading = true;
    downloadFailed = false;
    try {
      const { downloadCrest } = await import('./crest-download.js');
      await downloadCrest(crestId, club.tag);
    } catch {
      downloadFailed = true;
    } finally {
      downloading = false;
    }
  }
</script>

<Banner {club} {crestId} />
{#if !club.private}
  {#key club.member}
    <ClubWars {club} {name} />
  {/key}
{/if}
<div class="club-grid">
  <div class="members">
    <dl class="club-panel stats">
      <div>
        <dt>Miembros</dt>
        <dd>
          {club.count}
          <span>/ {capacity}</span>
        </dd>
      </div>
      <div>
        <dt>Victorias</dt>
        <dd>{club.wins}</dd>
      </div>
      {#if club.private}
        <div>
          <dt>Acceso</dt>
          <dd class="private">Privado</dd>
        </div>
      {:else}
        <div>
          <dt>Puesto</dt>
          <dd>{club.rank ? '#' + club.rank : '—'}</dd>
        </div>
      {/if}
    </dl>
    <section class="club-panel roster" aria-busy={refreshing}>
      <div class="row spread">
        <h2>Aportes de la semana</h2>
        <Button
          variant="ghost"
          size="icon"
          disabled={refreshing || busy}
          aria-label="Actualizar miembros"
          onclick={onrefresh}
        >
          <RefreshCw />
        </Button>
      </div>
      {#if club.roster}
        <ol>
          {#each club.roster as player (player.name)}
            <li>
              <div class="player">
                <PlayerAvatar name={player.name} size={40} />
                <div class="who">
                  <strong>
                    {player.name}{#if player.name === name}
                      <span>· Tú</span>{/if}
                  </strong>
                  {#if player.name === club.owner}
                    <span class="captain"><Crown size={13} />Capitán</span>
                  {:else}
                    <span>Desde {date.format(new Date(player.joinedAt))}</span>
                  {/if}
                </div>
                <div class="score">
                  {player.wins}
                  <span>{player.wins === 1 ? 'victoria' : 'victorias'}</span>
                </div>
                {#if owner && player.name !== name}
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-expanded={selected === player.name}
                    aria-label={'Administrar a ' + player.name}
                    onclick={() => (selected = selected === player.name ? '' : player.name)}
                  >
                    <MoreHorizontal />
                  </Button>
                {/if}
              </div>
              {#if owner && selected === player.name}
                <div class="row commands">
                  <Button
                    variant="outline"
                    disabled={busy}
                    onclick={() => choose({ action: 'transfer', name: player.name })}
                  >
                    <Crown />Ceder capitanía
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onclick={() => choose({ action: 'remove', name: player.name })}
                  >
                    <ShieldBan />Expulsar
                  </Button>
                </div>
              {/if}
            </li>
          {/each}
        </ol>
      {:else}
        <p class="muted">
          Este club es privado. Solo los miembros pueden ver la lista de jugadores.
        </p>
      {/if}
    </section>
    {#if owner && club.banned?.length}
      <section class="club-panel">
        <h2>Jugadores expulsados</h2>
        {#each club.banned as player (player)}
          <div class="row spread banned">
            <strong>{player}</strong>
            <Button
              variant="ghost"
              disabled={busy}
              onclick={() => choose({ action: 'allow', name: player })}
            >
              <ShieldCheck />Permitir regreso
            </Button>
          </div>
        {/each}
      </section>
    {/if}
  </div>
  <aside>
    <section class="club-panel status">
      {#if club.member}
        <h2><UserPlus size={20} />Invitar al club</h2>
        <p>Comparte el enlace o este código con tus amigos.</p>
        <div class="code">{club.code}</div>
        <Button variant="secondary" onclick={copy}>
          {#if copied}<Check />Enlace copiado{:else}<Copy />Copiar enlace{/if}
        </Button>
        {#if manual}
          <Label for="club-link">Copia el enlace</Label>
          <Input
            id="club-link"
            readonly
            value={manual}
            onclick={(event) => event.currentTarget.select()}
          />
        {/if}
        <Button variant="outline" disabled={downloading} onclick={download}>
          <Download />{downloading ? 'Preparando escudo…' : 'Descargar escudo'}
        </Button>
        {#if downloadFailed}<p class="error" role="alert">
            No pudimos descargar el escudo. Inténtalo de nuevo.
          </p>{/if}
      {:else}
        <h2><Flag size={20} />Únete al equipo</h2>
        {#if blocked}
          <p>{blocked}</p>
          <Button href={resolve('/clubes')} variant="secondary">Volver a clubes</Button>
        {:else}
          <p>Tu lugar queda reservado al unirte. Puedes pertenecer a un solo club a la vez.</p>
          <Button disabled={busy} onclick={() => void submit({ action: 'join' })}>
            <UserPlus />{busy ? 'Entrando…' : 'Unirme al club'}
          </Button>
        {/if}
      {/if}
      {#if error && !pending}<p role="alert" class="error">{error}</p>{/if}
    </section>
    <section class="club-panel status">
      <h2>{latest ? 'Tu aporte' : 'Cómo sumar'}</h2>
      {#if latest}
        <strong>
          {latest.wins}
          {latest.wins === 1 ? 'victoria esta semana' : 'victorias esta semana'}
        </strong>
      {/if}
      <p>
        Gana una partida pública sin CPU para sumar. Solo cuentan las victorias de miembros actuales
        desde su ingreso. Los abandonos quedan fuera.
      </p>
      {#if club.member}<Button href={resolve('/')}>Buscar mesa</Button>{/if}
    </section>
    {#if club.member}
      <section class="club-panel status manage">
        {#if owner}
          <h2>Capitanía</h2>
          <p>
            {club.count > 1
              ? 'Usa el menú junto a cada jugador para ceder la capitanía o expulsarlo.'
              : 'Eres el capitán. Para salir, cede la capitanía a otro miembro o disuelve el club.'}
          </p>
          <Button
            variant="outline"
            disabled={busy}
            onclick={() => choose({ action: 'dissolve', confirm: '' })}
          >
            <Trash2 />Disolver club
          </Button>
        {:else}
          <Button variant="outline" disabled={busy} onclick={() => choose({ action: 'leave' })}>
            <LogOut />Salir del club
          </Button>
        {/if}
      </section>
    {/if}
  </aside>
</div>

{#if pending}
  {const next = $derived(pending)}
  <Dialog.Root
    open={true}
    onOpenChange={(open) => {
      if (!open && !busy) choose();
    }}
  >
    <Dialog.Content>
      <Dialog.Header>
        <Dialog.Title>{prompts[next.action]}</Dialog.Title>
        <Dialog.Description>
          {#if next.action === 'dissolve'}Se eliminará {club.name} y todos los miembros quedarán sin club.
            No se puede deshacer.
          {:else if next.action === 'transfer'}{next.name} pasará a dirigir {club.name}. Perderás
            los permisos de capitán.
          {:else if next.action === 'remove'}{next.name} dejará de sumar para el club y no podrá regresar
            sin autorización.
          {:else if next.action === 'allow'}{next.name} podrá volver a unirse con el enlace del club.
          {:else}Tus victorias dejarán de sumar para {club.name}. Si regresas, tu aporte se contará
            desde el nuevo ingreso.{/if}
        </Dialog.Description>
      </Dialog.Header>
      {#if next.action === 'dissolve'}
        <Label for="confirm-tag">Escribe {club.tag} para confirmar</Label>
        <Input
          id="confirm-tag"
          bind:value={confirm}
          autocapitalize="characters"
          autocomplete="off"
          class="uppercase"
        />
      {/if}
      {#if error}<p class="error mt-3" role="alert">{error}</p>{/if}
      <Dialog.Footer class="mt-5">
        <Button disabled={busy} variant="ghost" onclick={() => choose()}>Cancelar</Button>
        <Button
          disabled={busy ||
            (next.action === 'dissolve' && confirm.trim().toUpperCase() !== club.tag)}
          variant={next.action === 'allow' || next.action === 'transfer'
            ? 'default'
            : 'destructive'}
          onclick={() =>
            void submit(next.action === 'dissolve' ? { action: 'dissolve', confirm } : next)}
        >
          {prompts[next.action]}
        </Button>
      </Dialog.Footer>
    </Dialog.Content>
  </Dialog.Root>
{/if}

<style>
  .members,
  aside {
    min-width: 0;
    display: grid;
    align-content: start;
    gap: 16px;
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    padding-inline: 8px;
    gap: 2px;
  }
  .stats div {
    text-align: center;
  }
  .stats div + div {
    border-left: 1px solid var(--border);
  }
  dt,
  .score span,
  .who span {
    font-size: 0.8rem;
    color: var(--muted-foreground);
  }
  dd {
    font-size: 1.6rem;
    font-weight: 900;
    line-height: 1.2;
    margin-top: 4px;
  }
  dd span {
    font-size: 1rem;
    color: var(--muted-foreground);
  }
  dd.private {
    font-size: 1rem;
    margin-top: 10px;
  }
  .status {
    display: grid;
    gap: 14px;
  }
  .status h2 {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .status p,
  .roster p {
    line-height: 1.5;
    font-size: 0.91rem;
  }
  .status p:not(.error) {
    color: #bccac1;
  }
  .status strong {
    color: #ffd989;
  }
  .code {
    background: var(--background);
    padding: 12px;
    border-radius: 8px;
    font-size: 1.45rem;
    letter-spacing: 0.14em;
    font-weight: 900;
    text-align: center;
    color: #f5d58c;
    user-select: all;
  }
  .roster {
    padding-top: 12px;
  }
  .roster p {
    margin-block: 16px;
  }
  .player {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  li,
  .banned {
    border-top: 1px solid var(--border);
    padding-block: 13px;
  }
  li:last-child {
    padding-bottom: 0;
  }
  .who,
  .score {
    display: grid;
  }
  .who,
  .banned strong {
    overflow-wrap: anywhere;
    min-width: 0;
  }
  .who {
    flex: 1;
    line-height: 1.3;
    gap: 3px;
  }
  .who .captain {
    display: flex;
    align-items: center;
    gap: 4px;
    color: #f4ca80;
  }
  .score {
    text-align: right;
    font-size: 1.12rem;
    font-weight: 900;
    line-height: 1.2;
  }
  .score span {
    font-weight: 600;
  }
  .commands {
    margin-top: 10px;
    justify-content: flex-end;
  }
  @media (max-width: 820px) {
    aside,
    .members {
      display: contents;
    }
    .stats {
      order: -2;
    }
    .status:first-child {
      order: -1;
    }
    .status:first-child .code {
      font-size: 1.15rem;
    }
  }
  @media (max-width: 490px) {
    .player {
      gap: 7px;
    }
    .player :global(.avatar) {
      width: 33px;
      height: 33px;
    }
    .who strong {
      font-size: 0.94rem;
    }
    .roster h2 {
      font-size: 1rem;
    }
    .roster > .row {
      gap: 4px;
    }
    .roster :global(.cn-button) {
      padding-inline: 7px;
    }
    .commands {
      gap: 4px;
    }
  }
</style>
