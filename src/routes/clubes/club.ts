export const colors = {
  jade: ['Jade', '#165441', '#318f69'],
  ruby: ['Rubí', '#81292f', '#cb4b53'],
  ocean: ['Océano', '#183f77', '#3279bb'],
  plum: ['Ciruela', '#553073', '#9356c0'],
  amber: ['Ámbar', '#813d14', '#d47722'],
  slate: ['Grafito', '#273340', '#566679'],
};

export const symbols = {
  crown: 'Corona',
  swords: 'Espadas',
  sun: 'Sol',
  flame: 'Llama',
  bolt: 'Rayo',
  mountain: 'Montaña',
};
export type Color = keyof typeof colors;
export type SymbolName = keyof typeof symbols;
export const capacity = 24;

export type Club = {
  code: string;
  name: string;
  tag: string;
  color: Color;
  symbol: SymbolName;
  private: boolean;
  owner: string;
  count: number;
  wins: number;
  rank: number;
  member: boolean;
  blocked: boolean;
  inAnotherClub: boolean;
  roster?: { name: string; joinedAt: string; wins: number }[];
  banned?: string[];
};
export type Directory = { start: string; end: string; clubs: Club[]; mine?: Club };
export type Change =
  | { action: 'join' | 'leave' }
  | { action: 'remove' | 'allow' | 'transfer'; name: string }
  | { action: 'dissolve'; confirm: string };

export function clubCode(text: string) {
  let value = text.trim();
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      value = url.pathname.replace(/\/$/, '').endsWith('/clubes')
        ? (url.searchParams.get('c') ?? '')
        : '';
    } catch {
      return '';
    }
  }
  value = value.toUpperCase().replace(/[\s-]/g, '');
  return /^[A-Z0-9]{8}$/.test(value) ? value : '';
}

export function weekLabel(start: string, end: string) {
  const date = new Intl.DateTimeFormat('es-VE', {
    day: 'numeric',
    month: 'short',
    timeZone: 'America/Caracas',
  });
  return date.format(new Date(start)) + ' – ' + date.format(new Date(Date.parse(end) - 1));
}

export function joinStatus(club: Club) {
  if (club.blocked) return 'El capitán debe autorizar tu regreso al club.';
  if (club.inAnotherClub)
    return 'Ya perteneces a un club. Para cambiar, primero debes salir del tuyo.';
  if (club.count >= capacity) return 'El club ya tiene sus 24 miembros.';
  return '';
}
