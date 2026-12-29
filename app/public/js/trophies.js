// Trophées et badges : le catalogue (36, comme la maquette validée) et les règles de déblocage.
// Tout se calcule à partir des sorties (Strava ou ajoutées à la main), des séances de renfo et des tests VMA.
import { RACES, PLANS, addDaysKey, daysBetween } from './plan.js';
import { isRun, activityDay, paceOf, fmtPace, fmtDuration, fmtKm } from './stats.js';
import { HYROX_RENFO_FROM } from './season2027.js';

const CYAN = '#2dd4e8', WHITE = '#eef2f8', ORANGE = '#ff6b35', GOLD = '#f5c451', VIOLET = '#a78bfa', INK = '#141a26';

export const CATEGORIES = [
  { id: 'premieres', label: 'Premières fois' },
  { id: 'records', label: 'Records' },
  { id: 'courses', label: 'Courses' },
  { id: 'chrono', label: 'Chrono' },
  { id: 'km', label: 'Km' },
  { id: 'regularite', label: 'Régularité' },
];

const T = (cat, id, shape, tier, top, big, bottom, bigSize, ribA, ribB, name, cond, short, extra = {}) =>
  ({ cat, id, shape, tier, top, big, bottom, bigSize, ribA, ribB, name, cond, short, ...extra });

