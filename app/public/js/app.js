// HYBRID · application (PWA). Tout est stocké sur le téléphone ; Strava passe par le relais /api/strava.
import { db, persistStorage, exportData, importData } from './db.js';
import * as strava from './strava.js';
import {
  PLAN_START, PLANS, todayKey, addDaysKey, daysBetween, mondayOf, planInfo, nextPlan, nextRace, countdownRaces, raceById,
  sessionsOfWeek, sessionsOn, sessionsWithMoves, nextSession, formatDay, dowShort, dayNum, setVma, getVma, VMA_DEFAULT,
} from './plan.js';
import { RACES } from './plan.js';
import { seasonPaces, SEASON_START } from './season2027.js';
import {
  fmtPace, fmtDuration, fmtKm, fmtKg, paceOf, isRun, activityDay, matchWorkout, assignRuns,
  suggestLoad, nextSetLoad, liftRecords, newRecords, setLabel, weeklyKm, runRecords, predictRace,
} from './stats.js';
import { bodyLoad, topMuscles, infoFor, levelOf, LEVELS, MUSCLES, ORGANS, JOINTS, BODY_CREDIT } from './body.js';
import { EQUIPMENT, DEFAULT_OWNED, gearName, gearFor, renfoExtras, ALTERNATIVES, MAIN_GEAR } from './equipment.js';
import { TROPHIES, CATEGORIES, trophyById, evaluateTrophies, newTrophies, raceGoalHit } from './trophies.js';
import { badgeSvg, TIER_NAMES, TIER_COLORS } from './badge.js';
import { raceMedalSvg } from './racemedal.js';
import { athleteCardSvg, CARD_TIERS } from './athletecard.js';
import { athleteStats, RANKS, STAT_INFO, runDebrief, renfoDebrief, pacePlan, RACE_WARMUP, raceTips, raceOfDay, trackPath, ghostsFor, bodyLoadOver } from './hybrid.js';
import { RECIPES, TAGS, AISLES, MEAL_TYPES, DEFAULT_NEEDS, recipeById, buildShoppingList, shoppingListText, fmtQty, generateMenu, swapRecipe } from './recipes.js';

const VERSION = '2.8.0';
const appEl = document.getElementById('app');
const navEl = document.getElementById('nav');
const toastEl = document.getElementById('toast');

// ───────── État ─────────
const S = {
  activities: [],
  workouts: [],
  moves: {},
  settings: {},
  strava: null,
  syncing: false,
  perfTab: 'course',
  seance: null, // séance de renfo en cours d'affichage
  bodyLayer: 'muscles', // couche affichée sur l'écran du corps 3D
  bodySession: null,
  mealPlan: {}, // { recetteId: portions }
  shopChecked: [],
  shopExtra: [],
  recipeTag: 'all',
  menuWeek: null, // lundi de la semaine du menu en cours
  menuSeed: 0,
  menuHistory: {}, // { lundi: [recetteIds] }
};

async function load() {
  [S.activities, S.workouts, S.moves, S.whey, S.settings, S.strava, S.lastSync] = await Promise.all([
    db.all('activities'), db.all('workouts'), db.get('moves'), db.get('whey'), db.get('settings'), strava.status(), db.get('lastSync'),
  ]);
  S.moves ??= {}; S.whey ??= []; S.settings ??= {};
  S.equipment = (await db.get('equipment')) ?? DEFAULT_OWNED;
  S.trophySeen = (await db.get('trophySeen')) ?? null;
  S.trophySeenLoaded = true;
  setVma(S.settings.vma ?? VMA_DEFAULT);
  [S.mealPlan, S.shopChecked, S.shopExtra] = await Promise.all([db.get('mealPlan'), db.get('shopChecked'), db.get('shopExtra')]);
  S.mealPlan ??= {}; S.shopChecked ??= []; S.shopExtra ??= [];
  [S.menuWeek, S.menuSeed, S.menuHistory] = await Promise.all([db.get('menuWeek'), db.get('menuSeed'), db.get('menuHistory')]);
  S.menuSeed ??= 0; S.menuHistory ??= {};
  S.activities.sort((a, b) => String(b.start_date_local).localeCompare(String(a.start_date_local)));
}

// ───────── Outils ─────────
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svg = (body, size = 22, extra = '') => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${body}</svg>`;
const I = {
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  cal: svg('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  coach: svg('<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 20 12z"/>', 24, 'stroke-width="2"'),
  bars: svg('<path d="M5 20V12M12 20V5M19 20v-6"/>'),
  leaf: svg('<path d="M12 8c-3-2-8-1-8 5 0 4.5 3 8 5 8 1.2 0 1.8-.6 3-.6s1.8.6 3 .6c2 0 5-3.5 5-8 0-6-5-7-8-5z"/><path d="M12 8c0-2 1-4 3-5"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>', 20),
  back: svg('<path d="M15 5l-7 7 7 7"/>', 22, 'stroke-width="1.9"'),
  next: svg('<path d="M9 5l7 7-7 7"/>', 18, 'stroke-width="2"'),
  coach: svg('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 10h8M8 13h5"/>', 18),
  ghost: svg('<path d="M6 20V10a6 6 0 0 1 12 0v10l-2-2-2 2-2-2-2 2-2-2z"/><circle cx="10" cy="10" r="1"/><circle cx="14" cy="10" r="1"/>', 18),
  trophy: svg('<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4"/>', 20),
  share: svg('<path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>', 20, 'stroke-width="2"'),
  check: svg('<path d="M5 12l5 5 9-10"/>', 14, 'stroke-width="3"'),
  body: svg('<circle cx="12" cy="4.5" r="2"/><path d="M12 7v7M8 9.5l4-1.5 4 1.5M9 21l3-7 3 7"/>', 22, 'stroke-width="1.8"'),
  play: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>',
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 20, 'stroke-width="1.9"'),
  flag: svg('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>', 16, 'stroke-width="2"'),
};

function toast(msg, ms = 2600) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { toastEl.hidden = true; }, ms);
}

const today = () => todayKey();
const seasonEf = () => seasonPaces(getVma()).ef;
function RACES_LIST() {
  return RACES.filter(r => r.date >= today()).map(r => `<div class="item"><span class="grow"><span>${esc(r.name)}${r.distanceKm ? ` · ${r.distanceKm} km` : ''}</span><span class="tiny muted">${esc(capital(formatDay(r.date)))}${r.note ? ` · ${esc(r.note)}` : ''}</span></span><b class="num" style="font-size:20px">${r.targetTimeS ? `&lt; ${fmtDuration(r.targetTimeS)}` : ''}</b></div>`).join('');
}

/** Sortie réelle associée à une séance de course (jour prévu, sinon veille ou lendemain). */
const runFor = (session) => (session.sport === 'run' ? S.runMap?.get(session.id) ?? null : null);
const activityOn = (date, pred) => S.activities.some(a => activityDay(a) === date && pred(a));
const doneFor = (session) => {
  if (session.sport === 'foot') return activityOn(session.date, a => ['Soccer', 'Football'].includes(a.sport_type ?? a.type));
  if (session.sport === 'hyrox') return activityOn(session.date, () => true);
  return Boolean(runFor(session) || matchWorkout(session, S.workouts));
};
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const stravaConnected = () => Boolean(S.strava);

function topBar(eyebrow, title, right = `<a class="icon-btn" href="#/profil" aria-label="Profil">${I.user}</a>`) {
  return `<header class="top"><div class="stack"><span class="eyebrow">${eyebrow}</span><h1 class="title">${title}</h1></div>${right}</header>`;
}

// ───────── Séances : affichage ─────────

function stepsBar(session) {
  const total = session.steps.reduce((s, x) => s + x.min, 0);
  const parts = [];
  for (const st of session.steps) {
    if (st.reps && st.kind === 'work') {
      for (let i = 0; i < st.reps; i++) {
        parts.push(`<span class="work" style="flex-grow:${st.min / st.reps}"></span>`);
        if (i < st.reps - 1) parts.push(`<span style="flex-grow:${Math.max(0.6, total * 0.025)}"></span>`);
      }
    } else {
      parts.push(`<span class="${st.kind}" style="flex-grow:${st.min}"></span>`);
    }
  }
  const label = session.steps.map(s => s.label).join(', ');
  return `<div class="steps" role="img" aria-label="Structure : ${esc(label)}">${parts.join('')}</div>`;
}

function stepsList(session) {
  return `<div class="list">${session.steps.map(st => `
    <div class="item"><span>${esc(st.label)}${st.recovery ? `<span class="muted small"> · récup ${esc(st.recovery)}</span>` : ''}</span>
    <span class="num ${st.kind === 'work' || st.kind === 'race' ? 'run-c' : 'muted'}" style="font-size:18px">${esc(st.pace)}</span></div>`).join('')}</div>`;
}

function runDoneBlock(act) {
  return `
    <div class="stats3" style="padding-top:14px;border-top:1px solid var(--line)">
      <div><span class="lbl">Distance</span><span class="val">${fmtKm(act.distance)}<span class="unit"> km</span></span></div>
      <div><span class="lbl">Allure</span><span class="val">${fmtPace(paceOf(act))}<span class="unit">/km</span></span></div>
      <div><span class="lbl">${act.average_heartrate ? 'FC moy.' : 'Durée'}</span><span class="val">${act.average_heartrate ? Math.round(act.average_heartrate) : fmtDuration(act.moving_time)}</span></div>
    </div>
    <span class="tiny muted" style="display:flex;align-items:center;gap:8px"><span class="dot" style="background:#fc5200;border-radius:50%"></span>Synchronisé depuis Strava · ${esc(act.name ?? '')}</span>`;
}

const unitSuffix = (u) => (u === 's' ? ' s' : u === 'm' ? ' m' : u === 'pas' ? ' pas' : '');
const sportTag = (s) => (s.race ? 'race' : s.sport === 'muscu' ? 'muscu' : s.sport);

function sessionCard(session) {
  const act = runFor(session);
  const wk = matchWorkout(session, S.workouts);
  const done = doneFor(session);
  const kind = sportTag(session);
  const tagTxt = session.race ? (session.sport === 'hyrox' ? 'HYROX' : session.test ? 'Test' : 'Jour de course')
    : session.test === 'vma' ? 'Test VMA'
      : session.sport === 'run' ? (session.optional ? 'Course · en option' : 'Course')
        : session.sport === 'foot' ? 'Foot · fixe' : 'Renfo';
  let body = '';

  if (session.sport === 'run') {
    body += stepsBar(session);
    body += act ? runDoneBlock(act) + debriefBlock(runDebrief(act, session, S.activities)) + `<a class="btn small" href="#/fantome/${esc(act.id)}">${I.ghost} Course contre le fantôme</a>` : stepsList(session);
    if (session.race && RACES.find(r => r.date === session.date)) body += `<a class="btn small" href="#/course/${RACES.find(r => r.date === session.date).id}">Écran Jour de course : dossard, allures, échauffement</a>`;
    if (session.test === 'vma' && done) body += `<a class="btn small" href="#/profil">Entrer ma nouvelle VMA</a>`;
    if (!act) {
      body += stravaConnected()
        ? `<span class="tiny muted">Lance ta montre ou Strava : la séance se cochera toute seule après ta sortie.</span>`
        : `<a class="btn small" href="#/profil">Connecter Strava pour cocher tes sorties</a>`;
    }
  } else if (session.sport === 'foot') {
    body += `<span class="small muted">${done ? 'Enregistré sur Strava.' : 'Séance fixe : elle compte dans ta semaine. Elle se coche si Strava reçoit une activité « Football » ce jour-là.'}</span>`;
  } else if (session.sport === 'hyrox') {
    body += `<span class="small muted">${done ? 'Bravo, HYROX terminé !' : 'Elle se coche dès qu’une activité est enregistrée ce jour-là.'}</span>`;
  } else if (wk) {
    body += debriefBlock(renfoDebrief(wk, S.workouts));
    body += `<div class="row-between"><span class="muted small">${wk.sets.length} séries · ${fmtDuration((wk.endedAt - wk.startedAt) / 1000)}</span><a class="link-btn" href="#/fin/${esc(wk.id)}">Voir le bilan</a></div>`;
  } else {
    body += `<div class="list">${session.exercises.map(ex => {
      const sug = ex.loaded ? suggestLoad(ex.id, S.workouts) : null;
      const alts = (ALTERNATIVES[ex.id] ?? []).filter(id => S.equipment.includes(id));
      const mainMissing = MAIN_GEAR[ex.id] && !S.equipment.includes(MAIN_GEAR[ex.id]);
      const altTxt = alts.length ? `<span class="tiny muted">${mainMissing ? `À la place du ${gearName(MAIN_GEAR[ex.id]).toLowerCase()}` : 'ou'} : ${alts.map(gearName).join(', ')}</span>` : '';
      return `<div class="item"><span style="display:flex;flex-direction:column;gap:2px"><span>${esc(ex.name)}</span>${altTxt}</span><span style="display:flex;align-items:baseline;gap:10px"><span class="muted small" style="white-space:nowrap">${ex.sets} × ${ex.reps}${unitSuffix(ex.unit)}</span>${sug ? `<b class="num" style="font-size:20px;min-width:58px;text-align:right">${fmtKg(sug.kg)} kg</b>` : ''}</span></div>`;
    }).join('')}</div>`;
    const extras = renfoExtras(S.equipment, { light: session.minutes < 30 });
    body = `<div class="fiche-row" style="border-top:0;padding-top:0"><span class="tiny muted" style="text-transform:uppercase;letter-spacing:.08em">Échauffement</span><span class="small">${esc(capital(extras.warmup.join(', puis ')))}</span></div>` + body;
    if (extras.bonus) body += `<div class="fiche-row"><span class="tiny muted" style="text-transform:uppercase;letter-spacing:.08em">Bonus si tu as le temps</span><span class="small">${esc(extras.bonus)}</span></div>`;
    const inProgress = S.workouts.find(w => w.plannedId === session.id && !w.endedAt);
    body += `<a class="btn primary block" href="#/seance/${esc(session.id)}">${I.play} ${inProgress ? 'Reprendre la séance' : 'Démarrer la séance'}</a>`;
  }

  return `
    <section class="card">
      <div class="row-between" style="align-items:flex-start">
        <div style="display:flex;flex-direction:column;gap:6px">
          <span class="tag ${kind}">${tagTxt}</span>
          <h2 class="h2">${esc(session.title)}</h2>
          <span class="small muted">${esc(session.detail)}${session.movedFrom ? ` · déplacée du ${esc(formatDay(session.movedFrom, { short: true }))}` : ''}</span>
        </div>
        ${done ? `<span class="pill ok">${I.check} Fait</span>` : ''}
      </div>
      ${body}
      ${gearLine(session, done)}
      ${bodyTeaser(session)}
    </section>`;
}

function weekLabel(info) {
  return `Semaine ${info.week} sur ${info.plan.weeks} · <b style="color:var(--fg)">${esc(info.phase)}</b>${info.deload ? ' · <span class="ok-c">allégée</span>' : ''}`;
}

function lane(mondayKey) {
  const info = planInfo(mondayKey);
  const sessions = sessionsOfWeek(mondayKey, S.moves).filter(s => !s.optional || doneFor(s));
  if (!info || !sessions.length) return '';
  const t = today();
  const done = sessions.filter(s => doneFor(s)).length;
  return `
    <section aria-label="Ta semaine" style="display:flex;flex-direction:column;gap:8px">
      <div class="row-between small"><span class="muted">${weekLabel(info)}</span><span class="muted"><b style="color:var(--fg)">${done}</b> / ${sessions.length}</span></div>
      <div class="lane" style="grid-template-columns:repeat(${sessions.length},minmax(0,1fr))">
        ${sessions.map(s => {
          const d = doneFor(s);
          const isToday = s.date === t;
          return `<div class="seg"><span class="bar ${sportTag(s)} ${d ? 'done' : ''} ${isToday ? 'today' : ''}"></span><span class="d ${isToday ? 'today' : ''}">${dowShort(s.date)}</span></div>`;
        }).join('')}
      </div>
    </section>`;
}

// ───────── Écran : Aujourd'hui ─────────

function countdownRow(r, t) {
  const j = daysBetween(t, r.date);
  let sub = r.note ?? '';
  if (r.targetTimeS) {
    const pred = predictRace(S.activities, t, 60, r.distanceKm);
    sub = `Objectif ${fmtDuration(r.targetTimeS)}${r.bonus ? ` · bonus ${r.bonus.map(fmtDuration).join(' puis ')}` : ''}${pred ? ` · prédit ${fmtDuration(pred.time)}` : ''}`;
  }
  return `<a class="item" href="${r.targetTimeS ? `#/objectif/${r.id}` : '#/perfs'}"><span class="dot race" style="border-radius:50%"></span><span class="grow"><span>${esc(r.name)}</span><span class="tiny muted">${esc(sub)}</span></span><span class="num" style="font-size:20px;white-space:nowrap">${j === 0 ? 'Jour J' : `J-${j}`}</span></a>`;
}

function viewToday() {
  const t = today();
  const info = planInfo(t);
  const todays = sessionsOn(t, S.moves);
  const main = todays.find(s => !s.optional && !s.fixed) ?? todays.find(s => !s.optional) ?? todays[0];
  let hero;

  if (!info) {
    const np = nextPlan(t);
    const first = np ? sessionsWithMoves(S.moves).find(s => s.date >= np.start && !s.fixed) : null;
    hero = np ? `
      <section class="card">
        <span class="tag rest">${t > PLAN_START ? 'Transition' : 'Avant le plan'}</span>
        <h2 class="h2">${esc(np.name)} : début ${esc(formatDay(np.start))}</h2>
        <span class="small muted">${t > PLAN_START ? 'Récupère : 2 ou 3 footings faciles de 30 min, du renfo léger si tu as envie. Rien d’intense.' : 'D’ici là : un footing facile de 30 min ou un renfo léger, sans forcer.'}</span>
        ${first ? `<div class="list"><div class="item"><span><span class="muted">1ʳᵉ séance</span> · ${esc(first.title)}</span><span class="num run-c" style="font-size:18px;white-space:nowrap">${esc(formatDay(first.date, { short: true }))}</span></div></div>` : ''}
      </section>`
      : `<section class="card"><span class="tag race">Saison terminée</span><h2 class="h2">Bravo pour ta saison !</h2><span class="small muted">Revis ta saison en 7 écrans, puis on prépare la suite avec le coach.</span><a class="btn primary block" href="#/bilan-saison" data-action="wrap-open">Voir mon bilan de saison</a></section>`;
  } else if (main) {
    hero = sessionCard(main);
  } else {
    hero = `<section class="card"><span class="tag rest">Repos</span><h2 class="h2">Jour de récupération</h2><span class="small muted">Marche, étirements, bon sommeil. Rien d'autre au programme.</span></section>`;
  }

  const rows = [];
  if (t > '2027-10-31' && t <= '2027-12-31') rows.push(`<a class="item" href="#/bilan-saison" data-action="wrap-open"><span class="gold-c" style="display:inline-flex">${I.trophy}</span><span class="grow"><span>Ton bilan de saison est prêt</span><span class="tiny muted">Km, records, médailles, évolution de ta carte</span></span>${I.next}</a>`);
  const rd = raceOfDay(t);
  if (rd) rows.push(`<a class="item race-day-row" href="#/course/${rd.id}"><span class="dot race" style="border-radius:50%"></span><span class="grow"><span>${rd.date === t ? 'C’est le jour J !' : 'Course demain'} · ${esc(rd.name)}</span><span class="tiny muted">Dossard, plan d’allure, échauffement minuté</span></span>${I.next}</a>`);
  for (const s of todays.filter(s => s !== main)) rows.push(rowSession(s, 'Aujourd’hui'));
  const nxt = nextSession(t, S.moves);
  if (nxt) rows.push(rowSession(nxt, capital(daysBetween(t, nxt.date) === 1 ? 'demain' : formatDay(nxt.date, { short: true }))));
  for (const r of countdownRaces(t)) rows.push(countdownRow(r, t));
  rows.push(trophyRow());
  rows.push(`<a class="item" href="#/ajout-course"><span class="dot run" style="border-radius:50%"></span><span class="grow"><span>Ajouter une course</span><span class="tiny muted">Une sortie qui n’est pas sur Strava</span></span>${I.next}</a>`);

  return `
    <div class="screen">
      ${topBar(esc(formatDay(t)), 'Aujourd’hui')}
      ${homeCard()}
      ${info ? lane(mondayOf(t)) : ''}
      ${hero}
      <section aria-label="La suite" class="list bordered">${rows.join('')}</section>
      ${syncLine()}
    </div>`;
}

