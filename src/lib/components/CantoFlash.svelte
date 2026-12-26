<script lang="ts">
  import type { TableCue } from '#lib/table3d/presentation.js';

  let { cue, immersive = false }: { cue: TableCue; immersive?: boolean } = $props();
</script>

{#key cue}
  <div
    class={[
      'callout',
      cue.tone,
      { immersive, long: cue.label.length > 13, phrase: cue.label.length > 23 },
    ]}
    role="status"
    aria-atomic="true"
  >
    <div class="print">
      {#if cue.tone !== 'signal'}
        <svg
          class="rays"
          viewBox="0 0 320 100"
          preserveAspectRatio="none"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            d="M58 48 10 21l35 8zm1 13L0 55l37 18zm2 10L15 94l35-6zm-5-40L35 5l21 12zM262 48l48-27-35 8zm-1 13 59-6-37 18zm-2 10 46 23-35-6zm5-40 21-26-21 12z"
          />
          <path d="M22 37l4 5-4 5-4-5zm277 0 4 5-4 5-4-5zM59 97l-12 2 11-6zm200-5 15 7-15-2z" />
        </svg>
      {/if}
      <strong>{cue.name}</strong>
      <span>{cue.label}</span>
    </div>
  </div>
{/key}

<style>
  .callout {
    --paper: #ffd361;
    --ink: #2a2014;
    --edge: #fff0b0;
    --angle: -3deg;
    position: absolute;
    z-index: 8;
    pointer-events: none;
    user-select: none;
    left: 50%;
    top: 7%;
    width: max-content;
    max-width: min(72%, 390px);
    transform: translateX(-50%);
    text-align: center;
    font-size: clamp(24px, 3.2vw, 42px);
    line-height: 1;
  }
  .immersive {
    top: calc(var(--view-top) + 12px);
  }
  .truco {
    --paper: #ba3324;
    --ink: #fff5d1;
    --edge: #ffc85a;
  }
  .accept {
    --paper: #7ce4bc;
    --ink: #092f27;
    --edge: #e2ffdd;
    --angle: 2deg;
  }
  .decline {
    --paper: #3a2b2d;
    --ink: #ffe6d7;
    --edge: #ff9573;
    --angle: 2deg;
  }
  .decline,
  .accept {
    font-size: clamp(21px, 2.5vw, 33px);
  }
  .long {
    font-size: clamp(17px, 2.1vw, 29px);
  }
  .phrase {
    font-size: clamp(14px, 1.65vw, 22px);
  }
  .print {
    position: relative;
    isolation: isolate;
    transform: rotate(var(--angle));
    display: grid;
    justify-items: center;
    filter: drop-shadow(0 3px 0 #221917) drop-shadow(0 4px 6px #071b1973);
  }
  .rays {
    color: #ffcb55;
    position: absolute;
    inset: 0 -22%;
    width: 144%;
    height: 113%;
    z-index: -1;
  }
  strong {
    color: #fff3cc;
    background: #152521;
    border: 1px solid #f7cf72;
    border-radius: 6px;
    padding: 4px 14px;
    position: relative;
    z-index: 1;
    font-size: clamp(12px, 1.2vw, 16px);
    font-weight: 650;
    white-space: nowrap;
    text-overflow: ellipsis;
    max-width: min(50vw, 240px);
    overflow: hidden;
  }
  span {
    display: block;
    position: relative;
    margin-top: -6px;
    min-width: 4.7em;
    padding: 0.35em 0.7em 0.24em;
    background: var(--paper);
    color: var(--ink);
    border: 2px solid var(--edge);
    border-radius: 8px;
    box-shadow:
      inset 0 0 0 2px var(--paper),
      inset 0 0 0 3px #fffae657;
    text-transform: uppercase;
    letter-spacing: 0.005em;
    font-weight: 800;
    font-style: italic;
    text-wrap: balance;
    overflow-wrap: anywhere;
  }
  .truco span {
    text-shadow: 0 1px 1px #6e21178c;
  }
  .truco span::before {
    content: '¡';
  }
  .truco span::after {
    content: '!';
  }
  .signal {
    font-size: 16px;
    --angle: 0deg;
    --paper: #153632;
    --ink: #fff3cc;
  }
  .signal span {
    font-size: 14px;
    text-transform: none;
    font-style: normal;
    padding: 10px 14px 5px;
  }
  @container (min-width: 901px) {
    .callout:not(.immersive) {
      left: auto;
      right: 7%;
      top: 9%;
      transform: none;
      max-width: min(27%, 385px);
    }
    .callout:not(.immersive) .rays {
      width: 134%;
      inset-inline: -17%;
    }
  }
  @container (max-width: 900px) {
    .callout:not(.immersive) {
      top: 50px;
      font-size: 18px;
      max-width: 176px;
    }
    .callout:not(.immersive) strong {
      font-size: 11px;
      padding: 2px 10px;
      max-width: 155px;
    }
    .callout:not(.immersive) span {
      margin-top: -3px;
      padding: 5px 10px 3px;
    }
    .callout.long:not(.immersive) {
      font-size: 13px;
    }
    .callout.phrase:not(.immersive) {
      font-size: 11px;
    }
  }
  @media (max-width: 790px) {
    .immersive {
      top: calc(var(--view-top) + 118px);
    }
  }
  @media (max-width: 560px) and (min-height: 785px) {
    .immersive {
      top: calc(var(--view-top) + 22dvh);
    }
  }
  @media (max-width: 370px) and (max-height: 650px) {
    .immersive {
      top: calc(var(--view-top) + 94px);
      font-size: 21px;
    }
    .immersive.long {
      font-size: 14px;
    }
  }
  @media (max-height: 520px) {
    .callout {
      font-size: 20px;
      top: 4px;
    }
    .long {
      font-size: 15px;
    }
    .immersive {
      top: var(--view-top);
      max-width: 36%;
    }
    .print {
      filter: drop-shadow(0 2px 0 #221917);
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .print {
      animation:
        call-in 310ms cubic-bezier(0.2, 0.84, 0.19, 1) both,
        call-out 150ms 1.44s ease-in forwards;
    }
    .rays {
      animation: fan-out 380ms ease-out both;
    }
    @keyframes call-in {
      0% {
        opacity: 0;
        transform: rotate(-10deg) scale(0.62);
      }
      58% {
        opacity: 1;
        transform: rotate(var(--angle)) scale(1.09);
      }
      100% {
        opacity: 1;
        transform: rotate(var(--angle)) scale(1);
      }
    }
    @keyframes fan-out {
      from {
        opacity: 0;
        transform: scale(0.64);
      }
      to {
        opacity: 1;
        transform: scale(1);
      }
    }
    @keyframes call-out {
      to {
        opacity: 0;
        transform: rotate(var(--angle)) translateY(-7px) scale(0.94);
      }
    }
  }
</style>
