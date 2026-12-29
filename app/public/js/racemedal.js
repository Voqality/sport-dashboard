// Médailles de course personnalisées (maquette validée) : une face avec le motif de la course,
// un dos gravé avec le vrai chrono. Petits diamants sertis sur le bord si le chrono est un record perso.

const METAL = {
  silver: { face: ['#ffffff', '#c9d1dc', '#6f7a8a'], rim: ['#f7f9fc', '#7e8899', '#e3e8ef', '#4b5463'], ink: '#262e3a' },
  gold: { face: ['#fff7d1', '#f2be4a', '#94600e'], rim: ['#ffeaa3', '#8f5a0b', '#f7d26a', '#5c3805'], ink: '#432a00' },
  platine: { face: ['#ffffff', '#bff4ff', '#a99bff', '#4b4bb0'], rim: ['#effdff', '#4fc6dc', '#e3dcff', '#2c2f7a'], ink: '#1b1f63' },
  lock: { face: ['#3b4356', '#242b3a', '#121722'], rim: ['#4a5368', '#1d2330', '#3a4256', '#121620'], ink: '#6f7a8f' },
};
const FONT = "'Barlow Condensed','Arial Narrow','Helvetica Neue',sans-serif";
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const stops = (c) => c.map((x, i) => `<stop offset="${(i / (c.length - 1)).toFixed(2)}" stop-color="${x}"/>`).join('');
const t = (x, y, s, v, w = 700, ls = 0, fill = 'INK', op = '') => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${s}" font-weight="${w}" letter-spacing="${ls}" fill="${fill}"${op ? ` fill-opacity="${op}"` : ''}>${esc(v)}</text>`;
const eng = (y, s, v, ls = 0) => t(100, y + 1.2, s, v, 800, ls, '#fff', '.35') + t(100, y, s, v, 800, ls);

function checks() {
  let out = '';
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2 === 0) out += `<rect x="${76 + i * 8}" y="${126 + j * 8}" width="8" height="8" fill="#c8102e"/>`;
  return out;
}

const FACES = {
  defi: () => '<path d="M44 182 Q70 140 96 160 Q118 122 156 182 Z" fill="INK" fill-opacity=".18"/>'
    + '<path d="M44 182 Q70 140 96 160 Q118 122 156 182" fill="none" stroke="INK" stroke-width="2"/>'
    + '<path d="M58 182 Q76 158 96 168 Q116 140 142 182" fill="none" stroke="INK" stroke-opacity=".5" stroke-width="1.2"/>'
    + '<path d="M66 178 C82 170 92 160 104 150 S124 136 128 132" fill="none" stroke="INK" stroke-width="2" stroke-dasharray="1 4" stroke-linecap="round"/>'
    + '<circle cx="134" cy="126" r="9" fill="none" stroke="INK" stroke-width="2"/>'
    + eng(206, 15, '8 KM', 3) + t(100, 128, 11, 'FINISHER', 700, 4),
  nuaille: () => eng(176, 58, '8K') + '<path d="M58 192 Q100 176 142 192" fill="none" stroke="INK" stroke-width="2"/>'
    + '<path d="M64 200 Q100 186 136 200" fill="none" stroke="INK" stroke-opacity=".5" stroke-width="1.2"/>' + t(100, 122, 11, 'FINISHER', 700, 4),
  test5k: () => '<circle cx="100" cy="156" r="30" fill="none" stroke="INK" stroke-width="2"/>'
    + '<path d="M100 134v22l12 8" fill="none" stroke="INK" stroke-width="2.5" stroke-linecap="round"/>'
    + '<rect x="94" y="120" width="12" height="6" rx="2" fill="INK"/>'
    + eng(210, 18, '5 KM', 3) + t(100, 114, 11, 'TEST', 700, 4),
  hyrox: () => '<path d="M70 150h60M76 140v20M124 140v20M68 144v12M132 144v12" stroke="INK" stroke-width="5" stroke-linecap="round"/>'
    + eng(196, 34, 'HYROX', 1) + t(100, 122, 11, 'FINISHER', 700, 4),
  geants: () => '<path d="M70 186l18-56 12 30 12-44 18 70" fill="none" stroke="INK" stroke-width="2.5" stroke-linejoin="round"/>'
    + '<path d="M60 186h80" stroke="INK" stroke-width="2"/>'
    + eng(210, 16, '10 KM', 3) + t(100, 118, 11, 'FINISHER', 700, 4),
  cholet: () => `<g transform="rotate(-8 100 150)"><rect x="74" y="124" width="52" height="52" rx="3" fill="#fbf7f0" stroke="INK" stroke-width="2"/>${checks()}`
    + '<rect x="74" y="124" width="52" height="52" rx="3" fill="none" stroke="#7a0a1c" stroke-width="2"/></g>'
    + eng(208, 20, '10 KM', 3) + t(100, 112, 10, 'FINISHER', 700, 4),
};

