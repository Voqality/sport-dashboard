// Saison 2027 : 40 semaines du lundi 25 janvier au dimanche 31 octobre 2027, objectif 10 km de Cholet.
// Semaine type (saison de foot) : lun repos · mar qualité · mer sortie longue · jeu renfo maison ·
// ven foot (fixe) · sam footing facile (option) · dim match (fixe).
// Été (S22 → S31, 21 juin → 29 août) : pas de foot, 4 sorties de course, sortie longue le dimanche.
// Une semaine allégée toutes les 4 semaines. Allures calculées à partir de la VMA (recalée après les tests).

export const SEASON_START = '2027-01-25';
export const SEASON_WEEKS = 40;

export const SEASON_PHASES = [
  { name: 'Base', weeks: range(1, 10) },
  { name: 'Développement', weeks: range(11, 22) },
  { name: 'Spécifique été', weeks: range(23, 34) },
  { name: 'Compétition', weeks: range(35, 40) },
];

export const SUMMER = { from: 22, to: 31 };
/** Le circuit de renfo devient « spécial HYROX » à partir du 1er avril. */
export const HYROX_RENFO_FROM = '2027-04-01';

/** Allures objectif (fixes, ne dépendent pas de la VMA). */
export const GOAL_PACES = { a10: '5:00', a8: '5:15', a5: '4:54' };

function range(a, b) { return Array.from({ length: b - a + 1 }, (_, k) => a + k); }

function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

const fmt = (secPerKm) => {
  let m = Math.floor(secPerKm / 60);
  let s = Math.round(secPerKm % 60);
  if (s === 60) { m++; s = 0; }
  return `${m}:${String(s).padStart(2, '0')}`;
};
const at = (vma, pct) => fmt(3600 / (vma * pct));

/** Allures d'entraînement pour une VMA donnée (km/h). VMA 13 → EF 6:41–7:20, seuil 5:30, VMA 4:37. */
export function seasonPaces(vma) {
  return {
    ef: `${at(vma, 0.69)}–${at(vma, 0.63)}`,
    seuil: at(vma, 0.84),
    vma: at(vma, 1),
    vma95: at(vma, 0.95),
    ...GOAL_PACES,
    effort: 'à l’effort',
  };
}

// ───────── Renfo maison (sac lesté, sac de sable, 2 bidons d'eau) ─────────

export function renfoExercises({ hyrox = false, light = false } = {}) {
  const sets = light ? 2 : hyrox ? 4 : 3;
  return [
    { id: 'burpees-sauts', name: 'Burpees sauts longs', sets, reps: hyrox ? 12 : 10, unit: 'reps', rest: hyrox ? 30 : 60, loaded: false },
    { id: 'fentes-lestees', name: 'Fentes marchées avec sac lesté', sets, reps: hyrox ? 24 : 20, unit: 'pas', rest: hyrox ? 30 : 60, loaded: true },
    { id: 'wall-ball', name: 'Wall ball maison (sac de sable)', sets, reps: hyrox ? 20 : 15, unit: 'reps', rest: hyrox ? 30 : 60, loaded: true },
    { id: 'farmer-carry', name: 'Farmer carry (2 bidons)', sets, reps: hyrox ? 50 : 40, unit: 'm', rest: hyrox ? 60 : 75, loaded: true },
  ];
}

export function renfoSession(date, { light = false, title, detail } = {}) {
  const hyrox = date >= HYROX_RENFO_FROM;
  return {
    id: `muscu-${date}`,
    date,
    sport: 'muscu',
    title: title ?? (hyrox ? 'Renfo spécial HYROX' : 'Renfo maison'),
    detail: detail ?? (light
      ? '2 tours, sans forcer'
      : hyrox ? '4 tours enchaînés, récupération courte : comme en HYROX' : '3 séries par exercice, garde 1 à 2 reps en réserve'),
    minutes: light ? 25 : hyrox ? 40 : 35,
    exercises: renfoExercises({ hyrox, light }),
  };
}

