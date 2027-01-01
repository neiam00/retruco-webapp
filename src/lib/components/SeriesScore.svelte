<script lang="ts">
  import { Swords, Trophy } from '@lucide/svelte';
  import type { Snapshot } from '#lib/protocol.js';
  import { teamLabel } from '#lib/team-labels.js';

  let {
    series,
    viewer,
  }: {
    series: NonNullable<Snapshot['series']>;
    viewer: number;
  } = $props();
  const target = $derived(Math.floor(series.bestOf / 2) + 1);
</script>

<div class="series-score" role="group" aria-label="Marcador de la serie">
  {#each series.wins as wins, team (team)}
    {#if team === 1}
      <span class="format">
        {#if series.wins.includes(target)}<Trophy size={14} />{:else}<Swords size={14} />{/if}
        Al mejor de {series.bestOf}
      </span>
    {/if}
    <span class={['team', { champion: wins === target }]}>
      <span class="label">{teamLabel(team, viewer)}</span>
      <span class="tally">
        <strong>{wins}</strong>
        <span class="sr-only">{wins === 1 ? 'victoria' : 'victorias'}</span>
        {#each Array.from({ length: target }, (_, i) => i) as stone (stone)}
          <span class={['stone', { earned: stone < wins }]} aria-hidden="true"></span>
        {/each}
      </span>
    </span>
  {/each}
</div>

<style>
  .series-score {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 3px;
    margin-inline: auto;
    width: min(100%, 330px);
    padding-block: 4px;
    font-size: 11px;
    line-height: 1.2;
    color: #d1e9dd;
  }
  .team {
    display: grid;
    justify-items: center;
  }
  .label {
    font-weight: 650;
  }
  .format,
  .tally {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
  }
  .format,
  .champion {
    color: #ffd170;
    font-weight: 800;
  }
  .tally strong {
    font-size: 15px;
    font-weight: 850;
    margin-right: 2px;
  }
  .stone {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    border: 1px solid currentColor;
    opacity: 0.55;
  }
  .stone.earned {
    background: currentColor;
    opacity: 1;
    box-shadow: inset 0 -2px #09261f55;
  }
</style>