export const TROPHIES = [
  T('premieres', 'first-5', 'medal', 'bronze', 'FIRST', '5', 'KM', 70, CYAN, WHITE, 'First 5 km', 'Ta première sortie d’au moins 5 km.', 'Une sortie de 5 km', { km: 5, next: 'first-8' }),
  T('premieres', 'first-8', 'medal', 'silver', 'FIRST', '8', 'KM', 70, CYAN, WHITE, 'First 8 km', 'Ta première sortie d’au moins 8 km.', 'Une sortie de 8 km', { km: 8, next: 'first-10' }),
  T('premieres', 'first-10', 'medal', 'gold', 'FIRST', '10', 'KM', 70, CYAN, WHITE, 'First 10 km', 'Ta première sortie d’au moins 10 km.', 'Une sortie de 10 km', { km: 10, next: 'first-14' }),
  T('premieres', 'first-14', 'medal', 'gold', 'FIRST', '14', 'KM', 70, CYAN, WHITE, 'First 14 km', 'Ta plus longue sortie du plan 2027.', 'Une sortie de 14 km', { km: 14 }),
  T('premieres', 'first-vma', 'medal', 'bronze', 'FIRST', 'VMA', 'TEST', 52, CYAN, WHITE, 'First test VMA', 'Ton premier demi-Cooper enregistré.', 'Un test VMA'),
  T('premieres', 'first-hyrox', 'medal', 'platine', 'FIRST', 'HYROX', 'FINISHER', 40, VIOLET, WHITE, 'First HYROX', 'Ton premier HYROX terminé.', 'Sam. 19 juin'),

  T('records', 'pr-1', 'hex', 'silver', 'RECORD', 'PR', '1 KM', 72, ORANGE, INK, 'PR 1 km', 'Ton meilleur kilomètre, en course ou en fractionné.', 'Ton meilleur km', { prKm: 1 }),
  T('records', 'pr-5', 'hex', 'gold', 'RECORD', 'PR', '5 KM', 72, ORANGE, INK, 'PR 5 km', 'Ton meilleur temps sur 5 km.', 'Ton meilleur 5 km', { prKm: 5 }),
  T('records', 'pr-8', 'hex', 'gold', 'RECORD', 'PR', '8 KM', 72, ORANGE, INK, 'PR 8 km', 'Ton meilleur temps sur 8 km.', 'Ton meilleur 8 km', { prKm: 8 }),
  T('records', 'pr-10', 'hex', 'platine', 'RECORD', 'PR', '10 KM', 72, ORANGE, INK, 'PR 10 km', 'Ton meilleur temps sur 10 km.', 'Ton meilleur 10 km', { prKm: 10 }),
  T('records', 'pr-vma', 'hex', 'silver', 'RECORD', 'PR', 'VMA', 72, ORANGE, INK, 'PR VMA', 'Ta meilleure VMA mesurée à un test.', 'Ta meilleure VMA'),
  T('records', 'pr-distance', 'hex', 'silver', 'RECORD', 'PR', 'DISTANCE', 72, ORANGE, INK, 'PR distance', 'Ta plus longue sortie de tous les temps.', 'Ta plus longue sortie'),

  T('courses', 'fin-defi', 'medal', 'silver', 'FINISHER', 'DÉFI', 'COLLINE', 44, GOLD, INK, 'Défi de la colline', '8 km · samedi 9 janvier 2027.', 'Sam. 9 janv.', { race: 'defi', next: 'sub-defi' }),
  T('courses', 'fin-nuaille', 'medal', 'silver', 'FINISHER', '8K', 'NUAILLÉ', 64, GOLD, INK, '8 km de Nuaillé', 'Dimanche 14 mars 2027.', 'Dim. 14 mars', { race: 'nuaille', next: 'sub-nuaille' }),
  T('courses', 'fin-test5k', 'medal', 'gold', 'FINISHER', '5K', 'TEST', 64, GOLD, INK, 'Test 5 km', 'Mardi 8 juin 2027.', 'Mar. 8 juin', { race: 'test5k', next: 'sub-5k' }),
  T('courses', 'fin-hyrox', 'medal', 'platine', 'FINISHER', 'HYROX', 'JUIN 2027', 40, VIOLET, INK, 'HYROX', '19-20 juin 2027, en mode tranquille.', 'Sam. 19 juin', { race: 'hyrox' }),
  T('courses', 'fin-geants', 'medal', 'gold', 'FINISHER', 'GÉANTS', 'FOULÉE', 38, GOLD, INK, 'Foulée des Géants', 'Début octobre 2027.', 'Début octobre', { race: 'geants' }),
  T('courses', 'fin-cholet', 'medal', 'gold', 'FINISHER', '10K', 'CHOLET', 64, GOLD, INK, '10 km de Cholet', 'Dimanche 31 octobre 2027.', 'Dim. 31 oct.', { race: 'cholet', next: 'sub-50' }),

  T('chrono', 'sub-defi', 'shield', 'silver', 'SUB', '43:30', 'COLLINE', 44, GOLD, INK, 'Sub 43:30', 'Défi de la colline en moins de 43:30.', 'Sam. 9 janv.', { race: 'defi', under: 43 * 60 + 30 }),
  T('chrono', 'sub-nuaille', 'shield', 'gold', 'SUB', '42:00', 'NUAILLÉ', 44, GOLD, INK, 'Sub 42', '8 km de Nuaillé en moins de 42:00.', 'Dim. 14 mars', { race: 'nuaille', under: 42 * 60 }),
  T('chrono', 'sub-5k', 'shield', 'gold', 'SUB', '24:30', '5 KM', 44, GOLD, INK, 'Sub 24:30', 'Test 5 km en moins de 24:30.', 'Mar. 8 juin', { race: 'test5k', under: 24 * 60 + 30 }),
  T('chrono', 'sub-50', 'shield', 'gold', 'SUB', '50:00', 'CHOLET', 44, GOLD, INK, 'Sub 50', '10 km de Cholet en moins de 50:00.', 'Dim. 31 oct.', { race: 'cholet', under: 50 * 60, next: 'sub-48' }),
  T('chrono', 'sub-48', 'shield', 'platine', 'SUB', '48:00', 'CHOLET', 44, GOLD, INK, 'Sub 48', 'Défi bonus : Cholet en moins de 48:00.', 'Dim. 31 oct.', { race: 'cholet', under: 48 * 60, next: 'sub-4630' }),
  T('chrono', 'sub-4630', 'shield', 'legend', 'SUB', '46:30', 'CHOLET', 44, GOLD, INK, 'Sub 46:30', 'Défi ultime : Cholet en moins de 46:30.', 'Dim. 31 oct.', { race: 'cholet', under: 46 * 60 + 30 }),

  T('km', 'km-50', 'rosette', 'bronze', 'TOTAL', '50', 'KM', 60, CYAN, VIOLET, '50 km', '50 km courus au total.', '50 km au total', { total: 50, next: 'km-100' }),
  T('km', 'km-100', 'rosette', 'silver', 'TOTAL', '100', 'KM', 56, CYAN, VIOLET, '100 km', '100 km courus au total.', '100 km au total', { total: 100, next: 'km-250' }),
  T('km', 'km-250', 'rosette', 'gold', 'TOTAL', '250', 'KM', 56, CYAN, VIOLET, '250 km', '250 km courus au total.', '250 km au total', { total: 250, next: 'km-500' }),
  T('km', 'km-500', 'rosette', 'gold', 'TOTAL', '500', 'KM', 56, CYAN, VIOLET, '500 km', '500 km courus au total.', '500 km au total', { total: 500, next: 'km-750' }),
  T('km', 'km-750', 'rosette', 'platine', 'TOTAL', '750', 'KM', 56, CYAN, VIOLET, '750 km', '750 km courus au total.', '750 km au total', { total: 750, next: 'km-1000' }),
  T('km', 'km-1000', 'rosette', 'legend', 'TOTAL', '1000', 'KM', 48, CYAN, VIOLET, '1 000 km', '1 000 km courus au total.', '1 000 km au total', { total: 1000 }),

  T('regularite', 'serie-4', 'plate', 'bronze', 'SÉRIE', '4', 'SEMAINES', 60, ORANGE, INK, '4 semaines', '4 semaines d’affilée avec toutes les séances du plan faites.', 'Plan suivi 4 sem.', { streak: 4, next: 'serie-12' }),
  T('regularite', 'serie-12', 'plate', 'gold', 'SÉRIE', '12', 'SEMAINES', 60, ORANGE, INK, '12 semaines', '12 semaines d’affilée avec toutes les séances faites.', 'Plan suivi 12 sem.', { streak: 12, next: 'saison' }),
  T('regularite', 'saison', 'plate', 'legend', 'SAISON', '40', 'SEMAINES', 60, ORANGE, INK, 'Saison complète', 'Les 40 semaines de la saison 2027 menées au bout.', 'Saison 2027'),
  T('regularite', 'renfo-10', 'plate', 'silver', 'RENFO', '10', 'SÉANCES', 60, ORANGE, INK, '10 renfos', '10 séances de renfo enregistrées.', '10 renfos', { renfos: 10, next: 'renfo-25' }),
  T('regularite', 'renfo-25', 'plate', 'gold', 'RENFO', '25', 'SÉANCES', 60, ORANGE, INK, '25 renfos', '25 séances de renfo enregistrées.', '25 renfos', { renfos: 25 }),
  T('regularite', 'circuit-hyrox', 'plate', 'platine', 'CIRCUIT', 'HYROX', 'SPÉCIAL', 40, VIOLET, INK, 'Circuit HYROX', 'Ton premier renfo spécial HYROX terminé.', 'À partir d’avril'),
];

