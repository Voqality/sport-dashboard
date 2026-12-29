// Dessin des trophées (SVG), identique à la maquette validée : médaille, hexagone, bouclier, rosace, plaque.
// Métal : bronze, silver, gold, platine, legend ; lock = pas encore gagné.

const GRAD = {
  bronze: { r: 80, face: [[0, '#ffe0c2'], [0.45, '#d48a52'], [1, '#7a3d17']], rim: [[0, '#f6c08f'], [0.35, '#8a4519'], [0.6, '#e09a63'], [1, '#4f240a']] },
  silver: { r: 80, face: [[0, '#ffffff'], [0.45, '#c9d1dc'], [1, '#6f7a8a']], rim: [[0, '#f7f9fc'], [0.35, '#7e8899'], [0.6, '#e3e8ef'], [1, '#4b5463']] },
  gold: { r: 80, face: [[0, '#fff7d1'], [0.45, '#f2be4a'], [1, '#94600e']], rim: [[0, '#ffeaa3'], [0.35, '#8f5a0b'], [0.6, '#f7d26a'], [1, '#5c3805']] },
  platine: { r: 85, face: [[0, '#ffffff'], [0.35, '#bff4ff'], [0.7, '#a99bff'], [1, '#4b4bb0']], rim: [[0, '#effdff'], [0.3, '#4fc6dc'], [0.55, '#e3dcff'], [0.8, '#7b6ef0'], [1, '#2c2f7a']] },
  legend: { r: 85, face: [[0, '#3a3f52'], [0.5, '#151926'], [1, '#05070c']], rim: [[0, '#fff1b8'], [0.3, '#b47d14'], [0.55, '#ffd76b'], [0.8, '#7a4d06'], [1, '#3d2602']] },
  lock: { r: 80, face: [[0, '#3b4356'], [0.5, '#242b3a'], [1, '#121722']], rim: [[0, '#4a5368'], [0.4, '#1d2330'], [0.6, '#3a4256'], [1, '#121620']] },
};
const INK = { bronze: '#3d1a05', silver: '#262e3a', gold: '#432a00', platine: '#1b1f63', legend: '#f5c451', lock: '#6f7a8f' };
const FONT = "'Barlow Condensed','Arial Narrow','Helvetica Neue',sans-serif";

export const TIER_NAMES = { bronze: 'Bronze', silver: 'Argent', gold: 'Or', platine: 'Platine', legend: 'Légendaire' };
export const TIER_COLORS = { bronze: '#e0a274', silver: '#c9d1dc', gold: '#f5c451', platine: '#9fe6f0', legend: '#ffd76b' };

let uid = 0;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function stops(list) {
  return list.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('');
}

let rosettePts = null;
function rosette() {
  if (rosettePts) return rosettePts;
  const pts = [];
  for (let i = 0; i < 64; i++) {
    const a = (Math.PI * 2 * i) / 64 - Math.PI / 2;
    const r = i % 2 ? 84 : 94;
    pts.push(`${(100 + r * Math.cos(a)).toFixed(1)},${(120 + r * Math.sin(a)).toFixed(1)}`);
  }
  return (rosettePts = pts.join(' '));
}

/**
 * SVG d'un trophée. t : { shape, tier, top, big, bottom, bigSize, ribA, ribB, name }.
 * opts : { size (px de large), locked, fontFace (règle @font-face à embarquer, pour l'export en image) }.
 */
