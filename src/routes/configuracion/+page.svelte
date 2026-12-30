<script lang="ts">
  import { onMount } from 'svelte';
  import { resolve } from '$app/paths';
  import { ArrowLeft, Headphones, Mic, Hand, Play, Volume2 } from '@lucide/svelte';
  import { Button } from '#lib/components/ui/button/index.js';
  import { Input } from '#lib/components/ui/input/index.js';
  import { Label } from '#lib/components/ui/label/index.js';
  import Wardrobe from '#lib/components/Wardrobe.svelte';
  import { api } from '#lib/api.js';
  import { displayNameError, focusField } from '#lib/form-validation.js';
  import type { User } from '#lib/protocol.js';
  import { loadVoiceMode, saveVoiceMode, type VoiceMode } from '#lib/voice-settings.js';
  import { CardSounds } from '#lib/card-sounds.js';
  import {
    CARD_SOUND_STORAGE_KEY,
    CARD_VOLUME_STORAGE_KEY,
    DEFAULT_CARD_VOLUME,
    loadCardVolume,
    saveCardVolume,
    loadCardSoundsMuted,
    saveCardSoundsMuted,
  } from '#lib/sound-settings.js';

  let mode = $state<VoiceMode>('listen');
  let notice = $state('');
  let ready = $state(false);
  let wardrobeReady = $state(false);
  let sessionFailed = $state(false);
  let user = $state<User | null>(null);
  let name = $state('');
  let nameError = $state('');
  let cardsMuted = $state(false);
  let volume = $state(DEFAULT_CARD_VOLUME);
  const demo = new CardSounds();
  const choices = [
    {
      value: 'listen',
      title: 'Solo escuchar',
      text: 'Escucha la mesa sin abrir tu micrófono.',
      icon: Headphones,
    },
    {
      value: 'live',
      title: 'Micrófono abierto',
      text: 'Habla libremente mientras tengas el micrófono activado.',
      icon: Mic,
    },
    {
      value: 'push-to-talk',
      title: 'Pulsar para hablar',
      text: 'Mantén pulsado el botón de la mesa o la tecla V para hablar.',
      icon: Hand,
    },
  ] as const;

  onMount(() => {
    mode = loadVoiceMode();
    syncSounds();
    ready = true;
    void loadSession();
    return () => demo.close();
  });

  async function loadSession() {
    sessionFailed = false;
    try {
      user = await api<User | null>('/session');
      wardrobeReady = true;
    } catch {
      sessionFailed = true;
    }
  }

  async function prepareWardrobe() {
    if (user) return true;
    nameError = displayNameError(name);
    if (!nameError) {
      try {
        user = await api<User>('/guest', { name });
        return true;
      } catch (cause) {
        nameError = cause instanceof Error ? cause.message : 'No pudimos guardar tu nombre.';
      }
    }
    await focusField('settings-guest-name');
    return false;
  }

  function choose(value: VoiceMode) {
    mode = value;
    notice = saveVoiceMode(value)
      ? 'Preferencia guardada en este dispositivo.'
      : 'El navegador no permite guardar la preferencia. Puedes elegirla en la mesa.';
  }

  function syncSounds() {
    cardsMuted = loadCardSoundsMuted();
    volume = loadCardVolume();
    demo.setMuted(cardsMuted);
    demo.setVolume(volume);
  }

  function changeVolume(value: number) {
    volume = value;
    demo.setVolume(value);
    if (!saveCardVolume(value)) notice = 'El navegador no permite guardar el volumen.';
  }

  function toggleCardSounds() {
    cardsMuted = !cardsMuted;
    demo.setMuted(cardsMuted);
    notice = saveCardSoundsMuted(cardsMuted)
      ? 'Preferencia guardada en este dispositivo.'
      : 'El navegador no permite guardar la preferencia. Puedes elegirla en la mesa.';
  }
</script>

<svelte:window
  onstorage={(event) => {
    if (
      event.key === CARD_SOUND_STORAGE_KEY ||
      event.key === CARD_VOLUME_STORAGE_KEY ||
      event.key === null
    )
      syncSounds();
  }}
/>

<svelte:document
  onvisibilitychange={() => {
    if (document.hidden) demo.stop();
  }}
/>

<svelte:head>
  <title>Configuración — Retruco</title>
</svelte:head>

