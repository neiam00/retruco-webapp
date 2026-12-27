<script lang="ts">
  let { grand }: { grand: boolean } = $props();
  const ink = ['#ffcd58', '#fff4a1', '#65e9ac', '#f45031', '#4bbcdc'];
  // Stable paper cuts. Separate the horizontal throw and gravity so a
  // piece keeps drifting as it slows at the top of its arc.
  function variation(i: number) {
    return ((i * 71 + 13) % 103) / 103;
  }
</script>

<div class={['burst', { grand }]} aria-hidden="true">
  {#each Array.from({ length: grand ? 72 : 26 }, (_, i) => i) as i (i)}
    {const side = $derived(i % 2 ? -1 : 1)}
    {const distance = $derived(variation(i))}
    <i
      class={{ star: i % 5 === 0 }}
      style:--ink={ink[(i + Math.floor(i / 5)) % ink.length]}
      style:--x={side * (grand ? 6 + distance * 58 : 10 + distance * 38) + 'cqw'}
      style:--height={-(grand ? 26 + 48 * variation(i * 3) : 9 + 27 * variation(i * 3)) + 'cqh'}
      style:--twist={side * (160 + variation(i * 5) * 680) + 'deg'}
      style:--time={(grand ? 1.95 : 1.04) + variation(i * 7) * (grand ? 1.05 : 0.61) + 's'}
      style:--wait={variation(i * 2) * (grand ? 0.56 : 0.24) + 's'}
      style:--w={5 + distance * 5 + 'px'}
    >
      <b></b>
    </i>
  {/each}
</div>

<style>
  .burst {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
    container-type: size;
  }
  i,
  b {
    position: absolute;
    display: block;
  }
  i {
    top: 40%;
    left: 50%;
    animation: scatter var(--time) var(--wait) cubic-bezier(0.12, 0.52, 0.35, 1) both;
  }
  .grand i {
    top: 54%;
  }
  b {
    width: var(--w);
    height: calc(1.65 * var(--w));
    background: var(--ink);
    border-radius: 1px;
    animation: fall var(--time) var(--wait) linear both;
  }
  .star b {
    width: calc(var(--w) * 2.4);
    height: calc(var(--w) * 2.4);
    clip-path: polygon(50% 0, 62% 36%, 100% 50%, 62% 64%, 50% 100%, 38% 64%, 0 50%, 38% 36%);
  }
  @keyframes scatter {
    from {
      transform: translateX(0);
    }
    to {
      transform: translateX(var(--x));
    }
  }
  @keyframes fall {
    0% {
      opacity: 0;
      transform: translateY(0) rotate(0deg) rotateY(0deg);
      animation-timing-function: cubic-bezier(0.14, 0.61, 0.56, 1);
    }
    8% {
      opacity: 1;
    }
    29% {
      transform: translateY(var(--height)) rotate(calc(0.34 * var(--twist))) rotateY(281deg);
      animation-timing-function: cubic-bezier(0.38, 0, 0.82, 0.54);
    }
    74% {
      opacity: 1;
    }
    100% {
      opacity: 0;
      transform: translateY(66cqh) rotate(var(--twist)) rotateY(820deg);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .burst {
      display: none;
    }
  }
</style>
