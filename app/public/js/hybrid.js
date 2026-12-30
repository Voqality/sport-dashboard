// Ce qui rend l'appli unique : carte d'athlète, débrief du coach, jour de course, fantôme, corps 3D sur 4 semaines.
// Tout est calculé sur le téléphone, à partir des sorties, des séances de renfo et du plan.
import { addDaysKey, RACES } from './plan.js';
import { isRun, activityDay, paceOf, fmtPace, fmtDuration, fmtKm, newRecords } from './stats.js';
import { bodyLoad, runKind } from './body.js';

const clamp = (v, lo = 1, hi = 99) => Math.max(lo, Math.min(hi, Math.round(v)));
const runsOf = (acts) => acts.filter(a => isRun(a) && a.distance > 0 && a.moving_time > 0);

// ───────── Carte d'athlète ─────────

export const STAT_INFO = [
  { id: 'vit', label: 'VIT', name: 'Vitesse', how: 'Ta VMA (la dernière entrée dans le profil).' },
  { id: 'end', label: 'END', name: 'Endurance', how: 'Ta plus longue sortie des 90 derniers jours et tes km par semaine.' },
  { id: 'for', label: 'FOR', name: 'Force', how: 'Tes séances de renfo des 8 dernières semaines et tes records.' },
  { id: 'exp', label: 'EXP', name: 'Explosivité', how: 'Fractionné, côtes et foot des 8 dernières semaines.' },
  { id: 'reg', label: 'REG', name: 'Régularité', how: 'La part des séances du plan faites sur 4 semaines.' },
  { id: 'men', label: 'MEN', name: 'Mental', how: 'Courses terminées, objectifs battus, trophées gagnés.' },
];

export const RANKS = [
  { min: 0, name: 'Recrue', tier: 'bronze' },
  { min: 45, name: 'Athlète', tier: 'silver' },
  { min: 60, name: 'Hybride', tier: 'gold' },
  { min: 72, name: 'Élite', tier: 'platine' },
  { min: 85, name: 'Légende', tier: 'legend' },
];

/**
 * Stats de la carte (1 à 99). ctx : { activities, workouts, sessions, doneFor, vma, trophies (Map), today }
 */
export function athleteStats(ctx) {
  const t = ctx.today;
  const runs = runsOf(ctx.activities);
  const since = (days) => addDaysKey(t, -days);
  const recent = (days) => runs.filter(a => activityDay(a) > since(days) && activityDay(a) <= t);

  const vit = clamp(30 + ((ctx.vma ?? 13) - 10) * 6.9);

  const longest = Math.max(0, ...recent(90).map(a => a.distance / 1000));
  const weekly = recent(28).reduce((s, a) => s + a.distance, 0) / 1000 / 4;
  const end = clamp(15 + longest * 3.5 + weekly * 1.5);

  const w8 = ctx.workouts.filter(w => w.endedAt && w.date > since(56) && w.date <= t).sort((a, b) => a.startedAt - b.startedAt);
  let recs = 0;
  w8.forEach((w) => { recs += newRecords(w, ctx.workouts.filter(x => x.endedAt && x.startedAt < w.startedAt)).length; });
  const forc = clamp(20 + w8.length * 5 + recs * 2);

  const done8 = ctx.sessions.filter(s => s.date > since(56) && s.date <= t && ctx.doneFor(s));
  const quality = done8.filter(s => s.sport === 'run' && ['vma', 'cotes', 'seuil'].includes(runKind(s))).length;
  const foot = done8.filter(s => s.sport === 'foot').length;
  const exp = clamp(25 + quality * 5 + foot * 3);

  const planned = ctx.sessions.filter(s => s.date > since(28) && s.date < t && !s.optional && !s.fixed);
  const reg = planned.length
    ? clamp(15 + 84 * planned.filter(s => ctx.doneFor(s)).length / planned.length)
    : clamp(15 + new Set(recent(28).map(activityDay)).size * 6);

  const races = ctx.sessions.filter(s => s.race && s.date <= t && ctx.doneFor(s)).length;
  const trophies = ctx.trophies?.size ?? 0;
  const men = clamp(30 + trophies * 2 + races * 6 + runs.filter(a => a.distance >= 10000).length);

  const stats = { vit, end, for: forc, exp, reg, men };
  const overall = Math.round(Object.values(stats).reduce((s, v) => s + v, 0) / 6);
  const rank = [...RANKS].reverse().find(r => overall >= r.min);
  const next = RANKS[RANKS.indexOf(rank) + 1] ?? null;
  return { stats, overall, rank, next };
}

// ───────── Débrief du coach ─────────

/** « 6:41–7:20 » → [401, 440] ; « 5:30 » → [330, 330]. */
export function parsePace(p) {
  const m = String(p ?? '').match(/(\d+):(\d{2})(?:\s*[–-]\s*(\d+):(\d{2}))?/);
  if (!m) return null;
  const a = +m[1] * 60 + +m[2];
  return [a, m[3] ? +m[3] * 60 + +m[4] : a];
}

const weeksTxt = (n) => (n >= 52 ? 'plus d’un an' : `${n} semaines`);