export const RACE_MEDALS = {
  defi: { tier: 'silver', ribA: '#2dd4e8', ribB: '#eef2f8', ring: 'DÉFI DE LA COLLINE · 9 JANVIER 2027 ·' },
  nuaille: { tier: 'silver', ribA: '#ff6b35', ribB: '#141a26', ring: '8 KM DE NUAILLÉ · 14 MARS 2027 ·' },
  test5k: { tier: 'gold', ribA: '#2dd4e8', ribB: '#141a26', ring: 'TEST 5 KM · SAISON 2027 ·' },
  hyrox: { tier: 'platine', ribA: '#a78bfa', ribB: '#eef2f8', ring: 'HYROX · JUIN 2027 · FINISHER ·' },
  geants: { tier: 'gold', ribA: '#34d399', ribB: '#141a26', ring: 'FOULÉE DES GÉANTS · 2027 ·' },
  cholet: { tier: 'gold', ribA: '#c8102e', ribB: '#fbf7f0', ring: '10 KM DE CHOLET · 31 OCT. 2027 ·' },
};

/** Petit diamant taille brillant, centré en (x, y). */
function diamond(id, x, y, s = 5) {
  return `<g transform="translate(${x} ${y})">`
    + `<path d="M${-s} ${-s * 0.35}L${-s * 0.55} ${-s}H${s * 0.55}L${s} ${-s * 0.35}L0 ${s}Z" fill="url(#${id}d)" stroke="#5f7fa6" stroke-width=".5"/>`
    + `<path d="M${-s} ${-s * 0.35}H${s}M${-s * 0.55} ${-s}L${-s * 0.2} ${-s * 0.35}L0 ${s}L${s * 0.2} ${-s * 0.35}L${s * 0.55} ${-s}" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width=".45"/>`
    + `<circle cx="${-s * 0.3}" cy="${-s * 0.6}" r="${s * 0.18}" fill="#fff"/></g>`;
}

/** Diamants sertis en arc au bas du bord de la médaille. */
function diamonds(id) {
  let out = '';
  for (const deg of [62, 76, 90, 104, 118]) {
    const a = (deg * Math.PI) / 180;
    const x = 100 + 87 * Math.cos(a), y = 160 + 87 * Math.sin(a);
    out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.6" fill="#2a2f3a" opacity=".55"/>` + diamond(id, x.toFixed(1), y.toFixed(1), deg === 90 ? 5.4 : 4.4);
  }
  return out;
}

let uid = 0;

/**
 * SVG d'une médaille de course.
 * opts : { side: 'front'|'back', size, locked, result: { time, pace, date, goal, pr } }
 *  - result.time : chrono en texte (« 43:12 ») ; pace : « 5:24 /KM » ; date : « SAM. 9 JANV. 2027 »
 *  - goal : texte du bandeau si l'objectif est battu (« SUB 43:30 ») ; pr : true → diamants
 */
