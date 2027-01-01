<script lang="ts">
  import { resolve } from '$app/paths';
  import {
    ArrowDown,
    ArrowUp,
    ChevronDown,
    CircleHelp,
    Crown,
    RefreshCw,
    CirclePlay,
    Target,
  } from '@lucide/svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import PlayerAvatar from '#lib/components/PlayerAvatar.svelte';
  import DivisionBadge from './DivisionBadge.svelte';
  import LeagueTables from './LeagueTables.svelte';
  import { colors, dayLabel, progress, seasonTitle, type League } from './league.js';
  let {
    board,
    previous,
    refreshing,
    refresh,
  }: { board: League; previous: boolean; refreshing: boolean; refresh: () => void } = $props();
  let expanded = $state(false);
  const me = $derived(board.self);
  const step = $derived(me ? progress(me, board.divisions, board.placements) : undefined);
  const list = $derived(expanded ? board.leaders : board.leaders.slice(0, 10));
</script>

<div class="grid-layout">
  <section class="panel ladder">
    <header>
      <div>
        <h2>{seasonTitle(board.start)}</h2>
        <p>
          {board.total}
          {board.total === 1 ? 'jugador clasificado' : 'jugadores clasificados'} · {previous
            ? 'Cerrada'
            : 'En juego'}
        </p>
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Actualizar liga"
        disabled={refreshing}
        onclick={refresh}
      >
        <RefreshCw />
      </Button>
    </header>
    {#if list.length}
      <table aria-label="Clasificación de la liga">
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Jugador</th>
            <th scope="col" class="games">Partidas</th>
            <th scope="col" class="games">Victorias</th>
            <th scope="col">Puntos</th>
          </tr>
        </thead>
        <tbody>
          {#each list as p (p.name)}
            <tr class={{ mine: p.name === me?.name }}>
              <td>
                {#if p.rank === 1}<Crown class="gold" size={19} />
                  <span class="sr-only">1</span>{:else}{p.rank}{/if}
              </td>
              <th scope="row">
                <div class="player">
                  <PlayerAvatar name={p.name} emblem={p.emblem} size={38} />
                  <div>
                    <strong>{p.name}</strong>
                    {#if p.name === me?.name}<span class="you">Tú</span>{/if}
                    <span class="label" style:color={colors[p.division]}>
                      {p.division}
                      <span class="compact">· {p.wins} de {p.games}</span>
                    </span>
                  </div>
                </div>
              </th>
              <td class="games">{p.games}</td>
              <td class="games">{p.wins}</td>
              <td>
                <div class="score"><DivisionBadge division={p.division} size={32} />{p.rating}</div>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
      {#if board.leaders.length > 10}
        <Button
          class="w-full"
          variant="ghost"
          aria-expanded={expanded}
          onclick={() => (expanded = !expanded)}
        >
          {expanded ? 'Ver menos' : 'Ver los primeros ' + board.leaders.length}<ChevronDown />
        </Button>
      {/if}
    {:else}
      <div class="empty">
        <DivisionBadge size={76} division="Oro" />
        <h3>{previous ? 'No hubo clasificados' : 'El primer puesto espera'}</h3>
        <p>
          {previous
            ? 'No se completaron las partidas de clasificación en esta modalidad.'
            : 'Completa ' +
              board.placements +
              ' partidas de liga en esta modalidad para aparecer aquí.'}
        </p>
      </div>
    {/if}
  </section>

  <aside>
    {#if me && step}
      <section class="panel personal">
        <div class="summary">
          <DivisionBadge division={me.division} size={64} />
          <div>
            <span class="eyebrow">{previous ? 'Tu cierre' : 'Tu división'}</span>
            <h2 style:color={colors[me.division] ?? '#edeee5'}>
              {me.division || 'En clasificación'}
            </h2>
            <strong>
              {me.rating} pts{me.rank ? ' · Puesto ' + me.rank : ''}
            </strong>
          </div>
        </div>
        {#if !previous}
          <div class="bar"><div style:width={step.percent + '%'}></div></div>
          <p>{step.label}</p>
        {/if}
        <dl>
          <div>
            <dt>Partidas</dt>
            <dd>{me.games}</dd>
          </div>
          <div>
            <dt>Victorias</dt>
            <dd>{me.wins}</dd>
          </div>
          <div>
            <dt>Derrotas</dt>
            <dd>{me.games - me.wins}</dd>
          </div>
        </dl>
      </section>
      {#if !previous}<LeagueTables players={board.players} name={me.name} />{/if}
    {:else}
      <section class="panel join">
        <h3><Target size={19} />Sube de división</h3>
        <p>Entra con tu cuenta para jugar por puntos. La liga tiene mesas públicas sin CPU.</p>
        <Button href={resolve('/?liga=1')}>Entrar en la liga</Button>
      </section>
    {/if}
  </aside>

  <section class="panel levels">
    <h3>Divisiones</h3>
    <div class="steps">
      {#each board.divisions as tier (tier.name)}
        <div
          class={['tier', { selected: me?.division === tier.name }]}
          style:color={colors[tier.name]}
        >
          <DivisionBadge division={tier.name} size={48} />
          <strong>{tier.name}</strong>
          <span>{tier.minimum ? tier.minimum + '+' : '< ' + board.divisions[1].minimum}</span>
        </div>
      {/each}
    </div>
    <details>
      <summary>
        <CircleHelp size={17} />Cómo se calculan los puntos<ChevronDown size={16} />
      </summary>
      <p>
        Cada modalidad empieza con 1000 puntos. Tus primeras {board.placements} partidas ya cambian tu
        puntuación. Al completarlas se revela tu división.
      </p>
      <p>
        Usamos Elo. Contra alguien de tu nivel ganas o pierdes 20 puntos. Vencer a un rival mejor
        clasificado vale más. En parejas se compara la media de los equipos y ambos compañeros
        reciben el mismo cambio.
      </p>
      <p>
        Solo cuentan las mesas de liga. Las revanchas y los abandonos con ganador sí cuentan. Cada
        mes se reinicia la clasificación a medianoche en Caracas.
      </p>
    </details>
  </section>
  {#if board.recent.length}
    <section class="panel results">
      <h3>Tus últimos resultados</h3>
      {#each board.recent as change, i (change.date + i)}
        <div class="row-score">
          <div>
            <strong>{change.rivals.join(' y ')}</strong>
            <p>{dayLabel(change.date)}{change.forfeit ? ' · Por abandono' : ''}</p>
          </div>
          <span class={{ gain: change.delta > 0 }}>
            {#if change.delta > 0}<ArrowUp size={14} />+{:else}<ArrowDown
                size={14}
              />{/if}{change.delta}
          </span>
          <b>{change.rating} pts</b>
          {#if change.replayCode}
            <Button
              variant="ghost"
              size="icon"
              href={resolve(`/repeticiones?c=${change.replayCode}`)}
              aria-label={'Ver repetición contra ' + change.rivals.join(' y ')}
              title="Ver repetición"
            >
              <CirclePlay />
            </Button>
          {/if}
        </div>
      {/each}
    </section>
  {/if}
</div>

<style>
  .grid-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 335px;
    gap: 18px;
    align-items: start;
    font-variant-numeric: tabular-nums;
  }
  aside {
    display: grid;
    gap: 16px;
    grid-row: 1/4;
    grid-column: 2;
  }
  .panel {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 16px;
    min-width: 0;
    padding: 20px;
  }
  .ladder {
    padding: 0;
    overflow: hidden;
  }
  .levels,
  .results {
    grid-column: 1;
  }
  header,
  .player,
  .score,
  .summary,
  h3,
  .row-score,
  summary,
  .row-score span {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  header {
    justify-content: space-between;
    padding: 20px;
  }
  h2,
  h3 {
    font-weight: 850;
    letter-spacing: -0.025em;
    line-height: 1.22;
  }
  h2 {
    font-size: 1.46rem;
  }
  h3 {
    font-size: 1.12rem;
  }
  p,
  dt {
    color: var(--muted-foreground);
    font-size: 0.85rem;
    line-height: 1.55;
  }
  p {
    margin-top: 5px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    text-align: right;
    table-layout: fixed;
  }
  td,
  th {
    border-top: 1px solid var(--border);
    padding: 13px 10px;
  }
  th:nth-child(2) {
    text-align: left;
  }
  th:first-child,
  td:first-child {
    width: 50px;
    text-align: center;
  }
  th:last-child,
  td:last-child {
    width: 124px;
    padding-right: 20px;
  }
  .games {
    width: 94px;
  }
  thead {
    font-size: 0.78rem;
    color: var(--muted-foreground);
    background: #131815;
  }
  tbody td {
    font-weight: 700;
    color: #c2cec5;
  }
  .player strong {
    overflow-wrap: anywhere;
  }
  .label {
    display: block;
    font-size: 0.8rem;
    font-weight: 650;
  }
  .compact {
    display: none;
  }
  .you {
    margin-left: 5px;
    font-size: 0.7rem;
    color: var(--primary);
  }
  .score {
    justify-content: flex-end;
    font-size: 1.18rem;
    font-weight: 900;
    color: var(--foreground);
    gap: 7px;
  }
  td :global(.gold) {
    display: inline;
    color: #ffda85;
  }
  .mine {
    background: #223a2e;
    box-shadow: inset 3px 0 var(--primary);
  }
  .empty {
    display: grid;
    justify-items: center;
    text-align: center;
    padding: 22px 20px 52px;
    gap: 8px;
  }
  .empty p {
    max-width: 360px;
  }
  .personal {
    background: #1d3029;
    border-color: #385c4d;
  }
  .summary {
    gap: 14px;
  }
  .eyebrow {
    color: #b6d9c7;
    letter-spacing: 0.08em;
  }
  .summary h2 {
    margin: 3px 0;
  }
  .summary strong {
    font-size: 0.92rem;
  }
  .bar {
    background: #0f2018;
    height: 7px;
    overflow: hidden;
    border-radius: 6px;
    margin: 16px 0 7px;
  }
  .bar div {
    background: #9dd7b0;
    height: 100%;
    border-radius: inherit;
  }
  dl {
    display: flex;
    justify-content: space-between;
    text-align: center;
    border-top: 1px solid #3a5449;
    margin-top: 16px;
    padding-top: 12px;
  }
  dd {
    font-size: 1.2rem;
    font-weight: 800;
  }
  .join {
    display: grid;
    gap: 12px;
  }
  .steps {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 6px;
    margin: 15px 0 20px;
  }
  .tier {
    display: grid;
    justify-items: center;
    gap: 3px;
    border-radius: 10px;
    padding: 8px 0;
    font-size: 0.84rem;
  }
  .tier span {
    color: #bbc8bf;
    font-size: 0.78rem;
  }
  .selected {
    background: #293c33;
    outline: 1px solid #57705e;
  }
  details {
    border-top: 1px solid var(--border);
    padding-top: 10px;
  }
  details p {
    margin-block: 10px;
  }
  summary {
    font-weight: 750;
    cursor: pointer;
    min-height: 42px;
    font-size: 0.92rem;
  }
  summary :global(svg:last-child) {
    margin-left: auto;
  }
  .row-score {
    padding-top: 12px;
    margin-top: 12px;
    border-top: 1px solid var(--border);
    font-size: 0.92rem;
  }
  .row-score div {
    flex: 1;
    overflow-wrap: anywhere;
  }
  .row-score p {
    margin: 0;
    font-size: 0.8rem;
  }
  .row-score span {
    gap: 2px;
    color: #ffad97;
    font-weight: 800;
  }
  .row-score span.gain {
    color: #88dfa3;
  }
  @media (max-width: 960px) {
    .grid-layout {
      grid-template-columns: minmax(0, 1fr);
    }
    aside {
      grid-row: 1;
      grid-column: 1;
      grid-template-columns: repeat(auto-fit, minmax(min(310px, 100%), 1fr));
    }
  }
  @media (max-width: 610px) {
    .compact {
      display: inline;
      color: #a6b6ae;
    }
    .games {
      display: none;
    }
    td,
    th {
      padding: 10px 4px;
    }
    th:first-child,
    td:first-child {
      width: 34px;
    }
    th:last-child,
    td:last-child {
      width: 90px;
      padding-right: 12px;
    }
    .player {
      font-size: 0.9rem;
      gap: 7px;
    }
    .score {
      font-size: 1rem;
      gap: 3px;
    }
    .steps {
      gap: 2px;
    }
    .tier {
      font-size: clamp(0.68rem, 3.1vw, 0.79rem);
    }
    .tier span {
      font-size: 0.72rem;
    }
    .tier :global(svg) {
      max-width: 100%;
    }
    .levels,
    .personal,
    header,
    .results {
      padding: 16px;
    }
    .summary h2 {
      font-size: 1.29rem;
    }
  }
  @media (max-width: 370px) {
    .steps {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
    }
    .tier {
      flex: 0 0 31%;
    }
  }
</style>