function mainStep(s) {
  return s.sport === 'run'
    ? s.steps.find(x => (x.kind === 'work' || x.kind === 'race') && x.min >= 8) ?? s.steps.reduce((m, x) => (x.min > m.min ? x : m))
    : null;
}

function rowSession(s, when) {
  const k = sportTag(s);
  const pace = mainStep(s)?.pace ?? '';
  const href = s.sport === 'muscu' ? `#/seance/${s.id}` : `#/detail/${s.id}`;
  return `<a class="item" href="${href}"><span class="dot ${k}"></span><span class="grow"><span><span class="muted">${esc(when)}</span> · ${esc(s.title)}</span>${s.optional ? '<span class="tiny muted">En option</span>' : ''}</span>${pace && pace !== 'à l’effort' ? `<span class="num ${k === 'run' ? 'run-c' : ''}" style="font-size:18px;white-space:nowrap">${esc(pace)}</span>` : I.next}</a>`;
}

function syncLine() {
  if (!stravaConnected()) return `<a class="small muted" href="#/profil" style="text-decoration:none">Strava non connecté · <span class="run-c">connecter</span></a>`;
  const last = S.lastSync ? new Date(S.lastSync) : null;
  return `<span class="small muted" style="display:flex;align-items:center;gap:8px"><span class="dot" style="background:#fc5200;border-radius:50%"></span>${S.syncing ? 'Synchronisation Strava…' : `Strava synchronisé${last ? ` à ${last.getHours()}:${String(last.getMinutes()).padStart(2, '0')}` : ''}`}</span>`;
}

// ───────── Écran : détail d'une séance + déplacer ─────────

function planHref(date) {
  const info = planInfo(date);
  return info ? `#/plan/${info.plan.id}-${info.week}` : '#/plan';
}

function viewDetail(id) {
  const s = sessionsWithMoves(S.moves).find(x => x.id === id);
  if (!s) return viewNotFound();
  const monday = mondayOf(s.movedFrom ?? s.date);
  const options = Array.from({ length: 7 }, (_, i) => addDaysKey(monday, i));
  return `
    <div class="screen no-nav">
      <header class="top"><a class="back" href="${planHref(s.date)}" aria-label="Retour">${I.back}</a></header>
      ${sessionCard(s)}
      ${s.fixed || s.race ? '<span class="tiny muted">Séance fixe : elle ne se déplace pas.</span>' : `
      <section class="field">
        <label class="section-title" for="move">Déplacer cette séance</label>
        <select id="move" data-action="move" data-id="${esc(s.id)}" style="min-height:48px;border-radius:14px;border:1px solid var(--border-strong);background:var(--surface);padding:0 12px">
          ${options.map(d => `<option value="${d}" ${d === s.date ? 'selected' : ''}>${esc(capital(formatDay(d)))}</option>`).join('')}
        </select>
        <span class="tiny muted">Garde au moins un jour entre deux séances intenses, et pas de renfo jambes la veille d'une séance de qualité.</span>
      </section>`}
    </div>`;
}

// ───────── Écran : le corps en 3D (ce que la séance fait travailler) ─────────

const LAYERS = [
  { id: 'muscles', label: 'Muscles' },
  { id: 'organs', label: 'Cœur · poumons' },
  { id: 'joints', label: 'Tendons · articulations' },
];
const LEVEL_CLASS = { 3: 'l3', 2: 'l2', 1: 'l1' };

function gearLine(session, done) {
  const gear = done ? [] : gearFor(session, S.equipment);
  if (!gear.length) return '';
  return `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px"><span class="tiny muted" style="text-transform:uppercase;letter-spacing:.08em;margin-right:2px">À prévoir</span>${gear.map(id => `<span class="pill gear">${esc(gearName(id))}</span>`).join('')}</div>`;
}

function bodyTeaser(session) {
  const load = bodyLoad(session);
  if (!load) return '';
  const top = topMuscles(load, 4);
  return `<a class="body-teaser" href="#/corps/${esc(session.id)}">
      <span class="body-ico" aria-hidden="true">${I.body}</span>
      <span class="grow" style="display:flex;flex-direction:column;gap:4px;min-width:0">
        <span style="font-weight:700">Voir le corps en 3D</span>
        <span class="tiny muted">${top.map(m => esc(m.name)).join(' · ')}${load.organs?.heart ? ` · cœur ${['', 'calme', 'soutenu', 'à fond'][load.organs.heart]}` : ''}</span>
      </span>${I.next}</a>`;
}

function structureList(load, layer) {
  const part = { muscles: 'muscles', organs: 'organs', joints: 'joints' }[layer];
  const names = { muscles: MUSCLES, organs: ORGANS, joints: JOINTS }[layer];
  let entries = Object.entries(load[part] ?? {});
  if (layer === 'organs' && load.muscles?.diaphragm) entries.push(['diaphragm', load.muscles.diaphragm]);
  entries = entries.filter(([k]) => (names[k] || MUSCLES[k])).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return '<span class="small muted">Rien de particulier sur cette couche pour cette séance.</span>';
  return `<div class="chips">${entries.map(([k, v]) => `<button type="button" class="chip lvl ${LEVEL_CLASS[v]}" data-action="body-pick" data-key="${k}">${esc((names[k] ?? MUSCLES[k]).name)}</button>`).join('')}</div>`;
}

function bodySummary(session, load) {
  return `
    <span class="tag ${sportTag(session)}">${esc(load.label)}</span>
    <span class="small" style="color:var(--fg-2)">${esc(load.why)}</span>
    ${structureList(load, S.bodyLayer)}
    <div class="legend tiny muted"><span><i class="l3"></i>Principal</span><span><i class="l2"></i>Secondaire</span><span><i class="l1"></i>Léger</span><span><i class="l0"></i>Peu sollicité</span></div>
    <span class="tiny muted">Touche une zone du corps ou un nom pour ouvrir sa fiche. Fais tourner avec le doigt, pince pour zoomer.</span>`;
}

function bodyFiche(info, load) {
  const lvl = levelOf(load, info);
  const levelTxt = lvl ? `<span class="pill lvl ${LEVEL_CLASS[lvl]}">${LEVELS[lvl]} dans cette séance</span>` : '<span class="pill">Peu sollicité dans cette séance</span>';
  const row = (title, txt) => (txt ? `<div class="fiche-row"><span class="tiny muted" style="text-transform:uppercase;letter-spacing:.08em">${title}</span><span class="small">${esc(txt)}</span></div>` : '');
  return `
    <div class="row-between" style="align-items:center"><h2 class="h2" style="margin:0">${esc(info.name)}</h2><button type="button" class="link-btn" data-action="body-close">Fermer</button></div>
    ${levelTxt}
    ${row('Rôle', info.role)}
    ${info.kind === 'organ' ? row('Pendant cette séance', info.levels[Math.max(1, lvl)]) : ''}
    ${row('Conseil', info.tip)}
    ${row('Étirement', info.stretch)}
    ${row('À surveiller', info.watch)}`;
}

function viewCorps(id) {
  const s = sessionsWithMoves(S.moves).find(x => x.id === id);
  const load = s && bodyLoad(s);
  if (!load) return viewNotFound();
  S.bodySession = s;
  S.bodyLoadCur = null;
  const back = s.sport === 'muscu' ? `#/seance/${s.id}` : `#/detail/${s.id}`;
  return `
    <div class="screen no-nav body-screen">
      <header class="top"><a class="back" href="${back}" aria-label="Retour">${I.back}</a><div style="display:flex;flex-direction:column;align-items:center;min-width:0"><span class="eyebrow">${esc(capital(formatDay(s.date, { short: true })))}</span><span style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:60vw">${esc(s.title)}</span></div><span style="width:44px"></span></header>
      <div class="seg-ctl" role="tablist">${LAYERS.map(l => `<button type="button" role="tab" data-action="body-layer" data-layer="${l.id}" aria-selected="${S.bodyLayer === l.id}">${l.label}</button>`).join('')}</div>
      <div class="body-stage">
        <div id="body3d" class="body3d"><div class="body-loading"><span class="spinner"></span><span class="small muted" id="body-progress">Chargement du corps 3D…</span></div></div>
        <div class="body-sides"><button type="button" class="chip" data-action="body-side" data-side="front">Face</button><button type="button" class="chip" data-action="body-side" data-side="back">Dos</button></div>
      </div>
      <section class="card body-panel" id="body-panel">${bodySummary(s, load)}</section>
      <span class="tiny muted" style="text-align:center">${esc(BODY_CREDIT)}</span>
    </div>`;
}

let body3dModule = null;
async function mountCorps() {
  const box = document.getElementById('body3d');
  if (!box || !S.bodySession) return;
  try {
    body3dModule ??= await import('./body3d.js');
    if (!body3dModule.webglAvailable()) throw new Error('webgl');
    const load = S.bodyLoadCur ?? bodyLoad(S.bodySession);
    await body3dModule.mountBody(box, load, {
      layer: S.bodyLayer,
      onProgress: (p) => { const el = document.getElementById('body-progress'); if (el) el.textContent = `Chargement du corps 3D… ${Math.round(p * 100)} %`; },
      onPick: (info) => showBodyPanel(info),
    });
  } catch (err) {
    console.error(err);
    box.innerHTML = `<div class="body-loading"><span class="small muted">${err.message === 'webgl' ? 'La 3D n’est pas disponible sur cet appareil.' : 'Impossible de charger le corps 3D. Il faut une connexion la première fois.'}</span></div>`;
  }
}

