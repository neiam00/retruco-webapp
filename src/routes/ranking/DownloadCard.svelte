<script lang="ts">
  import { Download } from '@lucide/svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import type { Leaderboard, Standing } from '#lib/protocol.js';

  let {
    player,
    board,
    mode = 'General',
  }: { player: Standing; board: Leaderboard; mode?: string } = $props();
  let busy = $state(false);
  let failed = $state(false);

  async function download() {
    if (busy) return;
    busy = true;
    failed = false;
    try {
      const { trophyCard } = await import('./trophy-card.js');
      const url = URL.createObjectURL(await trophyCard(player, board, mode));
      const link = document.createElement('a');
      link.href = url;
      link.download =
        'retruco-' +
        player.name +
        '-' +
        board.start.slice(0, 10) +
        '-' +
        mode.replaceAll(' ', '') +
        '.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      failed = true;
    } finally {
      busy = false;
    }
  }
</script>

<Button disabled={busy} onclick={download} class="w-full">
  <Download />{busy ? 'Preparando ficha…' : 'Descargar mi ficha'}
</Button>
{#if failed}
  <p class="error mt-2" role="alert">No pudimos preparar tu ficha. Vuelve a intentarlo.</p>
{/if}
