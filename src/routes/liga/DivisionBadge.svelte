<script lang="ts">
  import { colors } from './league.js';
  let { division = '', size = 36 }: { division?: string; size?: number } = $props();
  const tone = $derived(colors[division] ?? '#8ba298');
  const tier = $derived(Object.keys(colors).indexOf(division));
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 100 100"
  aria-hidden="true"
  style:color={tone}
  fill="none"
>
  {#if tier >= 2}
    <path d="M25 27 2 18l7 23 18 9m48-23 23-9-7 23-18 9" fill="currentColor" />
    <path d="m5 28 19 10m71-10L76 38" stroke="#172d28" stroke-width="3" />
  {/if}
  <path
    d="m50 7 35 14v23q0 29-35 49Q15 73 15 44V21z"
    fill="#101f21"
    stroke="#102221"
    stroke-width="5"
  />
  <path d="m50 7 35 14v23q0 29-35 49Q15 73 15 44V21z" fill="currentColor" />
  <path d="M50 7v86Q15 73 15 44V21z" fill="white" opacity=".26" />
  <path d="M50 93V48l35-27v23q0 29-35 49" fill="#061313" opacity=".32" />
  <path d="m50 15 28 11v18q0 24-28 40Q22 68 22 44V26z" fill="#152524" />
  <path d="m50 18 25 10v16q0 21-25 36Q25 65 25 44V28z" fill="currentColor" opacity=".14" />
  {#if tier === 4}
    <path d="m30 34 12 8 8-16 8 16 12-8-5 23H35zm6 27h28v4H36z" fill="currentColor" />
    <path d="m50 42 5 7-5 6-5-6z" fill="#35204a" />
  {:else if tier === 3}
    <path d="M29 43 40 30h20l11 13-21 22z" fill="currentColor" />
    <path d="M30 43h40M40 30l10 35 10-35" stroke="#173639" stroke-width="3" />
  {:else if tier >= 0}
    <path d="m50 26 6 12 14 2-10 10 3 13-13-6-13 6 3-13-10-10 14-2z" fill="currentColor" />
    <path d="M50 26v21l-20-7 14-2zm0 21 13 16-13-6z" fill="white" opacity=".4" />
  {:else}
    <path d="M36 46h28" stroke="currentColor" stroke-width="7" stroke-linecap="round" />
  {/if}
  <path d="M43 69l7 4 7-4" stroke="currentColor" stroke-width="3" />
</svg>

<style>
  svg {
    display: block;
    flex: none;
    filter: drop-shadow(0 2px 2px #0005);
  }
</style>
