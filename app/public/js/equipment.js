// Équipement à la maison : ce que tu as, à quoi ça sert, et ce qu'il faut prévoir pour chaque séance.

export const EQUIPMENT = [
  { id: 'montre', name: 'Montre', use: 'Allures et fréquence cardiaque sur chaque sortie ; tes courses arrivent dans l’appli via Strava.' },
  { id: 'gilet-hydratation', name: 'Gilet d’hydratation', use: 'Sorties de plus d’1 h et sorties longues de l’été : bois toutes les 15 à 20 min.' },
  { id: 'corde', name: 'Corde à sauter', use: 'Échauffement du renfo : réveille les mollets et les chevilles, travaille la réactivité du pied.' },
  { id: 'elastiques', name: 'Élastiques', use: 'Activation des fessiers et des épaules avant le renfo et avant le fractionné.' },
  { id: 'roulette', name: 'Roulette abdo', use: 'Gainage en fin de renfo : tient le buste droit en fin de course.' },
  { id: 'sac-leste', name: 'Sac lesté', use: 'Fentes marchées lestées.' },
  { id: 'gilet-leste', name: 'Gilet lesté', use: 'Variante des fentes, et pour rendre le farmer carry et les burpees plus durs (spécial HYROX).' },
  { id: 'sac-sable', name: 'Sac de sable', use: 'Wall ball maison.' },
  { id: 'bidons', name: '2 bidons d’eau', use: 'Farmer carry.' },
  { id: 'halteres', name: '2 haltères', use: 'Variante du farmer carry et des fentes ; thrusters à la place du wall ball.' },
  { id: 'barre-ez', name: 'Barre EZ', use: 'Variante : soulevé de terre jambes tendues léger et rowing, pour les ischios et le dos.' },
];

export const DEFAULT_OWNED = EQUIPMENT.map(e => e.id);
export const gearName = (id) => EQUIPMENT.find(e => e.id === id)?.name ?? id;

/** Variantes possibles d'un exercice de renfo avec ton matériel. */
export const ALTERNATIVES = {
  'fentes-lestees': ['gilet-leste', 'halteres'],
  'wall-ball': ['halteres'],
  'farmer-carry': ['halteres'],
};
export const MAIN_GEAR = { 'fentes-lestees': 'sac-leste', 'wall-ball': 'sac-sable', 'farmer-carry': 'bidons' };

/** Échauffement et bonus du renfo, selon le matériel que tu as. */
export function renfoExtras(owned, { light = false } = {}) {
  const has = (id) => owned.includes(id);
  const warmup = [];
  if (has('corde')) warmup.push(light ? '2 × 1 min de corde à sauter' : '3 × 1 min de corde à sauter, 30 s de pause');
  if (has('elastiques')) warmup.push('élastique aux genoux : 10 pas chassés de chaque côté, 10 ponts fessiers ; élastique aux mains : 15 écartés d’épaules');
  if (!warmup.length) warmup.push('5 min de footing léger ou de jumping jacks');
  const bonus = !light && has('roulette') ? 'Roulette abdo 3 × 8, à genoux, dos plat (arrête-toi avant que le bas du dos se creuse)' : '';
  return { warmup, bonus };
}

/** Ce qu'il faut prévoir pour une séance (ids d'équipement que tu as). */
export function gearFor(session, owned) {
  const out = [];
  const add = (id) => { if (owned.includes(id) && !out.includes(id)) out.push(id); };
  if (session.sport === 'run' || session.sport === 'hyrox' || session.sport === 'foot') add('montre');
  if (session.sport === 'run') {
    const minutes = (session.steps ?? []).reduce((a, s) => a + (s.min ?? 0), 0);
    const summer = /-0[6-8]-/.test(session.date);
    if (minutes >= 70 || session.estKm >= 12 || (summer && session.estKm >= 9)) add('gilet-hydratation');
    if (/30\/30|× (400|800|1 000)|fartlek|côte|VMA/i.test(`${session.title} ${session.detail ?? ''}`)) add('elastiques');
  }
  if (session.sport === 'muscu') {
    add('corde'); add('elastiques');
    for (const ex of session.exercises ?? []) {
      const main = MAIN_GEAR[ex.id];
      if (main && owned.includes(main)) add(main);
      else for (const alt of ALTERNATIVES[ex.id] ?? []) { if (owned.includes(alt)) { add(alt); break; } }
    }
    add('roulette');
  }
  return out;
}
