<script lang="ts">
  import { Crown, Swords, Sun, Flame, Zap, Mountain } from '@lucide/svelte';
  import { colors, type Color, type SymbolName } from './club.js';

  let {
    id,
    tag,
    color,
    symbol,
    size = 56,
  }: { id?: string; tag: string; color: Color; symbol: SymbolName; size?: number } = $props();
  const marks = {
    crown: Crown,
    swords: Swords,
    sun: Sun,
    flame: Flame,
    bolt: Zap,
    mountain: Mountain,
  };
  const Mark = $derived(marks[symbol]);
  const palette = $derived(colors[color]);
</script>

<svg {id} aria-hidden="true" width={size} height={size} viewBox="0 0 112 112" fill="none">
  <path
    d="M56 4Q77 15 101 12V49Q101 89 56 108Q11 89 11 49V12Q35 15 56 4Z"
    fill="#10211d"
    stroke="#f0cc83"
    stroke-width="4"
  />
  <path
    d="M56 10Q77 20 96 17V49Q96 84 56 102Q16 84 16 49V17Q35 20 56 10Z"
    fill={palette[1]}
    stroke="#ffe09e"
    stroke-width="1.5"
  />
  <path d="M56 11L70 16V93L56 101L42 93V16Z" fill={palette[2]} />
  <path d="M25 26V55M87 26V55" stroke={palette[2]} stroke-width="6" />
  <path d="M56 12Q77 22 95 18V50Q95 83 56 101Z" fill="#fff" opacity=".08" />
  <g transform="translate(35 20)" color="#ffedc1"><Mark size={42} strokeWidth={2.25} /></g>
  <path
    d="M4 62L20 65H92L108 62L104 73L108 84L89 81H23L4 84L8 73Z"
    fill="#e2ad51"
    stroke="#302516"
    stroke-width="2"
  />
  <rect
    x="15"
    y="62"
    width="82"
    height="23"
    rx="3"
    fill="#ffe0a1"
    stroke="#302516"
    stroke-width="2"
  />
  <text
    x="56"
    y="79.7"
    text-anchor="middle"
    letter-spacing="1"
    font-size={tag.length > 4 ? 16 : 18}
    font-weight="1000"
    fill="#282418"
  >
    {tag}
  </text>
  <path d="M56 88L60 92L56 96L52 92Z" fill="#ffe2a9" />
</svg>

<style>
  svg {
    display: block;
    flex-shrink: 0;
    max-width: 100%;
    height: auto;
    filter: drop-shadow(0 3px 2px #070d0c50);
  }
</style>