function showBodyPanel(info) {
  const panel = document.getElementById('body-panel');
  if (!panel || !S.bodySession) return;
  const load = S.bodyLoadCur ?? bodyLoad(S.bodySession);
  panel.innerHTML = info ? bodyFiche(info, load) : bodySummary(S.bodySession, load);
  if (info) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ───────── Montée de palier de la carte ─────────

const TIER_ORDER = ['bronze', 'silver', 'gold', 'platine', 'legend'];

/** Nouveau palier depuis la dernière visite ? Au premier lancement on note le palier sans fête. */
function checkTierUp() {
  const a = athleteStats(athleteCtx());
  const cur = TIER_ORDER.indexOf(a.rank.tier);
  const prev = S.settings.cardTier ? TIER_ORDER.indexOf(S.settings.cardTier) : -1;
  if (cur === prev) return false;
  const hist = S.settings.cardHistory ?? [];
  S.settings.cardTier = a.rank.tier;
  if (cur > prev && !hist.some(h => h.tier === a.rank.tier)) hist.push({ date: today(), tier: a.rank.tier, overall: a.overall });
  S.settings.cardHistory = hist;
  db.set('settings', S.settings);
  if (prev === -1 || cur < prev) return false;
  S.tierUp = { from: TIER_ORDER[prev], to: a.rank.tier };
  location.hash = '#/palier';
  return true;
}

function viewPalier() {
  const a = athleteStats(athleteCtx());
  const up = S.tierUp ?? { from: TIER_ORDER[Math.max(0, TIER_ORDER.indexOf(a.rank.tier) - 1)], to: a.rank.tier };
  const name = S.settings.cardName || 'Athlète';
  const oldRank = RANKS.find(r => r.tier === up.from);
  const oldA = { ...a, overall: (S.settings.cardHistory ?? []).find(h => h.tier === up.from)?.overall ?? (oldRank.min || 30), rank: oldRank };
  const oldSvg = athleteCardSvg(oldA, name, { width: 280 });
  // 8 éclats en éventail depuis le centre de la carte
  const B = [[0, 0], [50, 0], [100, 0], [100, 45], [100, 100], [50, 100], [0, 100], [0, 45]];
  const shards = B.map((p, i) => {
    const q = B[(i + 1) % B.length];
    const cx = (50 + p[0] + q[0]) / 3, cy = (45 + p[1] + q[1]) / 3;
    const dx = (cx - 50) * 9, dy = (cy - 45) * 9;
    return `<span class="shard" style="clip-path:polygon(50% 45%, ${p[0]}% ${p[1]}%, ${q[0]}% ${q[1]}%);--tx:${dx.toFixed(0)}px;--ty:${(dy + 60).toFixed(0)}px;--rot:${((i % 2 ? 1 : -1) * (20 + i * 9))}deg">${oldSvg}</span>`;
  }).join('');
  return `
    <div class="screen no-nav tierup ${a.rank.tier}">
      <span class="tierup-flash" aria-hidden="true"></span>
      <span class="unlock-eyebrow">Nouveau palier</span>
      <div class="tierup-stage">
        <div class="tierup-old" aria-hidden="true">${shards}</div>
        <div class="tierup-new">${athleteCardSvg(a, name, { width: 280 })}</div>
      </div>
      <div class="tierup-text">
        <h1 class="unlock-title">Carte ${esc(CARD_TIERS[a.rank.tier].name)}</h1>
        <p class="unlock-text">Rang ${esc(oldRank.name)} → <b>${esc(a.rank.name)}</b>. ${a.next ? `Prochain palier : ${esc(CARD_TIERS[a.next.tier].name.toLowerCase())} à ${a.next.min}.` : 'Tu as atteint le sommet : la carte légende.'}</p>
      </div>
      <div class="unlock-actions">
        <button type="button" class="btn-gold" data-action="card-share">${I.share} Partager en story</button>
        <a class="btn-ghost" href="#/carte">Voir ma carte</a>
      </div>
    </div>`;
}

// ───────── Bilan de saison façon « Wrapped » ─────────

function seasonRecap() {
  const t = today();
  const from = SEASON_START, to = t < '2027-10-31' ? t : '2027-10-31';
  const runs = S.activities.filter(a => isRun(a) && a.distance > 0 && activityDay(a) >= from && activityDay(a) <= to);
  const km = runs.reduce((s, a) => s + a.distance, 0) / 1000;
  const hours = runs.reduce((s, a) => s + (a.moving_time || 0), 0) / 3600;
  const longest = runs.reduce((b, a) => (!b || a.distance > b.distance ? a : b), null);
  const fast = runs.filter(a => a.distance >= 5000).reduce((b, a) => (!b || paceOf(a) < paceOf(b) ? a : b), null);
  const months = {};
  runs.forEach(a => { const m = activityDay(a).slice(0, 7); months[m] = (months[m] ?? 0) + a.distance / 1000; });
  const bestMonth = Object.entries(months).sort((x, y) => y[1] - x[1])[0];
  const wk = S.workouts.filter(w => w.endedAt && w.date >= from && w.date <= to).sort((x, y) => x.startedAt - y.startedAt);
  let recs = 0;
  wk.forEach(w => { recs += newRecords(w, S.workouts.filter(x => x.endedAt && x.startedAt < w.startedAt)).length; });
  const sets = wk.reduce((s, w) => s + w.sets.length, 0);
  const sessions = sessionsWithMoves(S.moves);
  const foot = sessions.filter(s => s.sport === 'foot' && s.date >= from && s.date <= to && doneFor(s)).length;
  const medals = TROPHIES.filter(x => x.cat === 'courses' && S.trophies?.get(x.id)?.date >= from);
  const trophies = [...(S.trophies?.values() ?? [])].filter(w => w.date >= from).length;
  return { from, to, done: t > '2027-10-31', runs: runs.length, km, hours, longest, fast, bestMonth, renfos: wk.length, sets, recs, foot, medals, trophies };
}

const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

function viewBilanSaison() {
  const r = seasonRecap();
  const a = athleteStats(athleteCtx());
  const hist = (S.settings.cardHistory ?? []).filter(h => TIER_ORDER.includes(h.tier));
  const reached = TIER_ORDER.slice(0, TIER_ORDER.indexOf(a.rank.tier) + 1);
  const name = S.settings.cardName || 'Athlète';
  const n = (v, d = 0) => v.toFixed(d).replace('.', ',');
  const slides = [
    `<div class="wslide w-intro"><span class="weyebrow">${r.done ? 'C’est fini' : 'Aperçu en cours de saison'}</span><h1 class="wbig">Ta saison<br>2027</h1><p class="wtext">Du 25 janvier au ${r.done ? '31 octobre' : formatDay(r.to, { withDow: false })}. Course, renfo, foot, HYROX : voilà ce que tu as construit.</p><span class="tiny muted">Touche à droite pour avancer</span></div>`,
    `<div class="wslide w-km"><span class="weyebrow">Tu as couru</span><span class="wnum run-c">${n(r.km)}<small> km</small></span><p class="wtext">${r.runs} sorties, ${n(r.hours)} heures en mouvement.${r.km >= 42.195 ? ` Soit ${n(r.km / 42.195, 1)} marathons.` : ''}</p>${r.bestMonth ? `<p class="wtext">Ton plus gros mois : <b>${MONTHS_FR[+r.bestMonth[0].slice(5) - 1]}</b>, ${n(r.bestMonth[1])} km.</p>` : ''}</div>`,
    `<div class="wslide w-best"><span class="weyebrow">Tes sommets</span>${r.longest ? `<div class="wpair"><span class="wnum">${fmtKm(r.longest.distance)}<small> km</small></span><span class="wtext">Ta plus longue sortie, le ${formatDay(activityDay(r.longest), { withDow: false })}.</span></div>` : ''}${r.fast ? `<div class="wpair"><span class="wnum gold-c">${fmtPace(paceOf(r.fast))}<small>/km</small></span><span class="wtext">Ta meilleure allure sur 5 km ou plus.</span></div>` : ''}${!r.longest ? '<p class="wtext">Tes sorties apparaîtront ici.</p>' : ''}</div>`,
    `<div class="wslide w-renfo"><span class="weyebrow">Côté force</span><span class="wnum lift-c">${r.renfos}<small> renfos</small></span><p class="wtext">${r.sets} séries au total${r.recs ? ` et <b>${r.recs} record${r.recs > 1 ? 's' : ''}</b> battu${r.recs > 1 ? 's' : ''}` : ''}.${r.foot ? ` Plus ${r.foot} séance${r.foot > 1 ? 's' : ''} de foot.` : ''}</p></div>`,
    `<div class="wslide w-medals"><span class="weyebrow">Tes médailles</span>${r.medals.length ? `<div class="wmedals">${r.medals.map(x => `<span class="wmedal">${trophyArt(x, S.trophies.get(x.id), 92)}<span class="tiny">${esc(x.name)}</span></span>`).join('')}</div>` : '<p class="wtext">Pas encore de course terminée cette saison.</p>'}<p class="wtext"><b>${r.trophies}</b> trophée${r.trophies > 1 ? 's' : ''} débloqué${r.trophies > 1 ? 's' : ''} sur ${TROPHIES.length}.</p></div>`,
    `<div class="wslide w-card"><span class="weyebrow">Ta carte a évolué</span><div class="wcards">${reached.map((tier, i) => { const rk = RANKS.find(x => x.tier === tier); const last = i === reached.length - 1; return `<span class="wcard ${last ? 'last' : ''}" style="--i:${i}">${athleteCardSvg(last ? a : { ...a, overall: hist.find(h => h.tier === tier)?.overall ?? (rk.min || 30), rank: rk }, name, { width: last ? 150 : 74 })}</span>`; }).join('')}</div><p class="wtext">${reached.length > 1 ? `Du bronze à <b>${esc(CARD_TIERS[a.rank.tier].name.toLowerCase())}</b>` : 'Carte bronze'}, rang <b>${esc(a.rank.name)}</b> · ${a.overall}.${hist.length > 1 ? ` Dernier palier atteint le ${formatDay(hist[hist.length - 1].date, { withDow: false })}.` : ''}</p></div>`,
    `<div class="wslide w-end"><span class="weyebrow">La suite</span><h1 class="wbig">Récupère.<br>Reviens plus fort.</h1><p class="wtext">${r.done ? '3 semaines de récupération t’attendent dans le plan, puis on prépare 2028 avec le coach.' : 'Le bilan complet sera prêt après le 10 km de Cholet.'}</p><button type="button" class="btn-gold" data-action="wrap-share">${I.share} Partager mon bilan</button></div>`,
  ];
  const i = Math.min(S.wrapIdx ?? 0, slides.length - 1);
  return `
    <div class="screen no-nav wrapped">
      <div class="wbars">${slides.map((_, k) => `<span class="${k < i ? 'done' : k === i ? 'on' : ''}"></span>`).join('')}</div>
      <a class="back wclose" href="#/" aria-label="Fermer">${I.close}</a>
      <div class="wstage" aria-live="polite">${slides[i]}</div>
      <button type="button" class="wnav wprev" data-action="wrap-prev" aria-label="Précédent" ${i === 0 ? 'disabled' : ''}></button>
      <button type="button" class="wnav wnext" data-action="wrap-next" aria-label="Suivant" ${i === slides.length - 1 ? 'disabled' : ''}></button>
    </div>`;
}

async function shareRecap() {
  toast('Création de l’image…');
  try {
    const r = seasonRecap();
    const a = athleteStats(athleteCtx());
    const W = 1080, H = 1920;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#1b1440'); bg.addColorStop(0.5, '#0b0f1c'); bg.addColorStop(1, '#2a1406');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    await document.fonts.load('800 100px "Barlow Condensed"').catch(() => {});
    g.textAlign = 'center';
    g.fillStyle = '#f5c451'; g.font = '700 40px "DM Sans", sans-serif'; g.fillText('MA SAISON 2027', W / 2, 170);
    const img = await svgToImage(athleteCardSvg(a, S.settings.cardName || 'Athlète', { width: 420, fontFace: await badgeFontFace() }));
    g.drawImage(img, (W - 420) / 2, 220, 420, Math.round(420 * 456 / 316));
    const rows = [[`${Math.round(r.km)} km`, `${r.runs} sorties`], [`${r.renfos} renfos`, `${r.recs} records`], [`${r.medals.length} médailles`, `${r.trophies} trophées`]];
    rows.forEach(([x, y], k) => {
      const yy = 1000 + k * 210;
      g.fillStyle = '#eef2f8'; g.font = '800 120px "Barlow Condensed", sans-serif'; g.fillText(x.toUpperCase(), W / 2, yy);
      g.fillStyle = '#8b98ad'; g.font = '500 40px "DM Sans", sans-serif'; g.fillText(y, W / 2, yy + 60);
    });
    g.fillStyle = '#eef2f8'; g.font = '800 64px "Barlow Condensed", sans-serif'; g.fillText('HYBRID', W / 2, 1820);
    await shareBlob(await new Promise(ok => c.toBlob(ok, 'image/png')), 'bilan-saison-2027.png', 'Ma saison 2027');
  } catch (e) { if (e?.name !== 'AbortError') toast('Impossible de créer l’image'); }
}

// ───────── Débrief du coach ─────────

function debriefBlock(lines) {
  if (!lines?.length) return '';
  return `<div class="debrief"><span class="debrief-ico" aria-hidden="true">${I.coach}</span><div class="grow" style="display:flex;flex-direction:column;gap:4px"><span class="tiny" style="font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--coach)">Débrief du coach</span>${lines.map(l => `<span class="small">${esc(l)}</span>`).join('')}</div></div>`;
}

// ───────── Carte d'athlète ─────────

function athleteCtx() {
  return { ...trophyCtx(), vma: getVma(), trophies: S.trophies ?? new Map() };
}

function homeCard() {
  const a = athleteStats(athleteCtx());
  const toNext = a.next ? a.next.min - a.overall : 0;
  const best = STAT_INFO.reduce((b, x) => (a.stats[x.id] > a.stats[b.id] ? x : b));
  return `<a class="home-card ${a.rank.tier}" href="#/carte" aria-label="Ma carte d’athlète : rang ${esc(a.rank.name)}, ${a.overall}">
      <span class="home-card-art">${athleteCardSvg(a, S.settings.cardName || 'Athlète', { width: 112 })}</span>
      <span class="grow" style="display:flex;flex-direction:column;gap:6px;min-width:0">
        <span class="eyebrow" style="color:${TIER_COLORS[a.rank.tier] ?? 'var(--gold)'}">Ma carte · ${esc(CARD_TIERS[a.rank.tier].name)}</span>
        <span class="h2" style="font-size:30px;line-height:1">Rang ${esc(a.rank.name)} <span class="num" style="opacity:.7">${a.overall}</span></span>
        ${a.next ? `<span class="rank-bar"><span style="width:${Math.round(100 * (a.overall - a.rank.min) / (a.next.min - a.rank.min))}%"></span></span><span class="tiny muted">Encore ${toNext} pt${toNext > 1 ? 's' : ''} pour la carte ${esc(CARD_TIERS[a.next.tier].name.toLowerCase())}</span>` : '<span class="tiny muted">Carte maximale : légende du sport hybride.</span>'}
        <span class="tiny muted">Point fort : ${esc(best.name.toLowerCase())} (${a.stats[best.id]})</span>
      </span>
    </a>`;
}

function viewCarte() {
  const a = athleteStats(athleteCtx());
  const name = S.settings.cardName || 'Athlète';
  const toNext = a.next ? a.next.min - a.overall : 0;
  return `
    <div class="screen card-screen">
      <header class="top"><a class="back" href="#/perfs" aria-label="Retour">${I.back}</a><span class="eyebrow">Ma carte d’athlète</span><span style="width:44px"></span></header>
      <div class="holo-stage" id="holo-stage">
        <div class="holo-card ${a.rank.tier}" id="holo-card">${athleteCardSvg(a, name, { width: 316 })}<span class="holo-sheen" aria-hidden="true"></span><span class="holo-glare" aria-hidden="true"></span></div>
      </div>
      <button type="button" class="btn-ghost" data-action="tilt-enable" style="min-height:44px;font-size:14px">Activer l’effet holographique (incline ton iPhone)</button>
      <section class="card" style="gap:10px">
        <div class="row-between"><span class="h2" style="font-size:24px">Rang ${esc(a.rank.name)}</span><span class="num" style="font-size:22px">${a.overall}</span></div>
        ${a.next ? `<div class="rank-bar"><span style="width:${Math.round(100 * (a.overall - a.rank.min) / (a.next.min - a.rank.min))}%"></span></div><span class="tiny muted">Encore ${toNext} point${toNext > 1 ? 's' : ''} pour passer ${esc(a.next.name)}</span>` : '<span class="tiny muted">Rang maximal : légende du sport hybride.</span>'}
      </section>
      <section class="list bordered" aria-label="Détail des stats">
        ${STAT_INFO.map(s => `<div class="item"><span class="grow"><span><b class="num" style="font-size:18px">${s.label}</b> · ${esc(s.name)}</span><span class="tiny muted">${esc(s.how)}</span></span><span class="num" style="font-size:24px">${a.stats[s.id]}</span></div>`).join('')}
      </section>
      <label class="field"><span class="small muted">Ton nom sur la carte</span><input type="text" maxlength="18" data-action="card-name" value="${esc(S.settings.cardName ?? '')}" placeholder="Athlète" autocomplete="nickname"></label>
      <button type="button" class="btn-gold" data-action="card-share">${I.share} Partager en story</button>
    </div>`;
}

function mountHolo() {
  const card = document.getElementById('holo-card');
  if (!card) return;
  const set = (x, y) => { // x, y entre -1 et 1
    card.style.setProperty('--rx', `${(-y * 14).toFixed(1)}deg`);
    card.style.setProperty('--ry', `${(x * 18).toFixed(1)}deg`);
    card.style.setProperty('--px', `${(50 + x * 45).toFixed(0)}%`);
    card.style.setProperty('--py', `${(50 + y * 45).toFixed(0)}%`);
  };
  const stage = document.getElementById('holo-stage');
  stage.addEventListener('pointermove', (e) => {
    const r = stage.getBoundingClientRect();
    set(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
  });
  stage.addEventListener('pointerleave', () => set(0, 0));
  mountHolo.onTilt = (e) => { if (e.gamma != null) set(Math.max(-1, Math.min(1, e.gamma / 30)), Math.max(-1, Math.min(1, (e.beta - 45) / 30))); };
  if (S.tiltOn) window.addEventListener('deviceorientation', mountHolo.onTilt);
  set(0.25, -0.2);
}

async function enableTilt() {
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
      if ((await DeviceOrientationEvent.requestPermission()) !== 'granted') { toast('Autorisation refusée : touche et glisse sur la carte à la place.'); return; }
    }
    S.tiltOn = true;
    window.removeEventListener('deviceorientation', mountHolo.onTilt);
    window.addEventListener('deviceorientation', mountHolo.onTilt);
    toast('Incline ton iPhone !');
  } catch { toast('Touche et glisse sur la carte pour la faire briller.'); }
}

async function svgToImage(svg) {
  const img = new Image();
  await new Promise((ok, ko) => { img.onload = ok; img.onerror = ko; img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; });
  return img;
}

async function shareBlob(blob, name, title) {
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title });
  else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('Image enregistrée');
  }
}

async function shareCard() {
  toast('Création de l’image…');
  try {
    const a = athleteStats(athleteCtx());
    const W = 1080, H = 1920;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const bg = g.createRadialGradient(W / 2, 820, 60, W / 2, 820, 1100);
    bg.addColorStop(0, '#1f2a44'); bg.addColorStop(0.6, '#0a0e17'); bg.addColorStop(1, '#06080d');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const img = await svgToImage(athleteCardSvg(a, S.settings.cardName || 'Athlète', { width: 760, fontFace: await badgeFontFace() }));
    g.drawImage(img, (W - 760) / 2, 290, 760, Math.round(760 * 456 / 316));
    await document.fonts.load('800 64px "Barlow Condensed"').catch(() => {});
    g.textAlign = 'center';
    g.fillStyle = '#f5c451'; g.font = '700 40px "DM Sans", sans-serif'; g.fillText('MA CARTE D’ATHLÈTE', W / 2, 220);
    g.fillStyle = '#eef2f8'; g.font = '800 72px "Barlow Condensed", sans-serif'; g.fillText(`RANG ${a.rank.name.toUpperCase()} · ${a.overall}`, W / 2, 1450);
    g.fillStyle = '#8b98ad'; g.font = '500 38px "DM Sans", sans-serif'; g.fillText('Course · Renfo · Foot · HYROX', W / 2, 1520);
    g.fillStyle = '#eef2f8'; g.font = '800 64px "Barlow Condensed", sans-serif'; g.fillText('HYBRID', W / 2, 1780);
    await shareBlob(await new Promise(ok => c.toBlob(ok, 'image/png')), 'carte-athlete.png', 'Ma carte d’athlète');
  } catch (e) { if (e?.name !== 'AbortError') toast('Impossible de créer l’image'); }
}

// ───────── Fantôme ─────────

function viewFantome(actId, ghostId) {
  const act = S.activities.find(a => String(a.id) === String(actId));
  if (!act) return viewNotFound();
  const ghosts = ghostsFor(act, S.activities, today());
  const ghost = ghosts.find(g => g.id === ghostId) ?? ghosts[0];
  const track = trackPath(act);
  const youT = act.moving_time;
  const ghostT = ghost ? ghost.pace * act.distance / 1000 : null;
  const gap = ghost ? ghostT - youT : 0;
  S.ghostRun = { youT, ghostT, dist: act.distance };
  const session = sessionsWithMoves(S.moves).find(s => runFor(s) === act);
  return `
    <div class="screen no-nav ghost-screen">
      <header class="top"><a class="back" href="#/" aria-label="Retour">${I.back}</a><div style="display:flex;flex-direction:column;align-items:center;min-width:0"><span class="eyebrow">Course contre le fantôme</span><span style="font-weight:700">${esc(act.name ?? 'Sortie')} · ${esc(formatDay(activityDay(act), { short: true }))}</span></div><span style="width:44px"></span></header>
      ${ghosts.length ? `<div class="trophy-chips">${ghosts.map(g => `<a class="tchip ${g === ghost ? 'on' : ''}" href="#/fantome/${esc(act.id)}/${g.id}">${esc(g.label)}</a>`).join('')}</div>` : ''}
      <div class="ghost-stage">
        <svg viewBox="-10 -10 320 320" width="320" height="320" role="img" aria-label="Replay de la sortie" style="max-width:100%;height:auto;overflow:visible">
          ${track.gps ? '' : '<path d="M90 40 H210 A110 110 0 0 1 210 260 H90 A110 110 0 0 1 90 40 Z" fill="none" stroke="#b5452e" stroke-opacity=".35" stroke-width="34"/>'}
          <path id="ghost-path" d="${track.d}" fill="none" stroke="#263044" stroke-width="${track.gps ? 6 : 2}" stroke-linecap="round" stroke-linejoin="round"/>
          <path id="you-trail" d="${track.d}" fill="none" stroke="#2dd4e8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
          ${ghost ? '<circle id="ghost-dot" r="10" fill="#a78bfa" fill-opacity=".55" stroke="#e3dcff" stroke-width="2" style="filter:drop-shadow(0 0 8px #a78bfa)"/>' : ''}
          <circle id="you-dot" r="9" fill="#2dd4e8" stroke="#06080d" stroke-width="3" style="filter:drop-shadow(0 0 8px #2dd4e8)"/>
        </svg>
        <div class="ghost-hud"><span class="num" id="ghost-clock">0:00</span><span class="tiny muted" id="ghost-km">0,0 km</span></div>
      </div>
      <div class="ghost-legend small"><span><i style="background:#2dd4e8"></i>Toi · ${fmtPace(paceOf(act))}/km</span>${ghost ? `<span><i style="background:#a78bfa"></i>${esc(ghost.label)} · ${fmtPace(ghost.pace)}/km</span>` : ''}</div>
      ${ghost ? `<section class="card ghost-result" id="ghost-result">
        <span class="eyebrow ${gap >= 0 ? 'ok-c' : ''}" style="color:${gap >= 0 ? 'var(--ok)' : 'var(--coach)'}">${gap >= 0 ? 'Fantôme battu' : 'Le fantôme gagne'}</span>
        <span class="big" style="font-size:56px">${gap >= 0 ? '+' : '−'}${fmtDuration(Math.abs(gap))}</span>
        <span class="small muted">${gap >= 0 ? `Tu finis ${fmtDuration(Math.abs(gap))} devant` : `Il te reste ${fmtDuration(Math.abs(gap))} à gagner sur`} ${esc(ghost.sub)}.</span>
      </section>` : '<span class="small muted">Pas encore de fantôme : il faut au moins une autre sortie pour comparer.</span>'}
      <button type="button" class="btn primary block" data-action="ghost-replay">${I.play} Rejouer</button>
      ${debriefBlock(runDebrief(act, session, S.activities))}
      <span class="tiny muted">${track.gps ? 'Replay à allure moyenne sur ton tracé GPS.' : 'Pas de tracé GPS pour cette sortie : replay sur une piste.'} Le fantôme court à allure constante.</span>
    </div>`;
}

