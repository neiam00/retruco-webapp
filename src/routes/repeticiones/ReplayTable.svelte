<script lang="ts">
  import { Flame, Scissors, Trophy } from '@lucide/svelte';
  import Card from '#lib/components/Card.svelte';
  import PlayerAvatar from '#lib/components/PlayerAvatar.svelte';
  import { cardName } from '#lib/cards.js';
  import { teamLabel } from '#lib/team-labels.js';
  import type { Replay, ReplayFrame } from '#lib/protocol.js';
  import { visibleCard, type Step } from './replay.js';

  let { replay, frame, step }: { replay: Replay; frame: ReplayFrame; step: Step } = $props();
  const four = $derived(replay.config.players === 4);
  const ours = $derived(replay.seat % 2);
  const final = $derived(frame.phase === 'match_over');
  const positions = $derived(four ? ['south', 'east', 'north', 'west'] : ['south', 'north']);
</script>

<div class="replay-surface">
  <div class="scores" aria-label="Marcador">
    {#each [ours, 1 - ours] as team (team)}
      {#if team !== ours}
        <span class="hand">
          Mano {frame.hand}
          <small>A {replay.config.target} piedras</small>
        </span>
      {/if}
      <div class={['team', { opposite: team !== ours, leading: final && frame.winner === team }]}>
        <span>{teamLabel(team, replay.seat)}</span>
        <strong>{frame.scores[team]}</strong>
        {#if final && frame.winner === team}<Trophy size={16} />{/if}
      </div>
    {/each}
  </div>

  <section class={['felt', { four }]} aria-label="Cartas jugadas en la mesa">
    {#each ['nw', 'ne', 'sw', 'se'] as corner (corner)}
      <svg
        class={['corner', corner]}
        aria-hidden="true"
        viewBox="0 0 84 52"
        stroke="currentColor"
        stroke-width="1.5"
        fill="none"
      >
        <path d="M1 50V18Q1 1 18 1H83 M7 36V18Q7 7 18 7H57" />
        <path
          d="M20 14l2.4 4.6L27 21l-4.6 2.4L20 28l-2.4-4.6L13 21l4.6-2.4Z"
          fill="currentColor"
          stroke="none"
        />
      </svg>
    {/each}
    {#if frame.vira}
      <div class="round">Vuelta {Math.min(frame.round + 1, 3)}</div>
      {#if frame.trucoValue > 1}
        <div class="truco">
          {frame.trucoValue === 100 ? 'Vale partida' : 'Truco · ' + frame.trucoValue}
        </div>
      {/if}
    {/if}
    <div class="center">
      {#if frame.vira}
        <div class="vira" title={'Vira · ' + cardName(frame.vira)}>
          <Card card={frame.vira} intro={false} width={72} />
        </div>
        <span>Vira</span>
      {:else}
        <div class="deck">
          <Card hidden intro={false} width={72} emblem={replay.seats[replay.seat]?.emblem} />
        </div>
        <span><Scissors size={13} />Corte</span>
      {/if}
    </div>
    {#if !four && step.canto}
      <div class="call" aria-hidden="true">{step.caption}</div>
    {/if}
    {#each replay.seats as person, seat (seat)}
      {const relative = $derived(
        (seat - replay.seat + replay.config.players) % replay.config.players,
      )}
      {const plays = $derived(frame.plays.filter((play) => play.seat === seat))}
      <div
        class={[
          'seat',
          positions[relative],
          { current: step.speaking === seat, rival: seat % 2 !== ours },
        ]}
      >
        <div class="identity" title={person.name}>
          <div class="avatar-frame">
            <PlayerAvatar name={person.name} emblem={person.emblem} size={30} />
            {#if frame.mano === seat}
              <span class="marker" title="Es mano" aria-label="Es mano">M</span>
            {/if}
          </div>
          <strong>{person.name}</strong>
          {#if seat === replay.seat}<span class="you">Tú</span>{/if}
        </div>
        <div class="cards">
          {#each plays as play (play.round)}
            {const card = $derived(visibleCard(play))}
            <div
              class="tile"
              title={card ? cardName(card) : play.burned ? 'Carta quemada' : 'Carta tapada'}
            >
              <Card {card} hidden={!card} width={68} intro={false} emblem={person.emblem} />
              {#if play.burned}<span class="burned" role="img" aria-label="Quemada">
                  <Flame size={17} />
                </span>{/if}
            </div>
          {/each}
        </div>
      </div>
    {/each}
  </section>
</div>

<style>
  .replay-surface {
    container-type: inline-size;
    --cream: #fff5db;
    --mint: #a6ebbf;
    --gold: #ffcf77;
  }
  .scores {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    background: #132820;
    padding: 9px clamp(12px, 4cqw, 34px);
    gap: 12px;
    color: var(--cream);
  }
  .team,
  .hand {
    display: flex;
    gap: 10px;
    align-items: center;
    font-weight: 800;
    color: var(--mint);
  }
  .team {
    justify-content: center;
  }
  .opposite {
    flex-direction: row-reverse;
    color: var(--gold);
  }
  .team strong {
    font-size: 1.8rem;
    font-weight: 850;
    line-height: 1;
  }
  .hand {
    flex-direction: column;
    gap: 0;
    line-height: 1.2;
    color: var(--cream);
    font-size: 0.88rem;
  }
  .hand small {
    color: #a3bdaf;
    font-size: 0.74rem;
    font-weight: 600;
  }
  .leading :global(svg) {
    color: var(--gold);
    flex: none;
  }
  .felt {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    height: clamp(360px, 65cqw, 452px);
    background:
      repeating-linear-gradient(117deg, #daf5b404 0 1px, transparent 1px 4px),
      radial-gradient(ellipse at 48% 48%, #306c4b 0%, #15503d 54%, #082f28 97%);
    box-shadow:
      inset 0 0 0 5px #041e1875,
      inset 0 0 0 6px #dabc7463,
      inset 0 0 35px #082f28;
  }
  .felt::before {
    content: '';
    position: absolute;
    inset: 10% 12%;
    border: 1px solid #e5cf8c1d;
    border-radius: 50%;
  }
  .corner {
    position: absolute;
    color: #efd39170;
    width: min(16%, 84px);
  }
  .nw,
  .ne {
    top: 11px;
  }
  .sw,
  .se {
    bottom: 11px;
  }
  .nw,
  .sw {
    left: 11px;
  }
  .ne,
  .se {
    right: 11px;
  }
  .ne {
    transform: scaleX(-1);
  }
  .sw {
    transform: scaleY(-1);
  }
  .se {
    transform: rotate(180deg);
  }
  .round,
  .truco {
    position: absolute;
    top: 36px;
    font-size: 0.79rem;
    font-weight: 750;
    color: #c8dfca;
  }
  .round {
    left: clamp(22px, 5cqw, 36px);
  }
  .truco {
    right: clamp(22px, 5cqw, 36px);
    color: var(--gold);
  }
  .center {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    display: grid;
    justify-items: center;
    gap: 8px;
  }
  .center span {
    display: flex;
    align-items: center;
    color: var(--cream);
    gap: 5px;
    text-transform: uppercase;
    font-size: 0.68rem;
    font-weight: 800;
    letter-spacing: 0.12em;
  }
  .deck,
  .vira {
    width: clamp(35px, 7.7cqw, 54px);
    transform: rotate(6deg);
  }
  .deck {
    transform: rotate(-12deg);
    box-shadow:
      1px 2px #e4dabc,
      2px 3px #232f26,
      3px 5px #f6e7bf,
      4px 6px #264237,
      5px 8px #ede2c8;
    border-radius: 5px;
  }
  .seat {
    position: absolute;
    --team: var(--mint);
    --card: clamp(39px, 8cqw, 62px);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    width: 48%;
    --from-x: 0;
    --from-y: -28px;
  }
  .rival {
    --team: var(--gold);
  }
  .north,
  .south {
    left: 50%;
    transform: translateX(-50%);
  }
  .north {
    top: 16px;
  }
  .south {
    bottom: 16px;
    flex-direction: column-reverse;
    --from-y: 28px;
  }
  .west,
  .east {
    width: 34%;
    top: 50%;
    transform: translateY(-50%);
    --card: clamp(30px, 7.8cqw, 58px);
    --from-y: 0;
  }
  .east {
    right: 5%;
    --from-x: 28px;
  }
  .west {
    left: 5%;
    --from-x: -28px;
  }
  .identity {
    display: flex;
    align-items: center;
    gap: 7px;
    border: 1px solid color-mix(in srgb, var(--team) 44%, transparent);
    background: #092d26de;
    border-radius: 50px;
    padding: 3px 13px 3px 4px;
    font-size: 0.86rem;
    color: var(--team);
    max-width: 100%;
    box-shadow: 0 3px 6px #0219124a;
  }
  .identity strong {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .call {
    position: absolute;
    top: 50%;
    right: 6%;
    width: 31%;
    padding: 12px;
    transform: translateY(-50%) rotate(-3deg);
    border-radius: 14px;
    background: #fff2c9;
    box-shadow:
      0 4px 0 #b2995c,
      0 8px 20px #04241980;
    color: #233a2c;
    font-size: clamp(0.9rem, 2.9cqw, 1.3rem);
    text-align: center;
    font-weight: 900;
    line-height: 1.15;
    overflow-wrap: anywhere;
  }
  .current .identity {
    border-color: var(--team);
    box-shadow: 0 0 0 3px #ffffff29;
  }
  .avatar-frame {
    position: relative;
    flex: none;
  }
  .marker {
    position: absolute;
    bottom: -4px;
    left: -4px;
    display: grid;
    place-items: center;
    color: #30240d;
    background: var(--gold);
    border-radius: 50%;
    width: 15px;
    height: 15px;
    font-size: 10px;
    font-weight: 900;
  }
  .you {
    font-size: 0.67rem;
    text-transform: uppercase;
    color: #c5ddcd;
  }
  .cards {
    display: flex;
    gap: 4px;
    justify-content: center;
  }
  .tile {
    position: relative;
    width: var(--card);
    filter: drop-shadow(0 3px 2px #06191072);
  }
  .felt :global(.card-image) {
    width: 100%;
    height: auto;
    border-radius: 4px;
    display: block;
  }
  .burned {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    color: #ffd37d;
    background: #23080087;
    border-radius: 4px;
  }
  @media (prefers-reduced-motion: no-preference) {
    .tile {
      animation: deal 190ms ease-out;
    }
    @keyframes deal {
      from {
        opacity: 0;
        transform: translate(var(--from-x), var(--from-y)) rotate(-5deg);
      }
    }
  }
  @container (max-width:510px) {
    .call {
      font-size: 0.78rem;
      padding: 8px 5px;
    }
    .scores {
      padding: 9px;
      gap: 8px;
    }
    .team {
      gap: 5px;
      font-size: 0.78rem;
    }
    .team strong {
      font-size: 1.36rem;
    }
    .hand {
      font-size: 0.8rem;
    }
    .hand small {
      font-size: 0.66rem;
    }
    .identity {
      gap: 4px;
      padding-right: 7px;
      font-size: 0.72rem;
    }
    .identity :global(.avatar) {
      width: 23px;
      height: 23px;
      padding: 1px;
    }
    .west,
    .east {
      width: 37%;
    }
    .west {
      left: 3%;
    }
    .east {
      right: 3%;
    }
    .round,
    .truco {
      top: 53px;
      font-size: 0.7rem;
    }
    .center span {
      font-size: 0.58rem;
    }
    .cards {
      gap: 2px;
    }
  }
  @container (max-width:360px) {
    .team :global(svg) {
      display: none;
    }
    .identity {
      font-size: 0.68rem;
    }
    .seat {
      gap: 6px;
    }
    .round {
      left: 16px;
    }
    .truco {
      right: 16px;
    }
  }
  @media (max-height: 500px) and (min-width: 560px) {
    .replay-surface {
      grid-row: 1 / 3;
    }
    .scores {
      padding-block: 5px;
    }
    .felt {
      height: clamp(224px, calc(100dvh - 132px), 350px);
    }
    .seat {
      --card: clamp(25px, calc(15dvh - 28px), 42px);
      gap: 3px;
    }
    .identity :global(.avatar) {
      width: 23px;
      height: 23px;
    }
    .identity {
      font-size: 0.71rem;
    }
    .call {
      font-size: 0.8rem;
      padding: 6px;
    }
    .north {
      top: 7px;
    }
    .south {
      bottom: 7px;
    }
    .center {
      gap: 3px;
    }
    .deck,
    .vira {
      width: clamp(21px, calc(11dvh - 14px), 31px);
    }
    .round,
    .truco {
      top: 28px;
    }
  }
</style>
