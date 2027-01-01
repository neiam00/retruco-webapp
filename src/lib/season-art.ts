import type { Emblem } from './protocol.js';

export interface SeasonReward extends Emblem {
  claimedTier: number;
  equipped: boolean;
}

export interface Collection {
  current: string;
  placements: number;
  progress: { players: 2 | 4; games: number; scoredWins: number }[];
  seasons: SeasonReward[];
}

// Original, dated editions. The sky and rosette vary with the month,
// while the metal follows the best earned division.
const editions = [
  ['Sol de los Andes', '#283052', '#ff9a6a'],
  ['Carnaval de El Callao', '#571948', '#f389c4'],
  ['Viento de Paraguaná', '#5b3821', '#ffc862'],
  ['Lluvia del Orinoco', '#173d55', '#6bd0e9'],
  ['Flor de mayo', '#4c235b', '#d5a4fc'],
  ['Canto del llano', '#284633', '#b4dd75'],
  ['Luz de Margarita', '#064951', '#54ebd7'],
  ['Oro del Caroní', '#4b3223', '#ffd27b'],
  ['Rayo del Catatumbo', '#242a61', '#ade2ff'],
  ['Cumbre del Ávila', '#124331', '#88e3be'],
  ['Ocaso de Canaima', '#681e27', '#ff8e79'],
  ['Estrella del Sur', '#253465', '#93d4ff'],
] as const;
const metals = ['#e7ab7c', '#e6f2fc', '#ffd163', '#80fff1', '#ebc0ff', '#ffe48b'];
const names = ['Bronce', 'Plata', 'Oro', 'Diamante', 'Maestro', 'Corona de campeón'];
const cache = new Map<string, string>();

export function edition(emblem: Emblem) {
  const month = Number(emblem.season.slice(5));
  const [title, sky, light] = editions[month - 1] ?? editions[0];
  const grade = Math.max(0, Math.min(5, emblem.tier - 1));
  return { title, sky, light, metal: metals[grade], grade: names[grade], month };
}

export function artURL(emblem: Emblem, back = false) {
  const key = `${emblem.season}:${emblem.tier}:${back}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const { sky, light, metal, month } = edition(emblem);
  const year = Number(emblem.season.slice(0, 4));
  const serial = `${String(month).padStart(2, '0')} · ${year}`;
  const rays = 6 + ((month + year) % 5);
  const points = Array.from(
    { length: rays },
    (_, i) =>
      `<g transform="rotate(${(360 * i) / rays})"><path d="M0 -48 7 -23 0 -9 -7 -23Z" fill="${metal}"/><path d="M0 -48 7 -23 0 -9Z" fill="${sky}" opacity=".35"/><circle cy="-55" r="2.5" fill="${light}"/></g>`,
  ).join('');
  const icon =
    emblem.tier === 6
      ? `<path fill="${metal}" d="M-35 -21 -14 -9 0 -33 14 -9 35 -21 25 14 -25 14ZM-25 18H25V24H-25Z"/><path d="M0 -14 7 -3 0 8 -7 -3Z" fill="${sky}"/>`
      : points +
        `<circle r="12" fill="${sky}" stroke="${metal}" stroke-width="3"/><path d="M0 -9 6 0 0 9 -6 0Z" fill="${light}"/>`;
  const seal = `<circle r="64" fill="${sky}" stroke="${metal}" stroke-width="6"/><circle r="56" stroke="${light}" stroke-width="2" fill="none" opacity=".6"/>${icon}`;
  const band = `<g fill="none" stroke="${metal}" stroke-width="2.5"><path d="M17 91V17H190V91M25 76V25H182V76M35 28Q103 99 172 28M16 48 104 108 191 48"/><path d="M45 92 67 78 83 93 103 70 126 93 143 78 162 92" stroke="${light}"/><path d="M103 29 115 45 103 60 92 45Z" fill="${metal}"/><circle cx="40" cy="40" r="5"/><circle cx="167" cy="40" r="5"/></g>`;
  const card = `<rect width="207" height="319" rx="15" fill="#ffefd2"/>
  <rect x="6" y="6" width="195" height="307" rx="10" fill="${sky}"/>
  <rect x="12" y="12" width="183" height="295" rx="6" fill="url(#h)" stroke="${metal}" stroke-width="2"/>
  ${band}<g transform="rotate(180 103.5 159.5)">${band}</g>
  <path d="M103 60 188 159 103 259 19 159Z" stroke="${metal}" stroke-width="4" fill="${sky}"/>
  <path d="M104 73 179 159 104 246 28 159Z" stroke="${light}" stroke-width="1.8" fill="none"/>
  <g transform="translate(103.5 159)">${seal}</g>
  <rect x="55" y="264" width="97" height="24" rx="12" fill="${sky}" stroke="${metal}" stroke-width="2"/>
  <text x="103.5" y="281" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="15" fill="${metal}">${serial}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${back ? 414 : 140}" height="${back ? 638 : 140}" viewBox="${back ? '0 0 207 319' : '-70 -70 140 140'}">
  <defs><pattern id="h" width="13" height="18" patternUnits="userSpaceOnUse"><path d="M0 9 6.5 0 13 9 6.5 18Z" fill="none" stroke="${light}" opacity=".25"/></pattern></defs>${back ? card : seal}</svg>`;
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  if (cache.size >= 128) cache.clear();
  cache.set(key, url);
  return url;
}
