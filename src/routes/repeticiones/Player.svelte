<script lang="ts">
  import { onDestroy } from 'svelte';
  import {
    ChevronLeft,
    ChevronRight,
    Flag,
    Layers,
    ListOrdered,
    MessageCircle,
    Pause,
    Play,
    RotateCcw,
    SkipBack,
    SkipForward,
    Trophy,
  } from '@lucide/svelte';
  import type { Replay } from '#lib/protocol.js';
  import { replayTimeline } from './replay.js';
  import ReplayTable from './ReplayTable.svelte';

  let { replay }: { replay: Replay } = $props();
  const timeline = $derived(replayTimeline(replay));
  const last = $derived(timeline.steps.length - 1);
  let current = $state(0);
  let speed = $state(1);
  let playing = $state(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const step = $derived(timeline.steps[current]);
  const hand = $derived(timeline.hands[step.hand]);
  const events = $derived(timeline.steps.slice(hand.first, hand.last + 1));
  const frame = $derived(replay.frames[current]);
  const progress = $derived((100 * current) / Math.max(1, last));
  const control = $derived(
    playing ? 'Pausar' : current === last ? 'Volver a reproducir' : 'Reproducir',
  );

  function pause() {
    playing = false;
    clearTimeout(timer);
  }

  function seek(index: number) {
    pause();
    current = Math.max(0, Math.min(last, index));
  }

  function goToHand(index: number) {
    const target = timeline.hands[index];
    if (target) seek(target.first);
  }

  function showStep(index: number) {
    seek(index);
    // The log sits below the table on phones. Only a deliberate selection
    // scrolls back to it, never a change made during automatic playback.
    document.getElementById('replay-player')?.scrollIntoView({ block: 'nearest' });
  }

  function schedule() {
    clearTimeout(timer);
    if (!playing || current >= last) {
      playing = false;
      return;
    }
    const duration = step.outcome || step.payouts.length ? 2600 : step.canto ? 1900 : 1400;
    timer = setTimeout(() => {
      current++;
      schedule();
    }, duration / speed);
  }

  function toggle() {
    if (playing) return pause();
    if (current === last) current = 0;
    playing = true;
    schedule();
  }

  function shortcuts(event: KeyboardEvent) {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest('input,select,textarea,[contenteditable]'))
      return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const delta = event.key === 'ArrowLeft' ? -1 : 1;
      if (event.shiftKey) goToHand(step.hand + delta);
      else seek(current + delta);
    } else if (
      event.key === ' ' &&
      !(target instanceof HTMLElement && target.closest('button,a'))
    ) {
      event.preventDefault();
      if (!event.repeat) toggle();
    }
  }

  // Keep the active step in view without moving the page or stealing focus.
  function follow(row: HTMLElement) {
    const list = row.parentElement;
    if (!list) return;
    const top = row.offsetTop - list.scrollTop;
    if (top < 0 || top + row.offsetHeight > list.clientHeight) {
      list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
    }
  }
  onDestroy(pause);
</script>

<svelte:window onkeydown={shortcuts} />
<svelte:document
  onvisibilitychange={() => {
    if (document.hidden) pause();
  }}
/>

