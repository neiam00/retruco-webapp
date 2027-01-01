<script lang="ts">
  import {
    CircleCheck,
    Flame,
    HandHeart,
    LockKeyhole,
    Swords,
    Trophy,
    UserPlus,
  } from '@lucide/svelte';
  import Card from '#lib/components/Card.svelte';
  import PlayerAvatar from '#lib/components/PlayerAvatar.svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import * as Dialog from '#lib/components/ui/dialog/index.js';
  import type { Leaderboard, Standing } from '#lib/protocol.js';
  import { weeklyBadges } from './badges.js';
  import { periodLabel } from './cup.js';
  import DownloadCard from './DownloadCard.svelte';

  let {
    board,
    player,
    mode = 'General',
    onclose,
    onchallenge,
    onfriend,
  }: {
    board: Leaderboard;
    player: Standing;
    mode?: string;
    onclose: () => void;
    onchallenge?: (name: string) => void;
    onfriend?: (name: string) => void;
  } = $props();
  const mine = $derived(board.self?.name === player.name);
  const duel = $derived(board.duels.find((item) => item.name === player.name));
  const badges = $derived(weeklyBadges(player));
  const earned = $derived(badges.filter((item) => item.earned).length);
  const results = $derived(
    Array.from(player.form ?? '', (result, i) => ({
      game: player.games - (player.form?.length ?? 0) + i + 1,
      won: result === 'W',
    })),
  );

  function challenge() {
    const name = player.name;
    onclose();
    onchallenge?.(name);
  }
</script>

<Dialog.Root
  open={true}
  onOpenChange={(open) => {
    if (!open) onclose();
  }}
