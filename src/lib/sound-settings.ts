export const CARD_SOUND_STORAGE_KEY = 'retruco.cards.muted';

export function loadCardSoundsMuted(): boolean {
  try {
    return localStorage.getItem(CARD_SOUND_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveCardSoundsMuted(muted: boolean): boolean {
  try {
    localStorage.setItem(CARD_SOUND_STORAGE_KEY, String(muted));
    return true;
  } catch {
    return false;
  }
}

export const CARD_VOLUME_STORAGE_KEY = 'retruco.cards.volume';
export const DEFAULT_CARD_VOLUME = 80;

export function loadCardVolume() {
  try {
    const value = Number(localStorage.getItem(CARD_VOLUME_STORAGE_KEY));
    if (value >= 5 && value <= 100) return value;
  } catch {
    // Keep the default when storage is unavailable.
  }
  return DEFAULT_CARD_VOLUME;
}

export function saveCardVolume(volume: number) {
  try {
    localStorage.setItem(CARD_VOLUME_STORAGE_KEY, String(volume));
    return true;
  } catch {
    return false;
  }
}
