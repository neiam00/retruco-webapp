<script module lang="ts">
  import { Avatar, Style } from '@dicebear/core';
  import definition from '@dicebear/styles/bottts.json' with { type: 'json' };

  // Validate the shared, immutable style once rather than for every player.
  const bottts = new Style(definition);
  export function avatarURL(name: string, size = 80) {
    return new Avatar(bottts, { seed: name, size }).toDataUri();
  }
</script>

<script lang="ts">
  import SeasonMark from './SeasonMark.svelte';
  import type { Emblem } from '#lib/protocol.js';
  import { edition } from '#lib/season-art.js';
  let { name, size = 40, emblem }: { name: string; size?: number; emblem?: Emblem } = $props();
  let src = $derived(avatarURL(name));
</script>

{#if emblem}
  <span class="adorned" style:--metal={edition(emblem).metal} style:--glow={edition(emblem).light}>
    <img {src} alt="" width={size} height={size} class="avatar" />
    <span class="pin"><SeasonMark {emblem} size={Math.round(size * 0.54)} /></span>
  </span>
{:else}
  <img {src} alt="" width={size} height={size} class="avatar" />
{/if}

<style>
  .adorned {
    display: inline-flex;
    position: relative;
    flex: none;
    border-radius: 100%;
    box-shadow:
      0 0 0 2px var(--metal),
      0 0 0 4px #112522,
      0 0 14px color-mix(in srgb, var(--glow) 55%, transparent);
  }
  .pin {
    position: absolute;
    bottom: -13%;
    right: -15%;
    line-height: 0;
  }
  .avatar {
    border-radius: 50%;
    background: #eee9d8;
    padding: 3px;
    flex-shrink: 0;
  }
</style>