// ───────── Construction des 40 semaines ─────────

const RACE_DAYS = {
  '2027-03-14': { id: 'nuaille', title: '8 km de Nuaillé', km: 8, paceKey: 'a8', detail: 'Objectif moins de 42:00 (5:15/km). Pars à 5:20 le 1ᵉʳ km, puis cale-toi sur 5:15.' },
  '2027-06-08': { id: 'test5k', title: 'Test 5 km', km: 5, paceKey: 'a5', detail: 'Objectif moins de 24:30 (4:54/km). 15 min d’échauffement, puis 5 km à fond régulier.', test: true },
  '2027-10-03': { id: 'geants', title: 'Foulée des Géants', km: 10, paceKey: 'a10', detail: 'Objectif moins de 52:00. Course de préparation : régulier, sans te mettre dans le rouge. Distance à confirmer.' },
  '2027-10-31': { id: 'cholet', title: '10 km de Cholet', km: 10, paceKey: 'a10', detail: 'Objectif moins de 50:00 (5:00/km). Défis bonus : moins de 48:00, puis moins de 46:30.' },
};

const VMA_TESTS = ['2027-01-26', '2027-04-13', '2027-08-03'];

/** Séance de qualité du mardi, semaine par semaine. km estimés, étapes avec clé d'allure. */
const QUALITY = {
  1: null, // test VMA
  2: { t: 'Fartlek 8 × 1 min', km: 6, work: ['8 × 1 min rapide, 1 min trot', 8, 'vma95'] },
  3: { t: 'Côtes 8 × 30 s', km: 5.5, work: ['8 × 30 s en côte, retour en marchant', 10, 'effort'] },
  4: { t: 'Footing + lignes droites', km: 5, easy: 30, strides: true },
  5: { t: '3 × 8 min au seuil', km: 7, work: ['3 × 8 min au seuil, récup 2 min', 30, 'seuil'] },
  6: { t: '10 × 30/30', km: 6, work: ['10 × (30 s vite / 30 s trot)', 10, 'vma'] },
  7: { t: 'Rappel allure 8 km', km: 5, easy: 20, work: ['4 × 1 min allure 8 km, récup 1 min', 8, 'a8'] },
  8: { t: 'Footing + lignes droites', km: 5, easy: 35, strides: true },
  9: { t: '2 × 10 min au seuil', km: 7, work: ['2 × 10 min au seuil, récup 3 min', 23, 'seuil'] },
  10: { t: 'Côtes 10 × 30 s', km: 6, work: ['10 × 30 s en côte, retour en marchant', 12, 'effort'] },
  11: { t: '6 × 800 m', km: 8, work: ['6 × 800 m à 95 % VMA, récup 2 min', 32, 'vma95'] },
  12: null, // test VMA d'avril
  13: { t: '3 × 10 min au seuil', km: 8, work: ['3 × 10 min au seuil, récup 2 min', 34, 'seuil'] },
  14: { t: '5 × 1 000 m', km: 8.5, work: ['5 × 1 000 m à 95 % VMA, récup 2 min', 33, 'vma95'] },
  15: { t: 'Côtes longues 8 × 45 s', km: 6.5, work: ['8 × 45 s en côte, retour en marchant', 14, 'effort'] },
  16: { t: 'Fartlek léger', km: 6, work: ['6 × 1 min rapide, 2 min trot', 18, 'vma95'] },
  17: { t: '3 × 2 km allure 10 km', km: 9, work: ['3 × 2 km à 5:00/km, récup 2 min', 34, 'a10'] },
  18: { t: '10 × 400 m', km: 7.5, work: ['10 × 400 m à VMA, récup 1 min 15', 30, 'vma'] },
  19: { t: '2 × 15 min au seuil', km: 9, work: ['2 × 15 min au seuil, récup 3 min', 33, 'seuil'] },
  20: null, // test 5 km
  21: { t: 'Endurance facile 35 min', km: 5, easy: 35 }, // semaine HYROX
  22: { t: 'Fartlek 8 × 1 min', km: 6, work: ['8 × 1 min rapide, 1 min trot', 16, 'vma95'] }, // reprise douce : 1re semaine d'été
  23: { t: '3 × 3 km allure 10 km', km: 11, work: ['3 × 3 km à 5:00/km, récup 3 min', 51, 'a10'] },
  24: { t: 'Fartlek léger', km: 6, work: ['6 × 1 min rapide, 2 min trot', 18, 'vma95'] },
  25: { t: '8 × 1 000 m', km: 11, work: ['8 × 1 000 m à 95 % VMA, récup 1 min 30', 51, 'vma95'] },
  26: { t: '2 × 4 km allure 10 km', km: 11, work: ['2 × 4 km à 5:00/km, récup 3 min', 43, 'a10'] },
  27: { t: 'Côtes longues 10 × 45 s', km: 7, work: ['10 × 45 s en côte, retour en marchant', 17, 'effort'] },
  28: null, // test VMA d'août
  29: { t: '4 × 2 km allure 10 km', km: 11, work: ['4 × 2 km à 5:00/km, récup 2 min', 46, 'a10'] },
  30: { t: '12 × 400 m', km: 8, work: ['12 × 400 m à VMA, récup 1 min', 35, 'vma'] },
  31: { t: '2 × 5 km allure 10 km', km: 13, work: ['2 × 5 km à 5:00/km, récup 3 min', 53, 'a10'] },
  32: { t: 'Fartlek léger', km: 6, work: ['6 × 1 min rapide, 2 min trot', 18, 'vma95'] },
  33: { t: '6 × 1 km allure 10 km', km: 10, work: ['6 × 1 km à 5:00/km, récup 1 min', 40, 'a10'] },
  34: { t: '3 × 3 km allure 10 km', km: 11, work: ['3 × 3 km à 5:00/km, récup 2 min', 51, 'a10'] },
  35: { t: '5 × 1 km + lignes droites', km: 9, work: ['5 × 1 km à 5:00/km, récup 1 min 30', 32, 'a10'], strides: true },
  36: { t: 'Rappel allure', km: 5, easy: 30, work: ['4 × 1 min allure 10 km', 6, 'a10'] },
  37: { t: '2 × 4 km allure 10 km', km: 11, work: ['2 × 4 km à 5:00/km, récup 3 min', 43, 'a10'] },
  38: { t: '8 × 400 m', km: 7, work: ['8 × 400 m à VMA, récup 1 min 15', 24, 'vma'] },
  39: { t: '3 × 2 km allure 10 km', km: 9, work: ['3 × 2 km à 5:00/km, récup 2 min', 34, 'a10'] },
  40: { t: 'Dernier rappel : 3 × 1 km', km: 6, work: ['3 × 1 km à 5:00/km, récup 2 min', 18, 'a10'], strides: true },
};

