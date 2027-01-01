<script lang="ts">
  import { onMount } from 'svelte';
  import { resolve } from '$app/paths';
  import { Check, Crown, LockKeyhole, RefreshCw, Sparkles } from '@lucide/svelte';
  import { api, ApiError } from '#lib/api.js';
  import { Button } from '#lib/components/ui/button/index.js';
  import PlayerAvatar from '#lib/components/PlayerAvatar.svelte';
  import { artURL, edition, type SeasonReward, type Collection } from '#lib/season-art.js';
  import { seasonTitle } from './league.js';

  let { name }: { name: string } = $props();
  let collection = $state.raw<Collection>();
  let busy = $state(false);
  let needsLogin = $state(false);
  let error = $state('');
  let status = $state('');
  const current = $derived(collection?.seasons[0]);
  const owned = $derived(collection?.seasons.filter((item) => item.tier > 0) ?? []);

  async function update(item?: SeasonReward, remove = false) {
    if (busy) return;
    busy = true;
    error = status = '';
    try {
      collection = await api<Collection>(
        '/rewards',
        item ? { season: item.season, action: remove ? 'unequip' : 'equip' } : undefined,
      );
      needsLogin = false;
      if (item)
        status = remove
          ? 'Quitaste el conjunto. Sigue en tu colección.'
          : `${edition(item).title} equipado. Se verá al entrar en tu próxima mesa.`;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        needsLogin = true;
        collection = undefined;
      } else
        error =
          e instanceof ApiError
            ? e.message
            : 'No pudimos actualizar tus premios. Inténtalo otra vez.';
    } finally {
      busy = false;
    }
  }

  onMount(() => {
    void update();
  });
</script>