/** Quelques phrases de débrief pour une sortie, comparée au plan et à l'historique. */
export function runDebrief(act, session, activities) {
  const out = [];
  const day = activityDay(act);
  const pace = paceOf(act);
  const km = act.distance / 1000;
  const before = runsOf(activities).filter(a => a !== act && a.id !== act.id && activityDay(a) < day);
  const kind = session ? runKind(session) : 'easy';

  if (session && kind === 'race') {
    out.push(`Course bouclée en ${fmtDuration(act.moving_time)}, soit ${fmtPace(pace)}/km de moyenne.`);
  } else if (session && ['easy', 'long'].includes(kind)) {
    const target = parsePace(session.steps?.[0]?.pace);
    if (target && pace < target[0] - 10) out.push(`Un peu vite pour de l’endurance : ${fmtPace(pace)}/km alors que ta zone commence à ${fmtPace(target[0])}. Lever le pied ici, c’est garder du jus pour les séances dures.`);
    else if (target) out.push(`Endurance respectée : ${fmtPace(pace)}/km, dans ta zone. C’est exactement ce qui construit ta base.`);
  } else if (session) {
    const work = session.steps?.find(s => s.kind === 'work' || s.kind === 'race');
    out.push(`Séance de qualité faite : ${fmtKm(act.distance)} km à ${fmtPace(pace)}/km de moyenne, échauffement compris${work ? ` (cible sur la partie rapide : ${work.pace}/km)` : ''}.`);
  }

  // Comparaisons avec l'historique
  const longer = before.filter(a => a.distance >= act.distance).sort((a, b) => activityDay(b).localeCompare(activityDay(a)))[0];
  if (before.length >= 3) {
    if (!longer) out.push(`Ta plus longue sortie jamais enregistrée : ${fmtKm(act.distance)} km.`);
    else {
      const weeks = Math.floor((Date.parse(day) - Date.parse(activityDay(longer))) / (7 * 864e5));
      if (weeks >= 3) out.push(`Ta plus longue sortie depuis ${weeksTxt(weeks)}.`);
    }
    if (km >= 3) {
      const similar = before.filter(a => a.distance >= act.distance * 0.9);
      const faster = similar.filter(a => paceOf(a) <= pace).sort((a, b) => activityDay(b).localeCompare(activityDay(a)))[0];
      if (similar.length && !faster) out.push(`Ton allure la plus rapide sur cette distance : record perso battu !`);
      else if (faster) {
        const weeks = Math.floor((Date.parse(day) - Date.parse(activityDay(faster))) / (7 * 864e5));
        if (weeks >= 4) out.push(`Ton allure la plus rapide sur ${Math.floor(km)} km ou plus depuis ${weeksTxt(weeks)}.`);
      }
    }
  }
  if (session?.estKm && km < session.estKm * 0.8 && kind !== 'race') out.push(`Un peu plus court que prévu (${fmtKm(act.distance)} sur ${session.estKm} km) : pas grave, l’important c’est la régularité.`);
  if ((act.total_elevation_gain ?? 0) >= 80) out.push(`${Math.round(act.total_elevation_gain)} m de dénivelé positif : du bon travail pour les cuisses et les mollets.`);
  if (!out.length) out.push(`${fmtKm(act.distance)} km à ${fmtPace(pace)}/km. Chaque sortie compte.`);
  return out.slice(0, 3);
}

/** Débrief d'une séance de renfo. */
export function renfoDebrief(workout, workouts) {
  const prev = workouts.filter(x => x.id !== workout.id && x.endedAt && x.startedAt < workout.startedAt);
  const recs = newRecords(workout, prev);
  const out = [];
  if (recs.length) out.push(`${recs.length} record${recs.length > 1 ? 's' : ''} battu${recs.length > 1 ? 's' : ''} : ${recs.map(r => r.name).join(', ')}.`);
  const n = prev.length + 1;
  if ([5, 10, 15, 20, 25, 30, 40, 50].includes(n)) out.push(`${n}ᵉ séance de renfo : ta force de fin de course se construit ici.`);
  if (!out.length) out.push(`${workout.sets.length} séries faites. Pas de record aujourd’hui, mais la régularité paie : c’est elle qui protège tes genoux et tes tendons.`);
  return out;
}

// ───────── Jour de course ─────────

/** Plan d'allure km par km : premier km un peu plus prudent, dernier km plus vite. */
export function pacePlan(race) {
  if (!race?.targetTimeS || !race.distanceKm) return [];
  const n = race.distanceKm, base = race.targetTimeS / n;
  let cum = 0;
  return Array.from({ length: n }, (_, i) => {
    const pace = base + (i === 0 ? 5 : i === n - 1 ? -5 : 0);
    cum += pace;
    return { km: i + 1, pace, cum };
  });
}

export const RACE_WARMUP = [
  { label: 'Footing très lent', min: 8, tip: 'Respire par le nez, tu dois pouvoir parler.' },
  { label: 'Éducatifs', min: 4, tip: 'Montées de genoux, talons-fesses, pas chassés : 20 s chacun, marche entre.' },
  { label: '3 lignes droites', min: 3, tip: '80 m en accélérant jusqu’à ton allure de course, retour en marchant.' },
  { label: 'Récup et placement', min: 5, tip: 'Marche, bois 2 gorgées, va te placer dans ta zone de départ.' },
];