let ghostRaf = 0;
function startGhost() {
  cancelAnimationFrame(ghostRaf);
  const path = document.getElementById('ghost-path');
  const g = S.ghostRun;
  if (!path || !g) return;
  const len = path.getTotalLength();
  const you = document.getElementById('you-dot'), ghost = document.getElementById('ghost-dot');
  const trail = document.getElementById('you-trail');
  const clock = document.getElementById('ghost-clock'), kmEl = document.getElementById('ghost-km');
  const result = document.getElementById('ghost-result');
  const total = Math.max(g.youT, g.ghostT ?? 0);
  const place = (el, frac) => { if (!el) return; const p = path.getPointAtLength(len * Math.min(1, frac)); el.setAttribute('cx', p.x); el.setAttribute('cy', p.y); };
  trail.style.strokeDasharray = `${len}`;
  const frame = (raceT) => {
    const fy = raceT / g.youT;
    place(you, fy);
    if (g.ghostT) place(ghost, raceT / g.ghostT);
    trail.style.strokeDashoffset = `${len * (1 - Math.min(1, fy))}`;
    clock.textContent = fmtDuration(Math.min(raceT, g.youT));
    kmEl.textContent = `${fmtKm(g.dist * Math.min(1, fy))} km`;
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { frame(total); return; }
  result?.classList.add('pending');
  const t0 = performance.now(), D = 7000;
  const step = (now) => {
    const k = Math.min(1, (now - t0) / D);
    frame(total * k);
    if (k < 1) ghostRaf = requestAnimationFrame(step);
    else result?.classList.remove('pending');
  };
  ghostRaf = requestAnimationFrame(step);
}

// ───────── Corps 3D sur 4 semaines ─────────

function viewCorpsBilan(period) {
  const t = today();
  const before = period === 'avant';
  const to = before ? addDaysKey(t, -28) : t;
  const from = addDaysKey(to, -27);
  const load = bodyLoadOver(sessionsWithMoves(S.moves), doneFor, from, to);
  load.label = before ? 'Les 4 semaines d’avant' : '4 dernières semaines';
  load.why = load.count
    ? `${load.count} séance${load.count > 1 ? 's' : ''} faite${load.count > 1 ? 's' : ''} du ${formatDay(from, { short: true })} au ${formatDay(to, { short: true })}. Plus une zone brille, plus tu l’as travaillée.`
    : 'Aucune séance faite sur cette période : le corps s’allumera au fil de tes séances.';
  S.bodySession = { id: 'bilan', sport: 'muscu', title: load.label, date: to };
  S.bodyLoadCur = load;
  return `
    <div class="screen no-nav body-screen">
      <header class="top"><a class="back" href="#/perfs" aria-label="Retour">${I.back}</a><div style="display:flex;flex-direction:column;align-items:center"><span class="eyebrow">Mon corps</span><span style="font-weight:700">Ce que tu as travaillé</span></div><span style="width:44px"></span></header>
      <div class="trophy-chips" style="justify-content:center"><a class="tchip ${before ? '' : 'on'}" href="#/corps/bilan">4 dernières semaines</a><a class="tchip ${before ? 'on' : ''}" href="#/corps/bilan/avant">Les 4 d’avant</a></div>
      <div class="seg-ctl" role="tablist">${LAYERS.map(l => `<button type="button" role="tab" data-action="body-layer" data-layer="${l.id}" aria-selected="${S.bodyLayer === l.id}">${l.label}</button>`).join('')}</div>
      <div class="body-stage">
        <div id="body3d" class="body3d"><div class="body-loading"><span class="spinner"></span><span class="small muted" id="body-progress">Chargement du corps 3D…</span></div></div>
        <div class="body-sides"><button type="button" class="chip" data-action="body-side" data-side="front">Face</button><button type="button" class="chip" data-action="body-side" data-side="back">Dos</button></div>
      </div>
      <section class="card body-panel" id="body-panel">${bodySummary(S.bodySession, load)}</section>
      <span class="tiny muted" style="text-align:center">${esc(BODY_CREDIT)}</span>
    </div>`;
}

// ───────── Jour de course ─────────

function bibSvg(race, num) {
  const pin = (x, y) => `<circle cx="${x}" cy="${y}" r="5" fill="none" stroke="#9aa3b2" stroke-width="2"/><path d="M${x - 3} ${y + 4} L${x + 16} ${y + 12}" stroke="#9aa3b2" stroke-width="2" stroke-linecap="round"/>`;
  return `<svg viewBox="0 0 340 220" width="340" height="220" role="img" aria-label="Dossard ${esc(num || '')}" font-family="'Barlow Condensed','Arial Narrow',sans-serif" style="max-width:100%;height:auto;display:block;filter:drop-shadow(0 12px 24px rgba(0,0,0,.5))">
    <defs><linearGradient id="bibP" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e9edf3"/></linearGradient></defs>
    <path d="M8 10 Q170 2 332 10 L328 212 Q170 218 12 212 Z" fill="url(#bibP)"/>
    <rect x="8" y="10" width="324" height="44" fill="#ff6b35"/>
    <text x="24" y="42" font-size="24" font-weight="800" fill="#ffffff" letter-spacing="1">${esc(race.name.toUpperCase())}</text>
    <text x="316" y="42" text-anchor="end" font-size="18" font-weight="700" fill="#ffffff">${esc(race.date.slice(0, 4))}</text>
    <text x="170" y="160" text-anchor="middle" font-size="110" font-weight="800" fill="#0b0f17" letter-spacing="2">${esc(num || '— —')}</text>
    <rect x="8" y="182" width="324" height="30" fill="#0b0f17"/>
    <text x="170" y="203" text-anchor="middle" font-size="15" font-weight="700" fill="#f5c451" letter-spacing="4">${race.targetTimeS ? `OBJECTIF SUB ${fmtDuration(race.targetTimeS)}` : 'MODE TRANQUILLE · PROFITE'}</text>
    ${pin(22, 66)}${pin(304, 66)}${pin(22, 170)}${pin(304, 170)}
  </svg>`;
}

function viewJourCourse(raceId) {
  const race = RACES.find(r => r.id === raceId);
  if (!race) return viewNotFound();
  const t = today();
  const bib = S.settings.bibs?.[race.id] ?? '';
  const plan = pacePlan(race);
  const won = S.trophies?.get(TROPHIES.find(x => x.cat === 'courses' && x.race === race.id)?.id);
  const medalT = TROPHIES.find(x => x.cat === 'courses' && x.race === race.id);
  const j = daysBetween(t, race.date);
  const w = S.warm;
  return `
    <div class="screen race-screen">
      <header class="top"><a class="back" href="#/" aria-label="Retour">${I.back}</a><span class="eyebrow">${j === 0 ? 'Jour de course' : j === 1 ? 'C’est demain' : j > 0 ? `J-${j}` : 'Course passée'}</span><span style="width:44px"></span></header>
      <div style="display:flex;flex-direction:column;gap:2px"><h1 class="title" style="font-size:44px;line-height:.95">${esc(race.name)}</h1><span class="small muted">${esc(capital(formatDay(race.date)))}${race.distanceKm ? ` · ${race.distanceKm} km` : ''}</span></div>
      ${won ? `<a class="won-banner" href="#/trophee/${medalT.id}">${trophyArt(medalT, won, 64)}<span class="grow"><b>Médaille gagnée !</b><span class="tiny muted">${esc(won.detail || 'Touche pour la voir et la retourner')}</span></span>${I.next}</a>` : ''}
      <div class="bib">${bibSvg(race, bib)}</div>
      <label class="field"><span class="small muted">Ton numéro de dossard</span><input type="text" inputmode="numeric" maxlength="5" data-action="bib" data-race="${race.id}" value="${esc(bib)}" placeholder="Ex. : 1234"></label>
      ${plan.length ? `<section style="display:flex;flex-direction:column;gap:8px">
        <h2 class="section-title">Plan d’allure · Sub ${fmtDuration(race.targetTimeS)}</h2>
        <div class="pace-table" role="table" aria-label="Plan d’allure kilomètre par kilomètre">
          <div role="row" class="pt-head"><span role="columnheader">Km</span><span role="columnheader">Allure</span><span role="columnheader">Passage</span></div>
          ${plan.map(p => `<div role="row" class="${p.km === 1 || p.km === plan.length ? 'pt-key' : ''}"><span role="cell" class="num">${p.km}</span><span role="cell" class="num">${fmtPace(p.pace)}/km</span><span role="cell" class="num">${fmtDuration(p.cum)}</span></div>`).join('')}
        </div>
        <span class="tiny muted">1ᵉʳ km 5 s plus lent pour ne pas partir trop vite, dernier km 5 s plus vite : tout donner.</span>
      </section>` : ''}
      <section class="card" style="gap:10px">
        <div class="row-between"><h2 class="h2" style="margin:0;font-size:24px">Échauffement</h2><span class="num muted">${RACE_WARMUP.reduce((s, x) => s + x.min, 0)} min</span></div>
        <div class="list">${RACE_WARMUP.map((x, i) => `<div class="item warm-step ${w && w.idx === i ? 'on' : ''} ${w && w.idx > i ? 'done' : ''}"><span class="grow"><span>${esc(x.label)}</span><span class="tiny muted">${esc(x.tip)}</span></span><span class="num" style="font-size:20px" ${w && w.idx === i ? 'id="warm-left"' : ''}>${x.min}:00</span></div>`).join('')}</div>
        <button type="button" class="btn ${w ? '' : 'primary'} block" data-action="warm-toggle">${w ? 'Arrêter le minuteur' : `${I.play} Lancer l’échauffement`}</button>
        <span class="tiny muted">À lancer 25 min avant le départ. Un bip à chaque étape.</span>
      </section>
      <section class="list bordered" aria-label="Conseils">${raceTips(race).map(x => `<div class="item"><span class="small">${esc(x)}</span></div>`).join('')}</section>
    </div>`;
}

function startWarm() {
  S.warm = { idx: 0, end: Date.now() + RACE_WARMUP[0].min * 60000 };
  beep();
  clearInterval(startWarm.timer);
  startWarm.timer = setInterval(() => {
    const w = S.warm;
    if (!w) { clearInterval(startWarm.timer); return; }
    const left = (w.end - Date.now()) / 1000;
    if (left <= 0) {
      beep();
      if (w.idx >= RACE_WARMUP.length - 1) { S.warm = null; toast('Échauffement terminé : place-toi, c’est l’heure !', 5000); }
      else { w.idx++; w.end = Date.now() + RACE_WARMUP[w.idx].min * 60000; }
      if (location.hash.startsWith('#/course/')) render();
      return;
    }
    const el = document.getElementById('warm-left');
    if (el) el.textContent = fmtDuration(Math.ceil(left));
  }, 500);
}

// Dessin d'un trophée : médaille de course personnalisée pour les courses, badge sinon.
function raceResultFor(t, w) {
  if (!w?.race) return null;
  const r = w.race;
  return {
    time: r.time ? fmtDuration(r.time) : 'FINISHER',
    pace: r.pace ? `${fmtPace(r.pace)} /KM` : '',
    date: `${formatDay(w.date, { short: true })} ${w.date.slice(0, 4)}`.toUpperCase(),
    goal: raceGoalHit(t.race, S.trophies ?? new Map()),
    pr: !!r.pr,
  };
}

function trophyArt(t, w, size, { side = 'front', fontFace = '' } = {}) {
  if (t.cat === 'courses') return raceMedalSvg(t.race, { size: Math.round(size * 0.96), locked: !w, side, result: raceResultFor(t, w), fontFace });
  return badgeSvg(t, { size, locked: !w, fontFace });
}

// ───────── Jauge vers l'objectif d'une course ─────────

function gaugeSvg(race, pred) {
  const goals = [race.targetTimeS, ...(race.bonus ?? [])];
  const LO = Math.round(race.targetTimeS * 1.12 / 60) * 60;
  const HI = Math.floor(Math.min(...goals) * (race.bonus ? 0.97 : 0.94) / 60) * 60;
  const CX = 150, CY = 150, R = 118;
  const clamp = (s) => Math.min(LO, Math.max(HI, s));
  const ang = (s) => ((135 + 270 * (LO - clamp(s)) / (LO - HI)) * Math.PI) / 180;
  const pt = (s, r = R) => [CX + r * Math.cos(ang(s)), CY + r * Math.sin(ang(s))];
  const arc = (s0, s1, r = R) => {
    const [x0, y0] = pt(s0, r), [x1, y1] = pt(s1, r);
    const large = ang(s1) - ang(s0) > Math.PI ? 1 : 0;
    return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  };
  let ticks = '';
  for (let s = HI; s <= LO; s += 60) {
    const major = (s / 60) % 5 === 0;
    const [x0, y0] = pt(s, R + 16), [x1, y1] = pt(s, R + (major ? 24 : 21));
    ticks += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="#4b5568" stroke-width="${major ? 2 : 1.2}"/>`;
  }
  const lab = [LO, HI].map((s) => { const [x, y] = pt(s, R + 38); return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="700" fill="#8b98ad">${fmtDuration(s)}</text>`; }).join('');
  const cols = ['#f5c451', '#9fe6f0', '#ffd76b'];
  const marks = goals.map((g, i) => {
    const [x, y] = pt(g);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="13" fill="${i === 2 ? '#1a1204' : '#0e131c'}" stroke="${cols[i]}" stroke-width="2.5"/>`
      + `<path d="M${x.toFixed(1)} ${(y - 6).toFixed(1)}l1.9 3.9 4.3.6-3.1 3 .7 4.3-3.8-2-3.8 2 .7-4.3-3.1-3 4.3-.6z" fill="${cols[i]}"/>`;
  }).join('');
  const fill = pred ? `<path d="${arc(LO, pred.time)}" fill="none" stroke="url(#gGold)" stroke-width="18" stroke-linecap="round" style="filter:drop-shadow(0 0 8px rgba(245,196,81,.45))"/>`
    + `<path d="${arc(LO, pred.time, R + 5)}" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="2" stroke-linecap="round"/>` : '';
  const [px, py] = pred ? pt(pred.time) : [0, 0];
  const gap = pred ? pred.time - race.targetTimeS : 0;
  return `<svg viewBox="-10 -10 320 300" width="320" height="300" role="img" aria-label="${pred ? `Chrono prédit ${fmtDuration(pred.time)}, objectif ${fmtDuration(race.targetTimeS)}` : 'Pas encore de chrono prédit'}" font-family="'Barlow Condensed','Arial Narrow',sans-serif" style="display:block;overflow:visible;max-width:100%;height:auto">
    <defs><linearGradient id="gSteel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b4356"/><stop offset=".5" stop-color="#1a202c"/><stop offset="1" stop-color="#2e3546"/></linearGradient>
    <linearGradient id="gGold" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#94600e"/><stop offset=".45" stop-color="#f2be4a"/><stop offset=".7" stop-color="#fff7d1"/><stop offset="1" stop-color="#f2be4a"/></linearGradient>
    <radialGradient id="gDial" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#161d2b"/><stop offset="1" stop-color="#080b12"/></radialGradient></defs>
    ${ticks}${lab}
    <path d="${arc(LO, HI)}" fill="none" stroke="url(#gSteel)" stroke-width="26" stroke-linecap="round"/>
    <path d="${arc(LO, HI, R - 11)}" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="2"/>
    ${fill}
    <circle cx="${CX}" cy="${CY}" r="${R - 26}" fill="url(#gDial)" stroke="#263044" stroke-width="1.5"/>
    ${marks}
    ${pred ? `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="11" fill="#fff7d1" stroke="#94600e" stroke-width="3"/>` : ''}
    <text x="${CX}" y="${CY - 34}" text-anchor="middle" font-family="'DM Sans',sans-serif" font-size="11" font-weight="700" letter-spacing="2.2" fill="#8b98ad">CHRONO PRÉDIT</text>
    <text x="${CX}" y="${CY + 20}" text-anchor="middle" font-size="64" font-weight="800" fill="#eef2f8">${pred ? fmtDuration(pred.time) : '–'}</text>
    <text x="${CX}" y="${CY + 46}" text-anchor="middle" font-family="'DM Sans',sans-serif" font-size="13" font-weight="500" fill="${gap > 0 ? '#f5c451' : '#34d399'}">${!pred ? 'Pas encore de sortie de 3 km' : gap > 0 ? `−${fmtDuration(gap)} pour Sub ${fmtDuration(race.targetTimeS)}` : 'Objectif dans les jambes !'}</text>
  </svg>`;
}

function viewObjectif(raceId) {
  const t = today();
  const race = (raceId && RACES.find(r => r.id === raceId && r.targetTimeS)) || nextRace(t, { withTarget: true }) || RACES.find(r => r.id === 'cholet');
  const pred = predictRace(S.activities, t, 60, race.distanceKm);
  const j = daysBetween(t, race.date);
  const goals = [race.targetTimeS, ...(race.bonus ?? [])];
  const labels = ['Objectif · Or', 'Bonus · Platine', 'Défi ultime · Légendaire'];
  const cols = ['#f5c451', '#9fe6f0', '#ffd76b'];
  const others = RACES.filter(r => r.targetTimeS && r.date >= t && r.id !== race.id);
  return `
    <div class="screen objectif">
      <div class="row-between" style="align-items:flex-end">
        <div style="display:flex;flex-direction:column;gap:4px">
          <span class="eyebrow">${esc(race.name)} · ${esc(formatDay(race.date, { short: true, withDow: false }))}</span>
          <h1 class="title" style="font-size:46px;line-height:.9">Objectif</h1>
        </div>
        <span class="jbadge num">${j > 0 ? `J-${j}` : j === 0 ? 'Jour J' : 'Terminé'}</span>
      </div>
      <div style="display:flex;justify-content:center">${gaugeSvg(race, pred)}</div>
      <div style="display:flex;flex-direction:column;gap:8px">
        ${goals.map((g, i) => {
          const gap = pred ? pred.time - g : null;
          return `<div class="goal-row ${i === 0 ? 'on' : ''}" style="${i === 0 ? `border-color:${cols[i]}` : ''}">
            <span class="gdot" style="background:${cols[i]}"></span>
            <span class="grow"><span class="gname">Sub ${fmtDuration(g)}</span><span class="tiny muted">${labels[i]}</span></span>
            <span class="num" style="font-size:20px;color:${cols[i]}">${gap === null ? '–' : gap > 0 ? `−${fmtDuration(gap)}` : '✓'}</span>
          </div>`;
        }).join('')}
      </div>
      <p class="tiny muted" style="margin:0">${pred ? `Calculé à partir de ta sortie du ${esc(formatDay(activityDay(pred.from), { withDow: false }))} (${fmtKm(pred.from.distance)} km), la meilleure des 60 derniers jours.` : 'Le chrono prédit se calcule à partir de ta meilleure sortie d’au moins 3 km des 60 derniers jours.'} La jauge avance à chaque bonne séance.</p>
      ${others.length ? `<div class="trophy-chips">${others.map(r => `<a class="tchip" href="#/objectif/${r.id}">${esc(r.name)}</a>`).join('')}</div>` : ''}
    </div>`;
}

// ───────── Trophées et badges ─────────

function trophyCtx() {
  return {
    activities: S.activities, workouts: S.workouts, sessions: sessionsWithMoves(S.moves),
    doneFor, runFor, vmaHistory: S.settings.vmaHistory ?? [], today: today(),
  };
}

const fmtDateLong = (d) => capital(formatDay(d, { withDow: false })) + ` ${d.slice(0, 4)}`;

function cardRow() {
  const a = athleteStats(athleteCtx());
  return `<a class="item" href="#/carte"><span class="gold-c" style="display:inline-flex">${I.user}</span><span class="grow"><span>Ma carte d’athlète</span><span class="tiny muted">Rang ${esc(a.rank.name)} · ${a.overall}</span></span>${I.next}</a>`;
}

function trophyRow() {
  const n = S.trophies?.size ?? 0;
  return `<a class="item" href="#/trophees"><span class="gold-c" style="display:inline-flex">${I.trophy}</span><span class="grow"><span>Mes trophées</span><span class="tiny muted">${n ? `${n} débloqué${n > 1 ? 's' : ''} sur ${TROPHIES.length}` : `${TROPHIES.length} trophées à gagner`}</span></span>${I.next}</a>`;
}

function viewTrophees(filter = 'tous') {
  const won = S.trophies ?? new Map();
  const list = TROPHIES.filter(t => filter === 'tous' || t.cat === filter);
  const sorted = [...list.filter(t => won.has(t.id)), ...list.filter(t => !won.has(t.id))];
  const chips = [{ id: 'tous', label: 'Tous' }, ...CATEGORIES.filter(c => c.id !== 'premieres'), { id: 'premieres', label: 'Premières' }];
  return `
    <div class="screen trophy-screen">
      <div class="row-between" style="align-items:flex-end">
        <div style="display:flex;flex-direction:column;gap:4px">
          <span class="eyebrow">Mes trophées</span>
          <h1 class="title" style="font-size:46px;line-height:.9">Vitrine</h1>
        </div>
        <a class="icon-btn" href="#/profil" aria-label="Profil">${I.user}</a>
      </div>
      <div class="trophy-chips">${chips.map(c => `<a class="tchip ${c.id === filter ? 'on' : ''}" href="#/trophees/${c.id}">${esc(c.label)}</a>`).join('')}</div>
      <div class="trophy-grid">
        ${sorted.map(t => {
          const w = won.get(t.id);
          return `<a class="tcard ${w ? '' : 'locked'}" href="#/trophee/${t.id}">
            ${trophyArt(t, w, 84)}
            <span class="tname">${esc(t.name)}</span>
            <span class="tsub">${w ? 'Débloqué' : esc(t.short)}</span>
          </a>`;
        }).join('')}
      </div>
    </div>`;
}

function viewTrophee(id, mode) {
  const t = trophyById(id);
  if (!t) return viewNotFound();
  const w = S.trophies?.get(id);
  const isNew = mode === 'nouveau' && w;
  if (isNew && !S.trophySeen.includes(id)) { S.trophySeen = [...S.trophySeen, id]; db.set('trophySeen', S.trophySeen); }
  const next = t.next && trophyById(t.next);
  const eyebrow = w ? (isNew ? 'Trophée débloqué' : `Débloqué · ${esc(formatDay(w.date, { short: true }))}`) : 'À débloquer';
  const text = w
    ? `${esc(t.cond)} ${w.date === today() ? 'Débloqué aujourd’hui.' : `Débloqué le ${esc(fmtDateLong(w.date))}.`}`
    : esc(t.cond);
  const fx = w ? `
      <svg class="rays" viewBox="0 0 400 400" width="560" height="560" aria-hidden="true"><g fill="#f5c451" fill-opacity=".14">${Array.from({ length: 18 }, (_, i) => `<path d="M200 200L192 0H208Z" transform="rotate(${i * 20} 200 200)"/>`).join('')}</g></svg>
      <svg class="confetti" viewBox="0 0 390 300" width="390" height="300" aria-hidden="true"><rect x="52" y="60" width="10" height="4" rx="2" fill="#2dd4e8" transform="rotate(30 57 62)"/><rect x="320" y="90" width="12" height="4" rx="2" fill="#f5c451" transform="rotate(-25 326 92)"/><rect x="300" y="210" width="9" height="4" rx="2" fill="#ff6b35" transform="rotate(50 304 212)"/><rect x="70" y="230" width="11" height="4" rx="2" fill="#f5c451" transform="rotate(-40 75 232)"/><circle cx="96" cy="130" r="3" fill="#eef2f8"/><circle cx="290" cy="150" r="2.5" fill="#2dd4e8"/><circle cx="330" cy="40" r="2" fill="#eef2f8"/><circle cx="40" cy="170" r="2" fill="#ff6b35"/></svg>` : '';
  return `
    <div class="screen no-nav unlock ${w ? 'won' : 'not-won'}">
      ${fx}
      ${isNew ? '' : `<a class="back unlock-back" href="#/trophees" aria-label="Retour à la vitrine">${I.back}</a>`}
      <span class="unlock-eyebrow ${w ? '' : 'muted'}">${eyebrow}</span>
      ${t.cat === 'courses' && w ? `<button type="button" class="${isNew ? 'medal-in' : ''} unlock-medal flip" data-action="medal-flip" aria-label="Retourner la médaille">
        <span class="flip-inner"><span class="flip-face">${trophyArt(t, w, 236)}</span><span class="flip-face flip-back">${trophyArt(t, w, 236, { side: 'back' })}</span></span>
      </button><span class="tiny muted" style="margin-top:-10px">Touche la médaille pour la retourner</span>`
        : `<div class="${isNew ? 'medal-in' : ''} unlock-medal">${trophyArt(t, w, 236)}</div>`}
      <h1 class="unlock-title">${esc(t.name)}</h1>
      <p class="unlock-text">${text}</p>
      ${w?.detail ? `<span class="num unlock-detail">${esc(w.detail)}</span>` : ''}
      <div class="unlock-pill"><span class="tier" style="border-color:${TIER_COLORS[t.tier]};color:${TIER_COLORS[t.tier]}">${TIER_NAMES[t.tier]}</span>${next ? `<span>Prochain palier : <b>${esc(next.name)}</b></span>` : `<span>${esc(t.short)}</span>`}</div>
      <div class="unlock-actions">
        ${w ? `<button type="button" class="btn-gold" data-action="trophy-share" data-id="${t.id}">${I.share} Partager en story</button>` : ''}
        <a class="btn-ghost" href="#/trophees">Voir ma vitrine</a>
      </div>
    </div>`;
}

/** Nouveaux trophées : au premier lancement on les note sans fête ; ensuite, écran de déblocage. */
function checkNewTrophies() {
  if (!S.trophies || !S.trophySeenLoaded) return false;
  if (S.trophySeen === null) {
    S.trophySeen = [...S.trophies.keys()];
    db.set('trophySeen', S.trophySeen);
    if (S.trophySeen.length) toast(`${S.trophySeen.length} trophée${S.trophySeen.length > 1 ? 's' : ''} déjà gagné${S.trophySeen.length > 1 ? 's' : ''} : va voir ta vitrine !`, 4000);
    return false;
  }
  const fresh = newTrophies(S.trophies, S.trophySeen);
  if (!fresh.length) return false;
  location.hash = `#/trophee/${fresh[0]}/nouveau`;
  return true;
}

// Image en story (1080 × 1920) : fond, trophée, textes.
let storyFont = null;
async function badgeFontFace() {
  if (storyFont !== null) return storyFont;
  try {
    const css = await (await fetch('https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700;800&display=swap')).text();
    const blocks = css.split('@font-face').slice(1).filter(b => /U\+0000-00FF/.test(b));
    const faces = await Promise.all(blocks.map(async (b) => {
      const url = /url\((https:[^)]+)\)/.exec(b)?.[1];
      const weight = /font-weight:\s*(\d+)/.exec(b)?.[1];
      if (!url) return '';
      const buf = await (await fetch(url)).arrayBuffer();
      let bin = '';
      new Uint8Array(buf).forEach((c) => { bin += String.fromCharCode(c); });
      return `@font-face{font-family:'Barlow Condensed';font-weight:${weight};src:url(data:font/woff2;base64,${btoa(bin)}) format('woff2');}`;
    }));
    storyFont = faces.join('');
  } catch { storyFont = ''; }
  return storyFont;
}

async function trophyStory(t, w) {
  const W = 1080, H = 1920;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const bg = g.createRadialGradient(W / 2, 700, 40, W / 2, 700, 1100);
  bg.addColorStop(0, '#3a2a08'); bg.addColorStop(0.45, '#140f05'); bg.addColorStop(0.8, '#06080d');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.save(); g.translate(W / 2, 700); g.fillStyle = 'rgba(245,196,81,.10)';
  for (let i = 0; i < 18; i++) { g.rotate(Math.PI / 9); g.beginPath(); g.moveTo(0, 0); g.lineTo(-22, -900); g.lineTo(22, -900); g.fill(); }
  g.restore();
  const svg = trophyArt(t, w, 620, { fontFace: await badgeFontFace() });
  const img = new Image();
  await new Promise((ok, ko) => { img.onload = ok; img.onerror = ko; img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; });
  g.drawImage(img, (W - 620) / 2, 330, 620, 775);
  await document.fonts.load('800 140px "Barlow Condensed"').catch(() => {});
  g.textAlign = 'center';
  g.fillStyle = '#f5c451'; g.font = '700 40px "DM Sans", sans-serif';
  g.fillText('TROPHÉE DÉBLOQUÉ', W / 2, 250);
  g.fillStyle = '#eef2f8'; g.font = '800 150px "Barlow Condensed", "Arial Narrow", sans-serif';
  g.fillText(t.name.toUpperCase(), W / 2, 1290, W - 120);
  g.fillStyle = '#c9d3e3'; g.font = '500 44px "DM Sans", sans-serif';
  g.fillText(w.detail || t.cond, W / 2, 1380, W - 160);
  g.fillStyle = '#8b98ad'; g.font = '500 38px "DM Sans", sans-serif';
  g.fillText(fmtDateLong(w.date), W / 2, 1450);
  g.fillStyle = TIER_COLORS[t.tier]; g.font = '700 34px "DM Sans", sans-serif';
  g.fillText(TIER_NAMES[t.tier].toUpperCase(), W / 2, 1540);
  g.fillStyle = '#eef2f8'; g.font = '800 64px "Barlow Condensed", sans-serif';
  g.fillText('HYBRID', W / 2, 1780);
  return new Promise((ok) => c.toBlob(ok, 'image/png'));
}

async function shareTrophy(id) {
  const t = trophyById(id);
  const w = S.trophies?.get(id);
  if (!t || !w) return;
  toast('Création de l’image…');
  try {
    const blob = await trophyStory(t, w);
    const file = new File([blob], `trophee-${t.id}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: t.name });
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast('Image enregistrée');
    }
  } catch (e) {
    if (e?.name !== 'AbortError') toast('Impossible de créer l’image');
  }
}

// ───────── Écran : Plan ─────────

function viewPlan(arg) {
  const t = today();
  const m = /^([a-z]+)-(\d+)$/.exec(arg ?? '');
  const active = planInfo(t)?.plan ?? nextPlan(t) ?? PLANS[PLANS.length - 1];
  const plan = (m && PLANS.find(p => p.id === m[1])) || active;
  const curWeek = planInfo(t)?.plan === plan ? planInfo(t).week : 1;
  const week = Math.min(plan.weeks, Math.max(1, m ? Number(m[2]) : Number(arg) || curWeek));
  const monday = addDaysKey(plan.start, (week - 1) * 7);
  const info = planInfo(monday);
  const sessions = sessionsOfWeek(monday, S.moves);
  const days = Array.from({ length: 7 }, (_, i) => addDaysKey(monday, i));
  const km = sessions.filter(s => s.sport === 'run' && !s.optional).reduce((a, s) => a + (s.estKm ?? 0), 0);
  const nRenfo = sessions.filter(s => s.sport === 'muscu').length;
  const nFoot = sessions.filter(s => s.sport === 'foot').length;
  const race = raceById(plan.raceId);

  const phaseBar = plan.phases.map(p => {
    const state = p.weeks.includes(week) ? 'cur' : Math.max(...p.weeks) < week ? 'past' : '';
    return `<span class="${state}" style="flex-grow:${p.weeks.length}"></span>`;
  }).join('');
  const phaseNames = plan.phases.map(p => `<span style="flex-grow:${p.weeks.length};${p.weeks.includes(week) ? 'color:var(--fg);font-weight:700' : ''}">${esc(p.name)}</span>`).join('');

  const rows = days.map(d => {
    const list = sessions.filter(s => s.date === d);
    const dn = `<div class="dn"><span class="tiny">${dowShort(d)}</span><b>${dayNum(d)}</b></div>`;
    if (!list.length) return `<div class="day ${d === t ? 'today' : ''}">${dn}<span class="vbar"></span><span class="grow muted small" style="flex:1">Repos</span></div>`;
    return list.map(s => {
      const done = doneFor(s);
      const act = runFor(s);
      const sub = act ? `${fmtKm(act.distance)} km · ${fmtPace(paceOf(act))}/km · Strava`
        : s.sport === 'run' ? `Course · ~${String(s.estKm).replace('.', ',')} km${mainStep(s) && mainStep(s).pace !== 'à l’effort' ? ` · ${mainStep(s).pace}/km` : ''}`
          : s.sport === 'foot' ? 'Foot · fixe' : s.sport === 'hyrox' ? 'HYROX · mode tranquille' : `Renfo · ${s.minutes} min`;
      const href = s.sport === 'muscu' ? `#/seance/${s.id}` : `#/detail/${s.id}`;
      const right = done ? `<span class="check" aria-label="Fait">${I.check}</span>` : d === t ? '<span class="pill lift">Aujourd’hui</span>' : I.next;
      return `<a class="day ${d === t ? 'today' : ''} ${s.optional ? 'optional' : ''}" href="${href}">${dn}<span class="vbar ${sportTag(s)}"></span><span class="grow" style="flex:1;display:flex;flex-direction:column;min-width:0"><span style="font-weight:${d === t || s.race ? 700 : 400}">${esc(s.title)}</span><span class="tiny muted">${esc(sub)}${s.optional ? ' · option' : ''}</span></span>${right}</a>`;
    }).join('');
  }).join('');

  const tabs = PLANS.map(p => `<a class="chip" href="#/plan/${p.id}-1" aria-current="${p === plan}" style="text-decoration:none;display:inline-flex;align-items:center;${p === plan ? 'background:var(--fg);color:var(--bg);border-color:var(--fg)' : ''}">${esc(p.name)}</a>`).join('');

  return `
    <div class="screen">
      ${topBar(race ? `${esc(race.name)} · J-${Math.max(0, daysBetween(t, race.date))}` : esc(plan.name), 'Plan')}
      <div class="chips">${tabs}</div>
      <section aria-label="Phases du plan" style="display:flex;flex-direction:column;gap:8px">
        <div class="phases">${phaseBar}<span style="flex-grow:0;background:none;color:var(--muted)">${I.flag}</span></div>
        <div class="tiny muted" style="display:flex;gap:4px">${phaseNames}<span style="width:16px"></span></div>
      </section>
      <div class="row-between" style="align-items:center">
        <a class="icon-btn square" href="#/plan/${plan.id}-${Math.max(1, week - 1)}" aria-label="Semaine précédente" ${week === 1 ? 'aria-disabled="true" style="opacity:.4;pointer-events:none"' : ''}>${I.back}</a>
        <div style="display:flex;flex-direction:column;align-items:center"><span class="num" style="font-size:22px;line-height:1">Semaine ${week}${info?.deload ? ' · allégée' : ''}</span><span class="tiny muted">${esc(formatDay(monday, { withDow: false }))} – ${esc(formatDay(addDaysKey(monday, 6), { withDow: false }))}${info?.summer ? ' · été' : ''}</span></div>
        <a class="icon-btn square" href="#/plan/${plan.id}-${Math.min(plan.weeks, week + 1)}" aria-label="Semaine suivante" ${week === plan.weeks ? 'aria-disabled="true" style="opacity:.4;pointer-events:none"' : ''}>${I.next}</a>
      </div>
      <section aria-label="Séances de la semaine">${rows}</section>
      <div class="row-between small muted" style="flex-wrap:wrap;gap:6px"><span>Prévu : <b class="run-c">${String(Math.round(km * 10) / 10).replace('.', ',')} km</b> · <b class="lift-c">${nRenfo} renfo</b>${nFoot ? ` · ${nFoot} foot` : ''}</span><a href="#/ajout-course" class="run-c" style="text-decoration:none">+ Ajouter une course</a></div>
    </div>`;
}

