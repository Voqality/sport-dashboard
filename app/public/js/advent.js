// Calendrier de l'Avent running : une case par jour du 1er au 24 décembre (calculs purs, testés).
// Les jours de séance du plan, la case est la séance prévue ; les autres jours, une mini-sortie
// très facile, pour courir chaque jour sans faire exploser le volume (on sort d'une blessure).
import { sessionsWithMoves, addDaysKey } from './plan.js';
import { isRun, activityDay } from './stats.js';

export const ADVENT_YEAR = 2026;
export const ADVENT_JOKERS = 3;

const TITLES = [
  'Premier pas de décembre', 'Le footing des lutins', 'Échauffement givré', 'Petite boucle étoilée',
  'Les bonnets en route', 'La Saint-Nicolas', 'Footing chocolat chaud', 'Flocons de vitesse',
  'Le tour du sapin', 'Échauffement des rennes', 'Guirlande tranquille', 'Le marché de Noël',
  'Mi-parcours', 'Pain d’épices', 'Le seuil du traîneau', 'Écharpe et gants',
  'Les rennes à la salle', 'Boule à neige', 'Lumières de décembre', 'La grande boucle',
  'Solstice d’hiver', 'Les côtes enneigées', 'Veille de réveillon', 'Le cadeau du coureur',
];

const EASY = '6:15–6:30';
const RECOVERY = '6:30–6:45';

/** Allure qui compte dans une séance : la partie intense si elle dure 8 min ou plus, sinon la plus longue. */
function mainPace(session) {
  const st = session.steps.find(x => (x.kind === 'work' || x.kind === 'race') && x.min >= 8)
    ?? session.steps.reduce((m, x) => (x.min > m.min ? x : m));
  return st.pace;
}

const isHard = (session) => session?.sport === 'run' && session.steps.some(x => x.kind === 'work' && x.min >= 8);

/** Les 24 cases, avec les séances du plan éventuellement déplacées (moves). */
export function buildAdvent(moves = {}) {
  const sessions = sessionsWithMoves(moves);
  const days = [];
  for (let d = 1; d <= 24; d++) {
    const date = `${ADVENT_YEAR}-12-${String(d).padStart(2, '0')}`;
    const onDay = sessions.filter(s => s.date === date);
    const planRun = onDay.find(s => s.sport === 'run' && !s.optional);
    const muscu = onDay.find(s => s.sport === 'muscu');
    const optional = onDay.find(s => s.sport === 'run' && s.optional);
    const yesterday = sessions.find(s => s.date === addDaysKey(date, -1) && s.sport === 'run' && !s.optional);
    const base = { day: d, date, title: TITLES[d - 1] };

    if (planRun) {
      days.push({ ...base, kind: 'plan', km: planRun.estKm, pace: mainPace(planRun), detail: planRun.title, sessionId: planRun.id });
    } else if (muscu) {
      days.push({ ...base, kind: 'muscu', km: 1.5, pace: EASY, detail: '1,5 km tranquille pour t’échauffer avant ta séance de muscu', sessionId: muscu.id });
    } else if (isHard(yesterday)) {
      days.push({ ...base, kind: 'recup', km: 1.5, pace: RECOVERY, detail: 'Récupération après la séance d’hier : très lent, en respirant par le nez' });
    } else {
      days.push({
        ...base, kind: 'mini', km: 2, pace: EASY,
        detail: optional ? '2 km tranquilles (ou le footing de 30 min du plan si tu te sens bien)' : '2 km tranquilles : tu dois pouvoir parler en courant',
      });
    }
  }
  return days;
}

/** Kilomètres courus un jour donné (toutes sorties confondues). */
export function kmOn(date, activities) {
  return activities.filter(a => isRun(a) && activityDay(a) === date).reduce((s, a) => s + a.distance / 1000, 0);
}

/**
 * État d'une case : 'locked' (pas encore le jour), 'done', 'joker', 'today' (à faire aujourd'hui), 'missed'.
 * Une case de séance du plan est validée quand la séance est faite (même décalée d'un jour) ;
 * les autres quand tu as couru au moins 90 % de la distance ce jour-là.
 */
export function caseStatus(c, { todayKey, activities, jokers = [], sessionDone = () => false }) {
  if (c.date > todayKey) return 'locked';
  if (c.kind === 'plan' ? sessionDone(c.sessionId) : kmOn(c.date, activities) >= c.km * 0.9) return 'done';
  if (jokers.includes(c.date)) return 'joker';
  return c.date === todayKey ? 'today' : 'missed';
}

/** Ordre d'affichage mélangé (fixe), comme sur un vrai calendrier de l'Avent. */
export const GRID_ORDER = [7, 18, 2, 23, 11, 15, 1, 20, 9, 13, 5, 22, 16, 3, 24, 10, 19, 6, 12, 21, 4, 14, 8, 17];