{#snippet controls(item: SeasonReward)}
  {const upgrade = $derived(item.claimedTier > 0 && item.claimedTier < item.tier)}
  {#if item.tier > 0}
    <Button
      variant={item.equipped && !upgrade ? 'outline' : 'default'}
      disabled={busy}
      onclick={() => void update(item, item.equipped && !upgrade)}
    >
      {#if upgrade}<Sparkles />Mejorar y usar
      {:else if item.equipped}<Check />Quitar conjunto
      {:else if item.claimedTier}<Sparkles />Equipar
      {:else}<Sparkles />Reclamar y usar{/if}
    </Button>
  {:else}
    <Button href={resolve('/liga')}>Buscar partida de liga</Button>
  {/if}
{/snippet}

{#if needsLogin}
  <div class="login panel">
    <LockKeyhole size={34} />
    <h2>Tu colección de liga</h2>
    <p>Clasifica y gana por marcador para conseguir el emblema y el dorso de este mes.</p>
    <Button href={resolve('/?liga=premios')}>Entrar con mi cuenta</Button>
  </div>
{:else if !collection && busy}
  <p role="status">Abriendo tu colección…</p>
{/if}
{#if error}
  <p role="alert" class="error">
    {error}
    <Button variant="outline" disabled={busy} onclick={() => void update()}>Reintentar</Button>
  </p>
{/if}
{#if status}<p class="feedback" role="status"><Check size={18} />{status}</p>{/if}
{#if collection && current}
  {const art = $derived(edition(current))}
  <div class="showcase">
    <section class="set panel" style:--sky={art.sky} style:--tone={art.light}>
      <div class="sample" aria-hidden="true">
        <img class="card" src={artURL(current, true)} alt="" width="143" height="220" />
        <div class="seal">
          {#if name}<PlayerAvatar {name} emblem={current} size={56} />
          {:else}<img src={artURL(current)} width="60" height="60" alt="" />{/if}
        </div>
      </div>
      <div class="description">
        <div class="eyebrow">{seasonTitle(current.season)}</div>
        <h2>{art.title}</h2>
        <div class="rarity" style:color={current.tier ? art.metal : undefined}>
          {#if current.tier}<Sparkles size={16} />{art.grade}{current.equipped ? ' · En uso' : ''}
          {:else}<LockKeyhole size={15} />Por desbloquear{/if}
        </div>
        <p>Emblema para tu avatar y dorso de cartas para las mesas 2D y 3D.</p>
        {@render controls(current)}
      </div>
    </section>

    <section class="panel progress">
      <div class="row">
        <h2>Tu progreso</h2>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Actualizar premios"
          disabled={busy}
          onclick={() => void update()}
        >
          <RefreshCw />
        </Button>
      </div>
      <p>
        Juega {collection.placements} partidas de liga y gana al menos una por marcador en la misma modalidad.
      </p>
      {#each collection.progress as mode (mode.players)}
        <a href={resolve(`/liga?players=${mode.players}`)}>
          <div class="row">
            <strong>{mode.players === 2 ? '1 vs 1' : '2 vs 2'}</strong>
            <span>
              {Math.min(mode.games, collection.placements)}/{collection.placements} partidas
            </span>
            <span class={{ done: mode.scoredWins > 0 }}>
              {#if mode.scoredWins}<Check size={15} />{/if}{Math.min(1, mode.scoredWins)}/1 victoria
            </span>
          </div>
          <div class="steps" aria-hidden="true">
            {#each Array.from({ length: collection.placements }, (_, i) => i) as i (i)}<i
                class={{ lit: i < mode.games }}
              ></i>{/each}
            <i class={{ lit: mode.scoredWins > 0 }}></i>
          </div>
        </a>
      {/each}
    </section>
  </div>
  <div class="note">
    <Crown size={26} />
    <p>
      <strong>La corona del mes.</strong>
      Si cierras la liga en primer lugar, incluso en empate, con una victoria por marcador en esa modalidad,
      tu edición gana una corona. Conservas la mejor división que alcanzaste después de clasificar.
    </p>
  </div>
  <section class="collection">
    <h2>
      Mi colección <span>{owned.length}</span>
    </h2>
    <p>
      Una edición distinta cada mes. Puedes reclamarla después del cierre y cambiar de conjunto
      cuando quieras. Las mesas en curso conservan tu elección anterior.
    </p>
    {#if owned.length}
      <div class="shelf">
        {#each owned as item (item.season)}
          {const paint = $derived(edition(item))}
          <article
            class={{ wearing: item.equipped }}
            style:--sky={paint.sky}
            style:--tone={paint.light}
          >
            <img
              width="80"
              height="123"
              src={artURL(item, true)}
              alt={'Dorso ' + paint.title}
              loading="lazy"
            />
            <div>
              <div class="eyebrow">{seasonTitle(item.season)}</div>
              <h3>{paint.title}</h3>
              <div class="rarity" style:color={paint.metal}>
                <img src={artURL(item)} width="19" height="19" alt="" />
                {paint.grade}{item.equipped ? ' · En uso' : ''}
              </div>
              {@render controls(item)}
            </div>
          </article>
        {/each}
      </div>
    {:else}
      <div class="blank">
        <LockKeyhole size={17} /> Tu primera edición aparecerá aquí al cumplir las dos metas.
      </div>
    {/if}
  </section>
{/if}

<style>
  .panel,
  article {
    border-radius: 16px;
    border: 1px solid var(--border);
    background: var(--surface);
    overflow: hidden;
  }
  .showcase {
    display: grid;
    grid-template-columns: minmax(0, 1.45fr) minmax(309px, 1fr);
    gap: 16px;
  }
  .set,
  article {
    display: flex;
    gap: 18px;
    align-items: center;
    position: relative;
    isolation: isolate;
    border-color: color-mix(in srgb, var(--tone) 36%, #192921);
    background: radial-gradient(ellipse at 12% 12%, var(--sky), transparent 80%), #11201e;
  }
  .set {
    padding: 28px;
    min-height: 304px;
    gap: clamp(22px, 3vw, 42px);
  }
  .sample {
    position: relative;
    flex: none;
    width: 31%;
    max-width: 155px;
    margin-inline: 6px;
  }
  .sample::before {
    content: '';
    position: absolute;
    inset: -65% -95%;
    z-index: -1;
    background: repeating-conic-gradient(from 5deg, var(--tone) 0deg 3deg, transparent 3deg 14deg);
    mask-image: radial-gradient(circle, #000, transparent 64%);
    opacity: 0.23;
  }
  .card {
    width: 100%;
    height: auto;
    transform: rotate(-10deg);
    filter: drop-shadow(0 14px 9px #05091580);
  }
  .seal {
    position: absolute;
    right: -14px;
    bottom: -4px;
    display: flex;
    transform: rotate(4deg);
  }
  .eyebrow {
    font-size: 0.76rem;
    color: var(--tone);
    text-transform: uppercase;
    font-weight: 850;
    letter-spacing: 0.09em;
  }
  h2,
  h3 {
    font-size: 1.24rem;
    font-weight: 850;
    line-height: 1.18;
    color: #fff6de;
    letter-spacing: -0.025em;
  }
  .description h2 {
    font-size: clamp(1.55rem, 2.6vw, 2.05rem);
    margin: 8px 0;
  }
  .rarity,
  .row,
  .row span,
  .note,
  .feedback,
  .blank {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .rarity {
    font-weight: 800;
    font-size: 0.88rem;
    color: #d0dfd9;
  }
  p {
    font-size: 0.925rem;
    line-height: 1.52;
    color: #c2d2cc;
  }
  .description p {
    margin: 10px 0 19px;
    max-width: 29ch;
  }
  .progress {
    display: grid;
    padding: 20px;
    gap: 12px;
  }
  .progress a {
    padding: 12px;
    border-radius: 10px;
    background: #071a1894;
  }
  .progress a:hover {
    background: #0d352a;
  }
  .row {
    justify-content: space-between;
  }
  .row span {
    font-size: 0.8rem;
    color: #cddad4;
    gap: 3px;
  }
  .row strong {
    font-size: 0.94rem;
  }
  .row .done,
  .feedback {
    color: #90ecc1;
  }
  .steps {
    display: flex;
    gap: 4px;
    margin-top: 8px;
  }
  i {
    flex: 1;
    height: 6px;
    border-radius: 8px;
    background: #41524b;
  }
  i.lit {
    background: #77dfb5;
  }
  i:last-child {
    margin-left: 8px;
  }
  i.lit:last-child {
    background: #f7cd80;
  }
  .note {
    color: #ffda88;
    gap: 14px;
    margin: 18px 0 28px;
    padding: 16px 20px;
    border: 1px solid #584b32;
    border-radius: 13px;
    background: #272317;
  }
  .note p {
    color: #e2d7bf;
  }
  .note strong {
    color: #ffdf9a;
  }
  .note :global(svg) {
    flex: none;
  }
  .collection h2 span {
    margin-left: 5px;
    font-weight: 650;
    font-size: 1rem;
    color: #9acfbf;
  }
  .collection p {
    margin: 7px 0 16px;
    max-width: 80ch;
  }
  .shelf {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 310px), 1fr));
    gap: 14px;
  }
  article {
    padding: 20px;
  }
  article.wearing {
    box-shadow: inset 0 0 0 1.5px var(--tone);
  }
  article > img {
    flex: none;
    transform: rotate(-6deg);
    filter: drop-shadow(0 6px 5px #0005);
  }
  h3 {
    font-size: 1.09rem;
    margin: 5px 0;
  }
  article .rarity {
    font-size: 0.81rem;
  }
  article :global(button) {
    margin-top: 13px;
  }
  .login {
    padding: 34px;
    display: grid;
    justify-items: start;
    gap: 15px;
  }
  .feedback,
  .error {
    margin: 0 0 14px;
  }
  .blank {
    padding: 20px;
    border: 1px dashed #5e7266;
    border-radius: 12px;
    color: #bbd1c5;
    font-size: 0.93rem;
  }
  @media (max-width: 850px) {
    .showcase {
      grid-template-columns: 1fr;
    }
    .set {
      justify-content: center;
      gap: 42px;
    }
    .description p {
      max-width: 38ch;
    }
  }
  @media (max-width: 520px) {
    .set {
      padding: 20px 15px;
      gap: 21px;
      min-height: 245px;
    }
    .sample {
      width: 29%;
      margin-left: 4px;
    }
    .description h2 {
      font-size: 1.42rem;
    }
    .description p,
    .progress p,
    .note p,
    .collection p {
      font-size: 0.84rem;
    }
    .description :global(a),
    .description :global(button) {
      font-size: 0.8rem;
      padding-inline: 10px;
    }
    .eyebrow {
      font-size: 0.69rem;
    }
    .progress,
    .note,
    article {
      padding: 15px;
    }
    .seal {
      bottom: -16px;
      right: -4px;
      transform: scale(0.75);
    }
  }
  @media (max-width: 365px) {
    .set {
      flex-direction: column;
      text-align: center;
      padding: 22px;
    }
    .rarity {
      justify-content: center;
    }
    .progress {
      padding: 12px;
    }
    .row span {
      font-size: 0.73rem;
    }
    .sample {
      width: 86px;
    }
    .note {
      align-items: flex-start;
    }
  }
</style>
