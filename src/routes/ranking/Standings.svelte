<script lang="ts">
  import { resolve } from '$app/paths';
  import { ChevronDown, ChevronRight, Flame, HandHeart, Trophy } from '@lucide/svelte';
  import PlayerAvatar from '#lib/components/PlayerAvatar.svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import type { Leaderboard } from '#lib/protocol.js';
  import PlayerCard from './PlayerCard.svelte';

  let {
    board,
    previous,
    mode,
    onchallenge,
    onfriend,
  }: {
    board: Leaderboard;
    previous: boolean;
    mode?: string;
    onchallenge?: (name: string) => void;
    onfriend?: (name: string) => void;
  } = $props();
  let expanded = $state(false);
  let selected = $state('');
  const profile = $derived(board.leaders.find((row) => row.name === selected));
  const visible = $derived(expanded ? board.leaders : board.leaders.slice(0, 10));
</script>

{#if board.leaders.length}
  <table aria-label="Clasificación por victorias">
    <thead>
      <tr>
        <th class="place" scope="col">
          <span class="sr-only">Puesto</span>
          <span aria-hidden="true">#</span>
        </th>
        <th scope="col" class="player">Jugador</th>
        <th scope="col" class="detail">Partidas</th>
        <th scope="col" class="detail">Efectividad</th>
        <th scope="col" class="reactions">Aplausos</th>
        <th scope="col" class="wins">Victorias</th>
      </tr>
    </thead>
    <tbody>
      {#each visible as player (player.name)}
        {const mine = $derived(player.name === board.self?.name)}
        <tr class={{ mine }}>
          <td class="place">
            <span class={['rank', { medal: player.rank <= 3 }]} data-rank={player.rank}>
              {player.rank}
            </span>
          </td>
          <th scope="row" class="player">
            <button
              type="button"
              class="identity"
              aria-haspopup="dialog"
              aria-label={`Ver ficha de ${player.name}${mine ? ' (tú)' : ''}`}
              onclick={() => (selected = player.name)}
            >
              <PlayerAvatar name={player.name} size={38} />
              <span class="name">
                {player.name}{#if mine}
                  <span class="you">Tú</span>{/if}
                <span class="compact">
                  {player.games}
                  {player.games === 1 ? 'partida' : 'partidas'} · {player.winRate}%
                </span>
              </span>
              {#if (player.streak ?? 0) >= 3}
                <span class="streak" title={`${player.streak} victorias seguidas`}>
                  <Flame size={16} />{player.streak}
                </span>
              {/if}
              <ChevronRight size={15} class="arrow" />
            </button>
          </th>
          <td class="detail">{player.games}</td>
          <td class="detail">{player.winRate}%</td>
          <td><span class="reaction"><HandHeart size={16} />{player.applause}</span></td>
          <td class="win-count">{player.wins}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  {#if board.leaders.length > 10}
    <div class="more">
      <Button variant="ghost" aria-expanded={expanded} onclick={() => (expanded = !expanded)}>
        {expanded ? 'Ver los primeros 10' : 'Ver los primeros ' + board.leaders.length}
        <ChevronDown class={expanded ? 'rotate-180' : ''} />
      </Button>
    </div>
  {/if}
{:else}
  <div class="empty">
    <Trophy size={36} strokeWidth={1.5} />
    <h3>{previous ? 'No hubo victorias en esta categoría' : 'El primer puesto está libre'}</h3>
    <p>
      {previous
        ? 'Prueba otra modalidad o vuelve a esta semana.'
        : 'Gana una partida en una mesa pública sin CPU para entrar en la clasificación.'}
    </p>
    {#if !previous}<Button href={resolve('/')}>Buscar una mesa</Button>{/if}
  </div>
{/if}

{#if profile}
  <PlayerCard
    player={profile}
    {board}
    {mode}
    {onchallenge}
    {onfriend}
    onclose={() => (selected = '')}
  />
{/if}

<style>
  table {
    width: 100%;
    table-layout: fixed;
    border-collapse: collapse;
    font-size: 0.95rem;
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    text-align: center;
    padding: 13px 2px;
  }
  thead th {
    font-weight: 650;
    font-size: 0.82rem;
    color: var(--muted-foreground);
    background: #131815;
  }
  .place {
    width: 9%;
  }
  .player {
    text-align: left;
  }
  tbody .player {
    padding-block: 9px;
  }
  .identity {
    display: flex;
    align-items: center;
    gap: 9px;
    text-align: left;
    min-height: 46px;
    width: 100%;
    border-radius: 8px;
    cursor: pointer;
    padding-right: 4px;
  }
  .name {
    overflow-wrap: anywhere;
  }
  .identity :global(.arrow) {
    margin-left: auto;
    color: var(--muted-foreground);
    flex-shrink: 0;
  }
  .identity:hover,
  .identity:focus-visible {
    background: #ffffff0a;
    color: var(--primary);
  }
  .streak {
    display: inline-flex;
    align-items: center;
    color: #ffb072;
    font-weight: 800;
    gap: 2px;
    font-size: 0.85rem;
  }
  .you {
    font-size: 0.78rem;
    color: var(--primary);
    margin-left: 4px;
  }
  .detail {
    width: 14%;
    color: var(--muted-foreground);
  }
  .reactions,
  .wins {
    width: 15%;
  }
  .compact {
    display: none;
  }
  .reaction {
    display: inline-flex;
    gap: 5px;
    align-items: center;
    color: #e8c99b;
  }
  .win-count {
    font-size: 1.25rem;
    font-weight: 850;
  }
  tbody tr,
  .more {
    border-top: 1px solid var(--border);
  }
  .mine {
    background: #253a2e;
    box-shadow: inset 3px 0 var(--primary);
  }
  .mine .win-count {
    color: var(--primary);
  }
  .rank {
    color: var(--muted-foreground);
    font-weight: 750;
  }
  .medal {
    --metal: #ffd170;
    position: relative;
    display: inline-grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    color: #211f1a;
    font-size: 0.9rem;
    font-weight: 900;
    background: var(--metal);
    border: 2px solid var(--metal);
    box-shadow:
      inset 0 0 0 1px #3c250e52,
      0 2px 0 #0005;
    margin-bottom: 5px;
  }
  .medal::after {
    content: '';
    position: absolute;
    top: 100%;
    width: 18px;
    height: 9px;
    background: var(--metal);
    opacity: 0.7;
    clip-path: polygon(10% 0, 90% 0, 100% 100%, 50% 60%, 0 100%);
  }
  [data-rank='2'] {
    --metal: #d3dce2;
  }
  [data-rank='3'] {
    --metal: #e5a37c;
  }
  .more {
    text-align: center;
    padding: 6px;
  }
  .empty {
    border-top: 1px solid var(--border);
    min-height: 310px;
    padding: 36px 18px;
    display: grid;
    justify-items: center;
    align-content: center;
    gap: 12px;
    text-align: center;
    color: var(--primary);
  }
  h3 {
    color: var(--foreground);
    font-size: 1.2rem;
  }
  .empty p {
    max-width: 340px;
    color: var(--muted-foreground);
    font-size: 0.9rem;
    line-height: 1.55;
    margin-bottom: 6px;
  }
  @media (max-width: 620px) {
    .detail,
    .streak {
      display: none;
    }
    .compact {
      display: block;
      color: var(--muted-foreground);
      font-size: 0.75rem;
      font-weight: 550;
    }
    .place {
      width: 43px;
    }
    .wins,
    .reactions {
      width: 71px;
    }
    .identity {
      gap: 8px;
      font-size: 0.88rem;
    }
    .identity :global(.avatar) {
      width: 32px;
      height: 32px;
    }
    thead th {
      font-size: 0.76rem;
    }
  }
  @media (max-width: 360px) {
    .identity :global(.avatar) {
      display: none;
    }
    .reactions,
    .wins {
      width: 62px;
    }
  }
</style>