export const trophyById = (id) => TROPHIES.find(t => t.id === id);

// ───────── Règles ─────────

const sortByDay = (list) => [...list].sort((a, b) => activityDay(a).localeCompare(activityDay(b)));

/** Semaines de plan (tous plans) : { monday, sunday }. */
function planWeeks() {
  const out = [];
  for (const p of PLANS) for (let w = 0; w < p.weeks; w++) {
    const monday = addDaysKey(p.start, w * 7);
    out.push({ plan: p.id, monday, sunday: addDaysKey(monday, 6) });
  }
  return out;
}

/**
 * Trophées débloqués : Map id → { date, detail }.
 * ctx : { activities, workouts, sessions, doneFor(session), runFor(session), vmaHistory: [{date, vma}], today }
 */
export function evaluateTrophies(ctx) {
  const out = new Map();
  const runs = sortByDay(ctx.activities.filter(a => isRun(a) && a.distance > 0 && a.moving_time > 0));
  const won = (id, date, detail = '', extra = {}) => { if (date) out.set(id, { date, detail, ...extra }); };
  const raceSession = (raceId) => {
    const r = RACES.find(x => x.id === raceId);
    return r && ctx.sessions.find(s => s.race && (s.raceId === raceId || s.date === r.date));
  };
  const raceResult = (raceId) => {
    const s = raceSession(raceId);
    if (!s) return null;
    if (s.sport === 'hyrox') return ctx.doneFor(s) ? { date: s.date } : null;
    const act = ctx.runFor(s);
    const r = RACES.find(x => x.id === raceId);
    if (!act || (r.distanceKm && act.distance < r.distanceKm * 1000 * 0.95)) return null;
    // Record perso : aucune sortie antérieure au moins aussi longue n'a été courue plus vite
    const day = activityDay(act);
    const pr = !runs.some(x => x !== act && activityDay(x) <= day && x.distance >= act.distance * 0.98 && paceOf(x) < paceOf(act));
    return { date: day, time: act.moving_time, pace: paceOf(act), pr };
  };

  for (const t of TROPHIES) {
    // Premières distances
    if (t.km) { const a = runs.find(x => x.distance >= t.km * 1000 * 0.98); if (a) won(t.id, activityDay(a), `${fmtKm(a.distance)} km · ${a.name ?? ''}`.trim()); }
    // Records : meilleure allure moyenne sur une sortie d'au moins cette distance
    if (t.prKm) {
      const cands = runs.filter(x => x.distance >= t.prKm * 1000 * 0.98);
      const best = cands.reduce((b, a) => (!b || paceOf(a) < paceOf(b) ? a : b), null);
      if (best) won(t.id, activityDay(best), t.prKm === 1 ? `${fmtPace(paceOf(best))}/km` : `${fmtDuration(paceOf(best) * t.prKm)} · ${fmtPace(paceOf(best))}/km`);
    }
    // Courses et objectifs chrono
    if (t.race) {
      const res = raceResult(t.race);
      if (res && (!t.under || (res.time && res.time < t.under))) {
        won(t.id, res.date, res.time ? `${fmtDuration(res.time)}${res.pr ? ' · record perso' : ''}` : '', t.under ? {} : { race: res });
      }
    }
    // Kilomètres cumulés
    if (t.total) {
      let sum = 0;
      for (const a of runs) { sum += a.distance; if (sum >= t.total * 1000) { won(t.id, activityDay(a)); break; } }
    }
    // Séances de renfo
    if (t.renfos) {
      const done = ctx.workouts.filter(w => w.endedAt).sort((a, b) => a.endedAt - b.endedAt);
      if (done.length >= t.renfos) won(t.id, done[t.renfos - 1].date, `${done.length} séances`);
    }
  }

  // Test VMA
  const vmaTest = ctx.sessions.find(s => s.test === 'vma' && ctx.doneFor(s));
  const hist = [...(ctx.vmaHistory ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  won('first-vma', vmaTest?.date ?? hist[0]?.date, hist[0] ? `${String(hist[0].vma).replace('.', ',')} km/h` : '');
  if (hist.length) {
    const best = hist.reduce((b, h) => (h.vma > b.vma ? h : b));
    won('pr-vma', best.date, `${String(best.vma).replace('.', ',')} km/h`);
  }
  // HYROX
  const hx = raceResult('hyrox');
  if (hx) won('first-hyrox', hx.date);
  // Plus longue sortie
  const longest = runs.reduce((b, a) => (!b || a.distance > b.distance ? a : b), null);
  if (longest) won('pr-distance', activityDay(longest), `${fmtKm(longest.distance)} km`);
  // Circuit HYROX
  const hyroxRenfo = ctx.workouts.filter(w => w.endedAt && w.date >= HYROX_RENFO_FROM).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (hyroxRenfo) won('circuit-hyrox', hyroxRenfo.date);

  // Séries de semaines complètes (séances obligatoires du plan, hors foot)
  let streak = 0;
  for (const w of planWeeks()) {
    if (w.sunday >= ctx.today) break;
    const list = ctx.sessions.filter(s => s.date >= w.monday && s.date <= w.sunday && !s.optional && !s.fixed);
    if (!list.length) continue;
    streak = list.every(s => ctx.doneFor(s)) ? streak + 1 : 0;
    if (streak === 4 && !out.has('serie-4')) won('serie-4', w.sunday);
    if (streak === 12 && !out.has('serie-12')) won('serie-12', w.sunday);
  }
  // Saison complète : 10 km de Cholet couru et au moins 80 % des séances de la saison faites
  const cholet = raceResult('cholet');
  if (cholet) {
    const season = PLANS.find(p => p.id === 'saison');
    const end = addDaysKey(season.start, season.weeks * 7 - 1);
    const list = ctx.sessions.filter(s => s.date >= season.start && s.date <= end && !s.optional && !s.fixed);
    const ratio = list.filter(s => ctx.doneFor(s)).length / list.length;
    if (ratio >= 0.8) won('saison', cholet.date, `${Math.round(ratio * 100)} % des séances`);
  }
  return out;
}

/** Trophées nouvellement débloqués par rapport à ceux déjà vus, du plus ancien au plus récent. */
export function newTrophies(unlocked, seen) {
  return [...unlocked.entries()].filter(([id]) => !seen.includes(id))
    .sort((a, b) => a[1].date.localeCompare(b[1].date)).map(([id]) => id);
}

export const daysAgo = (date, today) => daysBetween(date, today);

/** Bandeau du dos de la médaille : le meilleur objectif chrono battu à cette course. */
export function raceGoalHit(raceId, unlocked) {
  const hits = TROPHIES.filter(t => t.cat === 'chrono' && t.race === raceId && unlocked.has(t.id));
  const best = hits.sort((a, b) => a.under - b.under)[0];
  return best ? `SUB ${best.big}` : '';
}
