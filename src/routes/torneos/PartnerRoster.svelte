<script lang="ts">
  import { Check, ChevronRight, Clock3, Crown, UserRoundPlus, Users } from '@lucide/svelte';
  import PlayerAvatar from '#lib/components/PlayerAvatar.svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import type { Action, Tournament } from './tournament.js';

  let {
    tournament,
    name,
    busy,
    onaction,
    onseparate,
  }: {
    tournament: Tournament;
    name: string;
    busy: boolean;
    onaction: (command: Action) => void;
    onseparate: (partner: string) => void;
  } = $props();

  const teams = $derived(tournament.pairs ?? []);
  const member = $derived(tournament.players.includes(name));
  const partner = $derived(
    teams.find((pair) => pair.includes(name))?.find((player) => player !== name),
  );
  const pending = $derived(tournament.partnerRequest);
  const offers = $derived(tournament.partnerOffers ?? []);
  // Prioritize offers and the viewer's pending proposal over unpaired names.
  const available = $derived(
    tournament.players
      .filter((player) => !teams.some((pair) => pair.includes(player)))
      .map((player) => ({ player, offered: offers.includes(player), sent: pending === player }))
      .sort((a, b) => Number(b.offered) - Number(a.offered) || Number(b.sent) - Number(a.sent)),
  );
</script>

<div class="pairing">
  <h3><Users size={18} />Duplas confirmadas · {teams.length} de {tournament.size}</h3>
  {#if teams.length}
    <ul class="teams">
      {#each teams as team (team[0])}
        {const mine = $derived(team.includes(name))}
        <li class={['team', { mine }]}>
          {#each team as player (player)}
            <div class="person">
              <PlayerAvatar name={player} size={32} />
              <strong>
                {player}{#if name === player}
                  <span>· Tú</span>{/if}
              </strong>
              {#if player === tournament.host}<Crown size={15} />
                <span class="sr-only">Organiza</span>{/if}
            </div>
          {/each}
          {#if mine && partner}
            <Button variant="ghost" disabled={busy} onclick={() => partner && onseparate(partner)}>
              Separar dupla
            </Button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
  {#if available.length}
    <section class={{ first: member && !partner }}>
      <h3>{member && !partner ? 'Elige a tu compañero' : 'Buscan dupla'}</h3>
      {#if member && !partner}
        <p class="muted" role="status">
          {#if pending}
            Esperando a {pending}. Puedes retirar tu propuesta o aceptar otra.
          {:else if available.length === 1}
            Espera a que se inscriba alguien más para proponer una dupla.
          {:else}
            Propón una dupla a otro jugador. Solo se forma si acepta.
          {/if}
        </p>
      {/if}
      <ul class="singles">
        {#each available as item (item.player)}
          <li class={['slot', { offered: item.offered }]}>
            <div class="person">
              <PlayerAvatar name={item.player} size={36} />
              <div>
                <strong>
                  {item.player}{#if item.player === name}
                    <span>· Tú</span>{/if}
                </strong>
                {#if item.offered}
                  <small>Quiere jugar contigo</small>
                {:else if item.sent}
                  <small><Clock3 size={13} />Propuesta enviada</small>
                {/if}
              </div>
              {#if item.player === tournament.host}<Crown size={15} />
                <span class="sr-only">Organiza</span>{/if}
            </div>
            {#if member && !partner && item.player !== name}
              {#if item.offered}
                <div class="choices">
                  <Button
                    disabled={busy}
                    aria-label={'Aceptar dupla con ' + item.player}
                    onclick={() => onaction({ action: 'pair', partner: item.player })}
                  >
                    <Check />Aceptar
                  </Button>
                  <Button
                    disabled={busy}
                    variant="ghost"
                    aria-label={'Rechazar dupla con ' + item.player}
                    onclick={() => onaction({ action: 'unpair', partner: item.player })}
                  >
                    Rechazar
                  </Button>
                </div>
              {:else if item.sent}
                <Button
                  disabled={busy}
                  variant="outline"
                  onclick={() => onaction({ action: 'unpair', partner: item.player })}
                >
                  Retirar propuesta
                </Button>
              {:else if !pending}
                <Button
                  disabled={busy}
                  variant="secondary"
                  aria-label={'Proponer dupla a ' + item.player}
                  onclick={() => onaction({ action: 'pair', partner: item.player })}
                >
                  <UserRoundPlus />Proponer dupla<ChevronRight />
                </Button>
              {/if}
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}
</div>

<style>
  .pairing {
    display: flex;
    flex-direction: column;
    margin-block: 20px;
  }
  .first {
    order: -1;
    margin-bottom: 20px;
  }
  h3,
  .person,
  .choices,
  small {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  h3 {
    font-size: 1rem;
    margin-bottom: 10px;
  }
  h3 :global(svg),
  .person :global(svg) {
    color: #ffd483;
    flex: none;
  }
  p {
    font-size: 0.91rem;
    margin-bottom: 10px;
    overflow-wrap: anywhere;
  }
  .teams,
  .singles {
    display: grid;
    gap: 10px;
    grid-template-columns: repeat(auto-fit, minmax(min(210px, 100%), 1fr));
  }
  .teams {
    margin-bottom: 20px;
  }
  .singles {
    grid-template-columns: repeat(auto-fit, minmax(min(396px, 100%), 1fr));
  }
  .team,
  .slot {
    border-radius: 12px;
    border: 1px solid var(--border);
    background: #141917;
    padding: 12px;
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    min-width: 0;
  }
  .team {
    flex-direction: column;
    align-items: stretch;
    justify-content: center;
  }
  .person {
    overflow-wrap: anywhere;
    min-width: 0;
    font-size: 0.92rem;
  }
  strong span,
  small {
    color: var(--primary);
  }
  small {
    gap: 4px;
    margin-top: 2px;
  }
  .mine,
  .offered {
    background: #22382b;
    border-color: #4e765a;
  }
  .pairing :global(.cn-button) {
    font-size: 0.87rem;
    padding-inline: 10px;
  }
  .choices {
    gap: 4px;
    flex-wrap: wrap;
  }
  @media (max-width: 480px) {
    .slot > :global(button),
    .choices {
      width: 100%;
    }
    .choices :global(button) {
      flex: 1;
    }
  }
</style>