export function raceMedalSvg(raceId, { side = 'front', size = 172, locked = false, result = null, fontFace = '' } = {}) {
  const m = RACE_MEDALS[raceId];
  if (!m) return '';
  const id = `rm${++uid}`;
  const metal = METAL[locked ? 'lock' : m.tier];
  const ink = metal.ink;
  const ribA = locked ? '#2a3140' : m.ribA, ribB = locked ? '#3a4256' : m.ribB;
  const ring = side === 'back' ? `FINISHER · ${result?.date ?? ''} ·` : m.ring;
  let inner;
  if (side === 'back') {
    inner = '<path d="M100 122l3 7h7l-6 4 2 7-6-4-6 4 2-7-6-4h7z" fill="INK"/>'
      + t(100, 148, 10, 'TON CHRONO', 700, 3) + eng(186, 42, result?.time ?? '–', 1) + t(100, 206, 13, result?.pace ?? '', 700, 1)
      + (result?.goal ? `<rect x="58" y="214" width="84" height="16" rx="8" fill="INK" fill-opacity=".85"/>${t(100, 226, 9.5, `${result.goal} ✓`, 700, 1.5, '#fff')}` : '');
    if (!result?.goal) inner = inner.replace('fill="INK"/>', 'fill="INK" fill-opacity=".25"/>');
  } else inner = FACES[raceId]();
  const gems = !locked && result?.pr ? diamonds(id) : '';
  const lock = locked ? '<circle cx="164" cy="226" r="20" fill="#0e131c" stroke="#3a4458" stroke-width="2"/><rect x="155" y="222" width="18" height="14" rx="3" fill="#8b98ad"/><path d="M159 222v-5a5 5 0 0 1 10 0v5" fill="none" stroke="#8b98ad" stroke-width="3"/>' : '';
  const label = `Médaille ${side === 'back' ? 'dos' : 'face'}${result?.pr ? ', record perso' : ''}${locked ? ' (à débloquer)' : ''}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 260" width="${size}" height="${Math.round(size * 1.3)}" role="img" aria-label="${label}" font-family="${FONT}" style="display:block;overflow:visible">`
    + (fontFace ? `<style>${fontFace}</style>` : '')
    + `<defs><radialGradient id="${id}f" cx="38%" cy="30%" r="80%">${stops(metal.face)}</radialGradient>`
    + `<linearGradient id="${id}r" x1="0" y1="0" x2="1" y2="1">${stops(metal.rim)}</linearGradient>`
    + `<linearGradient id="${id}d" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#d9f6ff"/><stop offset=".7" stop-color="#9fd8f5"/><stop offset="1" stop-color="#e9e3ff"/></linearGradient>`
    + `<path id="${id}c" d="M100,160 m-70,0 a70,70 0 1,1 140,0 a70,70 0 1,1 -140,0"/></defs>`
    + `<path d="M50 0H92L117 92H75Z" fill="${ribA}"/><path d="M60 0H71L96 92H85Z" fill="${ribB}"/>`
    + `<path d="M108 0H150L125 92H83Z" fill="${ribA}" opacity=".92"/><path d="M129 0H140L115 92H104Z" fill="${ribB}" opacity=".92"/>`
    + `<rect x="74" y="84" width="52" height="16" rx="4" fill="url(#${id}r)"/>`
    + `<circle cx="100" cy="160" r="92" fill="url(#${id}r)"/><circle cx="100" cy="160" r="82" fill="url(#${id}f)"/>`
    + `<circle cx="100" cy="160" r="60" fill="none" stroke="${ink}" stroke-opacity=".45" stroke-width="1.5"/>`
    + `<text font-size="12.5" font-weight="700" letter-spacing="3.2" fill="${ink}"><textPath href="#${id}c">${esc(ring)}</textPath></text>`
    + (locked ? inner.replaceAll('#c8102e', '#2a3140').replaceAll('#fbf7f0', '#3a4256').replaceAll('#7a0a1c', '#2a3140') : inner).replaceAll('INK', ink)
    + '<ellipse cx="70" cy="112" rx="42" ry="15" fill="#fff" opacity=".2" transform="rotate(-32 70 112)"/>'
    + gems + lock + '</svg>';
}
