<script lang="ts">
  import { ArrowRight, Clock3, LockKeyhole, Swords, Trophy } from '@lucide/svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import PlayerAvatar from './PlayerAvatar.svelte';
  import { seatChoices, type Invite } from '#lib/social.js';

  let {
    invite,
    now,
    disabled,
    answer,
  }: {
    invite: Invite;
    now: number;
    disabled: boolean;
    answer: (invite: Invite, action: 'accept' | 'decline' | 'revoke', seat?: number) => void;
  } = $props();
  let chosen = $state<number>();
  const seconds = $derived(Math.max(0, Math.ceil((Date.parse(invite.expiresAt) - now) / 1000)));
  const seats = $derived(invite.tournament ? [] : seatChoices(invite));
  const chooseSeat = $derived(!invite.tournament && invite.players === 4);
  const available = $derived(!chooseSeat || seats.some((choice) => choice.seat === chosen));
</script>

<article class={{ received: !invite.outgoing }}>
  <div class="person">
    <PlayerAvatar name={invite.name} size={40} />
    <div>
      <strong>{invite.name}</strong>
      <p>
        {invite.outgoing
          ? 'Invitación enviada'
          : invite.tournament
            ? 'Te invita a un torneo'
            : 'Te invita a su mesa'}
      </p>
    </div>
    <span class="timer">
      <Clock3 size={14} />{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
    </span>
  </div>
  <div class="info">
    {#if invite.tournament}
      <Trophy size={16} />{invite.title}
    {:else}
      {#if invite.ranked}<Trophy size={15} />Liga · Juegas por puntos ·
      {/if}
      {#if invite.private}<LockKeyhole size={15} />Privada ·
      {/if}
      {invite.players === 4 ? '2 vs 2' : '1 vs 1'} · {invite.target} piedras
      {#if invite.bestOf}
        · Mejor de {invite.bestOf}{/if}
      {#if invite.outgoing}
        · {invite.code}{/if}
    {/if}
  </div>
  {#if invite.outgoing}
    <Button variant="outline" {disabled} onclick={() => answer(invite, 'revoke')}>
      Cancelar invitación
    </Button>
  {:else}
    {#if chooseSeat}
      <fieldset>
        <legend>Elige tu puesto</legend>
        <div class="seats">
          {#each seats as choice (choice.seat)}
            <button
              {disabled}
              aria-pressed={chosen === choice.seat}
              onclick={() => (chosen = choice.seat)}
            >
              <span>Puesto {choice.seat + 1}</span>
              <strong>{choice.partner ? 'En su equipo' : 'Rival'}</strong>
            </button>
          {/each}
        </div>
        {#if chosen !== undefined && !available}
          <p role="status">Alguien ocupó ese puesto. Elige otro.</p>
        {/if}
      </fieldset>
    {/if}
    <div class="actions">
      <Button disabled={disabled || !available} onclick={() => answer(invite, 'accept', chosen)}>
        {#if invite.tournament}<ArrowRight />Ver torneo{:else}<Swords />Sentarme{/if}
      </Button>
      <Button variant="ghost" {disabled} onclick={() => answer(invite, 'decline')}>Rechazar</Button>
    </div>
  {/if}
</article>

<style>
  article {
    border: 1px solid var(--border);
    border-radius: 14px;
    background: var(--surface);
    padding: 14px;
    overflow-wrap: anywhere;
  }
  .received {
    background: #1a2d24;
    border-color: #46684e;
  }
  .person,
  .timer,
  .actions,
  .seats {
    display: flex;
    gap: 10px;
    align-items: center;
  }
  .timer {
    gap: 5px;
    margin-left: auto;
    color: #ffda8d;
    font-weight: 750;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .info,
  legend,
  p,
  .timer {
    font-size: 0.83rem;
  }
  p,
  legend {
    color: var(--muted-foreground);
  }
  .info {
    margin: 12px 0;
    font-weight: 650;
  }
  .info :global(svg) {
    display: inline;
    vertical-align: text-bottom;
    margin-right: 4px;
    color: #ffda8d;
  }
  .actions {
    flex-wrap: wrap;
    gap: 6px;
  }
  .actions :global(button) {
    flex: auto;
    padding-inline: 8px;
  }
  .seats {
    margin: 6px 0 12px;
    gap: 6px;
  }
  .seats button {
    padding: 8px 3px;
    flex: 1;
    border: 1px solid var(--input);
    border-radius: 8px;
    background: #121c16;
    cursor: pointer;
    font-size: 0.8rem;
  }
  .seats span {
    display: block;
    color: #b8cdbf;
    font-size: 0.74rem;
  }
  .seats button[aria-pressed='true'] {
    background: #304833;
    border-color: var(--primary);
  }
</style>
