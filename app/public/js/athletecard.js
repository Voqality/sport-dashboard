// Carte d'athlète (maquette validée) : 5 paliers, du bronze brossé à l'holographique diamantée.
import { STAT_INFO } from './hybrid.js';

export const CARD_SHAPE = 'M30 4 H270 L296 30 V376 Q296 404 268 416 L150 438 L32 416 Q4 404 4 376 V30 Z';
const INNER = 'M34 16 H266 L284 34 V372 Q284 394 262 404 L150 425 L38 404 Q16 394 16 372 V34 Z';
const F = "'Barlow Condensed','Arial Narrow',sans-serif";

export const CARD_TIERS = {
  bronze: { name: 'Bronze', rim: ['#f6c08f', '#8a4519', '#e09a63', '#4f240a'], face: ['#e8a877', '#a95f2c', '#5a2a0c'], ink: '#2e1203', hi: '#ffe0c2' },
  silver: { name: 'Argent', rim: ['#ffffff', '#7e8899', '#e3e8ef', '#3b4350'], face: ['#f4f7fb', '#b9c2cf', '#6f7a8a'], ink: '#17202b', hi: '#ffffff' },
  gold: { name: 'Or', rim: ['#fff3c4', '#8f5a0b', '#f7d26a', '#5c3805'], face: ['#fff2c2', '#efb93f', '#8a560a'], ink: '#2e1c00', hi: '#fffbe6' },
  platine: { name: 'Platine', rim: ['#ffffff', '#4fc6dc', '#e3dcff', '#5145b8'], face: ['#f2fdff', '#b5ecf7', '#a99bff'], ink: '#141a5a', hi: '#ffffff' },
  legend: { name: 'Holographique diamantée', rim: ['#fff1b8', '#b47d14', '#ffffff', '#7a4d06'], face: ['#232838', '#0d111c', '#04060b'], ink: '#fff7e0', hi: '#ffffff' },
};
const ORDER = ['bronze', 'silver', 'gold', 'platine', 'legend'];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const stops = (c) => c.map((x, i) => `<stop offset="${(i / (c.length - 1)).toFixed(2)}" stop-color="${x}"/>`).join('');
const rad = (d) => (d * Math.PI) / 180;