export function raceTips(race) {
  const tips = ['Petit-déjeuner habituel 3 h avant le départ, rien de nouveau.', 'Arrive 45 min avant : dossard, toilettes, échauffement.'];
  if (race.distanceKm >= 10) tips.push('Ravito vers le km 5 : 2-3 gorgées sans t’arrêter.');
  else if (race.distanceKm >= 8) tips.push('Pas besoin de boire pendant la course ; une gorgée au ravito s’il fait chaud.');
  tips.push('Les 2 premiers km : retiens-toi. Ça se joue après le km 5.');
  return tips;
}

/** Course du jour (ou de demain), avec objectif chrono. */
export const raceOfDay = (t) => RACES.find(r => r.date === t || r.date === addDaysKey(t, 1)) ?? null;

// ───────── Fantôme ─────────

/** Décode une polyline Google/Strava en [[lat, lng], …]. */
export function decodePolyline(str) {
  const pts = [];
  let i = 0, lat = 0, lng = 0;
  while (i < (str?.length ?? 0)) {
    for (const k of [0, 1]) {
      let shift = 0, result = 0, b;
      do { b = str.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (k === 0) lat += d; else lng += d;
    }
    pts.push([lat / 1e5, lng / 1e5]);
  }
  return pts;
}

/** Chemin SVG (viewBox 0 0 300 300) d'un tracé GPS, ou d'une piste d'athlétisme si pas de tracé. */
export function trackPath(act) {
  const pts = decodePolyline(act.polyline);
  if (pts.length < 2) return { d: 'M90 40 H210 A110 110 0 0 1 210 260 H90 A110 110 0 0 1 90 40 Z', gps: false };
  const lat0 = pts[0][0] * Math.PI / 180;
  const xy = pts.map(([la, ln]) => [ln * Math.cos(lat0), -la]);
  const xs = xy.map(p => p[0]), ys = xy.map(p => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const s = 260 / Math.max(x1 - x0, y1 - y0, 1e-9);
  const ox = 150 - ((x1 - x0) * s) / 2, oy = 150 - ((y1 - y0) * s) / 2;
  return { d: xy.map(([x, y], k) => `${k ? 'L' : 'M'}${(ox + (x - x0) * s).toFixed(1)} ${(oy + (y - y0) * s).toFixed(1)}`).join(' '), gps: true };
}

/** Fantômes possibles pour une sortie : ton record sur une distance proche, l'allure objectif de la prochaine course. */
export function ghostsFor(act, activities, today) {
  const day = activityDay(act);
  const out = [];
  const similar = runsOf(activities).filter(a => a.id !== act.id && activityDay(a) < day && Math.abs(a.distance - act.distance) <= act.distance * 0.15);
  const best = similar.reduce((b, a) => (!b || paceOf(a) < paceOf(b) ? a : b), null);
  if (best) out.push({ id: 'pr', label: 'Ton meilleur', pace: paceOf(best), sub: `${fmtKm(best.distance)} km à ${fmtPace(paceOf(best))}/km` });
  const race = RACES.find(r => r.targetTimeS && r.date >= (today ?? day));
  if (race) out.push({ id: 'goal', label: `Allure ${race.name}`, pace: race.targetTimeS / race.distanceKm, sub: `Sub ${fmtDuration(race.targetTimeS)} = ${fmtPace(race.targetTimeS / race.distanceKm)}/km` });
  const prev = runsOf(activities).filter(a => a.id !== act.id && activityDay(a) < day).sort((a, b) => activityDay(b).localeCompare(activityDay(a)))[0];
  if (prev) out.push({ id: 'last', label: 'Ta sortie d’avant', pace: paceOf(prev), sub: `${fmtKm(prev.distance)} km à ${fmtPace(paceOf(prev))}/km` });
  return out;
}

// ───────── Corps 3D sur 4 semaines ─────────

/** Charge cumulée des séances faites entre from et to (inclus), ramenée à des niveaux 1 à 3. */
export function bodyLoadOver(sessions, doneFor, from, to) {
  const sum = { muscles: {}, organs: {}, joints: {} };
  let count = 0;
  for (const s of sessions) {
    if (s.date < from || s.date > to || !doneFor(s)) continue;
    const l = bodyLoad(s);
    if (!l) continue;
    count++;
    for (const part of ['muscles', 'organs', 'joints']) for (const [k, v] of Object.entries(l[part] ?? {})) sum[part][k] = (sum[part][k] ?? 0) + v;
  }
  const out = { count, muscles: {}, organs: {}, joints: {} };
  for (const part of ['muscles', 'organs', 'joints']) {
    const max = Math.max(0, ...Object.values(sum[part]));
    for (const [k, v] of Object.entries(sum[part])) out[part][k] = Math.max(1, Math.ceil((3 * v) / max));
  }
  return out;
}
