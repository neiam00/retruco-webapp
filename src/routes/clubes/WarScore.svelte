<script lang="ts">
  import { resolve } from '$app/paths';
  import { Bolt, Crown, Swords, Timer } from '@lucide/svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import { colors } from './club.js';
  import { matchup, warClock, type War, type WarTeam } from './war.js';
  import Crest from './Crest.svelte';

  let { war, code, name, now }: { war: War; code: string; name: string; now: number } = $props();
  const teams = $derived(matchup(war, code));
  const elapsed = $derived(Date.parse(war.expiresAt) <= now);
  const playingFor = $derived(
    [teams.ours, teams.rival].find((team) => team.players.some((player) => player.name === name)),
  );
</script>

{#snippet side(team: WarTeam)}
  <div class="side">
    <Crest {...team} size={78} />
    <div class="team">
      <span>{team.tag}</span>
      <strong>{team.name}</strong>
      {#if team.players[0]?.points}
        <div class="leader"><Crown size={15} />MVP · {team.players[0].name}</div>
      {:else}
        <div class="muted">Sin puntos</div>
      {/if}
    </div>
  </div>
{/snippet}

<div
  class="duel"
  style:--home={colors[teams.ours.color][1]}
  style:--away={colors[teams.rival.color][1]}
>
  <div class="versus">
    {@render side(teams.ours)}
    <div class="center">
      <span class="clock">
        <Timer size={15} />{elapsed ? 'Finalizando…' : warClock(war.expiresAt, now)}
      </span>
      <div
        class="score"
        aria-label={teams.ours.name +
          ' ' +
          teams.ours.score +
          ', ' +
          teams.rival.name +
          ' ' +
          teams.rival.score}
      >
        <strong class={{ lead: teams.ours.score > teams.rival.score }}>{teams.ours.score}</strong>
        <span>–</span>
        <strong class={{ lead: teams.rival.score > teams.ours.score }}>{teams.rival.score}</strong>
      </div>
      <span class="unit">Puntos</span>
    </div>
    {@render side(teams.rival)}
  </div>
</div>
<div class="row spread help">
  <p>
    <Bolt size={14} /> Suman los tres mejores. Cada victoria vale 1 punto, o 2 contra el club rival.
  </p>
  {#if playingFor && !elapsed}
    <Button href={resolve('/')} variant="secondary"><Swords />Jugar por {playingFor.tag}</Button>
  {/if}
</div>
<details>
  <summary>Ver aportes de ambos clubes</summary>
  <div class="sides">
    {#each [teams.ours, teams.rival] as team (team.tag)}
      <div>
        <h3>{team.name}</h3>
        <ol>
          {#each team.players as player, index (player.name)}
            <li class={{ counted: index < 3 && player.points > 0 }}>
              <span class="place">{index + 1}</span>
              <div>
                <strong>
                  {player.name}{#if player.name === name}
                    · Tú{/if}
                </strong>
                <span>
                  {player.wins}
                  {player.wins === 1 ? 'victoria' : 'victorias'}{#if player.bonus}
                    · +{player.bonus} por rival{/if}
                </span>
              </div>
              <strong>{player.points} pt{player.points === 1 ? '' : 's'}</strong>
            </li>
          {/each}
        </ol>
      </div>
    {/each}
  </div>
</details>

<style>
  .duel {
    background:
      repeating-linear-gradient(120deg, #fff0 0 5px, #fff1 5px 6px),
      linear-gradient(96deg, var(--home) -25%, #101813 43%, #101813 57%, var(--away) 125%);
    border: 1px solid #ffffff1f;
    border-radius: 14px;
    margin-top: 14px;
    padding: 22px;
    color: #fff4d9;
    isolation: isolate;
  }
  .versus,
  .sides {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 14px;
  }
  .side {
    display: flex;
    align-items: center;
    gap: 14px;
    min-width: 0;
  }
  .side:last-child {
    flex-direction: row-reverse;
    text-align: right;
  }
  .team {
    font-size: 0.82rem;
    overflow-wrap: anywhere;
    text-shadow: 0 2px 4px #0004;
  }
  .team > span,
  .unit {
    font-weight: 900;
    font-size: 0.71rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: #dbc795;
  }
  .team > strong {
    display: block;
    font-size: 1.3rem;
    line-height: 1.2;
    font-weight: 900;
    margin-block: 4px;
  }
  .leader,
  .clock {
    display: flex;
    gap: 5px;
    align-items: center;
    color: #ffe5af;
    font-size: 0.82rem;
    font-weight: 750;
  }
  .leader :global(svg) {
    flex-shrink: 0;
  }
  .side:last-child .leader {
    justify-content: end;
  }
  .center {
    text-align: center;
  }
  .clock {
    justify-content: center;
    font-variant-numeric: tabular-nums;
  }
  .score {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 14px;
    font-size: clamp(1.8rem, 4.6vw, 3.2rem);
    font-variant-numeric: tabular-nums;
    line-height: 1.2;
  }
  .score strong {
    font-weight: 975;
  }
  .score .lead {
    color: #ffcc68;
  }
  .score span {
    font-size: 0.6em;
    color: #99a49c;
  }
  .help {
    margin-top: 13px;
  }
  .help p {
    font-size: 0.88rem;
    color: #d1ddd5;
  }
  .help p :global(svg) {
    display: inline;
    vertical-align: -2px;
    color: #ffd47a;
  }
  details {
    margin-top: 8px;
  }
  summary {
    color: var(--primary);
    cursor: pointer;
    padding: 8px 0;
    font-weight: 800;
    font-size: 0.87rem;
  }
  .sides {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
    gap: 20px;
  }
  .sides > div {
    padding: 12px;
    background: #141a18;
    border-radius: 10px;
  }
  h3 {
    font-weight: 850;
    margin-bottom: 6px;
    overflow-wrap: anywhere;
  }
  li {
    display: flex;
    gap: 12px;
    align-items: center;
    padding: 9px 6px;
    border-top: 1px solid var(--border);
    color: var(--muted-foreground);
  }
  li.counted {
    color: #ffdc93;
  }
  li .place {
    font-weight: 900;
    font-size: 0.9rem;
  }
  li div {
    display: grid;
    flex: 1;
    overflow-wrap: anywhere;
  }
  li div strong {
    color: var(--foreground);
  }
  li div span {
    font-size: 0.8rem;
    color: var(--muted-foreground);
  }
  @media (max-width: 760px) {
    .duel {
      padding: 15px;
    }
    .side,
    .side:last-child {
      flex-direction: column;
      text-align: center;
      gap: 3px;
    }
    .leader,
    .side:last-child .leader {
      justify-content: center;
    }
    .team > strong {
      font-size: 1rem;
    }
    .sides {
      grid-template-columns: minmax(0, 1fr);
    }
    .versus {
      align-items: start;
    }
    .center {
      align-self: center;
    }
    .side :global(svg:first-child) {
      max-width: 100%;
    }
    .score {
      gap: 8px;
    }
  }
  @media (max-width: 480px) {
    .duel {
      padding: 12px 6px;
    }
    .versus {
      gap: 5px;
    }
    .team > strong {
      font-size: 0.9rem;
    }
    .leader {
      font-size: 0.72rem;
      display: block;
    }
    .leader :global(svg) {
      display: none;
    }
    .side > :global(svg) {
      width: 54px;
    }
    .team > span {
      font-size: 0.63rem;
    }
    .clock {
      font-size: 0.77rem;
    }
    .score {
      font-size: 1.55rem;
      gap: 4px;
    }
    .help :global(.cn-button) {
      width: 100%;
    }
  }
</style>
