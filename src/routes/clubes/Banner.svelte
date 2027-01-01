<script lang="ts">
  import { LockKeyhole, Users } from '@lucide/svelte';
  import type { Club } from './club.js';
  import Crest from './Crest.svelte';
  let { club, crestId }: { club?: Club; crestId?: string } = $props();
</script>

<section class={['banner', { specific: club }]}>
  <div class="title">
    {#if club}
      <div class="eyebrow">
        {#if club.private}<LockKeyhole size={15} /> Club privado{:else}<Users size={16} /> Club público{/if}
        · {club.tag}
      </div>
      <h1>{club.name}</h1>
      <p>
        Capitán <strong>{club.owner}</strong>
      </p>
    {:else}
      <div class="eyebrow"><Users size={16} /> Competencia semanal</div>
      <h1>Clubes</h1>
      <p>Arma tu equipo y suma victorias para tu escudo.</p>
    {/if}
  </div>
  <div class="art" aria-hidden="true">
    {#if club}
      <div class="central"><Crest {...club} id={crestId} size={142} /></div>
    {:else}
      <div class="left"><Crest color="ruby" symbol="swords" tag="SUR" size={114} /></div>
      <div class="right"><Crest color="ocean" symbol="sun" tag="SOL" size={114} /></div>
      <div class="central"><Crest color="jade" symbol="crown" tag="AV" size={142} /></div>
    {/if}
  </div>
</section>

<style>
  .banner {
    position: relative;
    overflow: hidden;
    isolation: isolate;
    border-radius: 16px;
    border: 1px solid #405a48;
    box-shadow:
      inset 0 0 0 5px #0b1f1680,
      inset 0 0 0 6px #bcd5b025;
    padding: clamp(22px, 3.5vw, 36px);
    display: flex;
    align-items: center;
    min-height: 182px;
    background:
      repeating-linear-gradient(115deg, #e7ffb805 0 1px, transparent 1px 5px),
      radial-gradient(ellipse 48% 140% at 79% 50%, #456749, transparent), #132d24;
    color: #fff6dd;
  }
  .title {
    max-width: 62%;
    overflow-wrap: anywhere;
  }
  .eyebrow {
    display: flex;
    align-items: center;
    gap: 7px;
    color: #ffda90;
  }
  h1 {
    font-size: clamp(2.1rem, 5vw, 3.25rem);
    font-weight: 950;
    line-height: 1.08;
    letter-spacing: -0.045em;
    margin: 0.2em 0 0.22em;
  }
  p {
    color: #d6e8d5;
    font-weight: 600;
  }
  .art {
    display: grid;
    place-items: center;
    position: absolute;
    right: 21%;
    top: 50%;
    transform: translate(50%, -50%);
    z-index: -1;
  }
  .art::before {
    content: '';
    position: absolute;
    width: 550px;
    aspect-ratio: 1;
    background: repeating-conic-gradient(#faff9c0c 0deg 10deg, transparent 10deg 20deg);
    mask-image: radial-gradient(closest-side, black 20%, transparent 95%);
    z-index: -1;
  }
  .art div {
    grid-area: 1/1;
    filter: drop-shadow(0 6px 7px #0d211e88);
  }
  .left {
    transform: translateX(-78%) rotate(-18deg);
  }
  .right {
    transform: translateX(78%) rotate(18deg);
  }
  @media (max-width: 860px) {
    .art {
      transform: translate(50%, -50%) scale(0.75);
      right: 22%;
    }
    .banner {
      min-height: 160px;
    }
    .title {
      max-width: 57%;
    }
  }
  @media (max-width: 640px) {
    .art {
      transform: translate(50%, -50%) scale(0.53);
      right: 23%;
      width: 142px;
    }
    .title {
      max-width: 58%;
    }
    .eyebrow {
      font-size: 0.61rem;
      letter-spacing: 0.08em;
      gap: 4px;
    }
    .eyebrow :global(svg) {
      display: none;
    }
    p {
      font-size: 0.84rem;
    }
    .banner {
      min-height: 136px;
    }
    .specific .art {
      transform: translate(50%, -50%) scale(0.7);
      right: 19%;
    }
    .specific .title {
      max-width: 68%;
    }
    .specific h1 {
      font-size: 1.75rem;
    }
  }
  @media (max-width: 430px) {
    .banner {
      padding: 18px;
    }
    .art {
      transform: translate(50%, -50%) scale(0.4);
      right: 24%;
    }
    .specific .art {
      transform: translate(50%, -50%) scale(0.56);
    }
  }
  @media (max-width: 350px) {
    .art {
      transform: translate(50%, -50%) scale(0.33);
    }
  }
</style>