// ───────── Écran : séance de renfo ─────────

async function openSeance(plannedId) {
  const planned = sessionsWithMoves(S.moves).find(s => s.id === plannedId && s.sport === 'muscu');
  if (!planned) return null;
  let w = S.workouts.find(x => x.plannedId === plannedId && !x.endedAt);
  if (!w) {
    const finished = S.workouts.find(x => x.plannedId === plannedId && x.endedAt);
    if (finished) { location.hash = `#/fin/${finished.id}`; return null; }
    w = { id: `w-${Date.now()}`, plannedId, title: planned.title, date: today(), startedAt: Date.now(), endedAt: null, sets: [] };
    await db.put('workouts', w);
    S.workouts.push(w);
  }
  if (!S.seance || S.seance.workout.id !== w.id) {
    S.seance = { workout: w, planned, exIndex: firstIncomplete(w, planned), draft: null, restEnd: 0, restTotal: 0, alerted: true };
  }
  return S.seance;
}

function firstIncomplete(w, planned) {
  const i = planned.exercises.findIndex(ex => w.sets.filter(s => s.exerciseId === ex.id).length < ex.sets);
  return i === -1 ? planned.exercises.length - 1 : i;
}

function draftFor(se) {
  const ex = se.planned.exercises[se.exIndex];
  const done = se.workout.sets.filter(s => s.exerciseId === ex.id);
  if (se.draft && se.draft.exerciseId === ex.id && se.draft.n === done.length) return se.draft;
  const last = done[done.length - 1];
  let kg = 0;
  let hint = '';
  if (ex.loaded) {
    if (last) { kg = nextSetLoad(last); if (kg > last.kg) hint = `+2,5 kg : la série ${done.length} était facile`; else if (kg < last.kg) hint = `−2,5 kg : la série ${done.length} était dure`; }
    else { const sug = suggestLoad(ex.id, S.workouts.filter(w => w.id !== se.workout.id)); if (sug) { kg = sug.kg; hint = sug.reason; } else hint = 'Première fois : choisis une charge confortable'; }
  }
  se.draft = { exerciseId: ex.id, n: done.length, kg, reps: last?.reps ?? ex.reps, hint };
  return se.draft;
}

function viewSeance() {
  const se = S.seance;
  const { planned, workout } = se;
  const ex = planned.exercises[se.exIndex];
  const done = workout.sets.filter(s => s.exerciseId === ex.id);
  const d = draftFor(se);
  const last = workout.sets[workout.sets.length - 1];
  const needFeel = last && !last.feel;
  const resting = se.restEnd > Date.now();
  const allDone = planned.exercises.every(e => workout.sets.filter(s => s.exerciseId === e.id).length >= e.sets);

  const progress = planned.exercises.map((e, i) => {
    const n = workout.sets.filter(s => s.exerciseId === e.id).length;
    const cls = n >= e.sets ? 'done' : i === se.exIndex ? 'cur' : '';
    return `<span class="${cls}" style="--p:${Math.round((n / e.sets) * 100)}%"></span>`;
  }).join('');

  const restBlock = resting ? `
    <section aria-label="Repos" style="display:flex;flex-direction:column;align-items:center;gap:12px">
      <div class="ring" id="ring" style="--p:0%"><div><span class="eyebrow" style="font-size:11px">Repos</span><span class="t" id="rest-t">–</span><span class="tiny muted">sur ${fmtDuration(se.restTotal)}</span></div></div>
      <div class="chips" style="justify-content:center"><button type="button" class="chip" data-action="rest-add">+30 s</button><button type="button" class="chip" data-action="rest-skip">Passer le repos</button></div>
    </section>` : '';

  const feelBlock = needFeel ? `
    <section style="display:flex;flex-direction:column;gap:10px">
      <span style="font-weight:700">${esc(last.name)}, série ${workout.sets.filter(s => s.exerciseId === last.exerciseId).length} : c'était comment ?</span>
      <div class="feel">
        <button type="button" data-action="feel" data-feel="facile">Facile</button>
        <button type="button" data-action="feel" data-feel="correct">Correct</button>
        <button type="button" data-action="feel" data-feel="dur">Dur</button>
      </div>
    </section>` : '';

  const unit = ['s', 'm', 'pas'].includes(ex.unit) ? ex.unit : 'reps';
  const stepBy = { s: 5, m: 10, pas: 2 }[unit] ?? 1;
  const nextSetBlock = done.length < ex.sets ? `
    <section class="card" style="padding:14px 16px;gap:10px;border-radius:20px">
      <div class="row-between"><span class="eyebrow" style="font-size:12px">Série ${done.length + 1}</span><span class="tiny ${d.hint.startsWith('+') ? 'ok-c' : 'muted'}">${esc(d.hint)}</span></div>
      <div style="display:grid;grid-template-columns:${ex.loaded ? 'repeat(2,minmax(0,1fr))' : '1fr'};gap:12px">
        ${ex.loaded ? `<div class="stepper"><button type="button" data-action="kg" data-d="-2.5" aria-label="Moins 2,5 kg">−</button><span class="v"><label class="tiny muted" for="kg-input" style="order:2">kg</label><input id="kg-input" inputmode="decimal" value="${fmtKg(d.kg)}" aria-label="Charge en kg"></span><button type="button" data-action="kg" data-d="2.5" aria-label="Plus 2,5 kg">+</button></div>` : ''}
        <div class="stepper" ${ex.loaded ? 'style="padding-left:12px;border-left:1px solid var(--line)"' : ''}><button type="button" data-action="reps" data-d="-${stepBy}" aria-label="Moins">−</button><span class="v"><b id="reps-v">${d.reps}</b><span class="tiny muted">${unit}</span></span><button type="button" data-action="reps" data-d="${stepBy}" aria-label="Plus">+</button></div>
      </div>
    </section>` : `
    <section class="card" style="padding:14px 16px;border-radius:20px">
      <span>${esc(ex.name)} terminé ✓</span>
      ${se.exIndex < planned.exercises.length - 1 ? `<button type="button" class="btn run block" data-action="next-ex">Exercice suivant : ${esc(planned.exercises[se.exIndex + 1].name)}</button>` : ''}
    </section>`;

  const doneList = done.map((s, i) => `<span>S${i + 1} · ${ex.loaded ? `${fmtKg(s.kg)} × ` : ''}${s.reps}${unitSuffix(unit)}${s.feel ? ` · <span style="color:var(--fg-2)">${s.feel}</span>` : ''}</span>`).join('');

  const cta = allDone || (se.exIndex === planned.exercises.length - 1 && done.length >= ex.sets)
    ? `<button type="button" class="btn primary block" data-action="finish">Terminer la séance</button>`
    : done.length < ex.sets
      ? `<button type="button" class="btn primary block" data-action="validate-set" ${needFeel ? 'disabled' : ''}>${needFeel ? 'Dis-moi comment c’était' : `Valider la série ${done.length + 1}`}</button>`
      : `<button type="button" class="btn primary block" data-action="next-ex">Exercice suivant</button>`;

  return `
    <div class="screen no-nav" style="gap:18px">
      <header class="top" style="align-items:center">
        <a class="back" href="#/" aria-label="Quitter (la séance est gardée)">${I.back}</a>
        <div style="display:flex;flex-direction:column;align-items:center"><span class="small muted">${esc(planned.title)}</span><span class="num" id="elapsed" style="font-size:18px">0:00</span></div>
        <button type="button" class="link-btn" data-action="finish" style="color:var(--lift-txt);text-decoration:none;min-height:44px">Terminer</button>
      </header>
      <div class="progress4" style="grid-template-columns:repeat(${planned.exercises.length},minmax(0,1fr))">${progress}</div>
      <section class="row-between" style="align-items:flex-end">
        <div style="display:flex;flex-direction:column;gap:2px;min-width:0">
          <h1 class="title" style="font-size:40px">${esc(ex.name)}</h1>
          <span class="small muted">Série ${Math.min(done.length + 1, ex.sets)} sur ${ex.sets} · objectif ${ex.reps} ${esc(ex.unit)}</span>
        </div>
        <div class="sets-done">${doneList}</div>
      </section>
      ${restBlock}
      ${feelBlock}
      ${nextSetBlock}
      <div class="chips">
        ${se.exIndex > 0 ? '<button type="button" class="chip" data-action="prev-ex">Exercice précédent</button>' : ''}
        ${se.exIndex < planned.exercises.length - 1 && done.length < ex.sets ? '<button type="button" class="chip" data-action="next-ex">Passer cet exercice</button>' : ''}
      </div>
      <div class="footer-cta">${cta}</div>
    </div>`;
}

