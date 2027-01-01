<script lang="ts">
  import { Check, CircleDashed, Crown, Timer, Trophy } from '@lucide/svelte';
  import PlayerAvatar from '#lib/components/PlayerAvatar.svelte';
  import { confirmed, roundName, remaining, teamAt, type Tournament } from './tournament.js';

  let { tournament, name, now }: { tournament: Tournament; name: string; now: number } = $props();
  const rounds = $derived(
    Array.from({ length: Math.log2(tournament.size) }, (_, i) => ({
      round: i + 1,
      title: roundName(tournament.size, i + 1),
      matches: tournament.matches.filter((match) => match.round === i + 1),
    })),
  );
</script>

<section aria-label="Llaves del torneo" class="tree">
  {#each rounds as round (round.round)}
    <div class="round">
      <h2>
        {#if round.round === rounds.length}<Trophy size={17} />{/if}
        {round.title}
      </h2>
      <ol>
        {#each round.matches as match, index (match.id)}
          {const mine = $derived(match.players.includes(name) || match.partners?.includes(name))}
          {const live = $derived(!match.reason && match.ready.every(Boolean))}
          <li>
            <article class={['pair', { mine, live, final: round.round === rounds.length }]}>
              <header>
                <span>Cruce {match.id}</span>
                {#if match.reason === 'void'}
                  <span>Sin clasificados</span>
                {:else if match.reason === 'walkover'}
                  <span>Por ausencia</span>
                {:else if match.reason === 'forfeit'}
                  <span>Por abandono</span>
                {:else if match.winner}
                  <span>Terminado</span>
                {:else if live}
                  <span class="playing">En juego</span>
                {:else if match.deadline && Date.parse(match.deadline) > now}
                  <span
                    class="timer"
                    title="Tiempo para responder antes de que el rival pueda reclamar la victoria"
                  >
                    <Timer size={13} />{remaining(match.deadline, now)}
                  </span>
                {:else if match.checkInBy}
                  <span class="timer" title="Tiempo para confirmar">
                    <Timer size={13} />{remaining(match.checkInBy, now)}
                  </span>
                {:else}
                  <span>Por definir</span>
                {/if}
              </header>
              {#each [0, 1] as seat (seat)}
                {const team = $derived(teamAt(match, seat))}
                {const winner = $derived(!!team.length && match.winner === team[0])}
                {const feeder = $derived(rounds[round.round - 2]?.matches[index * 2 + seat])}
                <div
                  class={[
                    'player',
                    { winner, empty: !team.length, dual: tournament.teamSize === 2 },
                  ]}
                >
                  {#if team.length}
                    <div class="side">
                      {#each team as player (player)}
                        <div class="identity">
                          <PlayerAvatar name={player} size={team.length === 2 ? 26 : 30} />
                          <span class="title" title={player}>
                            {player}
                            {#if player === name}<small>Tú</small>{/if}
                          </span>
                          {#if !live && !match.reason && confirmed(match, player)}
                            <Check size={15} />
                            <span class="sr-only">Confirmó</span>
                          {/if}
                        </div>
                      {/each}
                    </div>
                    {#if winner}
                      <span class="sr-only">Ganó</span>
                      {#if round.round === rounds.length}<Crown size={17} />{:else}<Check
                          size={15}
                        />{/if}
                    {/if}
                    {#if match.scores}
                      <strong>{match.scores[seat]}</strong>
                    {/if}
                  {:else}
                    <CircleDashed size={22} />
                    <span>
                      {feeder?.reason === 'void'
                        ? 'Sin clasificado'
                        : 'Ganador del cruce ' + feeder?.id}
                    </span>
                  {/if}
                </div>
              {/each}
            </article>
          </li>
        {/each}
      </ol>
    </div>
  {/each}
</section>

<style>
  .tree {
    --arm: clamp(12px, 2.1vw, 24px);
    --line: #647969;
    display: grid;
    grid-auto-columns: minmax(0, 1fr);
    grid-auto-flow: column;
    column-gap: calc(2 * var(--arm));
    padding: 18px 0;
  }
  .round {
    display: flex;
    flex-direction: column;
  }
  h2 {
    display: flex;
    gap: 6px;
    justify-content: center;
    align-items: center;
    font-size: 1rem;
    font-weight: 800;
    margin-bottom: 4px;
    color: #d7e2d9;
  }
  .round:last-child h2 {
    color: #ffd47b;
  }
  ol {
    display: grid;
    grid-auto-rows: 1fr;
    flex: 1;
  }
  li {
    position: relative;
    display: flex;
    align-items: center;
    min-width: 0;
    padding-block: 7px;
  }
  .pair {
    width: 100%;
    min-width: 0;
    background: var(--surface);
    border: 1px solid #3d4b42;
    border-radius: 12px;
    overflow: hidden;
  }
  .pair.mine {
    border-color: #75ac87;
    background: #1a2d22;
  }
  .pair.final {
    border-color: #95743e;
  }
  .pair.live {
    box-shadow: 0 0 0 3px #83d28816;
  }
  .pair::before,
  li::after {
    content: '';
    position: absolute;
    top: 50%;
    width: var(--arm);
    pointer-events: none;
  }
  .pair::before {
    right: 100%;
    border-top: 2px solid var(--line);
  }
  li::after {
    left: 100%;
    height: calc(50% + 1px);
    border: solid var(--line);
    border-width: 2px 2px 0 0;
    border-top-right-radius: 10px;
  }
  li:nth-child(even)::after {
    top: 0;
    border-width: 0 2px 2px 0;
    border-radius: 0 0 10px;
  }
  .round:first-child .pair::before,
  .round:last-child li::after {
    content: none;
  }
  header,
  .player {
    display: flex;
    align-items: center;
    gap: 7px;
  }
  header {
    min-height: 30px;
    justify-content: space-between;
    padding: 5px 12px;
    background: #050f0a4f;
    color: #aebdb2;
    font-size: 0.76rem;
    font-weight: 700;
  }
  .playing {
    display: flex;
    gap: 6px;
    align-items: center;
    color: #a5e8b0;
  }
  .playing::before {
    content: '';
    background: currentColor;
    width: 6px;
    height: 6px;
    border-radius: 50%;
  }
  .timer {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    color: #e7c58d;
  }
  .player {
    padding: 5px 11px;
    min-height: 41px;
    font-size: 0.9rem;
    font-weight: 750;
  }
  .player + .player {
    border-top: 1px solid #d2f9e90e;
  }
  .player.dual {
    min-height: 66px;
  }
  .side {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 3px;
  }
  .identity {
    display: flex;
    gap: 7px;
    align-items: center;
    min-width: 0;
  }
  .title {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  small {
    margin-left: 2px;
    color: #a7d2ad;
  }
  .player :global(svg) {
    flex: none;
    color: #b1ddb3;
  }
  .empty {
    color: #9faba4;
    padding-inline: 15px;
    gap: 11px;
    font-size: 0.8rem;
    font-weight: 600;
  }
  .empty :global(svg) {
    color: #72837b;
  }
  .winner {
    color: #cff3d0;
    background: #5aba6f13;
  }
  .final .winner {
    color: #ffe2a1;
    background: #f5bd4119;
  }
  .winner :global(svg) {
    color: currentColor;
  }
  @media (max-width: 800px) {
    .tree {
      --arm: 12px;
    }
    .player {
      padding-inline: 8px;
      gap: 4px;
      font-size: 0.86rem;
    }
  }
  @media (max-width: 680px) {
    .tree {
      display: flex;
      flex-direction: column;
      padding-top: 8px;
    }
    .round {
      padding-block: 4px;
    }
    h2 {
      justify-content: start;
      margin-bottom: 1px;
    }
    .pair::before,
    li::after {
      content: none;
    }
    ol {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0 12px;
    }
    .round:last-child ol {
      grid-template-columns: minmax(0, 1fr);
    }
    li {
      padding-block: 5px;
    }
  }
  @media (max-width: 465px) {
    ol {
      grid-template-columns: minmax(0, 1fr);
    }
    .player {
      padding-inline: 12px;
      gap: 8px;
      font-size: 0.93rem;
    }
    .round + .round h2::before {
      content: '';
      margin-left: 18px;
      width: 10px;
      height: 10px;
      border: solid #6d9679;
      border-width: 0 2px 2px 0;
      transform: translateY(-3px) rotate(45deg);
      margin-right: 6px;
    }
  }
</style>