<main class="settings-page">
  <Button href={resolve('/')} variant="ghost"><ArrowLeft />Volver a las mesas</Button>
  <span class="eyebrow">A tu manera</span>
  <h1>Configuración</h1>
  <fieldset>
    <legend>Apariencia</legend>
    {#if sessionFailed}
      <p role="alert">No pudimos comprobar tu sesión.</p>
      <Button variant="outline" onclick={loadSession}>Reintentar sesión</Button>
    {:else if wardrobeReady && !user}
      <div class="field">
        <Label for="settings-guest-name">Tu nombre en la mesa</Label>
        <Input
          id="settings-guest-name"
          bind:value={name}
          maxlength={24}
          autocomplete="nickname"
          oninput={() => (nameError = '')}
          aria-invalid={!!nameError}
          aria-describedby={nameError ? 'settings-guest-name-error' : undefined}
        />
        {#if nameError}<p id="settings-guest-name-error" class="field-error" role="alert">
            {nameError}
          </p>{/if}
      </div>
    {/if}
    <Wardrobe beforeOpen={prepareWardrobe} disabled={!wardrobeReady} />
  </fieldset>
  <fieldset>
    <legend>Sonidos de la mesa</legend>
    <label class={['choice', { selected: !cardsMuted }]}>
      <input type="checkbox" disabled={!ready} checked={!cardsMuted} onchange={toggleCardSounds} />
      <Volume2 size={24} />
      <span>
        <strong>Sonidos al repartir y jugar</strong>
        <span class="muted">
          Cartas, cantos, aviso de los últimos 10 segundos y celebraciones. La voz se controla por
          separado.
        </span>
      </span>
    </label>
    <div class="effects-level">
      <label for="effects-volume">
        Volumen de efectos <span>{volume} %</span>
      </label>
      <input
        id="effects-volume"
        type="range"
        min="5"
        max="100"
        step="5"
        value={volume}
        aria-valuetext={volume + ' %'}
        disabled={!ready || cardsMuted}
        oninput={(event) => changeVolume(event.currentTarget.valueAsNumber)}
      />
      <Button variant="outline" disabled={!ready || cardsMuted} onclick={() => demo.preview()}>
        <Play size={16} />Probar sonido
      </Button>
    </div>
  </fieldset>
  <p class="muted">
    Elige cómo quieres conversar. En cada mesa decides cuándo entrar al audio y activar el
    micrófono.
  </p>
  <fieldset>
    <legend>Modo de voz</legend>
    {#each choices as choice (choice.value)}
      <label class={['choice', { selected: mode === choice.value }]}>
        <input
          type="radio"
          disabled={!ready}
          name="voice-mode"
          value={choice.value}
          checked={mode === choice.value}
          onchange={() => choose(choice.value)}
        />
        <choice.icon size={24} />
        <span>
          <strong>{choice.title}</strong>
          <span class="muted">{choice.text}</span>
        </span>
      </label>
    {/each}
  </fieldset>
  <p class="muted">
    Todos pueden escuchar. La persona que crea la mesa decide si los espectadores también pueden
    hablar. Usa auriculares para evitar eco.
  </p>
  <p role="status">{notice}</p>
</main>

<style>
  .settings-page {
    width: min(640px, calc(100% - 32px));
    margin: 32px auto;
  }
  .eyebrow {
    display: block;
    margin-top: 40px;
  }
  h1 {
    font-size: clamp(2rem, 6vw, 3.5rem);
    margin: 12px 0;
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 32px 0;
    display: grid;
    gap: 12px;
  }
  legend {
    font-weight: 700;
    margin-bottom: 16px;
  }
  .effects-level {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    column-gap: 20px;
    padding: 6px 0;
  }
  .effects-level label {
    grid-column: 1;
    display: flex;
    justify-content: space-between;
    gap: 8px;
    font-weight: 600;
  }
  .effects-level span {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .effects-level input {
    grid-column: 1;
    min-width: 0;
    width: 100%;
    height: 36px;
  }
  .effects-level :global(button) {
    grid-column: 2;
    grid-row: 1 / 3;
  }
  @media (max-width: 420px) {
    .effects-level {
      grid-template-columns: 1fr;
      row-gap: 4px;
    }
    .effects-level :global(button) {
      grid-column: 1;
      grid-row: auto;
    }
  }
  .choice {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 20px;
    border: 1px solid var(--border);
    border-radius: 16px;
    cursor: pointer;
  }
  .choice.selected {
    background: color-mix(in srgb, var(--primary) 10%, transparent);
    border-color: var(--primary);
  }
  .choice > span {
    display: grid;
    gap: 6px;
  }
  .choice :global(svg) {
    flex-shrink: 0;
  }
  input {
    accent-color: var(--primary);
  }
</style>
