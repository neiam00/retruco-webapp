<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { onDestroy } from 'svelte';
  import { Check, Plus, LockKeyhole, Globe } from '@lucide/svelte';
  import { api, ApiError } from '#lib/api.js';
  import { Button } from '#lib/components/ui/button/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { Label } from '#lib/components/ui/label/index.js';
  import { focusAlert } from '#lib/form-validation.js';
  import { colors, symbols, type Color, type SymbolName } from './club.js';
  import Crest from './Crest.svelte';

  let { onexpired }: { onexpired: () => void } = $props();
  let name = $state('');
  let tag = $state('');
  let color = $state<Color>('jade');
  let symbol = $state<SymbolName>('crown');
  let closed = $state(false);
  let creating = $state(false);
  let error = $state('');
  let active = true;
  onDestroy(() => {
    active = false;
  });
  const palette = Object.keys(colors) as Color[];
  const icons = Object.keys(symbols) as SymbolName[];
  const initials = $derived(tag.trim().toUpperCase().slice(0, 5));
  async function create(event: SubmitEvent) {
    event.preventDefault();
    if (creating) return;
    if (name.trim().length < 3) {
      error = 'Escribe un nombre de al menos 3 caracteres.';
      return;
    }
    if (!/^[A-Z0-9]{2,5}$/.test(initials)) {
      error = 'La sigla debe tener de 2 a 5 letras o números.';
      return;
    }
    creating = true;
    error = '';
    try {
      const club = await api<{ code: string }>('/clubs', {
        name: name.trim(),
        tag: initials,
        color,
        symbol,
        private: closed,
      });
      if (active) await goto(resolve(`/clubes?c=${club.code}`));
    } catch (cause) {
      if (!active) return;
      if (cause instanceof ApiError && [401, 403].includes(cause.status)) onexpired();
      else
        error =
          cause instanceof ApiError
            ? cause.message
            : 'No pudimos confirmar la creación. Actualiza tus clubes antes de volver a intentarlo.';
    } finally {
      creating = false;
    }
  }
</script>

<form class="club-panel build" onsubmit={create} novalidate>
  <div class="row spread">
    <h2>Fundar un club</h2>
    <span class="pill">Hasta 24</span>
  </div>
  <div class="preview" style:--tint={colors[color][1]}>
    <Crest tag={initials || 'R'} {color} {symbol} size={86} />
    <div>
      <strong>{name.trim() || 'Tu club'}</strong>
      <span>{closed ? 'Por invitación' : 'Abierto a todos'}</span>
    </div>
  </div>
  <div class="name">
    <div class="field">
      <Label for="club-name">Nombre</Label>
      <Input
        id="club-name"
        bind:value={name}
        maxlength={32}
        placeholder="Los del Ávila"
        autocomplete="off"
        disabled={creating}
      />
    </div>
    <div class="field">
      <Label for="club-tag">Sigla</Label>
      <Input
        id="club-tag"
        class="uppercase"
        bind:value={tag}
        maxlength={5}
        placeholder="AV"
        autocapitalize="characters"
        spellcheck={false}
        autocomplete="off"
        disabled={creating}
      />
    </div>
  </div>
  <fieldset disabled={creating}>
    <legend>Color del escudo</legend>
    <div class="choices">
      {#each palette as value (value)}
        <button
          type="button"
          class="swatch"
          title={colors[value][0]}
          aria-label={colors[value][0]}
          aria-pressed={color === value}
          onclick={() => (color = value)}
        >
          <span style:--tint={colors[value][2]}>
            {#if color === value}<Check size={17} />{/if}
          </span>
        </button>
      {/each}
    </div>
  </fieldset>
  <fieldset disabled={creating}>
    <legend>Símbolo</legend>
    <div class="choices">
      {#each icons as mark (mark)}
        <button
          type="button"
          class="mark"
          title={symbols[mark]}
          aria-label={symbols[mark]}
          aria-pressed={symbol === mark}
          onclick={() => (symbol = mark)}
        >
          <Crest tag={initials || 'R'} {color} symbol={mark} size={38} />
        </button>
      {/each}
    </div>
  </fieldset>
  <fieldset disabled={creating}>
    <legend>Acceso</legend>
    <div class="visibility">
      <button type="button" aria-pressed={!closed} onclick={() => (closed = false)}>
        <Globe size={16} />Público
      </button>
      <button type="button" aria-pressed={closed} onclick={() => (closed = true)}>
        <LockKeyhole size={16} />Privado
      </button>
    </div>
    <p class="muted">
      {closed
        ? 'Solo se entra con el código o enlace. Tu club queda fuera de la clasificación pública.'
        : 'Cualquiera con cuenta puede ver los miembros y unirse si hay cupo.'}
    </p>
  </fieldset>
  {#if error}<p class="error" role="alert" tabindex="-1" {@attach focusAlert}>{error}</p>{/if}
  <Button type="submit" disabled={creating}><Plus />{creating ? 'Creando…' : 'Crear club'}</Button>
</form>

<style>
  .build {
    display: grid;
    gap: 16px;
    min-width: 0;
  }
  .preview {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 12px;
    border-radius: 12px;
    background:
      repeating-linear-gradient(120deg, #fff1 0 1px, transparent 1px 7px),
      linear-gradient(120deg, var(--tint), #101713);
    color: #fff2da;
    overflow-wrap: anywhere;
  }
  .preview strong,
  .preview span {
    display: block;
  }
  .preview strong {
    font-size: 1.18rem;
    font-weight: 900;
  }
  .preview span {
    color: #e1e6da;
    font-size: 0.82rem;
    margin-top: 4px;
  }
  .name {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 88px;
    gap: 10px;
  }
  .name .field,
  fieldset {
    min-width: 0;
  }
  legend {
    font-size: 0.86rem;
    font-weight: 750;
    margin-bottom: 7px;
  }
  .choices,
  .visibility {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 5px;
  }
  button {
    cursor: pointer;
    min-width: 0;
    border: 1px solid var(--border);
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--background);
    border-radius: 9px;
    min-height: 44px;
  }
  button:hover {
    background: var(--accent);
  }
  button[aria-pressed='true'] {
    border-color: var(--ring);
    color: var(--ring);
    background: #263d2d;
  }
  .swatch span {
    background: var(--tint);
    color: white;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    border: 1px solid #fff3;
  }
  .mark {
    padding: 2px;
  }
  .visibility {
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .visibility button {
    gap: 6px;
    font-weight: 750;
    font-size: 0.9rem;
  }
  fieldset p {
    margin-top: 8px;
    font-size: 0.8rem;
    line-height: 1.4;
  }
  @media (max-width: 380px) {
    .name {
      grid-template-columns: minmax(0, 1fr) 75px;
    }
    .choices {
      gap: 3px;
    }
  }
</style>