<div class="studio">
  <section id="replay-player" class="player panel" aria-label="Reproductor de la partida">
    <ReplayTable {replay} {frame} {step} />
    <div class="caption" aria-live="polite" aria-atomic="true">
      <div class="badge">
        {#if step.outcome}<Trophy size={19} />
        {:else if step.canto}<MessageCircle size={19} />
        {:else}<Layers size={19} />{/if}
      </div>
      <div>
        <p class="speaker">{step.outcome || step.actor || 'Mano ' + frame.hand}</p>
        <p>
          {step.outcome && step.actor ? step.actor + ' · ' : ''}{step.caption}
        </p>
        {#if step.payouts.length}<p class="points">{step.payouts.join(' · ')}</p>{/if}
      </div>
    </div>
    <div class="transport">
      <div class="scrubber">
        <div class="rail" aria-hidden="true">
          <span style:width={progress + '%'}></span>
          {#each timeline.hands.slice(1) as marker (marker.first)}
            <i style:left={(100 * marker.first) / last + '%'}></i>
          {/each}
        </div>
        <input
          type="range"
          min="0"
          max={last}
          value={current}
          step="1"
          aria-label="Posición de la repetición"
          aria-valuetext={'Jugada ' + (current + 1) + ' de ' + (last + 1) + ', mano ' + frame.hand}
          oninput={(e) => seek(e.currentTarget.valueAsNumber)}
        />
      </div>
      <div class="buttons">
        <span class="position">
          <span>Jugada</span>
          {current + 1} / {last + 1}
        </span>
        <div class="cluster">
          <button
            onclick={() => goToHand(step.hand - 1)}
            disabled={step.hand === 0}
            aria-label="Mano anterior"
            title="Mano anterior (Mayús + ←)"
          >
            <SkipBack size={18} />
          </button>
          <button
            onclick={() => seek(current - 1)}
            disabled={current === 0}
            aria-label="Jugada anterior"
            title="Jugada anterior (←)"
          >
            <ChevronLeft size={24} />
          </button>
          <button class="play" onclick={toggle} aria-label={control} title={control + ' (Espacio)'}>
            {#if playing}<Pause size={21} fill="currentColor" />
            {:else if current === last}<RotateCcw size={23} />
            {:else}<Play size={21} fill="currentColor" />{/if}
          </button>
          <button
            onclick={() => seek(current + 1)}
            disabled={current === last}
            aria-label="Jugada siguiente"
            title="Jugada siguiente (→)"
          >
            <ChevronRight size={24} />
          </button>
          <button
            onclick={() => goToHand(step.hand + 1)}
            disabled={step.hand === timeline.hands.length - 1}
            aria-label="Mano siguiente"
            title="Mano siguiente (Mayús + →)"
          >
            <SkipForward size={18} />
          </button>
        </div>
        <select
          aria-label="Velocidad de reproducción"
          value={speed}
          onchange={(e) => {
            speed = Number(e.currentTarget.value);
            schedule();
          }}
        >
          {#each [0.5, 1, 1.5, 2, 3] as rate (rate)}
            <option value={rate}>{rate}×</option>
          {/each}
        </select>
      </div>
    </div>
  </section>

  <section class="panel ledger" aria-label="Registro de jugadas">
    <header>
      <h2><ListOrdered size={19} /> Jugadas</h2>
      <select
        aria-label="Saltar a una mano"
        value={step.hand}
        onchange={(e) => showStep(timeline.hands[Number(e.currentTarget.value)].first)}
      >
        {#each timeline.hands as item, i (item.first)}
          <option value={i}>Mano {item.number} de {timeline.hands.length}</option>
        {/each}
      </select>
    </header>
    <ol>
      {#each events as action (action.index)}
        {const selected = $derived(action.index === current)}
        <li {@attach selected ? follow : undefined}>
          <button
            class={{ selected }}
            aria-current={selected ? 'step' : undefined}
            onclick={() => showStep(action.index)}
          >
            <span class="number">
              {#if action.outcome}<Flag size={15} />
              {:else if action.canto}<MessageCircle size={15} />
              {:else}{action.index + 1}{/if}
            </span>
            <span class="line">
              <strong>{action.actor || 'Mano ' + frame.hand}</strong>
              <span>{action.caption}</span>
              {#if action.outcome}<b>{action.outcome}</b>{/if}
              {#if action.payouts.length}<span class="points">
                  {action.payouts.join(' · ')}
                </span>{/if}
            </span>
            {#if selected}<Play size={14} fill="currentColor" />{/if}
          </button>
        </li>
      {/each}
    </ol>
  </section>
</div>

<style>
  .studio {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 312px;
    gap: 18px;
  }
  .panel {
    border-radius: 16px;
    border: 1px solid var(--border);
    min-width: 0;
    overflow: hidden;
    background: var(--surface);
  }
  .player {
    container-type: inline-size;
  }
  .caption {
    display: flex;
    padding: 12px 20px;
    gap: 12px;
    align-items: center;
    background: #14251d;
    line-height: 1.4;
    color: #dcebe0;
    font-size: 0.91rem;
    font-weight: 650;
    overflow-wrap: anywhere;
    min-height: 76px;
  }
  .badge {
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: #3b3b24;
    color: #f9d393;
    width: 36px;
    height: 36px;
    flex: none;
  }
  .speaker {
    color: #fcd482;
    font-size: 0.84rem;
    font-weight: 800;
  }
  .points {
    color: #a9e9c3;
    font-size: 0.79rem;
    font-weight: 700;
  }
  .transport {
    container-type: inline-size;
    padding: 2px 20px 15px;
  }
  .scrubber {
    position: relative;
    display: grid;
    align-items: center;
    height: 36px;
  }
  .rail {
    position: absolute;
    inset-inline: 9px;
    height: 5px;
    border-radius: 6px;
    background: #455449;
    pointer-events: none;
  }
  .rail span {
    height: 100%;
    display: block;
    border-radius: inherit;
    background: #eacd85;
  }
  .rail i {
    position: absolute;
    height: 11px;
    width: 2px;
    top: -3px;
    background: #b2c5b6;
    border-radius: 2px;
  }
  input {
    appearance: none;
    width: 100%;
    cursor: pointer;
    height: 36px;
    background: transparent;
    position: relative;
    margin: 0;
  }
  input::-webkit-slider-thumb {
    appearance: none;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: #ffdb8b;
    box-shadow: 0 0 0 3px #393422;
  }
  input::-moz-range-thumb {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: #ffdb8b;
    border: 0;
    box-shadow: 0 0 0 3px #393422;
  }
  .buttons {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
  }
  .position {
    font-size: 0.82rem;
    color: #c2cfc5;
    font-weight: 700;
    white-space: nowrap;
  }
  .cluster,
  header,
  h2 {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  button,
  select {
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.35;
    cursor: default;
  }
  .cluster button {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    color: #dfe9e1;
  }
  .cluster button:enabled:hover {
    background: var(--accent);
  }
  .cluster .play {
    width: 50px;
    height: 50px;
    background: #ffda86;
    color: #302813;
  }
  .cluster .play:enabled:hover {
    background: #ffe7b4;
  }
  select {
    justify-self: end;
    padding: 7px 9px;
    min-height: 40px;
    border-radius: 9px;
    background: #25322b;
    color: #dceadd;
    border: 1px solid #435247;
    font-size: 0.86rem;
    font-weight: 700;
  }
  .ledger {
    display: flex;
    flex-direction: column;
  }
  header {
    justify-content: space-between;
    padding: 14px 16px;
    border-bottom: 1px solid var(--border);
  }
  h2 {
    font-size: 1rem;
    font-weight: 800;
    gap: 8px;
  }
  h2 :global(svg) {
    color: #e0c17d;
  }
  ol {
    position: relative;
    flex: 1 1 0;
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: thin;
    padding: 7px;
    scrollbar-color: #5e7867 var(--surface);
  }
  li + li {
    border-top: 1px solid #35423a85;
  }
  li button {
    display: flex;
    align-items: center;
    width: 100%;
    padding: 10px 8px;
    gap: 10px;
    text-align: left;
    border-radius: 10px;
    color: #b6c2b9;
  }
  li button:hover {
    background: #24342a;
  }
  .number {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    flex: none;
    background: #26312b;
    color: #b5c9bd;
    border-radius: 50%;
    font-size: 0.78rem;
    font-weight: 750;
  }
  .line {
    flex: 1;
    display: grid;
    gap: 2px;
    font-size: 0.8rem;
    overflow-wrap: anywhere;
  }
  .line strong {
    color: #e1ece3;
    font-size: 0.92rem;
  }
  .line b {
    color: #f9d38a;
  }
  .selected,
  .selected:hover {
    background: #273d30;
    box-shadow: inset 0 0 0 1px #557c60;
    color: #e5f8ea;
  }
  .selected .number {
    color: #262313;
    background: #f6d080;
  }
  .selected > :global(svg) {
    flex: none;
    color: #f6d080;
  }
  @media (max-width: 850px) {
    .studio {
      grid-template-columns: minmax(0, 1fr);
      gap: 14px;
    }
    ol {
      flex: auto;
      max-height: 350px;
    }
  }
  @container (max-width:500px) {
    .transport {
      padding: 0 12px 10px;
    }
    .buttons {
      gap: 3px;
    }
    .cluster {
      gap: 0;
    }
    .position span {
      display: none;
    }
    .position {
      font-size: 0.76rem;
    }
    .cluster .play {
      width: 44px;
      height: 44px;
    }
    select {
      font-size: 0.8rem;
      padding-inline: 5px;
    }
    .caption {
      padding: 10px 13px;
      min-height: 64px;
      font-size: 0.84rem;
    }
    .badge {
      width: 32px;
      height: 32px;
    }
  }
  @container (max-width:350px) {
    .cluster {
      grid-area: 1/1/2/-1;
      justify-self: center;
    }
    .position {
      grid-area: 2/1/3/3;
    }
    .position span {
      display: inline;
    }
    select {
      grid-area: 2/3;
      min-height: 36px;
    }
  }
  @media (max-height: 500px) and (min-width: 560px) {
    .studio {
      grid-template-columns: minmax(0, 1fr);
    }
    .player {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 244px;
      grid-template-rows: 1fr auto;
    }
    .caption {
      padding: 10px;
      font-size: 0.82rem;
    }
    .badge {
      display: none;
    }
    .transport {
      padding: 0 10px 10px;
    }
    ol {
      flex: auto;
      max-height: 280px;
    }
  }
</style>