// ───────── Écran : fin de séance ─────────

function viewFin(id) {
  const w = S.workouts.find(x => x.id === id);
  if (!w) return viewNotFound();
  const previous = S.workouts.filter(x => x.id !== id && x.endedAt && x.date <= w.date && x.startedAt < w.startedAt);
  const recs = newRecords(w, previous);
  const tonnage = w.sets.reduce((s, x) => s + (x.kg > 0 ? x.kg * x.reps : 0), 0);
  const byEx = [];
  for (const s of w.sets) {
    let e = byEx.find(x => x.id === s.exerciseId);
    if (!e) { e = { id: s.exerciseId, name: s.name, sets: 0, reps: [], maxKg: 0, unit: s.unit }; byEx.push(e); }
    e.sets++; e.reps.push(s.reps); e.maxKg = Math.max(e.maxKg, s.kg || 0);
  }
  const top = recs[0];
  const hero = top ? `
    <section class="record">
      <span class="pill ok" style="align-self:flex-start;letter-spacing:.12em;text-transform:uppercase;font-size:11px">Nouveau record</span>
      <span class="small" style="color:var(--fg-2);margin-top:6px">${esc(top.name)}</span>
      <span class="big">${top.kg > 0 ? `${fmtKg(top.kg)}<span style="font-size:32px;color:var(--fg)"> kg</span>` : `${top.reps}<span style="font-size:32px;color:var(--fg)">${unitSuffix(top.unit) || ' reps'}</span>`}</span>
      <span class="small ok-c" style="font-weight:700">${top.kg > top.previous.kg ? `+${fmtKg(top.kg - top.previous.kg)} kg` : `+${top.reps - top.previous.reps}${unitSuffix(top.unit) || ' reps'}`} par rapport à ton meilleur</span>
      <span class="small muted">Meilleure série : ${esc(setLabel(top))}${top.feel ? `, ${top.feel}` : ''}</span>
    </section>` : `
    <section class="card"><span class="tag muscu">Renfo validé</span><span class="small muted">${previous.length ? 'Pas de nouveau record aujourd’hui : la régularité fait le travail.' : 'Première séance enregistrée : tes prochains records se calculeront à partir d’elle.'}</span></section>`;

  return `
    <div class="screen no-nav">
      <header class="top" style="align-items:center"><span class="eyebrow">Séance terminée</span><a class="back" href="#/" aria-label="Fermer" style="margin:0 -12px 0 0">${I.close}</a></header>
      <div style="display:flex;flex-direction:column;gap:4px"><h1 class="title">${esc(w.title)}</h1><span class="small muted">${esc(capital(formatDay(w.date)))} · ${fmtDuration(((w.endedAt ?? Date.now()) - w.startedAt) / 1000)}</span></div>
      ${hero}
      ${debriefBlock(renfoDebrief(w, S.workouts))}
      <section class="stats3">
        <div><span class="lbl">Séries</span><span class="val">${w.sets.length}</span></div>
        <div><span class="lbl">Exercices</span><span class="val">${byEx.length}</span></div>
        <div><span class="lbl">Records</span><span class="val ${recs.length ? 'ok-c' : ''}">${recs.length}</span></div>
      </section>
      <section class="list bordered" aria-label="Détail des exercices">
        ${byEx.map(e => `<div class="item"><span>${esc(e.name)}</span><span class="small muted">${e.sets} × ${Math.max(...e.reps)}${unitSuffix(e.unit)}${e.maxKg ? ` · jusqu'à <b style="color:var(--fg)">${fmtKg(e.maxKg)} kg</b>` : ''}</span></div>`).join('') || '<div class="item muted">Aucune série enregistrée.</div>'}
      </section>
      <div style="display:grid;grid-template-columns:1fr 2fr;gap:10px">
        <button type="button" class="btn" data-action="share" data-id="${esc(w.id)}">Partager</button>
        <a class="btn primary" href="#/">Terminer</a>
      </div>
    </div>`;
}

// ───────── Écran : Perfs ─────────

function viewPerfs() {
  const t = today();
  const course = S.perfTab === 'course';
  let body;
  if (course) {
    const weeks = weeklyKm(S.activities, t, 8);
    const avg4 = weeks.slice(-4).reduce((s, w) => s + w.km, 0) / 4;
    const max = Math.max(5, ...weeks.map(w => w.km));
    const recs = runRecords(S.activities);
    const goal = nextRace(t, { withTarget: true });
    const pred = goal ? predictRace(S.activities, t, 60, goal.distanceKm) : null;
    body = !S.activities.some(isRun) ? emptyState('Aucune course pour l’instant', stravaConnected() ? 'Tes sorties Strava apparaîtront ici.' : 'Connecte Strava dans Profil pour voir tes sorties.') : `
      <section style="display:flex;flex-direction:column;gap:2px">
        <span class="small muted">Moyenne des 4 dernières semaines</span>
        <div style="display:flex;align-items:baseline;gap:10px"><span class="big run-c" style="font-size:72px">${avg4.toFixed(1).replace('.', ',')}</span><span class="num muted" style="font-size:24px">km / semaine</span></div>
      </section>
      <section aria-label="Kilomètres par semaine" style="display:flex;flex-direction:column;gap:8px">
        <div class="bars" style="grid-template-columns:repeat(${weeks.length},minmax(0,1fr))">
          ${weeks.map((w, i) => `<div><span class="v ${i === weeks.length - 1 ? 'run-c' : ''}">${Math.round(w.km)}</span><span class="b ${i === weeks.length - 1 ? 'cur' : ''}" style="height:${Math.round((w.km / max) * 108)}px"></span></div>`).join('')}
        </div>
        <div class="row-between tiny muted"><span>${esc(formatDay(weeks[0].start, { short: true, withDow: false }))}</span><span>Cette semaine</span></div>
      </section>
      <section>
        <h2 class="section-title">${goal ? `Objectif · ${esc(goal.name)} · ${esc(capital(formatDay(goal.date, { short: true })))}` : 'Objectif'}</h2>
        <div class="stats3">
          <div><span class="lbl">Objectif</span><span class="val">${goal ? fmtDuration(goal.targetTimeS) : '–'}</span></div>
          <div><span class="lbl">Prédit</span><span class="val ${pred && goal && pred.time <= goal.targetTimeS ? 'ok-c' : 'run-c'}">${pred ? fmtDuration(pred.time) : '–'}</span></div>
          <div><span class="lbl">Allure</span><span class="val">${pred ? fmtPace(pred.time / goal.distanceKm) : '–'}</span></div>
        </div>
        <p class="tiny muted" style="margin:8px 0 0">${pred ? `D'après ta sortie du ${esc(formatDay(activityDay(pred.from), { short: true }))} (${fmtKm(pred.from.distance)} km). La prédiction s'améliore avec tes séances.` : 'Fais une sortie de 3 km ou plus pour obtenir une prédiction.'}</p>
        ${goal ? `<a class="btn-ghost" style="margin-top:12px;min-height:48px;font-size:15px" href="#/objectif/${goal.id}">Voir la jauge de l’objectif</a>` : ''}
      </section>
      <section class="list bordered" aria-label="Records">
        <h2 class="section-title">Records</h2>
        ${recs.map(r => `<div class="item"><span class="grow"><span>${esc(r.label)}</span><span class="tiny muted">${esc(capital(formatDay(activityDay(r.activity), { short: true })))}</span></span><b class="num" style="font-size:24px">${esc(r.value)}</b></div>`).join('')}
      </section>`;
  } else {
    const recs = liftRecords(S.workouts.filter(w => w.endedAt));
    body = !recs.length ? emptyState('Pas encore de records de renfo', 'Ils apparaîtront après ta première séance enregistrée.') : `
      <section class="list bordered" aria-label="Records de renfo">
        <h2 class="section-title">Meilleure série par exercice</h2>
        ${recs.map(r => `<div class="item"><span class="grow"><span>${esc(r.name)}</span><span class="tiny muted">${esc(formatDay(r.date, { short: true }))}</span></span><b class="num" style="font-size:20px;text-align:right">${esc(setLabel(r))}</b></div>`).join('')}
      </section>`;
  }
  return `
    <div class="screen">
      <header class="top" style="align-items:flex-end"><h1 class="title">Perfs</h1>
        <div class="seg-ctrl" role="group" aria-label="Sport">
          <button type="button" data-action="perf-tab" data-tab="course" aria-pressed="${course}">Course</button>
          <button type="button" data-action="perf-tab" data-tab="muscu" aria-pressed="${!course}" ${!course ? 'style="background:var(--lift);color:#1a0802"' : ''}>Renfo</button>
        </div>
      </header>
      <section class="list bordered">${cardRow()}${trophyRow()}<a class="item" href="#/bilan-saison" data-action="wrap-open"><span class="gold-c" style="display:inline-flex">${I.trophy}</span><span class="grow"><span>Bilan de saison 2027</span><span class="tiny muted">${today() > '2027-10-31' ? 'Ta saison en 7 écrans' : 'Aperçu, complet après Cholet'}</span></span>${I.next}</a><a class="item" href="#/corps/bilan"><span class="coach-c" style="display:inline-flex">${I.body}</span><span class="grow"><span>Mon corps sur 4 semaines</span><span class="tiny muted">Les muscles que tu as le plus travaillés, en 3D</span></span>${I.next}</a></section>
      ${body}
    </div>`;
}

const emptyState = (title, text) => `<section class="card" style="align-items:flex-start"><h2 class="h2" style="font-size:24px">${esc(title)}</h2><span class="small muted">${esc(text)}</span></section>`;

// ───────── Écran : Coach (prochaine étape) ─────────

function viewCoach() {
  return `
    <div class="screen">
      ${topBar('Bientôt', 'Coach')}
      <section class="notice">
        <span class="eyebrow coach-c">Prochaine étape du projet</span>
        <h2 class="h2" style="font-size:26px">Ton coach IA arrive</h2>
        <span class="small" style="color:var(--fg-2)">Il connaîtra ton plan, tes sorties Strava et tes séances de renfo. Tu pourras lui parler (« j'ai mal dormi », « je peux décaler mon seuil ? ») et il te proposera des changements que tu valideras d'un tap.</span>
      </section>
      <section class="list bordered">
        <h2 class="section-title">En attendant, les règles d'or</h2>
        <div class="item"><span>Footing : tu dois pouvoir parler en courant (${esc(seasonEf())}/km).</span></div>
        <div class="item"><span>Une douleur qui dure plus de 2–3 jours : on allège et on consulte.</span></div>
        <div class="item"><span>Pas de renfo jambes la veille d'une séance de qualité.</span></div>
        <div class="item"><span>Le jour J : pars un peu plus lentement que ton allure objectif sur le 1ᵉʳ km, puis accélère sur la fin.</span></div>
      </section>
    </div>`;
}

// ───────── Écran : Nutrition ─────────

function viewNutrition() {
  const whey = S.whey.includes(today());
  const weight = Number(S.settings.weightKg) || 0;
  return `
    <div class="screen">
      ${topBar('Repas et protéines', 'Nutrition', '')}
      <section class="list bordered">
        <div class="item">
          <span class="grow"><span style="font-weight:700">Whey · 30 g</span><span class="tiny muted">Après le renfo, si tu manques de protéines</span></span>
          <button type="button" class="btn small" data-action="whey" aria-pressed="${whey}" style="${whey ? 'border-color:var(--ok);color:var(--ok)' : ''}">${whey ? `${I.check} Prise` : 'Prise'}</button>
        </div>
        <div class="item">
          <span class="grow"><span style="font-weight:700">Protéines du jour</span><span class="tiny muted">${weight ? `Vise environ ${Math.round(weight * 1.6)} à ${Math.round(weight * 2)} g (1,6 à 2 g par kg)` : 'Indique ton poids dans Profil pour calculer ta cible'}</span></span>
          ${weight ? `<b class="num" style="font-size:22px">${Math.round(weight * 1.8)} g</b>` : `<a class="link-btn" href="#/profil">Profil</a>`}
        </div>
        <a class="item" href="#/recettes"><span class="grow"><span style="font-weight:700">Recettes de la semaine</span><span class="tiny muted">${portionsCount() ? `${portionsCount()} portion(s) choisie(s)` : 'Génère ton menu varié, la liste de courses suit'}</span></span>${I.next}</a>
        <a class="item" href="#/courses"><span class="grow"><span style="font-weight:700">Liste de courses</span><span class="tiny muted">${shopCount() ? `${shopCount()} article(s) · triés par rayon` : 'Vide pour l’instant'}</span></span>${I.next}</a>
      </section>
    </div>`;
}

// ───────── Recettes et liste de courses ─────────

const portionsCount = () => Object.values(S.mealPlan).reduce((s, n) => s + (n > 0 ? n : 0), 0);
const currentList = () => buildShoppingList(S.mealPlan, S.shopExtra);
const shopCount = () => { const l = currentList(); return l.aisles.reduce((s, a) => s + a.items.length, 0); };


// ───────── Menu de la semaine ─────────

const thisMonday = () => mondayOf(today());
const needs = () => ({ ...DEFAULT_NEEDS, ...(S.settings.needs ?? {}) });

/** Recettes des 2 semaines précédentes : à éviter pour varier. */
function recentRecipes(monday) {
  return [addDaysKey(monday, -7), addDaysKey(monday, -14)].flatMap(w => S.menuHistory[w] ?? []);
}

/** La semaine de la course, le menu contient forcément un plat « veille de course ». */
const mustTagFor = (monday) => (sessionsOfWeek(monday, S.moves).some(x => x.race) ? 'veille-course' : null);

async function saveMenu() {
  S.menuHistory[S.menuWeek] = Object.keys(S.mealPlan);
  // On ne garde que les 8 dernières semaines d'historique.
  for (const w of Object.keys(S.menuHistory).sort().slice(0, -8)) delete S.menuHistory[w];
  await Promise.all([db.set('mealPlan', S.mealPlan), db.set('menuWeek', S.menuWeek), db.set('menuSeed', S.menuSeed), db.set('menuHistory', S.menuHistory), db.set('shopChecked', S.shopChecked)]);
}

async function generateWeekMenu(newSeed = false) {
  const monday = thisMonday();
  S.menuSeed = newSeed || S.menuWeek === monday ? S.menuSeed + 1 : 0;
  S.menuWeek = monday;
  S.mealPlan = generateMenu({ seed: `${monday}#${S.menuSeed}`, needs: needs(), avoid: recentRecipes(monday), mustTag: mustTagFor(monday) });
  S.shopChecked = [];
  await saveMenu();
}

function menuCard() {
  const monday = thisMonday();
  const current = S.menuWeek === monday && portionsCount() > 0;
  if (!current) {
    return `
      <section class="card" style="gap:12px">
        <span class="tag muscu">${S.menuWeek ? 'Nouvelle semaine' : 'Menu de la semaine'}</span>
        <h2 class="h2" style="font-size:26px">Ton menu de la semaine du ${esc(formatDay(monday, { withDow: false }))}</h2>
        <span class="small muted">Je choisis des recettes différentes des 2 semaines précédentes, avec des protéines variées${mustTagFor(monday) ? ', et un plat de veille de course' : ''}. La liste de courses suit.</span>
        <button type="button" class="btn primary block" data-action="menu-generate">Générer mon menu varié</button>
      </section>`;
  }
  const groups = Object.entries(MEAL_TYPES).map(([type, label]) => {
    const items = Object.entries(S.mealPlan).map(([id, n]) => ({ r: recipeById(id), n })).filter(x => x.r && x.r.meal === type);
    if (!items.length) return '';
    return `<h3 class="section-title" style="margin:10px 0 0">${esc(label)}</h3>` + items.map(({ r, n }) => `
      <div class="item">
        <a href="#/recette/${esc(r.id)}" class="grow" style="color:var(--fg);text-decoration:none"><span>${esc(r.title)}</span><span class="tiny muted">${n} portion${n > 1 ? 's' : ''} · ${r.macros.p} g de protéines chacune</span></a>
        <button type="button" class="chip" data-action="menu-swap" data-id="${esc(r.id)}" style="flex-shrink:0">Changer</button>
      </div>`).join('');
  }).join('');
  return `
    <section class="card" style="gap:6px">
      <div class="row-between" style="align-items:center"><span class="tag muscu">Menu du ${esc(formatDay(monday, { short: true, withDow: false }))}</span><button type="button" class="link-btn" data-action="menu-regenerate" style="white-space:nowrap">Tout changer</button></div>
      <div class="list">${groups}</div>
      <a class="btn primary block" href="#/courses" style="margin-top:10px">Voir la liste de courses</a>
    </section>`;
}

