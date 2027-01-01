<script lang="ts">
  import { artURL, edition } from '#lib/season-art.js';
  import type { Emblem } from '#lib/protocol.js';
  let { emblem, size = 22 }: { emblem: Emblem; size?: number } = $props();
  const art = $derived(edition(emblem));
  const label = $derived(`${art.title} · ${art.grade} · ${emblem.season}`);
</script>

<img
  src={artURL(emblem)}
  alt={label}
  title={label}
  width={size}
  height={size}
  class="season-mark"
/>

<style>
  .season-mark {
    display: inline-block;
    flex: none;
    vertical-align: middle;
    filter: drop-shadow(0 1px 2px #0009);
  }
</style>
