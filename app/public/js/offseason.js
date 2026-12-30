// Hors saison : 3 semaines de récupération après le 10 km de Cholet (1er au 21 novembre 2027).
import { renfoSession } from './season2027.js';

export const OFF_START = '2027-11-01';
export const OFF_WEEKS = 3;
export const OFF_PHASES = [{ name: 'Récupération', weeks: [1, 2, 3] }];

const add = (key, n) => { const d = new Date(`${key}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

function footing(date, week, min, { optional = false, strides = false, ef } = {}) {
  return {
    id: `run-${date}`, date, sport: 'run', week, optional,
    title: `Footing ${min} min`,
    detail: `${min} min très faciles${strides ? ' + 4 lignes droites' : ''}${optional ? ' · si l’envie est là' : ''}`,
    estKm: Math.round(min / 7),
    steps: [{ kind: 'easy', label: `${min} min en endurance`, min, pace: ef }, ...(strides ? [{ kind: 'work', label: '4 lignes droites', min: 2, pace: 'souple' }] : [])],
  };
}

/** Séances des 3 semaines de récupération. ef : allure d'endurance (texte). */
export function buildOffseason(ef) {
  const out = [];
  const plan = [
    // semaine 1 : coupure, rien d'obligatoire
    [{ d: 2, run: 20, optional: true }, { d: 3, renfo: true }, { d: 5, run: 25, optional: true }],
    // semaine 2 : reprise douce
    [{ d: 1, run: 30 }, { d: 3, renfo: true }, { d: 5, run: 35 }],
    // semaine 3 : on remet du rythme
    [{ d: 1, run: 35, strides: true }, { d: 3, renfo: true }, { d: 6, run: 45 }],
  ];
  plan.forEach((days, w) => {
    const monday = add(OFF_START, w * 7);
    for (const x of days) {
      const date = add(monday, x.d);
      if (x.renfo) out.push({ ...renfoSession(date, { light: true, title: 'Renfo récup', detail: '2 tours tranquilles, juste pour bouger' }), week: w + 1 });
      else out.push(footing(date, w + 1, x.run, { optional: x.optional, strides: x.strides, ef }));
    }
  });
  return out;
}