function needsSettings() {
  const n = needs();
  return `
    <details style="border-top:1px solid var(--line);padding-top:12px">
      <summary class="small" style="cursor:pointer;color:var(--fg-2)">Nombre de repas à prévoir chaque semaine</summary>
      <div class="list" style="margin-top:8px">
        ${Object.entries(MEAL_TYPES).map(([type, label]) => `
          <div class="item"><span>${esc(label)}</span>
            <div class="stepper" style="gap:10px">
              <button type="button" data-action="needs" data-type="${type}" data-d="-1" aria-label="Moins">−</button>
              <b class="num" style="font-size:22px;min-width:28px;text-align:center">${n[type]}</b>
              <button type="button" data-action="needs" data-type="${type}" data-d="1" aria-label="Plus">+</button>
            </div>
          </div>`).join('')}
      </div>
      <span class="tiny muted">Pris en compte au prochain menu généré.</span>
    </details>`;
}

function portionStepper(id) {
  const n = S.mealPlan[id] ?? 0;
  return `<div class="stepper" style="gap:10px;justify-content:flex-end">
    <button type="button" data-action="portion" data-id="${esc(id)}" data-d="-1" aria-label="Une portion de moins" ${n ? '' : 'disabled style="opacity:.4"'}>−</button>
    <span class="v" style="min-width:40px"><b style="font-size:26px">${n}</b><span class="tiny muted">portion${n > 1 ? 's' : ''}</span></span>
    <button type="button" data-action="portion" data-id="${esc(id)}" data-d="1" aria-label="Une portion de plus">+</button>
  </div>`;
}

function viewRecettes() {
  const tag = S.recipeTag;
  const list = RECIPES.filter(r => tag === 'all' || r.tags.includes(tag));
  const n = portionsCount();
  const chips = [['all', 'Toutes'], ...Object.entries(TAGS)].map(([k, label]) =>
    `<button type="button" class="chip" data-action="recipe-tag" data-tag="${k}" aria-pressed="${tag === k}" style="${tag === k ? 'background:var(--fg);color:var(--bg);border-color:var(--fg)' : ''}">${esc(label)}</button>`).join('');
  return `
    <div class="screen">
      <header class="top" style="align-items:center;justify-content:flex-start;gap:4px"><a class="back" href="#/nutrition" aria-label="Retour">${I.back}</a><h1 class="title" style="font-size:32px">Recettes</h1></header>
      ${menuCard()}
      ${needsSettings()}
      <h2 class="section-title" style="margin:6px 0 -8px">Toutes les recettes (${RECIPES.length})</h2>
      <p class="small muted" style="margin:0">Tu peux aussi ajuster les portions à la main.</p>
      <div class="chips" style="flex-wrap:nowrap;overflow-x:auto;margin:0 -20px;padding:0 20px 4px">${chips}</div>
      <section style="display:flex;flex-direction:column;gap:12px">
        ${list.map(r => `
          <article class="card" style="padding:16px;gap:10px;border-radius:20px">
            <div style="display:flex;flex-direction:column;gap:4px">
              <a href="#/recette/${esc(r.id)}" style="color:var(--fg);text-decoration:none"><h2 class="h2" style="font-size:24px">${esc(r.title)}</h2></a>
              <span class="tiny muted">${esc(r.when)} · ${r.minutes} min</span>
            </div>
            <div class="row-between" style="align-items:center">
              <span class="small"><b class="num" style="font-size:20px">${r.macros.kcal}</b> <span class="muted">kcal ·</span> <b class="num lift-c" style="font-size:20px">${r.macros.p} g</b> <span class="muted">prot. / portion</span></span>
            </div>
            <div class="row-between" style="align-items:center">
              <a class="link-btn" href="#/recette/${esc(r.id)}">Voir la recette</a>
              ${portionStepper(r.id)}
            </div>
          </article>`).join('')}
      </section>
      <a class="btn block" href="#/courses">Voir la liste de courses</a>
    </div>`;
}

function viewRecette(id) {
  const r = recipeById(id);
  if (!r) return viewNotFound();
  const portions = S.mealPlan[id] || r.servings;
  const f = portions / r.servings;
  return `
    <div class="screen no-nav">
      <header class="top"><a class="back" href="#/recettes" aria-label="Retour">${I.back}</a></header>
      <div style="display:flex;flex-direction:column;gap:6px">
        <span class="eyebrow">${r.tags.map(t => esc(TAGS[t])).join(' · ')}</span>
        <h1 class="title" style="font-size:36px">${esc(r.title)}</h1>
        <span class="small muted">${esc(r.when)} · ${r.minutes} min</span>
      </div>
      <section class="stats3">
        <div><span class="lbl">Énergie</span><span class="val">${r.macros.kcal}<span class="unit"> kcal</span></span></div>
        <div><span class="lbl">Protéines</span><span class="val lift-c">${r.macros.p}<span class="unit"> g</span></span></div>
        <div><span class="lbl">Glucides</span><span class="val run-c">${r.macros.g}<span class="unit"> g</span></span></div>
      </section>
      <span class="tiny muted" style="margin-top:-12px">Par portion, valeurs estimées.</span>
      <section class="card" style="padding:14px 16px;gap:8px;border-radius:20px">
        <div class="row-between" style="align-items:center"><span style="font-weight:700">Cette semaine</span>${portionStepper(r.id)}</div>
      </section>
      <section class="list bordered">
        <h2 class="section-title">Ingrédients · ${portions} portion${portions > 1 ? 's' : ''}</h2>
        ${r.ingredients.map(x => `<div class="item"><span>${esc(x.name)}${x.staple ? '<span class="tiny muted"> · placard</span>' : ''}</span><span class="num muted" style="font-size:18px">${esc(fmtQty(x.unit === 'pièce' ? Math.ceil(x.qty * f - 1e-9) : Math.round(x.qty * f), x.unit))}</span></div>`).join('')}
      </section>
      <section>
        <h2 class="section-title">Préparation</h2>
        <ol style="margin:0;padding-left:22px;display:flex;flex-direction:column;gap:10px">${r.steps.map(st => `<li>${esc(st)}</li>`).join('')}</ol>
      </section>
    </div>`;
}

function viewCourses() {
  const list = currentList();
  const checked = new Set(S.shopChecked);
  const total = list.aisles.reduce((s, a) => s + a.items.length, 0);
  const done = list.aisles.reduce((s, a) => s + a.items.filter(x => checked.has(x.key)).length, 0);
  const row = (x) => {
    const on = checked.has(x.key);
    return `<div class="item" style="padding:0">
      <button type="button" data-action="shop-check" data-key="${esc(x.key)}" aria-pressed="${on}" style="flex:1;display:flex;align-items:center;gap:12px;min-height:52px;background:none;border:none;padding:0;text-align:left;color:inherit">
        <span style="width:24px;height:24px;border-radius:8px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;${on ? 'background:var(--ok);color:#06120c' : 'border:1.5px solid #3a465e'}">${on ? I.check : ''}</span>
        <span class="grow" style="${on ? 'color:var(--faint);text-decoration:line-through' : ''}"><span>${esc(x.name)}</span>${x.recipes.length ? `<span class="tiny muted" style="text-decoration:none">${esc(x.recipes.join(', '))}</span>` : ''}</span>
        ${x.qty ? `<span class="num" style="font-size:18px;${on ? 'color:var(--faint)' : ''}">${esc(fmtQty(x.qty, x.unit))}</span>` : ''}
      </button>
      ${x.extra ? `<button type="button" class="back" data-action="shop-remove" data-key="${esc(x.key)}" aria-label="Retirer ${esc(x.name)}" style="margin:0;color:var(--faint);background:none;border:none">${I.close}</button>` : ''}
    </div>`;
  };
  const empty = !total && !list.staples.length;
  return `
    <div class="screen">
      <header class="top" style="align-items:center;justify-content:flex-start;gap:4px"><a class="back" href="#/nutrition" aria-label="Retour">${I.back}</a><h1 class="title" style="font-size:32px">Courses</h1></header>
      ${S.menuWeek && S.menuWeek < thisMonday() ? `<section class="notice" style="background:var(--lift-soft);border-color:#4a2412"><span style="font-weight:700">Nouvelle semaine</span><span class="small" style="color:var(--fg-2)">Cette liste correspond au menu de la semaine du ${esc(formatDay(S.menuWeek, { withDow: false }))}.</span><button type="button" class="btn primary small" data-action="menu-generate">Générer le menu de cette semaine</button></section>` : ''}
      ${empty ? emptyState('Ta liste est vide', 'Choisis tes recettes de la semaine, ou ajoute des articles ci-dessous.') + '<a class="btn primary block" href="#/recettes">Choisir mes recettes</a>' : `
      <div class="row-between small"><span class="muted"><b style="color:var(--fg)">${total - done}</b> article(s) à prendre</span><span class="muted">${done} dans le panier</span></div>
      <span style="height:6px;border-radius:3px;background:var(--line);display:flex;margin-top:-12px"><span style="width:${total ? Math.round((done / total) * 100) : 0}%;border-radius:3px;background:var(--ok)"></span></span>`}
      ${list.aisles.map(a => `<section class="list bordered"><h2 class="section-title">${esc(a.name)}</h2>${a.items.map(row).join('')}</section>`).join('')}
      ${list.staples.length ? `<section class="list bordered"><h2 class="section-title">À vérifier dans tes placards</h2>${list.staples.map(x => `<div class="item"><span class="muted">${esc(x.name)}</span></div>`).join('')}</section>` : ''}
      <section style="display:flex;flex-direction:column;gap:10px">
        <h2 class="section-title">Ajouter un article</h2>
        <div class="chips">
          <button type="button" class="chip" data-action="shop-quick" data-name="Whey" data-aisle="nutrition">+ Whey</button>
          <button type="button" class="chip" data-action="shop-quick" data-name="Pâtes" data-aisle="feculents">+ Pâtes</button>
          <button type="button" class="chip" data-action="shop-quick" data-name="Bananes" data-aisle="fruits-legumes">+ Bananes</button>
          <button type="button" class="chip" data-action="shop-quick" data-name="Œufs" data-aisle="cremerie">+ Œufs</button>
        </div>
        <div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px">
          <label class="field" style="gap:0"><span class="tiny muted" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Article</span><input id="shop-name" placeholder="Par exemple : riz, café…" autocomplete="off"></label>
          <button type="button" class="btn small run" data-action="shop-add">Ajouter</button>
        </div>
        <label class="field"><span class="tiny muted">Rayon</span><select id="shop-aisle" style="min-height:44px;border-radius:12px;border:1px solid var(--border-strong);background:var(--surface);padding:0 12px">${AISLES.map(a => `<option value="${a.id}" ${a.id === 'divers' ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
      </section>
      ${empty ? '' : `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <button type="button" class="btn small" data-action="shop-share">Partager</button>
        <button type="button" class="btn small" data-action="shop-new-week">Nouveau menu</button>
      </div>`}
    </div>`;
}


// ───────── Écran : ajouter une course à la main ─────────

function viewAjoutCourse() {
  const t = today();
  const manual = S.activities.filter(a => a.manual).sort((a, b) => String(b.start_date_local).localeCompare(String(a.start_date_local)));
  return `
    <div class="screen no-nav">
      <header class="top" style="align-items:center;justify-content:flex-start;gap:4px"><a class="back" href="#/" aria-label="Retour">${I.back}</a><h1 class="title" style="font-size:32px">Ajouter une course</h1></header>
      <p class="small muted" style="margin:0">Pour une sortie qui n'est pas sur Strava. Elle cochera la séance prévue ce jour-là, la veille ou le lendemain.</p>
      <form id="run-form" style="display:flex;flex-direction:column;gap:14px">
        <label class="field"><span class="small">Date</span><input type="date" id="run-date" value="${addDaysKey(t, -1)}" max="${t}" required></label>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <label class="field"><span class="small">Distance (km)</span><input id="run-km" inputmode="decimal" placeholder="5,2" required></label>
          <label class="field"><span class="small">Durée (min:s)</span><input id="run-time" inputmode="numeric" placeholder="27:30" required></label>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <label class="field"><span class="small">FC moyenne (facultatif)</span><input id="run-hr" inputmode="numeric" placeholder="155"></label>
          <label class="field"><span class="small">Nom (facultatif)</span><input id="run-name" placeholder="Sortie du samedi"></label>
        </div>
        <span class="small muted" id="run-preview">Allure : –</span>
        <button type="submit" class="btn run block">Enregistrer la course</button>
      </form>
      ${manual.length ? `<section class="list bordered"><h2 class="section-title">Courses ajoutées à la main</h2>${manual.map(a => `
        <div class="item"><span class="grow"><span>${esc(a.name)}</span><span class="tiny muted">${esc(capital(formatDay(activityDay(a), { short: true })))} · ${fmtKm(a.distance)} km · ${fmtPace(paceOf(a))}/km</span></span>
        <button type="button" class="chip" data-action="run-delete" data-id="${esc(a.id)}">Supprimer</button></div>`).join('')}</section>` : ''}
    </div>`;
}

/** « 27:30 », « 27.30 », « 1:02:05 » ou « 27 » (minutes) → secondes. */
function parseDurationInput(v) {
  const parts = String(v).trim().replace(/[.,h]/g, ':').split(':').filter(Boolean).map(Number);
  if (!parts.length || parts.some(n => !Number.isFinite(n) || n < 0)) return NaN;
  if (parts.length === 1) return parts[0] * 60;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}


// ───────── Écran : Profil ─────────

function viewProfil() {
  const st = S.strava;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const lastBackup = S.settings.lastBackup ? new Date(S.settings.lastBackup) : null;
  const backupDays = lastBackup ? Math.floor((Date.now() - lastBackup) / 86_400_000) : null;
  return `
    <div class="screen no-nav">
      <header class="top" style="align-items:center;justify-content:flex-start;gap:4px"><a class="back" href="#/" aria-label="Retour">${I.back}</a><h1 class="title" style="font-size:32px">Profil</h1></header>

      ${!standalone ? `<section class="notice"><span style="font-weight:700">Installe l'app sur ton écran d'accueil</span><span class="small" style="color:var(--fg-2)">iPhone : bouton Partager de Safari → « Sur l'écran d'accueil ». Android : menu de Chrome → « Installer l'application ». Ouvre ensuite toujours HYBRID depuis l'icône.</span></section>` : ''}

      <section style="display:flex;flex-direction:column;gap:12px">
        <h2 class="section-title">Strava</h2>
        ${st ? `
          <div class="list bordered">
            <div class="item"><span class="grow"><span>Connecté${st.athlete?.firstname ? ` · ${esc(st.athlete.firstname)}` : ''}</span><span class="tiny muted">${S.activities.length} activités sur le téléphone</span></span><span class="ok-c small" style="font-weight:700">●</span></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <button type="button" class="btn small" data-action="strava-sync">${S.syncing ? 'Synchro…' : 'Synchroniser'}</button>
            <button type="button" class="btn small" data-action="strava-disconnect">Déconnecter</button>
          </div>` : `
          <button type="button" class="btn block" data-action="strava-connect" style="background:#fc5200;border-color:#fc5200;color:#fff">Connecter Strava</button>
          <span class="tiny muted">Sur iPhone, l'app Strava s'ouvre : touche « Autoriser ». Si Safari affiche ensuite un code de connexion, copie-le et colle-le ci-dessous.</span>
          <div class="field">
            <label class="small" for="code">Coller un code de connexion</label>
            <div style="display:flex;gap:8px"><input id="code" autocomplete="off" autocapitalize="off" spellcheck="false" style="flex:1;min-width:0" placeholder="Code affiché par Safari"><button type="button" class="btn small run" data-action="strava-code">Valider</button></div>
          </div>`}
      </section>

      <section style="display:flex;flex-direction:column;gap:12px">
        <h2 class="section-title">Toi</h2>
        <div class="field"><label class="small" for="weight">Poids (kg) · sert au calcul des protéines</label><input id="weight" inputmode="decimal" value="${esc(S.settings.weightKg ?? '')}" data-action="weight" placeholder="Par exemple 72"></div>
        <div class="field"><label class="small" for="vma">Ma VMA (km/h) · recale toutes les allures du plan 2027</label><input id="vma" inputmode="decimal" value="${esc(String(getVma()).replace('.', ','))}" data-action="vma" placeholder="13"><span class="tiny muted">Après un test (demi-Cooper) : VMA = distance parcourue en 6 min, en mètres, ÷ 100. Footing actuel : ${esc(seasonEf())}/km.</span></div>
        <div class="list bordered">
          ${RACES_LIST()}
        </div>
      </section>

      <section style="display:flex;flex-direction:column;gap:12px">
        <h2 class="section-title">Mon équipement</h2>
        <span class="tiny muted">Touche un équipement pour l’enlever ou le remettre. Les séances proposent les variantes possibles avec ce que tu as.</span>
        <div class="chips">${EQUIPMENT.map(e => `<button type="button" class="chip gear-chip" data-action="gear-toggle" data-id="${e.id}" aria-pressed="${S.equipment.includes(e.id)}">${S.equipment.includes(e.id) ? I.check : ''}${esc(e.name)}</button>`).join('')}</div>
        <div class="list bordered">${EQUIPMENT.filter(e => S.equipment.includes(e.id)).map(e => `<div class="item"><span class="grow"><span>${esc(e.name)}</span><span class="tiny muted">${esc(e.use)}</span></span></div>`).join('')}</div>
      </section>

      <section style="display:flex;flex-direction:column;gap:12px">
        <h2 class="section-title">Sauvegarde</h2>
        <span class="small ${backupDays === null || backupDays > 7 ? 'warn-c' : 'muted'}">${lastBackup ? `Dernière sauvegarde il y a ${backupDays} jour(s).` : 'Aucune sauvegarde : tes séances ne sont que sur ce téléphone.'} Pense à en faire une chaque semaine (iCloud Drive ou Google Drive).</span>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <button type="button" class="btn small" data-action="export">Sauvegarder</button>
          <label class="btn small" for="import-file" style="cursor:pointer">Restaurer</label>
          <input type="file" id="import-file" accept="application/json,.json" data-action="import" hidden>
        </div>
      </section>
      <span class="tiny muted">HYBRID ${VERSION} · données stockées uniquement sur ce téléphone</span>
    </div>`;
}

// ───────── Retour de Strava ─────────

async function viewCallback(params) {
  appEl.innerHTML = `<div class="screen no-nav"><h1 class="title">Strava</h1><p class="muted">Connexion en cours…</p></div>`;
  navEl.hidden = true;
  try {
    const res = await strava.handleCallback(params);
    history.replaceState(null, '', '/#/');
    if (res.saved) {
      S.strava = await strava.status();
      toast('Strava connecté ✓');
      runSync(true);
      render();
      return;
    }
    appEl.innerHTML = `
      <div class="screen no-nav">
        <span class="eyebrow ok-c">Strava a accepté</span>
        <h1 class="title">Dernière étape</h1>
        <p style="margin:0">Cette page s'est ouverte dans le navigateur, pas dans l'app. Copie ce code de connexion :</p>
        <div class="code-box" id="handoff">${esc(res.handoff)}</div>
        <button type="button" class="btn run block" data-action="copy-code">Copier le code</button>
        <ol class="small" style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px;color:var(--fg-2)">
          <li>Ouvre HYBRID depuis l'icône de ton écran d'accueil.</li>
          <li>Va dans Profil (icône en haut à droite).</li>
          <li>Colle le code dans « Coller un code de connexion », puis Valider.</li>
        </ol>
        <span class="tiny muted">Ce code donne accès à tes activités Strava : ne le partage avec personne.</span>
      </div>`;
  } catch (e) {
    history.replaceState(null, '', '/#/profil');
    toast(e.message, 5000);
    render();
  }
}

const viewNotFound = () => `<div class="screen"><h1 class="title">Introuvable</h1><a class="btn" href="#/">Retour à aujourd'hui</a></div>`;

// ───────── Navigation ─────────

function navHtml(active) {
  const tab = (href, key, label, icon) => `<a href="${href}" ${active === key ? 'aria-current="page"' : ''}>${icon}${label}</a>`;
  return tab('#/', 'today', 'Aujourd’hui', I.sun) + tab('#/plan', 'plan', 'Plan', I.cal)
    + `<a href="#/coach" class="coach-btn" aria-label="Coach" ${active === 'coach' ? 'aria-current="page"' : ''}>${I.coach}</a>`
    + tab('#/perfs', 'perfs', 'Perfs', I.bars) + tab('#/nutrition', 'nutrition', 'Nutrition', I.leaf);
}

async function render() {
  S.runMap = assignRuns(sessionsWithMoves(S.moves), S.activities);
  S.trophies = evaluateTrophies(trophyCtx());
  const [route, arg, arg2] = location.hash.replace(/^#\/?/, '').split('/');
  if ((route === '' || route === undefined) && (checkNewTrophies() || checkTierUp())) return;
  let html;
  let nav = null;
  switch (route) {
    case '': case undefined: html = viewToday(); nav = 'today'; break;
    case 'plan': html = viewPlan(arg); nav = 'plan'; break;
    case 'detail': html = viewDetail(arg); break;
    case 'seance': {
      const se = await openSeance(arg);
      if (!se) return;
      html = viewSeance();
      break;
    }
    case 'fin': html = viewFin(arg); break;
    case 'corps': html = arg === 'bilan' ? viewCorpsBilan(arg2) : viewCorps(arg); break;
    case 'carte': html = viewCarte(); break;
    case 'palier': html = viewPalier(); break;
    case 'bilan-saison': html = viewBilanSaison(); break;
    case 'fantome': html = viewFantome(arg, arg2); break;
    case 'course': html = viewJourCourse(arg); break;
    case 'trophees': html = viewTrophees(arg); nav = 'perfs'; break;
    case 'trophee': html = viewTrophee(arg, arg2); break;
    case 'objectif': html = viewObjectif(arg); nav = 'perfs'; break;
    case 'perfs': html = viewPerfs(); nav = 'perfs'; break;
    case 'coach': html = viewCoach(); nav = 'coach'; break;
    case 'nutrition': html = viewNutrition(); nav = 'nutrition'; break;
    case 'recettes': html = viewRecettes(); nav = 'nutrition'; break;
    case 'recette': html = viewRecette(arg); break;
    case 'courses': html = viewCourses(); nav = 'nutrition'; break;
    case 'profil': html = viewProfil(); break;
    case 'ajout-course': html = viewAjoutCourse(); break;
    default: html = viewNotFound();
  }
  appEl.innerHTML = html;
  // L'animation d'arrivée ne joue qu'au changement d'écran, pas à chaque mise à jour du même écran.
  if (location.hash === render.lastHash && appEl.firstElementChild) appEl.firstElementChild.style.animation = 'none';
  render.lastHash = location.hash;
  navEl.hidden = !nav;
  if (nav) navEl.innerHTML = navHtml(nav);
  if (route === 'corps') mountCorps();
  if (route === 'carte') mountHolo();
  if (route === 'fantome') startGhost();
  tick();
}

// ───────── Minuteurs (séance) ─────────

let audioCtx;
function beep() {
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.2, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.4);
    o.connect(g).connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + 0.4);
  } catch { /* son facultatif */ }
  navigator.vibrate?.([200, 100, 200]);
}