>
  <Dialog.Content class="weekly-card">
    <div class="hero">
      <div class="portrait">
        <PlayerAvatar name={player.name} size={72} />
      </div>
      <div class="hero-text">
        <Dialog.Description>Copa semanal · {mode} · {periodLabel(board, true)}</Dialog.Description>
        <Dialog.Title>{player.name}</Dialog.Title>
        <p class="rank">
          {#if player.rank}
            <Trophy size={15} />Puesto {player.rank} de {board.total}
          {:else}
            Sin clasificar
          {/if}
          {#if mine}
            · Tú{/if}
        </p>
      </div>
    </div>

    <div class="body">
      <dl class="record">
        <div>
          <dt>Victorias</dt>
          <dd>{player.wins}</dd>
        </div>
        <div>
          <dt>Derrotas</dt>
          <dd>{player.losses}</dd>
        </div>
        <div>
          <dt>Efectividad</dt>
          <dd>{player.games ? player.winRate + '%' : '—'}</dd>
        </div>
        <div>
          <dt>Aplausos</dt>
          <dd><HandHeart size={17} />{player.applause}</dd>
        </div>
      </dl>

      {#if results.length}
        <section class="recent" aria-label="Rendimiento reciente">
          <div>
            <h3>Últimas partidas</h3>
            <ol aria-label="De la más antigua a la más reciente">
              {#each results as result (result.game)}
                <li class={{ won: result.won }} title={result.won ? 'Victoria' : 'Derrota'}>
                  <span aria-hidden="true">{result.won ? 'V' : 'D'}</span>
                  <span class="sr-only">
                    Partida {result.game} · {result.won ? 'Victoria' : 'Derrota'}
                  </span>
                </li>
              {/each}
            </ol>
          </div>
          <div class="streaks">
            <h3><Flame size={17} />Racha de victorias</h3>
            <p>
              Actual <strong>{player.streak ?? 0}</strong>
              · Mejor
              <strong>{player.bestStreak ?? 0}</strong>
            </p>
          </div>
        </section>
      {/if}

      <section class="collection" aria-label="Colección semanal">
        <div class="section-title">
          <h3>Colección semanal</h3>
          <span>{earned} de {badges.length} cartas</span>
        </div>
        <ul>
          {#each badges as badge (badge.name)}
            <li class={{ unlocked: badge.earned }}>
              <div class="token" aria-hidden="true">
                <Card card={badge.card} width={38} intro={false} />
              </div>
              <div>
                <h4>{badge.name}</h4>
                <p>{badge.detail}</p>
                <span class="progress">
                  {#if badge.earned}
                    <CircleCheck size={13} />Conseguida
                  {:else}
                    <LockKeyhole size={12} />{badge.count} de {badge.goal}
                  {/if}
                </span>
              </div>
            </li>
          {/each}
        </ul>
      </section>

      {#if mine}
        <DownloadCard {player} {board} {mode} />
      {:else if board.self && onchallenge}
        <div class="challenge">
          {#if duel}
            <p>
              Tu duelo · {duel.wins}
              {duel.wins === 1 ? 'victoria' : 'victorias'} y {duel.losses}
              {duel.losses === 1 ? 'derrota' : 'derrotas'}
            </p>
          {/if}
          <Button class="w-full" onclick={challenge}>
            <Swords />Retar a
            <span>{player.name}</span>
          </Button>
          {#if onfriend}
            <Button
              class="w-full"
              variant="outline"
              onclick={() => {
                const name = player.name;
                onclose();
                onfriend(name);
              }}
            >
              <UserPlus />Agregar a amigos
            </Button>
          {/if}
        </div>
      {/if}
    </div>
  </Dialog.Content>
</Dialog.Root>

<style>
  :global(.cn-dialog-content.weekly-card) {
    --gutter: clamp(14px, 4vw, 24px);
    padding: 0;
    width: min(530px, calc(100vw - 24px));
    max-height: min(92dvh, 800px);
    background: var(--surface);
    border-color: #4a5f50;
    font-variant-numeric: tabular-nums;
  }
  :global(.weekly-card .cn-dialog-close) {
    top: 6px;
    right: 6px;
  }
  .hero {
    display: flex;
    gap: 18px;
    align-items: center;
    padding: var(--gutter) 48px var(--gutter) var(--gutter);
    background:
      repeating-linear-gradient(120deg, #e7ffb805 0 1px, transparent 1px 5px),
      radial-gradient(circle at 10% 45%, #3d6444, transparent 48%), #143226;
    border-bottom: 1px solid #405a48;
  }
  .portrait {
    flex-shrink: 0;
    padding: 4px;
    border-radius: 50%;
    background: #202c21;
    border: 2px solid #eac784;
    box-shadow: 0 0 0 5px #eac78422;
  }
  .hero-text {
    min-width: 0;
  }
  .hero-text :global(.cn-dialog-title) {
    font-size: clamp(1.35rem, 5.5vw, 1.8rem);
    font-weight: 850;
    line-height: 1.15;
    letter-spacing: -0.025em;
    overflow-wrap: anywhere;
    margin: 4px 0 6px;
    color: #fff6df;
  }
  .hero-text :global(.cn-dialog-description) {
    font-size: 0.82rem;
    color: #cee4d5;
    line-height: 1.35;
  }
  .rank,
  .progress,
  .section-title,
  .recent,
  h3,
  dd,
  ol {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .rank {
    color: #ffda8d;
    font-weight: 750;
    font-size: 0.88rem;
  }
  .body {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 18px;
    padding: 18px var(--gutter) var(--gutter);
  }
  .record {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .record div + div {
    border-left: 1px solid var(--border);
  }
  dt {
    color: var(--muted-foreground);
    text-align: center;
    font-size: 0.83rem;
  }
  dd {
    justify-content: center;
    font-size: 1.3rem;
    font-weight: 800;
  }
  dd :global(svg) {
    color: #e8c99b;
  }
  .recent,
  .section-title {
    justify-content: space-between;
  }
  .recent {
    padding-block: 15px;
    border-block: 1px solid var(--border);
  }
  h3 {
    font-size: 0.95rem;
    font-weight: 750;
    line-height: 1.25;
  }
  .recent h3 {
    font-size: 0.86rem;
    margin-bottom: 8px;
  }
  .streaks h3 :global(svg) {
    color: #ffb072;
  }
  .streaks p,
  .section-title span,
  .challenge p {
    font-size: 0.84rem;
    color: var(--muted-foreground);
  }
  .streaks p {
    line-height: 25px;
  }
  strong {
    font-weight: 800;
    color: var(--foreground);
  }
  ol li {
    display: grid;
    place-items: center;
    border-radius: 50%;
    width: 25px;
    height: 25px;
    color: #ffbeb4;
    background: #432f2b;
    font-size: 0.82rem;
    font-weight: 800;
  }
  ol .won {
    background: #274739;
    color: #bff0ca;
  }
  ul {
    margin-top: 12px;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  ul li {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px;
    border-radius: 12px;
    background: var(--background);
    border: 1px solid var(--border);
    font-size: 0.8rem;
    line-height: 1.3;
    color: var(--muted-foreground);
  }
  .unlocked {
    background: linear-gradient(113deg, #373526, #242820);
    border-color: #66573c;
    color: #ddd5bf;
  }
  .token {
    flex-shrink: 0;
    transform: rotate(-6deg);
  }
  .token :global(.card-image) {
    border-radius: 3px;
  }
  h4 {
    font-size: 0.9rem;
    font-weight: 800;
    line-height: 1.3;
    color: var(--foreground);
    margin-bottom: 3px;
  }
  .progress {
    gap: 4px;
    font-weight: 700;
    margin-top: 6px;
    font-size: 0.76rem;
  }
  .unlocked .progress {
    color: #ffda8d;
  }
  .challenge p {
    text-align: center;
    margin-bottom: 10px;
  }
  .challenge span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  @media (max-width: 465px) {
    .hero {
      gap: 14px;
    }
    .portrait :global(.avatar) {
      width: 50px;
      height: 50px;
    }
    .body {
      gap: 14px;
    }
    dt,
    .section-title span,
    .hero-text :global(.cn-dialog-description) {
      font-size: 0.76rem;
    }
    dd {
      font-size: 1.12rem;
    }
    .recent {
      padding-block: 12px;
    }
    ol {
      gap: 3px;
    }
    ol li {
      width: 22px;
      height: 22px;
    }
    ul {
      gap: 8px;
    }
    ul li {
      gap: 8px;
      padding: 10px 8px;
    }
    .token :global(.card-image) {
      width: 29px;
    }
    h4 {
      font-size: 0.81rem;
    }
    ul p {
      font-size: 0.75rem;
    }
  }
  @media (max-width: 350px) {
    .recent h3,
    .streaks p {
      font-size: 0.74rem;
    }
    .record {
      margin-inline: -8px;
    }
    ul li {
      flex-direction: column;
      text-align: center;
    }
    .progress {
      justify-content: center;
    }
  }
</style>
