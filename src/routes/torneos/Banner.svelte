<script lang="ts">
  import { Download, Swords } from '@lucide/svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import cup from '#lib/effects/copa.svg?url';
  import PaperBurst from '#lib/components/PaperBurst.svelte';
  import { championCard, statusLabel, winners, type Tournament } from './tournament.js';

  let { tournament, name }: { tournament?: Tournament; name?: string } = $props();
  const champions = $derived(tournament ? winners(tournament) : []);
  const won = $derived(name && champions.includes(name));
  let downloading = $state(false);
  let failed = $state(false);

  async function download() {
    if (!tournament || !name || downloading) return;
    const card = championCard(tournament, name);
    if (!card) return;
    downloading = true;
    failed = false;
    try {
      const { drawCup } = await import('./draw-cup.js');
      const url = URL.createObjectURL(await drawCup(card));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'retruco-copa-' + name + '.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      failed = true;
    } finally {
      downloading = false;
    }
  }
</script>

<section class={['banner', { crowned: champions.length }]}>
  {#if champions.length}
    <PaperBurst grand={false} />
  {/if}
  <div class="headlines">
    <div class="eyebrow">
      {#if tournament}
        <span class={['dot', { active: tournament.status === 'playing' }]}></span>
        {statusLabel[tournament.status]} · {tournament.size}
        {tournament.teamSize === 2 ? 'duplas' : 'jugadores'}
      {:else}
        <Swords size={16} /> Eliminación directa
      {/if}
    </div>
    <h1>{tournament?.title ?? 'Torneos'}</h1>
    {#if champions.length}
      <p class="champion" role="status">
        {#if champions.length === 2}
          ¡{champions.join(' y ')} se llevan la copa!
        {:else}
          {won ? '¡Ganaste el torneo!' : `¡${champions[0]} se lleva la copa!`}
        {/if}
      </p>
      {#if won}
        <Button class="mt-3" disabled={downloading} onclick={download}>
          <Download />{downloading ? 'Preparando…' : 'Descargar mi copa'}
        </Button>
        {#if failed}<p role="alert">No pudimos preparar la imagen. Inténtalo de nuevo.</p>{/if}
      {/if}
    {:else if tournament}
      <p>
        Organiza <strong>{tournament.host}</strong>
      </p>
    {:else}
      <p>Juega mano a mano o en dupla. Cada victoria te acerca a la copa.</p>
    {/if}
  </div>
  <div class="crest" aria-hidden="true">
    <svg
      viewBox="0 0 360 144"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linejoin="round"
    >
      {#each [false, true] as mirror (mirror)}
        <g transform={mirror ? 'translate(360 0) scale(-1 1)' : undefined}>
          <path d="M10 13h30v36H10m0 46h30v36H10M40 31h30v82H40m30-41h35" opacity=".68" />
          {#each [13, 49, 95, 131] as y (y)}
            <circle cx="8" cy={y} r="5" fill="#25462f" />
          {/each}
          {#each [31, 113] as y (y)}
            <path d={`M40 ${y - 5}l5 5-5 5-5-5Z`} fill="currentColor" />
          {/each}
          <circle cx="70" cy="72" r="5" fill="currentColor" />
        </g>
      {/each}
    </svg>
    <img src={cup} width="248" height="154" alt="" />
  </div>
</section>

<style>
  .banner {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    padding: clamp(24px, 4vw, 40px);
    background:
      repeating-linear-gradient(115deg, #e7ffb805 0 1px, transparent 1px 5px),
      radial-gradient(ellipse 52% 140% at 78% 50%, #456749, transparent), #132d24;
    border-radius: 16px;
    border: 1px solid #405a48;
    box-shadow:
      inset 0 0 0 5px #0b1f1680,
      inset 0 0 0 6px #bcd5b025;
  }
  .crowned {
    border-color: #ae8e4e;
    box-shadow:
      inset 0 0 0 5px #0b1f1680,
      inset 0 0 0 6px #ffde8d6b;
  }
  .headlines {
    position: relative;
    max-width: 58%;
    overflow-wrap: anywhere;
  }
  .eyebrow {
    display: flex;
    gap: 8px;
    align-items: center;
    color: #f9d493;
  }
  .dot {
    flex: none;
    width: 7px;
    height: 7px;
    background: currentColor;
    border-radius: 100%;
  }
  .active {
    background: #98f7a4;
    box-shadow: 0 0 0 4px #609e6c44;
  }
  h1 {
    margin: 8px 0;
    font-weight: 850;
    letter-spacing: -0.04em;
    line-height: 1.1;
    font-size: clamp(2rem, 4vw, 2.75rem);
    color: #fff6df;
  }
  p {
    line-height: 1.45;
    color: #d2e5d7;
  }
  .champion {
    color: #ffe5a5;
    font-size: 1.15rem;
    font-weight: 750;
  }
  .crest {
    position: absolute;
    z-index: -1;
    top: 50%;
    right: 5%;
    transform: translateY(-50%);
    width: 35%;
    color: #ffdc89;
  }
  .crest::before {
    content: '';
    position: absolute;
    inset: -120% -60%;
    background: repeating-conic-gradient(from 3deg, #ffea9c18 0deg 6deg, transparent 6deg 16deg);
    mask-image: radial-gradient(ellipse, black 15%, transparent 68%);
  }
  .crest img {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 57%;
    transform: translate(-50%, -50%);
    filter: drop-shadow(0 7px 2px #0c1e1760);
  }
  @media (max-width: 620px) {
    .headlines :global(.cn-button) {
      font-size: 0.8rem;
      padding-inline: 8px;
    }
    .banner {
      padding: 20px;
    }
    .headlines {
      max-width: 69%;
    }
    .crest {
      width: 31%;
      right: 4%;
    }
    .crest svg {
      visibility: hidden;
    }
    .crest img {
      width: 100%;
    }
    h1 {
      font-size: clamp(1.45rem, 7.2vw, 2rem);
    }
    p,
    .champion {
      font-size: 0.87rem;
    }
    .eyebrow {
      font-size: 0.625rem;
      letter-spacing: 0.09em;
      gap: 6px;
    }
  }
</style>
