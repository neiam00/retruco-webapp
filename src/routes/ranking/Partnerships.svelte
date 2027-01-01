<script lang="ts">
  import { Handshake, Trophy } from '@lucide/svelte';
  import Card from '#lib/components/Card.svelte';
  import PlayerAvatar from '#lib/components/PlayerAvatar.svelte';
  import type { Leaderboard } from '#lib/protocol.js';

  let { board, previous }: { board: Leaderboard; previous: boolean } = $props();
  const best = $derived(board.myPair);
  const partner = $derived(best?.first === board.self?.name ? best?.second : best?.first);
</script>

{#if best && partner}
  <div class="best">
    <Handshake size={24} aria-hidden="true" />
    <div>
      <strong>Tu mejor dupla</strong>
      <p>
        Con <b>{partner}</b>
        · {best.wins}
        {best.wins === 1 ? 'victoria' : 'victorias'} en {best.games}
        {best.games === 1 ? 'partida' : 'partidas'}
      </p>
    </div>
    <span>
      {#if best.rank}<Trophy size={16} />Puesto {best.rank}{:else}Sin clasificar{/if}
    </span>
  </div>
{/if}

{#if board.pairs?.length}
  <table aria-label="Duplas con más victorias">
    <thead>
      <tr>
        <th class="place" scope="col">
          <span class="sr-only">Puesto</span>
          <span aria-hidden="true">#</span>
        </th>
        <th class="team" scope="col">Dupla</th>
        <th class="games" scope="col">Partidas</th>
        <th class="rate" scope="col">Efectividad</th>
        <th class="wins" scope="col">Victorias</th>
      </tr>
    </thead>
    <tbody>
      {#each board.pairs as pair (pair.first + '/' + pair.second)}
        {const mine = $derived(pair.first === board.self?.name || pair.second === board.self?.name)}
        <tr class={{ mine }}>
          <td>
            <span class={['position', { medal: pair.rank <= 3 }]} data-rank={pair.rank}>
              {pair.rank}
            </span>
          </td>
          <th scope="row" class="team">
            <div class="identity">
              <div class="portraits">
                <PlayerAvatar name={pair.first} size={36} />
                <PlayerAvatar name={pair.second} size={36} />
              </div>
              <div>
                <span>{pair.first}</span>
                <span class="and">y</span>
                <span>{pair.second}</span>
                <small>{pair.games} {pair.games === 1 ? 'partida' : 'partidas'}</small>
              </div>
            </div>
          </th>
          <td class="games">{pair.games}</td>
          <td>{pair.winRate}%</td>
          <td class="count">{pair.wins}</td>
        </tr>
      {/each}
    </tbody>
  </table>
{:else}
  <div class="empty">
    <div class="hand" aria-hidden="true">
      <div><Card card={{ suit: 'clubs', number: 10 }} width={54} intro={false} /></div>
      <div><Card card={{ suit: 'clubs', number: 11 }} width={54} intro={false} /></div>
    </div>
    <h3>{previous ? 'No hubo duplas con victorias' : 'El primer puesto está libre'}</h3>
    <p>
      {previous
        ? 'Vuelve a esta semana para ver qué parejas van ganando.'
        : 'Gana una partida pública de 2 vs 2 sin CPU. Tú y tu compañero necesitan una cuenta para aparecer juntos.'}
    </p>
  </div>
{/if}

<style>
  .best,
  .best span,
  .identity,
  .portraits,
  .hand {
    display: flex;
    align-items: center;
  }
  .best {
    gap: 12px;
    color: var(--primary);
    background: #24382b;
    border: 1px solid #455f4c;
    border-radius: 12px;
    padding: 14px 18px;
    margin: 0 20px 20px;
    font-size: 0.95rem;
  }
  .best :global(svg) {
    flex-shrink: 0;
  }
  .best p {
    color: #c9d9cd;
    overflow-wrap: anywhere;
    margin-top: 3px;
    line-height: 1.4;
    font-size: 0.86rem;
  }
  .best span {
    margin-left: auto;
    gap: 6px;
    white-space: nowrap;
    color: #ffda8d;
    font-weight: 750;
    font-size: 0.88rem;
  }
  table {
    width: 100%;
    table-layout: fixed;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
    font-size: 0.95rem;
  }
  th,
  td {
    text-align: center;
    padding: 14px 2px;
  }
  thead th {
    background: #131815;
    color: var(--muted-foreground);
    font-size: 0.82rem;
    font-weight: 650;
  }
  .place {
    width: 9%;
  }
  .team {
    text-align: left;
  }
  .rate,
  .games,
  .wins {
    width: 16%;
  }
  tbody tr {
    border-top: 1px solid var(--border);
    background: var(--surface);
  }
  .mine {
    background: #213128;
    box-shadow: inset 3px 0 var(--primary);
  }
  .mine .count {
    color: var(--primary);
  }
  .identity {
    gap: 12px;
    overflow-wrap: anywhere;
  }
  .portraits {
    flex-shrink: 0;
  }
  .portraits :global(img + img) {
    margin-left: -10px;
    outline: 2px solid var(--surface);
  }
  .and,
  td,
  small {
    color: var(--muted-foreground);
    font-weight: 550;
  }
  .position {
    font-weight: 750;
  }
  .count {
    color: var(--foreground);
    font-weight: 850;
    font-size: 1.25rem;
  }
  [data-rank='1'] {
    --metal: #ffd170;
  }
  [data-rank='2'] {
    --metal: #d3dce2;
  }
  [data-rank='3'] {
    --metal: #e5a37c;
  }
  .medal {
    display: inline-grid;
    position: relative;
    place-items: center;
    border-radius: 50%;
    height: 26px;
    width: 26px;
    font-size: 0.9rem;
    font-weight: 900;
    color: #211f1a;
    border: 2px solid var(--metal);
    background: var(--metal);
    box-shadow: inset 0 0 0 1px #3c250e52;
    margin-bottom: 5px;
  }
  .medal::after {
    content: '';
    position: absolute;
    top: 100%;
    width: 18px;
    height: 9px;
    background: var(--metal);
    clip-path: polygon(10% 0, 90% 0, 100% 100%, 50% 60%, 0 100%);
    opacity: 0.7;
  }
  small {
    display: none;
  }
  .empty {
    border-top: 1px solid var(--border);
    min-height: 310px;
    padding: 32px 18px;
    display: grid;
    justify-items: center;
    align-content: center;
    gap: 12px;
    text-align: center;
  }
  .hand {
    margin: 4px 0 12px;
  }
  .hand > div:first-child {
    transform: rotate(-14deg);
  }
  .hand > div + div {
    margin-left: -12px;
    transform: rotate(14deg);
  }
  h3 {
    font-size: 1.2rem;
  }
  .empty p {
    max-width: 360px;
    color: var(--muted-foreground);
    font-size: 0.9rem;
    line-height: 1.55;
  }
  @media (max-width: 620px) {
    .best {
      padding: 12px;
      margin: 0 14px 14px;
      gap: 8px;
      font-size: 0.87rem;
    }
    .best p,
    .best span {
      font-size: 0.79rem;
    }
    .best > :global(svg),
    .games {
      display: none;
    }
    .place {
      width: 40px;
    }
    .wins {
      width: 65px;
    }
    .rate {
      width: 76px;
    }
    thead th {
      font-size: 0.75rem;
    }
    .identity {
      gap: 9px;
      font-size: 0.88rem;
      line-height: 1.4;
    }
    .portraits :global(img) {
      width: 30px;
      height: 30px;
    }
    .portraits {
      flex-direction: column;
    }
    .portraits :global(img + img) {
      margin: -5px 0 0;
    }
    .identity span,
    small {
      display: block;
    }
    .identity .and {
      display: none;
    }
    small {
      font-size: 0.77rem;
      margin-top: 4px;
    }
  }
  @media (max-width: 360px) {
    .portraits {
      display: none;
    }
  }
</style>
