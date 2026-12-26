// Two wall elevations and a felt print. Coordinates match the joinery in
// build.py. All lettering is drawn here so no installed font is required.
import sharp from 'sharp';
import { join } from 'node:path';

const directory = process.argv[2];
const repeat = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join('');
let seed = 1967;
function random() {
  seed = (1664525 * seed + 1013904223) >>> 0;
  return seed / 4294967296;
}

async function print(name, width, height, drawing, grain) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
      width="${width}" height="${height}">${drawing}</svg>`;
  const paper = await sharp(Buffer.from(svg), { density: 144 })
    .resize(width)
    .removeAlpha()
    .raw()
    .toBuffer();
  for (let i = 0; i < paper.length; i += 3) {
    const speck = grain * (random() + random() - 1);
    for (let j = i; j < i + 3; j++)
      paper[j] = Math.min(255, Math.max(0, Math.round(paper[j] + speck)));
  }
  await sharp(paper, { raw: { width, height, channels: 3 } })
    .png()
    .toFile(join(directory, name + '.png'));
}

// Cut by hand on an irregular 40 × 60 grid.
const type = {
  E: 'M0 1L39 0 38 12 14 13 14 24 33 23 34 35 14 36 14 48 39 47 38 60 1 60Z',
  L: 'M1 0H15L14 47L39 46V59L0 60Z',
  P: 'M1 60V2L24 0Q41 0 40 18Q40 39 16 39L15 60ZM15 12V28Q26 28 26 19Q26 11 15 12Z',
  R: 'M0 60L1 2L21 0Q39 0 39 17Q39 30 29 34L42 59L26 60L15 37V60ZM15 12V26Q26 26 26 18Q26 11 15 12Z',
  I: 'M3 0H36V11H27L26 48H37V60H3V49H13L14 11H3Z',
  C: 'M40 20L26 22Q26 10 21 11Q13 10 14 32Q14 50 21 49Q27 49 27 39L40 40Q39 61 20 60Q0 61 1 30Q0 0 20 0Q38 -1 40 20Z',
  O: 'M1 29Q0 0 21 0Q42 0 41 30Q41 60 20 60Q0 61 1 29ZM15 30Q15 49 21 49Q27 49 27 30Q27 11 21 11Q15 11 15 30Z',
  N: 'M1 60V0H14L27 31V1H40V60H28L14 29V60Z',
  A: 'M0 60L11 0H29L41 59H27L25 49H14L13 60ZM16 38H24L19 13Z',
  V: 'M0 1L15 0L21 42L28 0L41 1L29 60H12Z',
  S: 'M39 16L26 19Q24 8 17 12Q9 17 25 25Q42 33 39 47Q37 59 21 60Q3 60 0 43L14 40Q16 52 23 48Q29 43 16 36Q-2 27 1 14Q3 0 20 0Q37 0 39 16Z',
  T: 'M0 0H40V14H27L26 60H13V14L0 13Z',
  U: 'M1 0H15V41Q15 50 21 49Q27 49 27 40V1L40 0V40Q40 60 21 60Q0 60 1 41Z',
};
function letters(text, x, y, scale, color) {
  return `<g transform="translate(${x} ${y}) scale(${scale})" fill="${color}" fill-rule="evenodd">
    ${[...text].map((c, i) => (c === ' ' ? '' : `<path transform="translate(${i * 46} ${(i % 3) - 1}) rotate(${i % 2 ? 1 : -1})" d="${type[c]}"/>`)).join('')}</g>`;
}

function wear(width, height, count) {
  return repeat(count, (i) => {
    const x = Math.floor(random() * width),
      y = Math.floor(random() * height);
    const w = 1 + Math.round(random() ** 4 * 21);
    return `<path opacity="${0.12 + random() * 0.35}" fill="${i % 4 ? '#f1cf91' : '#2b2522'}" d="M${x} ${y}l${w} -1 -${w * 0.5} 2 -${w * 0.61} 1Z"/>`;
  });
}

// A perico perched on the one of swords, the local club's old enamel sign.
function bird() {
  return `<path fill="#152e2d" d="M91 201L9 272L48 260L30 278L111 231Q177 250 210 191Q218 162 205 129Q228 91 202 63Q175 39 142 51Q111 59 102 116Z"/>
    <path fill="#3e896b" d="M88 219Q107 180 108 110Q117 52 161 54L192 61L177 87Q164 108 193 130Q231 193 158 222L126 214L39 261Z"/>
    <path fill="#e2ad44" d="M165 140L197 126Q228 205 158 222Q182 197 165 140Z"/>
    <path fill="#172e30" d="M33 240Q83 207 89 135Q94 103 140 106Q184 120 152 170L107 216Z"/>
    <path fill="#83a454" d="M93 155Q101 106 142 112Q171 123 145 150L121 160L143 132L112 152L126 126Z"/>
    <path fill="#478675" d="M62 221L111 161L102 188L138 154L124 185Z"/>
    <path fill="#edc65e" d="M127 87Q137 54 166 55L191 61L179 82L153 74Z"/>
    <path fill="#d84c2d" d="M157 55L176 47L200 61L183 68Z"/>
    <path fill="#17292b" d="M186 74Q249 75 231 124L220 116L201 133Q176 113 186 74Z"/>
    <path fill="#f3ca7c" d="M191 77Q234 79 231 111Q212 95 193 107Z"/>
    <circle cx="160" cy="89" r="14" fill="#fae2ab"/><circle cx="162" cy="89" r="8" fill="#10292c"/><circle cx="164" cy="85" r="2" fill="#fae2ab"/>
    <path fill="none" stroke="#24312a" stroke-width="6" d="M128 216L134 231M140 218L147 232M157 216L166 232"/> `;
}

function sign() {
  return `<g transform="translate(410 384) rotate(-4 184 179)">
    <path fill="#593622" opacity=".56" d="M4 20L373 8L368 371L10 384Z"/>
    <path fill="#e9bb7a" d="M0 5L363 0L358 358L4 367Z"/>
    <path fill="none" stroke="#792d21" stroke-width="4" d="M10 16L352 10L349 348L13 355Z"/>
    <path fill="#ac3927" d="M26 27L336 20L332 270L28 279Z"/>
    <circle cx="181" cy="151" r="105" fill="#f0bd55"/>
    ${repeat(18, (i) => `<path transform="rotate(${i * 20} 181 151)" fill="#f1ce8b" d="M180 56L170 33L186 30Z"/>`)}
    <g transform="translate(62 -4)">${bird()}</g>
    <g transform="translate(232 108) rotate(12)">
      <rect width="74" height="119" rx="5" fill="#f6dfaf" stroke="#253332" stroke-width="5"/>
      <path fill="#296871" stroke="#203434" stroke-width="2" d="M36 12L46 27L41 82L31 82L28 27Z"/>
      <path fill="#b74923" d="M16 78H58V87H42V104H30V87H16Z"/>
    </g>
    ${letters('EL PERICO', 23, 291, 0.765, '#183033')}
    ${wear(356, 358, 150)}
    <g fill="#382f28"><circle cx="20" cy="22" r="4"/><circle cx="346" cy="19" r="4"/><circle cx="341" cy="338" r="4"/></g>
  </g>`;
}

function chalkboard() {
  const marks = repeat(2, (k) =>
    repeat(3, (row) =>
      repeat(5, (j) => {
        const x = k * 155 + 68 + j * 21,
          y = 102 + row * 65 + random() * 6;
        const d = j === 4 ? `M${x - 93} ${y + 34}l94 -35` : `M${x} ${y}l-7 39`;
        return `<path d="${d}" stroke="#e1d6ac" stroke-width="${3 + random() * 2}" opacity="${0.55 + random() * 0.41}"/>`;
      }),
    ),
  );
  return `<g transform="translate(425 405) rotate(1.4)">
    <rect width="375" height="348" fill="#503625"/><rect x="13" y="13" width="348" height="313" fill="#203837"/>
    ${letters('SOL', 72, 33, 0.61, '#d6d6ae')}${letters('LUNA', 215, 33, 0.61, '#d6d6ae')}
    <path fill="none" stroke="#d6d6ae" stroke-width="4" d="M34 87L340 80M190 28L185 315"/>
    ${marks}
    <path fill="#513825" d="M-16 323H384V351H-16Z"/><path stroke="#dad8af" stroke-width="9" d="M46 319H91M281 319H300"/>
    ${wear(363, 334, 70)}
  </g>`;
}

function plaster(side) {
  const bright = side ? '#9f9d76' : '#d19a58';
  const scuffs = repeat(120, (i) => {
    const x = random() * 2048,
      y = random() * 760;
    return `<path fill="${i % 2 ? '#332d27' : '#f1b969'}" opacity=".09" d="M${x} ${y}l${random() * 85} -5 -17 3 25 2 -51 6Z"/>`;
  });
  return `<defs>
      <radialGradient id="paint" cx=".49" cy=".56" r=".6">
        <stop stop-color="${bright}"/><stop offset=".7" stop-color="${side ? '#416560' : '#965338'}"/><stop offset="1" stop-color="#413132"/>
      </radialGradient>
      <pattern id="bands" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(23)">
        <path fill="#172b31" d="M0 0H2V7H0Z"/>
      </pattern>
      <pattern id="boards" width="112" height="268" patternUnits="userSpaceOnUse">
        <path fill="#1e4643" d="M0 0H112V268H0Z"/><path fill="#2f5347" d="M5 0H13V268H5Z"/>
        <path stroke="#112c33" stroke-width="4" d="M0 0V268"/>
        <path stroke="#233b36" stroke-width="3" d="M81 0V133L75 181V268M31 112V230"/>
      </pattern>
      <radialGradient id="spill">
        <stop stop-color="#fdb662" stop-opacity=".87"/><stop offset=".68" stop-color="#ee9142" stop-opacity=".34"/><stop offset="1" stop-color="#ef9859" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="shade" x2="0" y2="1">
        <stop stop-color="#100e20" stop-opacity=".68"/><stop offset="1" stop-color="#100e20" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="corner">
        <stop stop-color="#170f20" stop-opacity=".74"/><stop offset="1" stop-color="#1d1929" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <rect width="2048" height="1024" fill="url(#paint)"/>
    <path fill="#213e43" opacity=".55" d="M0 0H2048V314L1473 283L90 913H0Z"/>
    <path fill="url(#bands)" opacity=".58" d="M0 0H2048V330L1473 298L90 928H0Z"/>
    <path fill="#181d2c" opacity=".23" d="M0 0H2048V132H0ZM0 0H184L209 840H0ZM1880 0H2048V1024H1937Z"/>
    ${scuffs}
    <path fill="#54392b" opacity=".47" d="M330 70L820 47L789 72L536 88L590 91Z"/>
    <path stroke="#ab4933" stroke-width="11" d="M0 795H2048"/>
    <rect y="810" width="2048" height="214" fill="url(#boards)"/>
    <ellipse cx="1490" cy="544" rx="693" ry="421" fill="url(#spill)"/>
    <path fill="#131528" opacity=".38" d="M1158 317L1088 381L1075 786L1875 784L1937 713V322Z"/>
    <path fill="url(#shade)" d="M1135 725H1931V808H1135ZM178 776H868V914H178Z"/>
    <g fill="url(#corner)"><path d="M0 0H200V1024H0Z"/><path transform="translate(2048 0) scale(-1 1)" d="M0 0H222V1024H0Z"/></g>
    <path fill="url(#shade)" d="M0 798H2048V856H0Z"/>
    <path transform="translate(0 1024) scale(1 -1)" fill="url(#shade)" d="M0 0H2048V148H0Z"/>
    <path fill="#201520" opacity=".43" d="M${side ? '328 698L517 679L522' : '166 676L222 649L392 640L432'} 781H161Z"/>
    ${side ? chalkboard() : sign()}
    <path opacity=".46" fill="#212628" d="M336 779L751 787L823 881L352 843Z"/>
    ${wear(2048, 1024, 1360)}`;
}

function cloth() {
  return `<defs>
    <radialGradient id="pool" r="66%"><stop stop-color="#286457"/><stop offset=".65" stop-color="#174b40"/><stop offset="1" stop-color="#102e2d"/></radialGradient>
    <linearGradient id="shade" x2="0" y2="1"><stop stop-color="#061b21" stop-opacity=".66"/><stop offset="1" stop-color="#031d23" stop-opacity="0"/></linearGradient>
    <pattern id="weave" width="7" height="7" patternUnits="userSpaceOnUse"><path stroke="#bed3a4" stroke-width="1" d="M0 7L7 0M0 0L7 7"/></pattern>
  </defs>
  <rect width="1024" height="1024" fill="url(#pool)"/>
  <rect width="1024" height="1024" fill="url(#weave)" opacity=".046"/>
  ${repeat(
    4,
    (
      i,
    ) => `<g transform="rotate(${i * 90} 512 512)"><rect width="1024" height="44" fill="url(#shade)"/>
    <g fill="none" stroke="#d7ae62" opacity=".58"><path stroke-width="3" d="M23 515V92Q94 93 93 23H515"/><path stroke-width="1.6" d="M31 515V102Q104 99 102 31H515"/>
    <path stroke-width="3" d="M27 29H70Q68 67 27 70ZM27 29L52 51"/></g>
    <path fill="#a39157" d="M491 27l21 -7 20 7 -20 7Z"/></g>`,
  )}
  <g transform="translate(512 512)" opacity=".21" fill="none" stroke="#cdba79">
    <circle r="96" stroke-width="3"/><circle r="88" stroke-width="2" stroke-dasharray="2 6"/>
    <g transform="translate(-74 -90) scale(.57)" stroke="none">${bird().replace(/#[a-f\d]{6}/g, (c) => (['#152e2d', '#172e30', '#17292b', '#10292c'].includes(c) ? '#043a31' : '#c2b471'))}</g>
  </g>
  <g opacity=".16">${wear(1024, 1024, 460)}</g>`;
}

await print('Perico', 2048, 1024, plaster(false), 16);
await print('Cantina', 2048, 1024, plaster(true), 16);
await print('Felt', 1024, 1024, cloth(), 9);

// Keep the grain directional when the boards wrap around all four walls.
// Each strip has its own patina and shares the same packed image.
const woods = [
  ['#8a4934', '#b06b45', '#602f2a'],
  ['#be7345', '#edb362', '#8a442a'],
  ['#245a55', '#4d9480', '#103338'],
  ['#44262b', '#76402e', '#241621'],
];
const pine = woods
  .map(
    ([base, light, dark], row) => `<g transform="translate(0 ${row * 192})">
 <path fill="${base}" d="M0 0H768V192H0Z"/>
 ${repeat(275, (i) => {
   const x = random() * 1030 - 265,
     y = 6 + random() * 178,
     w = 35 + random() * 325;
   return `<path stroke="${i % 3 ? dark : light}" fill="none" stroke-opacity="${0.07 + 0.51 * random()}" stroke-width="${0.4 + random() ** 4 * 3.4}" d="M${x} ${y}q${w * 0.44} ${7 * Math.sin(y * 0.09)} ${w} ${random() * 1.5}"/>`;
 })}
 ${repeat(
   7,
   (
     i,
   ) => `<g transform="translate(${i * 124} ${16 + random() * 153}) rotate(${random() * 5 - 3})" stroke="${dark}" fill="none" opacity=".44">
   <ellipse rx="37" ry="6"/><ellipse rx="25" ry="4"/><ellipse rx="13" ry="2.5" fill="${dark}"/>
 </g>`,
 )}
 ${wear(768, 192, 95)}
 </g>`,
  )
  .join('');
await print('Pine', 768, 768, pine, 11);

// The top half wraps the horizon. The three narrow strips below it are
// painted washes for the individually modelled mountain ranges.
function valley() {
  const clouds = repeat(52, (i) => {
    const x = random() * 970,
      y = 92 + random() * 113,
      w = 19 + random() * 127;
    return `<path transform="translate(${x} ${y}) scale(${w / 100} ${0.2 + random()})" fill="${i % 3 ? '#fcbf81' : '#945c79'}" opacity="${0.11 + 0.29 * random()}" d="M0 0L18 -3L54 -4L47 -6L75 -5L77 -2L100 -2L72 1L46 1Z"/>`;
  });
  const ridges = [
    ['#655975', '#bd7a75'],
    ['#384c66', '#84607b'],
    ['#1c394e', '#5b576e'],
  ];
  return `<defs>
    <linearGradient id="dusk" x2="0" y2="1">
      <stop stop-color="#1c3552"/><stop offset=".28" stop-color="#484673"/><stop offset=".45" stop-color="#966682"/>
      <stop offset=".56" stop-color="#ec8a5f"/><stop offset=".68" stop-color="#ffd190"/><stop offset="1" stop-color="#ec9c62"/>
    </linearGradient>
    <radialGradient id="lastLight">
      <stop stop-color="#ffed9e"/><stop offset=".19" stop-color="#ffbe63" stop-opacity=".8"/>
      <stop offset=".58" stop-color="#ffa45c" stop-opacity=".3"/><stop offset="1" stop-color="#ffa366" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <path fill="url(#dusk)" d="M0 0H1024V288H0Z"/>
  <ellipse fill="url(#lastLight)" cx="367" cy="162" rx="165" ry="94"/>
  ${clouds}
  ${ridges
    .map(
      ([crest, haze], i) => `<g transform="translate(0 ${288 + i * 96})">
     <linearGradient id="ridge${i}" x2="0" y2="1"><stop stop-color="${crest}"/><stop offset=".35" stop-color="${crest}"/><stop offset="1" stop-color="${haze}"/></linearGradient>
     <path fill="url(#ridge${i})" d="M0 0H1024V96H0Z"/>
     ${repeat(63, () => `<path transform="translate(${random() * 1024} 0) scale(${random() < 0.55 ? -1 : 1} 1)" opacity="${0.02 + random() * 0.068}" fill="${random() < 0.5 ? '#090d2a' : '#f69a74'}" d="M0 ${random() * 44}L${random() * 106} 72L${random() * 117} 93Z"/>`)}
   </g>`,
    )
    .join('')}`;
}
await print('Valley', 1024, 576, valley(), 9);
