<script lang="ts">
  import { cardName, cardURL } from '#lib/cards.js';
  import type { TableOutcome } from '#lib/table3d/presentation.js';
  let {
    outcome,
    viewer,
    name,
    immersive,
  }: {
    outcome: Extract<TableOutcome, { type: 'trick' }>;
    viewer: number;
    name: string;
    immersive: boolean;
  } = $props();
  let ours = $derived(viewer >= 0 && outcome.winner === viewer % 2);
</script>

<div
  class={['trick-prize', { immersive, ours, local: viewer === outcome.seat }]}
  role="status"
  aria-atomic="true"
>
  <div class="ribbon">
    <img src={cardURL(outcome.card)} width="42" height="65" alt={cardName(outcome.card)} />
    <div>
      <span>{outcome.round + 1}.ª vuelta</span>
      <strong>{viewer === outcome.seat ? '¡Tuya!' : name}</strong>
    </div>
    <svg viewBox="0 0 40 48" fill="currentColor" aria-hidden="true">
      <path
        d="M5 42Q30 38 29 12Q34 39 5 45M14 41Q3 36 7 27Q15 31 14 41M21 35Q11 28 15 21Q22 24 21 35M26 26Q18 18 22 13Q28 17 26 26M29 17Q24 6 30 2Q34 10 29 17M30 25Q31 14 39 14Q38 24 30 25M25 34Q30 25 39 27Q37 35 25 34M17 41Q24 36 32 39Q26 46 17 41"
      />
      <path d="M9 2l2.5 6L18 10l-6.5 2L9 19l-2-7-7-2 7-2z" />
    </svg>
  </div>
</div>

<style>
  .trick-prize {
    --trim: #ffb478;
    position: absolute;
    left: 50%;
    top: calc(var(--view-top, 8px) + 10px);
    transform: translateX(-50%);
    width: min(218px, 34%);
    z-index: 7;
    pointer-events: none;
    filter: drop-shadow(0 4px 0 #061916) drop-shadow(0 6px 9px #051a1666);
  }
  .ours {
    --trim: #ffd46e;
  }
  .ribbon {
    display: flex;
    color: var(--trim);
    background: linear-gradient(105deg, #603526, #412420 88%);
    border-radius: 12px;
    border: 2px solid;
    align-items: center;
    height: 64px;
    padding: 4px 9px;
    gap: 8px;
    transform: rotate(-3deg);
    box-shadow:
      inset 0 0 0 3px #0002,
      inset 0 0 0 4px #fffff43d;
  }
  .ours .ribbon {
    background: linear-gradient(110deg, #116251, #063d32 88%);
  }
  .ribbon div {
    min-width: 0;
    flex: 1;
    text-align: center;
  }
  .ribbon span,
  .ribbon strong {
    display: block;
    line-height: 1.05;
    font-weight: 750;
  }
  .ribbon span {
    font-weight: 650;
    font-size: 12px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  strong {
    font-size: 22px;
    margin-top: 3px;
    color: #fff6d9;
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow: hidden;
  }
  img {
    width: 46px;
    height: auto;
    transform: rotate(-8deg);
    border-radius: 5px;
    box-shadow: 0 2px 0 #061916;
  }
  svg {
    width: 32px;
  }
  @container (min-width:901px) {
    .trick-prize:not(.immersive) {
      left: auto;
      right: 7%;
      transform: none;
      top: 9%;
      width: min(23%, 228px);
    }
  }
  @container (max-width:900px) {
    .trick-prize:not(.immersive) {
      top: 54px;
      width: 165px;
    }
    .trick-prize:not(.immersive) .ribbon {
      height: 39px;
      padding: 2px 7px;
      gap: 4px;
      border-width: 1px;
      border-radius: 8px;
    }
    .trick-prize:not(.immersive) img {
      width: 28px;
    }
    .trick-prize:not(.immersive) strong {
      font-size: 15px;
      margin-top: 0;
    }
    .trick-prize:not(.immersive) span {
      font-size: 10px;
    }
    .trick-prize:not(.immersive) svg {
      width: 21px;
    }
  }
  @media (max-width: 730px) and (min-height: 521px) {
    .immersive {
      top: calc(var(--view-top) + 125px);
      width: min(198px, 60%);
    }
    .ribbon {
      height: 51px;
    }
    img {
      width: 36px;
    }
    strong {
      font-size: 17px;
    }
    svg {
      width: 24px;
    }
  }
  @media (max-width: 560px) and (min-height: 735px) {
    .immersive.local {
      top: calc(var(--view-top) + 22dvh);
    }
  }
  @media (max-height: 520px) {
    .immersive {
      top: var(--view-top);
      width: min(174px, 31%);
    }
    .ribbon {
      height: 44px;
      gap: 4px;
    }
    img {
      width: 31px;
    }
    strong {
      font-size: 16px;
    }
    svg {
      width: 18px;
    }
    .ribbon span {
      font-size: 10px;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .ribbon {
      animation:
        stamp 380ms cubic-bezier(0.2, 0.8, 0.25, 1) both,
        retreat 180ms 1.35s ease-in forwards;
    }
    img {
      animation: turn 400ms ease-out both;
    }
    @keyframes turn {
      from {
        transform: translate(18px, 10px) rotate(12deg);
      }
    }
    @keyframes stamp {
      0% {
        opacity: 0;
        transform: rotate(3deg) scale(0.66);
      }
      50% {
        opacity: 1;
        transform: rotate(-5deg) scale(1.07);
      }
    }
    @keyframes retreat {
      to {
        opacity: 0;
        transform: translateY(-9px) scale(0.96);
      }
    }
  }
</style>