function tick() {
  const se = S.seance;
  if (!se || !location.hash.startsWith('#/seance/')) return;
  const el = document.getElementById('elapsed');
  if (el) el.textContent = fmtDuration((Date.now() - se.workout.startedAt) / 1000);
  const ring = document.getElementById('ring');
  if (se.restEnd) {
    const left = Math.max(0, (se.restEnd - Date.now()) / 1000);
    if (ring) {
      ring.style.setProperty('--p', `${Math.round((1 - left / se.restTotal) * 100)}%`);
      document.getElementById('rest-t').textContent = fmtDuration(Math.ceil(left));
    }
    if (left <= 0 && !se.alerted) { se.alerted = true; se.restEnd = 0; beep(); render(); }
  }
}
setInterval(tick, 500);

// ───────── Actions ─────────

async function saveWorkout() {
  await db.put('workouts', S.seance.workout);
}

async function toggleDay(key, list) {
  const t = today();
  const arr = S[list];
  S[list] = arr.includes(t) ? arr.filter(d => d !== t) : [...arr, t];
  await db.set(key, S[list]);
}

async function runSync(force = false) {
  if (!stravaConnected() || S.syncing) return;
  S.syncing = true;
  try {
    const res = await strava.sync({ force });
    if (res.added) { S.activities = (await db.all('activities')).sort((a, b) => String(b.start_date_local).localeCompare(String(a.start_date_local))); }
    if (!res.skipped) S.lastSync = Date.now();
    if (force) toast(res.added ? `${res.added} activité(s) récupérée(s)` : 'Strava est à jour');
  } catch (e) {
    toast(e.message, 5000);
    S.strava = await strava.status();
  } finally {
    S.syncing = false;
    if (!location.hash.startsWith('#/seance/')) render();
  }
}

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
  const a = el.dataset.action;
  const se = S.seance;

  switch (a) {
    case 'perf-tab': S.perfTab = el.dataset.tab; render(); break;
    case 'gear-toggle': {
      const id = el.dataset.id;
      S.equipment = S.equipment.includes(id) ? S.equipment.filter(x => x !== id) : [...S.equipment, id];
      await db.set('equipment', S.equipment);
      render();
      break;
    }

    case 'body-layer': {
      S.bodyLayer = el.dataset.layer;
      document.querySelectorAll('[data-action="body-layer"]').forEach(b => b.setAttribute('aria-selected', String(b === el)));
      body3dModule?.setLayer(S.bodyLayer);
      showBodyPanel(null);
      break;
    }
    case 'body-pick': {
      const info = infoFor(el.dataset.key);
      if (info) { body3dModule?.selectKey(info.key); showBodyPanel(info); }
      break;
    }
    case 'body-close': body3dModule?.selectKey(null); showBodyPanel(null); break;
    case 'body-side': body3dModule?.viewSide(el.dataset.side); break;
    case 'trophy-share': shareTrophy(el.dataset.id); break;
    case 'medal-flip': el.classList.toggle('flipped'); break;
    case 'tilt-enable': enableTilt(); break;
    case 'card-share': shareCard(); break;
    case 'wrap-open': S.wrapIdx = 0; break;
    case 'wrap-next': S.wrapIdx = (S.wrapIdx ?? 0) + 1; render(); break;
    case 'wrap-prev': S.wrapIdx = Math.max(0, (S.wrapIdx ?? 0) - 1); render(); break;
    case 'wrap-share': shareRecap(); break;
    case 'ghost-replay': startGhost(); break;
    case 'warm-toggle': if (S.warm) { S.warm = null; clearInterval(startWarm.timer); } else startWarm(); render(); break;

    case 'strava-connect': await strava.connect(); break;
    case 'strava-sync': runSync(true); render(); break;
    case 'strava-disconnect': await strava.disconnect(); S.strava = null; toast('Strava déconnecté'); render(); break;
    case 'strava-code': {
      try {
        await strava.connectWithCode(document.getElementById('code').value);
        S.strava = await strava.status();
        toast('Strava connecté ✓');
        await runSync(true);
      } catch (err) { toast(err.message, 5000); }
      render();
      break;
    }
    case 'copy-code': {
      const txt = document.getElementById('handoff').textContent;
      try { await navigator.clipboard.writeText(txt); toast('Code copié'); }
      catch { const r = document.createRange(); r.selectNodeContents(document.getElementById('handoff')); getSelection().removeAllRanges(); getSelection().addRange(r); toast('Code sélectionné : copie-le'); }
      break;
    }

    // Séance
    case 'kg': { const d = draftFor(se); d.kg = Math.max(0, Math.round((d.kg + Number(el.dataset.d)) * 10) / 10); render(); break; }
    case 'reps': { const d = draftFor(se); d.reps = Math.max(1, d.reps + Number(el.dataset.d)); render(); break; }
    case 'validate-set': {
      const ex = se.planned.exercises[se.exIndex];
      const d = draftFor(se);
      const input = document.getElementById('kg-input');
      if (input) { const v = Number(input.value.replace(',', '.')); if (Number.isFinite(v)) d.kg = v; }
      se.workout.sets.push({ exerciseId: ex.id, name: ex.name, unit: ex.unit, kg: ex.loaded ? d.kg : 0, reps: d.reps, feel: null, at: Date.now() });
      se.draft = null;
      se.restTotal = ex.rest; se.restEnd = Date.now() + ex.rest * 1000; se.alerted = false;
      await saveWorkout();
      try { audioCtx ??= new (window.AudioContext || window.webkitAudioContext)(); } catch { /* son facultatif */ }
      render();
      break;
    }
    case 'feel': {
      const last = se.workout.sets[se.workout.sets.length - 1];
      last.feel = el.dataset.feel;
      se.draft = null;
      await saveWorkout();
      const ex = se.planned.exercises[se.exIndex];
      if (se.workout.sets.filter(s => s.exerciseId === ex.id).length >= ex.sets && se.exIndex < se.planned.exercises.length - 1) se.exIndex++;
      render();
      break;
    }
    case 'rest-add': se.restEnd += 30_000; se.restTotal += 30; tick(); break;
    case 'rest-skip': se.restEnd = 0; se.alerted = true; render(); break;
    case 'next-ex': se.exIndex = Math.min(se.planned.exercises.length - 1, se.exIndex + 1); se.draft = null; render(); break;
    case 'prev-ex': se.exIndex = Math.max(0, se.exIndex - 1); se.draft = null; render(); break;
    case 'finish': {
      if (!se) break;
      if (!se.workout.sets.length) {
        S.workouts = S.workouts.filter(w => w.id !== se.workout.id);
        await db.remove('workouts', se.workout.id);
        S.seance = null;
        location.hash = '#/';
        break;
      }
      se.workout.endedAt = Date.now();
      await saveWorkout();
      const id = se.workout.id;
      S.seance = null;
      location.hash = `#/fin/${id}`;
      break;
    }
    case 'share': {
      const w = S.workouts.find(x => x.id === el.dataset.id);
      const txt = `${w.title} : ${w.sets.length} séries en ${fmtDuration((w.endedAt - w.startedAt) / 1000)} 💪 #HYBRID`;
      try { if (navigator.share) await navigator.share({ text: txt }); else { await navigator.clipboard.writeText(txt); toast('Texte copié'); } } catch { /* annulé */ }
      break;
    }

    case 'run-delete': {
      await db.remove('activities', el.dataset.id);
      S.activities = S.activities.filter(a => a.id !== el.dataset.id);
      toast('Course supprimée');
      render();
      break;
    }

    case 'whey': await toggleDay('whey', 'whey'); render(); break;
    case 'menu-generate': await generateWeekMenu(); toast('Menu de la semaine prêt'); if (location.hash !== '#/recettes') location.hash = '#/recettes'; else render(); break;
    case 'menu-regenerate': await generateWeekMenu(true); toast('Nouveau menu'); render(); break;
    case 'menu-swap': {
      const before = Object.keys(S.mealPlan);
      S.mealPlan = swapRecipe(S.mealPlan, el.dataset.id, { seed: `${S.menuWeek}#${S.menuSeed}#${Date.now()}`, avoid: recentRecipes(thisMonday()) });
      await saveMenu();
      const added = Object.keys(S.mealPlan).find(k => !before.includes(k));
      toast(added ? `Remplacé par : ${recipeById(added).title}` : 'Pas d’autre recette disponible');
      render();
      break;
    }
    case 'needs': {
      const n = needs();
      n[el.dataset.type] = Math.max(0, Math.min(14, n[el.dataset.type] + Number(el.dataset.d)));
      S.settings.needs = n;
      await db.set('settings', S.settings);
      render();
      break;
    }
    case 'recipe-tag': S.recipeTag = el.dataset.tag; render(); break;
    case 'portion': {
      const id = el.dataset.id;
      const n = Math.max(0, Math.min(20, (S.mealPlan[id] ?? 0) + Number(el.dataset.d)));
      if (n) S.mealPlan[id] = n; else delete S.mealPlan[id];
      S.menuWeek = thisMonday();
      await saveMenu();
      render();
      break;
    }
    case 'shop-check': {
      const k = el.dataset.key;
      S.shopChecked = S.shopChecked.includes(k) ? S.shopChecked.filter(x => x !== k) : [...S.shopChecked, k];
      await db.set('shopChecked', S.shopChecked);
      render();
      break;
    }
    case 'shop-quick':
    case 'shop-add': {
      const name = a === 'shop-quick' ? el.dataset.name : document.getElementById('shop-name').value.trim();
      const aisle = a === 'shop-quick' ? el.dataset.aisle : document.getElementById('shop-aisle').value;
      if (!name) { toast('Écris le nom de l’article'); break; }
      if (S.shopExtra.some(x => x.name.toLowerCase() === name.toLowerCase())) { toast(`${name} est déjà dans la liste`); break; }
      S.shopExtra.push({ id: `${Date.now()}`, name: name.slice(0, 60), aisle });
      await db.set('shopExtra', S.shopExtra);
      toast(`${name} ajouté`);
      render();
      break;
    }
    case 'shop-remove': {
      const id = el.dataset.key.replace(/^extra\|/, '');
      S.shopExtra = S.shopExtra.filter(x => x.id !== id);
      S.shopChecked = S.shopChecked.filter(k => k !== el.dataset.key);
      await Promise.all([db.set('shopExtra', S.shopExtra), db.set('shopChecked', S.shopChecked)]);
      render();
      break;
    }
    case 'shop-share': {
      const txt = shoppingListText(currentList(), S.shopChecked);
      try { if (navigator.share) await navigator.share({ text: txt }); else { await navigator.clipboard.writeText(txt); toast('Liste copiée'); } } catch { /* annulé */ }
      break;
    }
    case 'shop-new-week': {
      if (!confirm('Générer un nouveau menu et une nouvelle liste ? Les articles ajoutés à la main seront retirés.')) break;
      S.shopExtra = [];
      await db.set('shopExtra', []);
      await generateWeekMenu(true);
      toast('Nouveau menu généré');
      location.hash = '#/recettes';
      break;
    }
    case 'export': {
      const data = await exportData();
      const name = `hybrid-sauvegarde-${today()}.json`;
      const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
      try {
        if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: 'Sauvegarde HYBRID' });
        else { const url = URL.createObjectURL(file); const link = document.createElement('a'); link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); }
        S.settings.lastBackup = Date.now();
        await db.set('settings', S.settings);
        toast('Sauvegarde créée');
        render();
      } catch { /* annulé */ }
      break;
    }
  }
});

document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.dataset.action === 'card-name') {
    S.settings.cardName = el.value.trim().slice(0, 18);
    await db.set('settings', S.settings);
    render();
    return;
  }
  if (el.dataset.action === 'bib') {
    S.settings.bibs = { ...(S.settings.bibs ?? {}), [el.dataset.race]: el.value.replace(/\D/g, '').slice(0, 5) };
    await db.set('settings', S.settings);
    render();
    return;
  }
  if (el.dataset.action === 'move') {
    const s = sessionsWithMoves(S.moves).find(x => x.id === el.dataset.id);
    const original = s.movedFrom ?? s.date;
    if (el.value === original) delete S.moves[s.id]; else S.moves[s.id] = el.value;
    await db.set('moves', S.moves);
    toast(`Séance déplacée au ${formatDay(el.value)}`);
    render();
  }
  if (el.dataset.action === 'vma') {
    const v = Number(el.value.replace(',', '.'));
    if (Number.isFinite(v) && v >= 8 && v <= 25) {
      S.settings.vma = Math.round(v * 10) / 10;
      S.settings.vmaHistory = [...(S.settings.vmaHistory ?? []).filter(h => h.date !== today()), { date: today(), vma: S.settings.vma }];
      setVma(S.settings.vma);
      await db.set('settings', S.settings);
      toast(`VMA ${String(S.settings.vma).replace('.', ',')} km/h : allures recalculées`);
      render();
    } else toast('VMA invalide (entre 8 et 25 km/h)');
  }
  if (el.dataset.action === 'weight') {
    const v = Number(el.value.replace(',', '.'));
    S.settings.weightKg = Number.isFinite(v) && v > 30 && v < 200 ? v : undefined;
    await db.set('settings', S.settings);
    toast(S.settings.weightKg ? 'Poids enregistré' : 'Poids invalide');
  }
  if (el.dataset.action === 'import' && el.files?.[0]) {
    try {
      await importData(JSON.parse(await el.files[0].text()));
      await load();
      toast('Sauvegarde restaurée ✓');
      render();
    } catch (err) { toast(err.message || 'Fichier illisible', 5000); }
  }
  if (el.id === 'kg-input' && S.seance) {
    const v = Number(el.value.replace(',', '.'));
    if (Number.isFinite(v) && v >= 0) draftFor(S.seance).kg = v;
  }
});

document.addEventListener('input', (e) => {
  if (!['run-km', 'run-time'].includes(e.target.id)) return;
  const km = Number(document.getElementById('run-km').value.replace(',', '.'));
  const sec = parseDurationInput(document.getElementById('run-time').value);
  document.getElementById('run-preview').textContent = km > 0 && sec > 0 ? `Allure : ${fmtPace(sec / km)}/km` : 'Allure : –';
});

document.addEventListener('submit', async (e) => {
  if (e.target.id !== 'run-form') return;
  e.preventDefault();
  const date = document.getElementById('run-date').value;
  const km = Number(document.getElementById('run-km').value.replace(',', '.'));
  const sec = parseDurationInput(document.getElementById('run-time').value);
  const hr = Number(document.getElementById('run-hr').value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today()) { toast('Choisis une date passée'); return; }
  if (!(km > 0 && km < 100)) { toast('Distance invalide'); return; }
  if (!(sec > 60) || sec / km < 150 || sec / km > 900) { toast('Durée invalide (exemple : 27:30)'); return; }
  const act = {
    id: `manual-${Date.now()}`, manual: true, sport_type: 'Run', type: 'Run',
    name: document.getElementById('run-name').value.trim().slice(0, 60) || 'Course ajoutée à la main',
    start_date_local: `${date}T12:00:00Z`, distance: Math.round(km * 1000), moving_time: Math.round(sec), elapsed_time: Math.round(sec),
    total_elevation_gain: 0, average_heartrate: hr >= 60 && hr <= 230 ? hr : undefined,
  };
  await db.put('activities', act);
  S.activities = [act, ...S.activities].sort((a, b) => String(b.start_date_local).localeCompare(String(a.start_date_local)));
  toast('Course enregistrée ✓');
  location.hash = '#/';
});

window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') runSync(); });

// ───────── Démarrage ─────────

(async function start() {
  await persistStorage();
  await load();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  const params = new URLSearchParams(location.search);
  if (params.has('code') || params.has('error')) { await viewCallback(params); return; }
  await render();
  runSync();
})();