function rng(seed) { // mulberry32 : le même motif à chaque affichage
  let a = seed;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function chevrons(n, cx, cy, ink) {
  let out = '';
  for (let i = 0; i < n; i++) {
    const y = cy - (n - 1) * 7 + i * 14;
    out += `<path d="M${cx - 17} ${y - 4} L${cx} ${y + 8} L${cx + 17} ${y - 4}" fill="none" stroke="${ink}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return out;
}
function star4(cx, cy, r, fill, op = 1) {
  const k = r * 0.22;
  return `<path d="M${cx} ${cy - r} Q${cx + k} ${cy - k} ${cx + r} ${cy} Q${cx + k} ${cy + k} ${cx} ${cy + r} Q${cx - k} ${cy + k} ${cx - r} ${cy} Q${cx - k} ${cy - k} ${cx} ${cy - r} Z" fill="${fill}" opacity="${op}"/>`;
}
function laurel(cx, cy, r, ink) {
  let out = '';
  for (const side of [-1, 1]) for (let i = 0; i < 7; i++) {
    const a = side < 0 ? rad(115 + i * 17) : rad(65 - i * 17);
    const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
    const rot = (a * 180) / Math.PI + (side < 0 ? 90 : -90) + side * -30;
    out += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="7" ry="3.2" fill="${ink}" opacity=".8" transform="rotate(${rot.toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
  }
  return out;
}
function brilliant(cx, cy, s, p) {
  const t = cy - s * 0.55, g = cy - s * 0.15, b = cy + s * 0.85;
  let out = `<polygon points="${cx - s * 0.5},${t} ${cx + s * 0.5},${t} ${cx + s},${g} ${cx},${b} ${cx - s},${g}" fill="url(#${p}dg)" stroke="#fff" stroke-opacity=".9" stroke-width="1.2"/>`;
  out += `<polygon points="${cx - s * 0.5},${t} ${cx + s * 0.5},${t} ${cx + s},${g} ${cx - s},${g}" fill="#fff" fill-opacity=".25"/>`;
  for (const x of [cx - s * 0.5, cx, cx + s * 0.5]) out += `<line x1="${x}" y1="${t}" x2="${cx}" y2="${b}" stroke="#fff" stroke-opacity=".55" stroke-width=".9"/>`;
  for (const x of [cx - s, cx - s * 0.5, cx + s * 0.5, cx + s]) out += `<line x1="${x}" y1="${g}" x2="${cx + (x - cx) * 0.35}" y2="${t}" stroke="#fff" stroke-opacity=".45" stroke-width=".8"/>`;
  return out + `<line x1="${cx - s}" y1="${g}" x2="${cx + s}" y2="${g}" stroke="#fff" stroke-opacity=".8" stroke-width="1"/>`;
}
function facets(seed) {
  const r = rng(seed);
  const pts = [];
  for (let j = 0; j < 9; j++) {
    const row = [];
    for (let i = 0; i < 7; i++) row.push([i * 50 - 10 + (r() * 28 - 14) + (j % 2 ? 25 : 0), j * 55 - 10 + (r() * 24 - 12)]);
    pts.push(row);
  }
  let out = '';
  for (let j = 0; j < 8; j++) for (let i = 0; i < 6; i++) {
    const [a, b, c, d] = [pts[j][i], pts[j][i + 1], pts[j + 1][i], pts[j + 1][i + 1]];
    for (const tri of [[a, b, c], [b, d, c]]) {
      out += `<polygon points="${tri.map(([x, y]) => `${x.toFixed(0)},${y.toFixed(0)}`).join(' ')}" fill="#fff" fill-opacity="${(0.02 + r() * 0.14).toFixed(2)}" stroke="#fff" stroke-opacity=".1" stroke-width=".6"/>`;
    }
  }
  return out;
}

let uid = 0;

/**
 * SVG de la carte. a : résultat d'athleteStats ({ stats, overall, rank }) ; name : nom affiché.
 * opts : { width (px), fontFace (pour l'export en image) }
 */
export function athleteCardSvg(a, name, { width = 300, fontFace = '' } = {}) {
  const key = a.rank.tier;
  const T = CARD_TIERS[key];
  const p = `ac${++uid}`;
  const ink = T.ink, dia = key === 'legend';
  const MX = 150, MY = 150, R = 52;
  const numfill = dia ? `url(#${p}txt)` : ink;
  const defs = `<linearGradient id="${p}rim" x1="0" y1="0" x2="1" y2="1">${stops(T.rim)}</linearGradient>`
    + `<radialGradient id="${p}face" cx="35%" cy="22%" r="95%">${stops(T.face)}</radialGradient>`
    + `<clipPath id="${p}clip"><path d="${INNER}"/></clipPath>`
    + `<linearGradient id="${p}gl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".38"/><stop offset=".58" stop-color="#fff" stop-opacity="0"/></linearGradient>`
    + `<radialGradient id="${p}med" cx="35%" cy="30%" r="80%">${stops(dia ? ['#3a4058', '#141826', '#05070c'] : T.face)}</radialGradient>`
    + `<linearGradient id="${p}dg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#cdf5ff"/><stop offset=".6" stop-color="#ffd1f4"/><stop offset=".8" stop-color="#d7ccff"/><stop offset="1" stop-color="#fff6c8"/></linearGradient>`
    + `<linearGradient id="${p}holo" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff4fd8"/><stop offset=".2" stop-color="#7a5cff"/><stop offset=".4" stop-color="#22d3ee"/><stop offset=".6" stop-color="#4ade80"/><stop offset=".8" stop-color="#facc15"/><stop offset="1" stop-color="#ff4fd8"/></linearGradient>`
    + `<linearGradient id="${p}txt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffdf2"/><stop offset=".55" stop-color="#ffd76b"/><stop offset="1" stop-color="#b47d14"/></linearGradient>`;

  let pat = '';
  if (key === 'bronze') for (let y = 0; y < 440; y += 4) pat += `<line x1="0" y1="${y}" x2="300" y2="${y + 6}" stroke="#fff" stroke-opacity="${(0.05 + (y % 7) * 0.008).toFixed(3)}" stroke-width=".7"/>`;
  else if (key === 'silver') {
    for (let r = 18; r < 330; r += 7) pat += `<circle cx="${MX}" cy="${MY}" r="${r}" fill="none" stroke="${ink}" stroke-opacity=".09" stroke-width=".8"/>`;
    for (let r = 40; r < 300; r += 22) pat += `<ellipse cx="${MX}" cy="${MY}" rx="${r}" ry="${(r * 0.55).toFixed(1)}" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width=".7" transform="rotate(${r * 3} ${MX} ${MY})"/>`;
  } else if (key === 'gold') {
    for (let d = 0; d < 360; d += 12) pat += `<path d="M${MX} ${MY} L${(MX + 400 * Math.cos(rad(d - 3))).toFixed(0)} ${(MY + 400 * Math.sin(rad(d - 3))).toFixed(0)} L${(MX + 400 * Math.cos(rad(d + 3))).toFixed(0)} ${(MY + 400 * Math.sin(rad(d + 3))).toFixed(0)} Z" fill="#fff" fill-opacity="${Math.floor(d / 12) % 2 ? 0.16 : 0.04}"/>`;
  } else if (key === 'platine') pat = facets(7);
  else pat = facets(11) + `<rect width="300" height="440" fill="url(#${p}holo)" opacity=".38" style="mix-blend-mode:color-dodge"/><rect width="300" height="440" fill="url(#${p}holo)" opacity=".16" transform="rotate(25 150 220)"/>`;

  const ins = key === 'bronze' ? chevrons(1, MX, MY, ink)
    : key === 'silver' ? chevrons(2, MX, MY, ink)
      : key === 'gold' ? chevrons(3, MX, MY + 4, ink) + star4(MX, MY - 30, 9, ink)
        : key === 'platine' ? star4(MX, MY, 30, ink) + star4(MX, MY, 14, '#fff', 0.9) + star4(MX + 26, MY - 24, 7, ink)
          : brilliant(MX, MY - 4, 32, p);
  let med = `<circle cx="${MX}" cy="${MY}" r="${R + 7}" fill="url(#${p}rim)"/><circle cx="${MX}" cy="${MY}" r="${R}" fill="url(#${p}med)"/>`
    + `<circle cx="${MX}" cy="${MY}" r="${R - 6}" fill="none" stroke="${dia ? '#ffd76b' : ink}" stroke-opacity=".45" stroke-width="1.2" stroke-dasharray="1 4" stroke-linecap="round"/>`;
  if (key === 'gold') med = laurel(MX, MY, R + 22, ink) + med;
  if (key === 'platine' || dia) {
    let rays = '';
    for (let d = 0; d < 360; d += 30) rays += `<path d="M${MX} ${MY} L${(MX + (R + 30) * Math.cos(rad(d))).toFixed(0)} ${(MY + (R + 30) * Math.sin(rad(d))).toFixed(0)}" stroke="#fff" stroke-opacity=".35" stroke-width="1"/>`;
    med = rays + med;
  }
  const txt = dia ? '#fff7e0' : ink;
  const head = `<text x="34" y="78" font-size="58" font-weight="800" fill="${numfill}" letter-spacing="-1">${a.overall}</text>`
    + `<text x="36" y="98" font-size="14" font-weight="800" letter-spacing="2.5" fill="${txt}">${esc(a.rank.name.toUpperCase())}</text>`
    + `<text x="266" y="56" text-anchor="end" font-size="12" font-weight="700" letter-spacing="3" fill="${txt}" fill-opacity=".75">SAISON</text>`
    + `<text x="266" y="80" text-anchor="end" font-size="24" font-weight="800" fill="${txt}">2027</text>`;
  const nm = esc(String(name).toUpperCase().slice(0, 16));
  const band = `<rect x="16" y="226" width="268" height="54" fill="${dia ? '#000' : ink}" fill-opacity="${dia ? 0.55 : 0.9}"/>`
    + `<rect x="16" y="226" width="268" height="1.5" fill="url(#${p}rim)"/><rect x="16" y="278.5" width="268" height="1.5" fill="url(#${p}rim)"/>`
    + `<text x="150" y="257" text-anchor="middle" font-size="${nm.length > 12 ? 23 : 28}" font-weight="800" letter-spacing="2" fill="${dia ? `url(#${p}txt)` : T.hi}">${nm}</text>`
    + `<text x="150" y="273" text-anchor="middle" font-size="10" font-weight="700" letter-spacing="4.5" fill="${T.hi}" fill-opacity=".75">ATHLÈTE HYBRIDE</text>`;
  let st = '';
  STAT_INFO.forEach((s, i) => {
    const x = i % 2 === 0 ? 46 : 166, y = 314 + Math.floor(i / 2) * 30;
    st += `<text x="${x}" y="${y}" font-size="25" font-weight="800" fill="${numfill}">${a.stats[s.id]}</text><text x="${x + 38}" y="${y}" font-size="16" font-weight="700" letter-spacing="1.5" fill="${txt}" fill-opacity=".8">${s.label}</text>`;
  });
  st += `<line x1="150" y1="294" x2="150" y2="370" stroke="${txt}" stroke-opacity=".3"/>`;
  const lvl = ORDER.indexOf(key) + 1;
  let pips = '';
  for (let i = 0; i < 5; i++) {
    const cx = 150 + (i - 2) * 16, cy = 396, on = i < lvl;
    pips += `<path d="M${cx} ${cy - 5} L${cx + 5} ${cy} L${cx} ${cy + 5} L${cx - 5} ${cy} Z" fill="${on ? (dia ? `url(#${p}dg)` : txt) : 'none'}" stroke="${txt}" stroke-opacity="${on ? 1 : 0.4}" stroke-width="1"/>`;
  }
  let studs = '';
  if (dia) {
    for (const [x, y] of [[60, 4], [105, 4], [150, 4], [195, 4], [240, 4], [4, 110], [4, 200], [4, 290], [296, 110], [296, 200], [296, 290]]) {
      studs += `<circle cx="${x}" cy="${y + 1}" r="7.5" fill="#2a1a02" stroke="#ffd76b" stroke-width="1.2"/>` + brilliant(x, y + 1.5, 6, p);
    }
    for (const [x, y, r] of [[250, 120, 9], [58, 190, 6], [236, 206, 5], [70, 128, 4], [262, 340, 6], [40, 350, 4]]) studs += `<g class="spark">${star4(x, y, r, '#fff', 0.95)}</g>`;
  }
  const edge = `<path d="${CARD_SHAPE}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="1"/>`
    + (dia ? `<path d="${CARD_SHAPE}" fill="none" stroke="url(#${p}holo)" stroke-width="2.5" opacity=".9"/>` : '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 -8 316 456" width="${width}" height="${Math.round((width * 456) / 316)}" role="img" aria-label="Carte d’athlète ${T.name} : ${a.overall}, rang ${esc(a.rank.name)}" font-family="${F}" style="display:block">`
    + (fontFace ? `<style>${fontFace}</style>` : '')
    + `<defs>${defs}</defs><path d="${CARD_SHAPE}" fill="url(#${p}rim)"/><path d="${INNER}" fill="url(#${p}face)"/>`
    + `<g clip-path="url(#${p}clip)">${pat}<rect width="300" height="440" fill="url(#${p}gl)"/></g>${edge}`
    + `<path d="${INNER}" fill="none" stroke="${T.hi}" stroke-opacity=".5" stroke-width="1"/>`
    + med + ins + head + band + st + pips + studs + '</svg>';
}
