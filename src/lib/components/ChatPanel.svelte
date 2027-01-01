<script lang="ts">
  import { onDestroy } from 'svelte';
  import { Clock3, Send, Smile, X } from '@lucide/svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { Label } from '#lib/components/ui/label/index.js';
  import { signals } from '#lib/signal-options.js';
  import type { Snapshot } from '#lib/protocol.js';

  let {
    snapshot,
    connected,
    onmessage,
  }: {
    snapshot: Snapshot;
    connected: boolean;
    onmessage: (message: string) => void;
  } = $props();

  let message = $state('');
  const reactions = [
    ['👋', '¡Épale!'],
    ['🔥', '¡Qué mano!'],
    ['👏', '¡Qué nivel!'],
    ['😅', '¡Qué susto!'],
    ['🤝', '¡De una!'],
    ['🃏', '¡Otra, pues!'],
  ];
  let trayOpen = $state(false);
  let cooling = $state(false);
  let trigger = $state<HTMLButtonElement | null>(null);
  let cooldown: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => clearTimeout(cooldown));

  function closeTray() {
    trayOpen = false;
    trigger?.focus({ preventScroll: true });
  }

  function react(emoji: string, phrase: string) {
    if (!connected || cooling || !trayOpen) return;
    onmessage(emoji + ' ' + phrase);
    cooling = true;
    cooldown = setTimeout(() => (cooling = false), 2000);
    closeTray();
  }

  function seatName(seat: number) {
    return snapshot.seats[seat]?.name ?? 'Esperando…';
  }

  function sendChat(event: SubmitEvent) {
    event.preventDefault();
    if (!connected || !message.trim()) return;
    onmessage(message);
    message = '';
  }
</script>

<svelte:document
  onkeydown={(event) => {
    if (event.key === 'Escape' && trayOpen && connected) {
      event.preventDefault();
      closeTray();
    }
  }}
/>

<aside class="chat-panel">
  <div class="chat-heading">
    <h2>Entre panas</h2>
    <Button
      bind:ref={trigger}
      variant="ghost"
      aria-label="Reacciones rápidas"
      title="Reacciones rápidas"
      aria-expanded={trayOpen && connected}
      aria-disabled={cooling}
      disabled={!connected}
      onclick={() => {
        if (!cooling) trayOpen = !trayOpen;
      }}
    >
      {#if cooling}<Clock3 />Espera 2 s
      {:else if trayOpen && connected}<X />Cerrar
      {:else}<Smile />Reacciones{/if}
    </Button>
  </div>
  {#if trayOpen && connected}
    <div class="reactions" role="group" aria-label="Enviar una reacción a la mesa">
      {#each reactions as [emoji, phrase] (phrase)}
        <Button variant="secondary" onclick={() => react(emoji, phrase)}>
          <span aria-hidden="true">{emoji}</span>
          {phrase}
        </Button>
      {/each}
    </div>
  {/if}
  <div class="chat-messages" role="log" aria-label="Chat de la mesa" aria-live="polite">
    {#if !snapshot.chat.length}
      <p class="chat-empty">
        Rompe el hielo.
        <br />
        Un «¿quién reparte?» nunca falla.
      </p>
    {/if}

    {#each snapshot.chat as chat (chat.id)}
      <div class="chat-message">
        <strong>{chat.name}{chat.spectator ? ' · mirando' : ''}</strong>
        <p>{chat.text}</p>
      </div>
    {/each}
  </div>
  {#if snapshot.signals.length}
    <div class="signal-log" aria-live="polite">
      {#each snapshot.signals.slice(-3) as item (item.id)}
        <p>
          {seatName(item.seat)}: {signals.find((s) => s.kind === item.kind)?.label}
        </p>
      {/each}
    </div>
  {/if}

  <form class="chat-form" onsubmit={sendChat}>
    <Label for="chat-message" class="sr-only">Mensaje</Label><Input
      id="chat-message"
      bind:value={message}
      maxlength={500}
      placeholder="Di algo…"
      disabled={!connected}
      onfocus={() => (trayOpen = false)}
    /><Button
      type="submit"
      size="icon"
      aria-label="Enviar mensaje"
      disabled={!connected || !message.trim()}
    >
      <Send />
    </Button>
  </form>
</aside>

<style>
  .chat-panel {
    align-self: start;
    background: #172e27;
    color: #eff1e2;
    border: 1px solid var(--border);
    border-radius: 12px;
    display: flex;
    flex-direction: column;
    height: 390px;
    max-height: var(--chat-max-height, calc(100dvh - 80px));
    overflow: hidden;
    container-type: size;
  }
  .chat-heading {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
    padding: 6px 8px 6px 14px;
    border-bottom: 1px solid var(--border);
  }
  .chat-heading h2 {
    font-size: 1.05rem;
  }
  .chat-heading :global(button) {
    color: #f5ce83;
    padding-inline: 8px;
    gap: 5px;
    font-size: 0.8rem;
  }
  .chat-heading :global(button[aria-expanded='true']) {
    background: #29473a;
  }
  .reactions {
    flex-shrink: 0;
    display: grid;
    gap: 4px;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: 6px 8px;
    background: #10251f;
    border-bottom: 1px solid var(--border);
  }
  .reactions :global(button) {
    color: #edf0ec;
    background: #234135;
    font-size: 0.81rem;
    padding-inline: 8px;
    gap: 6px;
  }
  .reactions :global(button:hover) {
    background: #355747;
  }
  .reactions span {
    font-size: 1rem;
  }
  .chat-messages {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 12px 16px;
    display: flex;
    flex-direction: column;
    gap: 17px;
  }
  .chat-empty {
    color: #929782;
    text-align: center;
    font-size: 0.8rem;
    line-height: 1.8;
    margin-block: auto;
  }
  .chat-message strong {
    font-size: 0.7rem;
    overflow-wrap: anywhere;
  }
  .chat-message p {
    font-size: 0.82rem;
    line-height: 1.6;
    overflow-wrap: anywhere;
    margin-top: 4px;
    color: #bbcbb8;
  }
  .chat-form {
    flex-shrink: 0;
    display: flex;
    gap: 8px;
    padding: 12px;
    border-top: 1px solid var(--border);
  }
  .chat-form :global(input) {
    min-width: 0;
    font-size: 16px;
  }
  .signal-log {
    flex-shrink: 0;
    max-height: 18%;
    overflow-y: auto;
    overflow-wrap: anywhere;
    padding: 6px 12px;
    font-size: 0.7rem;
    color: #bbcbb8;
    background: #233e30;
  }
  @container (max-height: 360px) {
    .reactions {
      display: flex;
      overflow-x: auto;
      overscroll-behavior-x: contain;
      scrollbar-width: thin;
    }
    .chat-form {
      padding: 6px 8px;
    }
    .chat-heading {
      padding-block: 2px;
    }
    .chat-messages {
      padding: 6px 12px;
    }
    .signal-log {
      max-height: 12%;
    }
  }
  @media (max-width: 760px) {
    .chat-panel {
      height: 330px;
    }
  }
</style>