export function badgeSvg(t, { size = 150, locked = false, fontFace = '' } = {}) {
  const id = `b${++uid}`;
  const tier = locked ? 'lock' : t.tier;
  const ink = INK[tier];
  const g = GRAD[tier];
  const F = `url(#${id}f)`, R = `url(#${id}r)`;
  const ribA = locked ? '#2a3140' : t.ribA;
  const ribB = locked ? '#3a4256' : t.ribB;
  const ribInk = ['#eef2f8', '#f5c451', '#2dd4e8', '#ff6b35', '#ffffff'].includes(ribA) ? '#06080d' : '#ffffff';
  const bs = t.bigSize;
  const base = { medal: 166, hex: 118, shield: 124, rosette: 120, plate: 120 }[t.shape];
  const by = Math.round(base + bs * 0.34);
  const big = `<text x="100" y="${by + 1.5}" text-anchor="middle" font-size="${bs}" font-weight="800" fill="#fff" fill-opacity=".35">${esc(t.big)}</text>`
    + `<text x="100" y="${by}" text-anchor="middle" font-size="${bs}" font-weight="800" fill="${ink}">${esc(t.big)}</text>`;
  const txt = (y, s, ls, v, w = 700, fill = ink) => `<text x="100" y="${y}" text-anchor="middle" font-size="${s}" font-weight="${w}" letter-spacing="${ls}" fill="${fill}">${esc(v)}</text>`;
  const gloss = (cx, cy, rx, ry, rot, op = 0.2) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#fff" opacity="${op}" transform="rotate(${rot} ${cx} ${cy})"/>`;

  let body = '';
  if (t.shape === 'medal') {
    body = `<path d="M50 0H92L117 98H75Z" fill="${ribA}"/><path d="M60 0H71L96 98H85Z" fill="${ribB}"/>`
      + `<path d="M108 0H150L125 98H83Z" fill="${ribA}" opacity=".92"/><path d="M129 0H140L115 98H104Z" fill="${ribB}" opacity=".92"/>`
      + `<rect x="74" y="90" width="52" height="16" rx="4" fill="${R}"/>`
      + `<circle cx="100" cy="166" r="80" fill="${R}"/><circle cx="100" cy="166" r="68" fill="${F}"/>`
      + `<circle cx="100" cy="166" r="61" fill="none" stroke="${ink}" stroke-opacity=".4" stroke-width="2" stroke-dasharray="0.5 5" stroke-linecap="round"/>`
      + txt(134, 15, 4, t.top) + big + txt(210, 14, 2.5, t.bottom) + gloss(74, 126, 40, 16, -32);
  } else if (t.shape === 'hex') {
    body = `<polygon points="100,22 184,70 184,166 100,214 16,166 16,70" fill="${R}"/>`
      + `<polygon points="100,36 172,77 172,159 100,200 28,159 28,77" fill="${F}"/>`
      + `<polygon points="100,46 163,82 163,154 100,190 37,154 37,82" fill="none" stroke="${ink}" stroke-opacity=".35" stroke-width="1.5"/>`
      + txt(92, 14, 4, t.top) + big
      + `<path d="M6 176H194L182 194L194 212H6L18 194Z" fill="${ribA}"/><path d="M6 176H194L190 182H10Z" fill="#fff" opacity=".18"/>`
      + txt(201, 19, 2, t.bottom, 800, ribInk) + gloss(72, 78, 36, 13, -30);
  } else if (t.shape === 'shield') {
    body = `<path d="M100 20L180 46V122C180 176 142 210 100 230C58 210 20 176 20 122V46Z" fill="${R}"/>`
      + `<path d="M100 34L167 56V122C167 168 135 197 100 215C65 197 33 168 33 122V56Z" fill="${F}"/>`
      + `<path d="M100 44L158 63V122C158 162 130 188 100 204C70 188 42 162 42 122V63Z" fill="none" stroke="${ink}" stroke-opacity=".35" stroke-width="1.5"/>`
      + `<path d="M100 58L105 70H118L108 78L112 91L100 83L88 91L92 78L82 70H95Z" fill="${ink}"/>`
      + txt(114, 16, 5, t.top) + big + txt(182, 13, 2, t.bottom) + gloss(72, 70, 34, 12, -28);
  } else if (t.shape === 'rosette') {
    body = `<path d="M72 186L54 246L74 236L86 250L102 192Z" fill="${ribA}"/><path d="M128 186L146 246L126 236L114 250L98 192Z" fill="${ribB}"/>`
      + `<polygon points="${rosette()}" fill="${R}"/><circle cx="100" cy="120" r="72" fill="${F}"/>`
      + `<circle cx="100" cy="120" r="64" fill="none" stroke="${ink}" stroke-opacity=".4" stroke-width="1.5"/>`
      + txt(90, 14, 4, t.top) + big + txt(160, 16, 4, t.bottom, 800) + gloss(74, 82, 36, 13, -30);
  } else {
    body = `<polygon points="54,30 146,30 186,70 186,170 146,210 54,210 14,170 14,70" fill="${R}"/>`
      + `<polygon points="60,44 140,44 172,76 172,164 140,196 60,196 28,164 28,76" fill="${F}"/>`
      + [[62, 58], [138, 58], [62, 182], [138, 182]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="${R}"/>`).join('')
      + `<rect x="40" y="76" width="120" height="3" rx="1.5" fill="${ribA}"/>`
      + txt(100, 14, 4, t.top) + big
      + `<rect x="40" y="162" width="120" height="3" rx="1.5" fill="${ribA}"/>`
      + txt(186, 13, 2.5, t.bottom) + gloss(72, 70, 38, 12, -24, 0.18);
  }
  const lock = locked
    ? '<circle cx="164" cy="214" r="22" fill="#0e131c" stroke="#3a4458" stroke-width="2"/><rect x="154" y="210" width="20" height="15" rx="3" fill="#8b98ad"/><path d="M158 210V205a6 6 0 0 1 12 0V210" fill="none" stroke="#8b98ad" stroke-width="3"/>'
    : '';
  const w = size, h = Math.round(size * 1.25);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 250" width="${w}" height="${h}" role="img" aria-label="${esc(t.name)}${locked ? ' (à débloquer)' : ''}" font-family="${FONT}" style="display:block;overflow:visible">`
    + (fontFace ? `<style>${fontFace}</style>` : '')
    + `<defs><radialGradient id="${id}f" cx="38%" cy="30%" r="${g.r}%">${stops(g.face)}</radialGradient>`
    + `<linearGradient id="${id}r" x1="0" y1="0" x2="1" y2="1">${stops(g.rim)}</linearGradient></defs>`
    + body + lock + '</svg>';
}