/** Sortie longue (km en endurance) : le mercredi en saison, le dimanche l'été. 0 = pas de sortie longue. */
const LONG = {
  1: 6, 2: 7, 3: 8, 4: 6, 5: 8, 6: 9, 7: 6, 8: 7, 9: 9, 10: 10,
  11: 10, 12: 8, 13: 11, 14: 11, 15: 12, 16: 9, 17: 12, 18: 13, 19: 13, 20: 9, 21: 0, 22: 10,
  23: 12, 24: 10, 25: 13, 26: 13, 27: 13, 28: 10, 29: 14, 30: 14, 31: 14, 32: 11, 33: 14, 34: 13,
  35: 13, 36: 10, 37: 13, 38: 12, 39: 10, 40: 0,
};

const isDeload = (w) => w % 4 === 0;
const isSummer = (w) => w >= SUMMER.from && w <= SUMMER.to;
const footSeason = (w) => !isSummer(w) && w !== 21; // pas de foot l'été ni la semaine HYROX

/** Les séances des 40 semaines, allures calculées pour la VMA donnée. */
export function buildSeason(vma = 13) {
  const P = seasonPaces(vma);
  const out = [];
  const step = (kind, label, min, paceKey, extra = {}) => ({ kind, label, min, pace: P[paceKey], ...extra });
  const warm = () => step('warm', 'Échauffement 15 min', 15, 'ef');
  const cool = (m = 10) => step('cool', `Retour au calme ${m} min`, m, 'ef');
  const easyRun = (date, title, minutes, km, extra = {}) => ({
    id: `run-${date}`, date, sport: 'run', title, detail: extra.detail ?? `${minutes} min en endurance facile`, estKm: km,
    steps: [step('easy', `${minutes} min en endurance`, minutes, 'ef'), ...(extra.strides ? [step('work', '4 lignes droites', 2, 'vma')] : [])],
    ...(extra.optional ? { optional: true } : {}),
  });
  const foot = (date, title, detail) => ({ id: `foot-${date}`, date, sport: 'foot', title, detail, fixed: true });

  for (let w = 1; w <= SEASON_WEEKS; w++) {
    const mon = addDays(SEASON_START, (w - 1) * 7);
    const d = (k) => addDays(mon, k); // 0 = lundi … 6 = dimanche
    const deload = isDeload(w);
    const summer = isSummer(w);
    const sundayRace = RACE_DAYS[d(6)];
    const tuesdayRace = RACE_DAYS[d(1)];
    const tag = { week: w, deload };

    // Mardi : qualité, test VMA ou test 5 km
    if (VMA_TESTS.includes(d(1))) {
      out.push({ id: `run-${d(1)}`, date: d(1), sport: 'run', title: 'Test VMA (demi-Cooper)', estKm: 5, test: 'vma', ...tag,
        detail: '15 min d’échauffement, puis 6 min à fond sur piste ou terrain plat. VMA (km/h) = distance en mètres ÷ 100. Entre-la ensuite dans Profil.',
        steps: [warm(), step('race', '6 min à fond', 6, 'vma'), cool()] });
    } else if (tuesdayRace) {
      out.push({ id: `run-${d(1)}`, date: d(1), sport: 'run', title: tuesdayRace.title, estKm: tuesdayRace.km + 3, race: true, raceId: tuesdayRace.id, test: tuesdayRace.test, ...tag,
        detail: tuesdayRace.detail, steps: [warm(), step('race', `${tuesdayRace.km} km`, Math.round(tuesdayRace.km * 5), tuesdayRace.paceKey)] });
    } else {
      const q = QUALITY[w];
      const steps = [];
      if (q.work && !q.easy) steps.push(warm());
      if (q.easy) steps.push(step('easy', `${q.easy} min en endurance`, q.easy, 'ef'));
      if (q.work) steps.push(step('work', q.work[0], q.work[1], q.work[2]));
      if (q.strides) steps.push(step('work', '4 lignes droites', 2, 'vma'));
      if (q.work && !q.easy) steps.push(cool());
      out.push({ id: `run-${d(1)}`, date: d(1), sport: 'run', title: q.t, estKm: q.km, ...tag,
        detail: w === 21 ? 'Semaine HYROX : 35 min tranquilles, rien de plus' : q.work ? q.work[0] : `${q.easy} min tranquilles${q.strides ? ' + 4 lignes droites' : ''}`, steps });
    }

    // Mercredi : sortie longue (saison) ou footing (été)
    if (summer) {
      out.push(easyRun(d(2), 'Footing facile', 40, 6, tag));
    } else if (LONG[w] > 0) {
      out.push({ id: `run-${d(2)}`, date: d(2), sport: 'run', title: `Sortie longue ${LONG[w]} km`, estKm: LONG[w], ...tag,
        detail: deload ? 'Semaine allégée : sortie plus courte, très tranquille' : 'En endurance, tu dois pouvoir parler en courant',
        steps: [step('easy', `${LONG[w]} km en endurance`, Math.round(LONG[w] * 7), 'ef')] });
    } else if (w === 40) {
      out.push(easyRun(d(2), 'Footing de semaine de course', 30, 4.5, tag));
    }

    // Jeudi : renfo maison / spécial HYROX (pas de renfo la semaine du 10 km de Cholet)
    if (w === 40) {
      // mobilité seulement : pas de séance
    } else if (w === 21) {
      out.push({ ...renfoSession(d(3), { light: true, title: 'Activation avant HYROX', detail: '2 tours légers, juste pour réveiller les muscles' }), ...tag });
    } else {
      out.push({ ...renfoSession(d(3), { light: deload || Boolean(sundayRace) }), ...tag });
    }

    // Vendredi : foot (fixe) en saison, footing l'été
    if (footSeason(w)) out.push({ ...foot(d(4), 'Entraînement de foot', sundayRace ? 'Fixe · sans forcer, course dimanche' : 'Fixe'), ...tag });
    else if (summer) out.push({ ...easyRun(d(4), 'Footing + lignes droites', 35, 5.5, { strides: true }), ...tag });

    // Samedi : footing facile en option (saison), activation avant une course, HYROX
    if (w === 21) {
      out.push({ id: `hyrox-${d(5)}`, date: d(5), sport: 'hyrox', title: 'HYROX (mode tranquille)', race: true, raceId: 'hyrox', ...tag,
        detail: '19-20 juin. Objectif : finir en contrôle et prendre du plaisir, pas de chrono. Bois et mange bien la veille.' });
    } else if (sundayRace) {
      out.push({ ...easyRun(d(5), 'Footing d’activation', 20, 3.5, { strides: true, detail: '20 min très faciles + 4 lignes droites, la veille de la course' }), ...tag });
    } else if (!summer) {
      out.push({ ...easyRun(d(5), 'Footing facile (option)', w <= 10 ? 30 : 40, w <= 10 ? 4.5 : 6, { optional: true, detail: 'Seulement si tu te sens frais' }), ...tag });
    }

    // Dimanche : course, match (fixe) ou sortie longue l'été
    if (sundayRace) {
      out.push({ id: `run-${d(6)}`, date: d(6), sport: 'run', title: sundayRace.title, estKm: sundayRace.km, race: true, raceId: sundayRace.id, ...tag,
        detail: sundayRace.detail, steps: [step('warm', 'Échauffement 15 min', 15, 'ef'), step('race', `${sundayRace.km} km`, Math.round(sundayRace.km * 5), sundayRace.paceKey)] });
    } else if (summer) {
      out.push({ id: `run-${d(6)}`, date: d(6), sport: 'run', title: `Sortie longue ${LONG[w]} km`, estKm: LONG[w], ...tag,
        detail: w >= 29 && !deload ? 'En endurance, les 3 derniers km à allure 10 km (5:00/km)' : deload ? 'Semaine allégée : plus courte, très tranquille' : 'En endurance, tu dois pouvoir parler en courant',
        steps: w >= 29 && !deload
          ? [step('easy', `${LONG[w] - 3} km en endurance`, Math.round((LONG[w] - 3) * 7), 'ef'), step('work', '3 km à allure 10 km', 15, 'a10')]
          : [step('easy', `${LONG[w]} km en endurance`, Math.round(LONG[w] * 7), 'ef')] });
    } else if (footSeason(w)) {
      out.push({ ...foot(d(6), 'Match de foot', 'Fixe'), ...tag });
    }
  }
  return out;
}

/** Infos d'une semaine de la saison : allégée, été. */
export const seasonWeekInfo = (w) => ({ deload: isDeload(w), summer: isSummer(w) });
