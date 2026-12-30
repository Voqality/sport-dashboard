import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  RACE, SESSIONS, PLAN_START, planWeek, mondayOf, sessionsOfWeek, sessionsWithMoves, nextSession, addDaysKey, daysBetween, formatDay,
} from '../public/js/plan.js';
import {
  fmtPace, fmtDuration, e1rm, suggestLoad, nextSetLoad, liftRecords, newRecords, setLabel, weeklyKm, runRecords, predictRace, matchRun, streak,
} from '../public/js/stats.js';
import worker from '../worker/index.js';
import { RACES, planInfo, countdownRaces, setVma, allSessions } from '../public/js/plan.js';
import { seasonPaces, renfoExercises } from '../public/js/season2027.js';

const run = (id, day, km, min, type = 'Run') => ({ id, name: `Course ${id}`, sport_type: type, start_date_local: `${day}T08:00:00Z`, distance: km * 1000, moving_time: min * 60 });

test('plan : 7 semaines, du lundi 23 novembre au samedi 9 janvier', () => {
  assert.equal(PLAN_START, '2026-11-23');
  assert.equal(mondayOf(PLAN_START), PLAN_START);
  const colline = SESSIONS.filter(x => x.date <= RACE.date);
  assert.equal(colline[colline.length - 1].date, RACE.date);
  assert.ok(colline[colline.length - 1].race);
  assert.equal(planWeek('2026-11-19'), 0);
  assert.equal(planWeek('2026-11-23'), 1);
  assert.equal(planWeek('2027-01-09'), 7);
  assert.equal(daysBetween('2026-11-19', RACE.date), 51);
  assert.equal(formatDay('2027-01-09'), 'samedi 9 janvier');
  assert.equal(formatDay('2026-11-23', { short: true }), 'Lun 23 nov.');
});

test('plan : chaque semaine a 1 renfo (sauf l’affûtage) et 2 courses obligatoires au moins', () => {
  for (let w = 1; w <= 7; w++) {
    const monday = addDaysKey(PLAN_START, (w - 1) * 7);
    const s = sessionsOfWeek(monday, {});
    const runs = s.filter(x => x.sport === 'run' && !x.optional);
    const muscu = s.filter(x => x.sport === 'muscu');
    assert.ok(runs.length >= 2, `semaine ${w} : ${runs.length} courses`);
    assert.equal(muscu.length, w === 7 ? 0 : 1, `semaine ${w}`);
  }
  // Ids uniques et dates triées
  assert.equal(new Set(SESSIONS.map(s => s.id)).size, SESSIONS.length);
});

test('plan : déplacer une séance et trouver la suivante', () => {
  const moved = sessionsWithMoves({ 'run-2026-11-24': '2026-11-25' });
  assert.equal(moved.find(s => s.id === 'run-2026-11-24').date, '2026-11-25');
  assert.equal(moved.find(s => s.id === 'run-2026-11-24').movedFrom, '2026-11-24');
  assert.equal(nextSession('2026-11-26', {}).id, 'run-2026-11-29'); // saute la séance optionnelle du vendredi
});

test('formats', () => {
  assert.equal(fmtPace(310), '5:10');
  assert.equal(fmtPace(299.7), '5:00');
  assert.equal(fmtDuration(41 * 60 + 20), '41:20');
  assert.equal(fmtDuration(3725), '1:02:05');
});

test('renfo : 1RM, charge proposée, ajustement entre séries', () => {
  assert.ok(Math.abs(e1rm(100, 5, 8) - 122.4) < 1);
  const workouts = [{ id: 'a', date: '2026-11-26', endedAt: 1, sets: [
    { exerciseId: 'squat', name: 'Squat', kg: 60, reps: 8, feel: 'facile' },
    { exerciseId: 'squat', name: 'Squat', kg: 60, reps: 8, feel: 'facile' },
  ] }];
  assert.deepEqual(suggestLoad('squat', workouts).kg, 62.5);
  workouts[0].sets[1].feel = 'dur';
  assert.equal(suggestLoad('squat', workouts).kg, 60);
  assert.equal(suggestLoad('mollets', workouts), null);
  assert.equal(nextSetLoad({ kg: 60, feel: 'facile' }), 62.5);
  assert.equal(nextSetLoad({ kg: 60, feel: 'dur' }), 57.5);
  assert.equal(nextSetLoad({ kg: 60, feel: 'correct' }), 60);
});

test('renfo : records et nouveaux records', () => {
  const w1 = { id: '1', date: '2026-11-26', endedAt: 1, sets: [{ exerciseId: 'squat', name: 'Squat', kg: 60, reps: 8, feel: 'correct' }] };
  const w2 = { id: '2', date: '2026-12-03', endedAt: 2, sets: [{ exerciseId: 'squat', name: 'Squat', kg: 65, reps: 8, feel: 'correct' }, { exerciseId: 'mollets', name: 'Mollets', kg: 40, reps: 12, feel: 'facile' }] };
  assert.equal(liftRecords([w1, w2]).find(r => r.exerciseId === 'squat').kg, 65);
  // Sans charge : le record, c'est le plus de répétitions
  const b1 = { id: 'b1', date: '2027-01-28', endedAt: 1, sets: [{ exerciseId: 'burpees-sauts', name: 'Burpees', unit: 'reps', kg: 0, reps: 10 }] };
  const b2 = { id: 'b2', date: '2027-02-04', endedAt: 2, sets: [{ exerciseId: 'burpees-sauts', name: 'Burpees', unit: 'reps', kg: 0, reps: 12 }] };
  assert.equal(newRecords(b2, [b1])[0].reps, 12);
  assert.equal(setLabel({ kg: 10, reps: 20, unit: 'pas' }), '10 kg × 20 pas');
  assert.equal(setLabel({ kg: 0, reps: 40, unit: 'm' }), '40 m');
  const recs = newRecords(w2, [w1]);
  assert.equal(recs.length, 1); // les mollets n'avaient pas d'historique : pas un « record battu »
  assert.equal(recs[0].exerciseId, 'squat');
  assert.equal(newRecords(w1, []).length, 0);
});

test('course : km par semaine, records, prédiction, rapprochement avec le plan', () => {
  const acts = [run(1, '2026-11-10', 5, 26), run(2, '2026-11-12', 4, 20.67), run(3, '2026-11-18', 6.5, 40), run(4, '2026-11-18', 2, 12, 'Walk')];
  const weeks = weeklyKm(acts, '2026-11-19', 3);
  assert.deepEqual(weeks.map(w => w.start), ['2026-11-02', '2026-11-09', '2026-11-16']);
  assert.equal(weeks[1].km, 9);
  assert.equal(weeks[2].km, 6.5);
  const recs = runRecords(acts);
  assert.equal(recs[0].value, '6,5 km');
  const pred = predictRace(acts, '2026-11-19');
  assert.equal(pred.from.id, 1); // 5 km en 26:00 → 42:48, meilleur que 4 km en 20:40 → 43:05
  assert.ok(pred.time > 42 * 60 && pred.time < 44 * 60, fmtDuration(pred.time));
  assert.equal(matchRun({ sport: 'run', date: '2026-11-18' }, acts).id, 3);
  assert.equal(matchRun({ sport: 'run', date: '2026-11-19' }, acts), null);
});

test('créatine : jours de suite', () => {
  assert.equal(streak(['2026-11-17', '2026-11-18', '2026-11-19'], '2026-11-19'), 3);
  assert.equal(streak(['2026-11-17', '2026-11-18'], '2026-11-19'), 2); // pas encore cochée aujourd'hui
  assert.equal(streak(['2026-11-15'], '2026-11-19'), 0);
});

test('relais Strava : rejette les requêtes invalides sans appeler Strava', async () => {
  const env = { STRAVA_CLIENT_ID: '298644', STRAVA_CLIENT_SECRET: 'x' };
  const post = (path, body) => worker.fetch(new Request(`https://h.test${path}`, { method: 'POST', body: JSON.stringify(body) }), env);
  assert.equal((await post('/api/strava/token', { code: 'a b' })).status, 400);
  assert.equal((await post('/api/strava/refresh', {})).status, 400);
  const r = await worker.fetch(new Request('https://h.test/api/strava/activities?after=1'), env);
  assert.equal(r.status, 401);
  const r2 = await worker.fetch(new Request('https://h.test/api/strava/activities?after=-3', { headers: { Authorization: 'Bearer abcdefghijklmnopqrstuvwxyz' } }), env);
  assert.equal(r2.status, 400);
  assert.equal((await worker.fetch(new Request('https://h.test/autre'), env)).status, 404);
});

import { RECIPES, AISLES, buildShoppingList, roundQty, fmtQty, shoppingListText } from '../public/js/recipes.js';

test('recettes : données cohérentes', () => {
  const aisleIds = new Set(AISLES.map(a => a.id));
  assert.equal(new Set(RECIPES.map(r => r.id)).size, RECIPES.length);
  for (const r of RECIPES) {
    assert.ok(r.servings >= 1 && r.ingredients.length && r.steps.length, r.id);
    for (const x of r.ingredients) assert.ok(aisleIds.has(x.aisle), `${r.id} : rayon ${x.aisle}`);
  }
});

test('liste de courses : fusion, mise à l’échelle, arrondis, rayons', () => {
  assert.equal(roundQty(43, 'g'), 45);
  assert.equal(roundQty(213, 'g'), 220);
  assert.equal(roundQty(0.5, 'pièce'), 1);
  assert.equal(fmtQty(1600, 'g'), '1,6 kg');
  assert.equal(fmtQty(2, 'pièce'), '× 2');
  // 2 overnight oats (1 portion chacune) + 1 portion de pancakes : flocons 2×70 + 50 = 190 g, bananes 3, whey 80 g
  const list = buildShoppingList({ 'overnight-oats': 2, pancakes: 1 }, [{ id: '1', name: 'Café', aisle: 'divers' }]);
  const all = list.aisles.flatMap(a => a.items);
  assert.equal(all.find(x => x.name === 'Flocons d’avoine').qty, 190);
  assert.equal(all.find(x => x.name === 'Banane').qty, 3);
  assert.equal(all.find(x => x.name === 'Whey').qty, 80);
  assert.ok(all.find(x => x.name === 'Café').extra);
  assert.deepEqual(list.staples.map(x => x.name), ['Miel']);
  // Ordre des rayons respecté
  const order = AISLES.map(a => a.id);
  const idx = list.aisles.map(a => order.indexOf(a.id));
  assert.deepEqual(idx, [...idx].sort((a, b) => a - b));
  // Moitié d'une recette pour 2 (1 portion de bowl) : 80 g de riz
  assert.equal(buildShoppingList({ 'bowl-poulet': 1 }).aisles.flatMap(a => a.items).find(x => x.name === 'Riz basmati').qty, 80);
  // Texte partagé sans les articles cochés
  const txt = shoppingListText(list, [all.find(x => x.name === 'Whey').key]);
  assert.ok(txt.includes('Flocons d’avoine 190 g') && !txt.includes('Whey'));
  assert.equal(buildShoppingList({}).aisles.length, 0);
});

import { generateMenu, swapRecipe, DEFAULT_NEEDS, recipeById } from '../public/js/recipes.js';

test('menu : nombre de portions respecté et reproductible', () => {
  const m = generateMenu({ seed: '2026-11-23#0' });
  const sum = (type) => Object.entries(m).filter(([id]) => recipeById(id).meal === type).reduce((s, [, n]) => s + n, 0);
  for (const [type, n] of Object.entries(DEFAULT_NEEDS)) assert.equal(sum(type), n, type);
  assert.deepEqual(generateMenu({ seed: '2026-11-23#0' }), m);
  assert.notDeepEqual(generateMenu({ seed: '2026-11-23#1' }), m);
});

test('menu : varié d’une semaine à l’autre et entre les plats', () => {
  let history = [];
  for (const w of ['2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14']) {
    const m = generateMenu({ seed: `${w}#0`, avoid: history.slice(-2).flat() });
    const ids = Object.keys(m);
    for (const prev of history.slice(-2)) assert.equal(ids.filter(id => prev.includes(id)).length, 0, `${w} répète une recette récente`);
    const proteins = ids.map(recipeById).filter(r => r.meal === 'plat').map(r => r.protein);
    assert.equal(new Set(proteins).size, proteins.length, `${w} : protéines ${proteins}`);
    history.push(ids);
  }
});

test('menu : la semaine de la course contient un plat de veille de course', () => {
  for (let k = 0; k < 10; k++) {
    const m = generateMenu({ seed: `course#${k}`, mustTag: 'veille-course' });
    assert.ok(Object.keys(m).some(id => recipeById(id).tags.includes('veille-course')));
  }
});

test('menu : changer une recette garde le même type et les mêmes portions', () => {
  const m = generateMenu({ seed: 's' });
  const plat = Object.keys(m).find(id => recipeById(id).meal === 'plat');
  const m2 = swapRecipe(m, plat, { seed: 'x' });
  assert.equal(m2[plat], undefined);
  const added = Object.keys(m2).find(id => !(id in m));
  assert.equal(recipeById(added).meal, 'plat');
  assert.equal(m2[added], m[plat]);
  assert.equal(Object.keys(m2).length, Object.keys(m).length);
});

import { assignRuns } from '../public/js/stats.js';

test('rattachement : une séance du dimanche courue le samedi est cochée', () => {
  const sessions = sessionsWithMoves({}).filter(x => x.date >= '2026-11-23' && x.date <= '2026-11-29');
  const sat = run('sam', '2026-11-28', 5.1, 27);
  const map = assignRuns(sessions, [run('mar', '2026-11-24', 6.3, 37.8), sat]);
  assert.equal(map.get('run-2026-11-24').id, 'mar');
  assert.equal(map.get('run-2026-11-29').id, 'sam'); // la séance obligatoire passe avant l'option du vendredi
  assert.equal(map.get('run-2026-11-27'), undefined);
});

test('rattachement : jamais d’une semaine à l’autre, et une sortie ne compte qu’une fois', () => {
  const sessions = sessionsWithMoves({}).filter(x => x.date >= '2026-11-23' && x.date <= '2026-12-06');
  // Sortie le lundi 30 novembre : elle peut cocher la séance du mardi 1er décembre (veille, même semaine),
  // mais pas celle du dimanche 29 (semaine précédente).
  const map = assignRuns(sessions, [run('lun', '2026-11-30', 6, 30)]);
  assert.equal(map.get('run-2026-12-01').id, 'lun');
  assert.equal(map.get('run-2026-11-29'), undefined); // le 30 est dans la semaine suivante
  const both = assignRuns(sessions, [run('dim', '2026-11-29', 5, 26)]);
  assert.equal(both.get('run-2026-11-29').id, 'dim');
  assert.equal([...both.values()].filter(a => a.id === 'dim').length, 1);
});

// ───────── Saison 2027 ─────────

const season = () => allSessions().filter(s => s.date >= '2027-01-25' && s.date <= '2027-10-31');
const weekOf = (w) => season().filter(s => planInfo(s.date)?.week === w && planInfo(s.date).plan.id === 'saison');

test('saison : 40 semaines du lundi 25 janvier au dimanche 31 octobre, 4 phases', () => {
  assert.equal(planInfo('2027-01-25').week, 1);
  assert.equal(planInfo('2027-01-25').phase, 'Base');
  assert.equal(planInfo('2027-04-05').phase, 'Développement'); // S11
  assert.equal(planInfo('2027-06-28').phase, 'Spécifique été'); // S23
  assert.equal(planInfo('2027-09-27').phase, 'Compétition'); // S36
  assert.equal(planInfo('2027-10-31').week, 40);
  assert.equal(planInfo('2027-11-01').plan.id, 'recup'); // hors saison
  assert.equal(planInfo('2027-11-22'), null);
  assert.equal(planInfo('2027-01-15'), null); // entre les deux plans
  assert.ok(planInfo('2027-02-15').deload && planInfo('2027-03-15').deload); // S4, S8
  const last = season()[season().length - 1];
  assert.equal(last.date, '2027-10-31');
  assert.equal(last.title, '10 km de Cholet');
  assert.equal(new Set(allSessions().map(s => s.id)).size, allSessions().length);
});

test('saison : semaine type (lun repos, mar qualité, mer longue, jeu renfo, ven foot, sam option, dim match)', () => {
  const w = weekOf(6); // 1er au 7 mars
  const dow = (s) => new Date(s.date + 'T12:00:00Z').getUTCDay();
  assert.equal(w.filter(s => dow(s) === 1).length, 0);
  assert.equal(w.find(s => dow(s) === 2).sport, 'run');
  assert.match(w.find(s => dow(s) === 3).title, /Sortie longue/);
  assert.equal(w.find(s => dow(s) === 4).sport, 'muscu');
  assert.equal(w.find(s => dow(s) === 5).title, 'Entraînement de foot');
  assert.ok(w.find(s => dow(s) === 6).optional);
  assert.equal(w.find(s => dow(s) === 0).title, 'Match de foot');
  assert.ok(w.filter(s => s.sport === 'foot').every(s => s.fixed));
});

test('saison : l’été, 4 sorties, sortie longue le dimanche, pas de foot', () => {
  for (const n of [23, 26, 30]) {
    const w = weekOf(n);
    assert.equal(w.filter(s => s.sport === 'run' && !s.optional).length, 4, `S${n}`);
    assert.equal(w.filter(s => s.sport === 'foot').length, 0);
    const sun = w.find(s => new Date(s.date + 'T12:00:00Z').getUTCDay() === 0);
    assert.match(sun.title, /Sortie longue/);
  }
  assert.equal(weekOf(35).filter(s => s.sport === 'foot').length, 2); // le foot reprend en septembre
});

test('saison : courses et semaine HYROX', () => {
  const byDate = (d) => season().filter(s => s.date === d);
  assert.equal(byDate('2027-03-14')[0].title, '8 km de Nuaillé');
  assert.ok(byDate('2027-06-08')[0].race);
  assert.equal(byDate('2027-06-19')[0].sport, 'hyrox');
  const hyroxWeek = weekOf(21);
  assert.equal(hyroxWeek.find(s => s.date === '2027-06-15').title, 'Endurance facile 35 min');
  assert.equal(hyroxWeek.filter(s => /Sortie longue/.test(s.title)).length, 0);
  assert.ok(byDate('2027-10-03')[0].race);
  const cholet = RACES.find(r => r.id === 'cholet');
  assert.equal(cholet.targetTimeS, 3000);
  assert.deepEqual(cholet.bonus, [2880, 2790]);
  assert.deepEqual(countdownRaces('2027-02-01').map(r => r.id), ['hyrox', 'cholet']);
  assert.deepEqual(countdownRaces('2026-12-28').map(r => r.id), ['defi', 'hyrox', 'cholet']);
});

test('saison : renfo maison, puis spécial HYROX à partir d’avril, plus de salle', () => {
  const jan = season().find(s => s.date === '2027-01-28');
  assert.deepEqual(jan.exercises.map(e => `${e.sets}×${e.reps} ${e.unit}`), ['3×10 reps', '3×20 pas', '3×15 reps', '3×40 m']);
  assert.equal(jan.title, 'Renfo maison');
  assert.equal(season().find(s => s.date === '2027-04-01').title, 'Renfo spécial HYROX');
  const banned = /squat|soulevé|hip-thrust|tractions/i;
  assert.ok(allSessions().filter(s => s.sport === 'muscu').every(s => s.exercises.every(e => !banned.test(e.id + e.name))));
  assert.equal(renfoExercises({ light: true })[0].sets, 2);
});

test('saison : allures calées sur la VMA et recalées après un test', () => {
  const p = seasonPaces(13);
  assert.equal(p.ef, '6:41–7:20');
  assert.equal(p.seuil, '5:30');
  assert.equal(p.a10, '5:00');
  const pace = () => allSessions().find(s => s.id === 'run-2027-02-23').steps.find(x => x.kind === 'work').pace;
  setVma(13);
  assert.equal(pace(), '5:30');
  setVma(14);
  assert.equal(pace(), '5:06');
  setVma(13);
  // Chaque semaine a une séance de course le mardi (sauf rien), et les semaines allégées font moins de km
  const km = (n) => weekOf(n).filter(s => s.sport === 'run' && !s.optional).reduce((a, s) => a + s.estKm, 0);
  assert.ok(km(4) < km(3) && km(8) < km(7) && km(16) < km(15) && km(28) < km(27));
});

// ───────── Corps 3D ─────────
import { bodyLoad, runKind, infoFor, levelOf, MUSCLES, PROFILES, EXERCISES } from '../public/js/body.js';

test('corps : chaque séance a sa charge (muscles, cœur, articulations)', () => {
  for (const s of allSessions()) {
    const load = bodyLoad(s);
    assert.ok(load, `${s.id} sans charge`);
    assert.ok(Object.keys(load.muscles).length > 0, s.id);
    for (const k of Object.keys(load.muscles)) assert.ok(MUSCLES[k], `muscle inconnu ${k}`);
  }
  const at = (id) => allSessions().find(s => s.id === id);
  assert.equal(runKind(at('run-2027-03-02')), 'vma'); // 10 × 30/30
  assert.equal(runKind(at('run-2027-02-23')), 'seuil');
  assert.equal(runKind(at('run-2027-01-27')), 'long');
  assert.equal(runKind(at('run-2027-03-14')), 'race');
  assert.equal(bodyLoad(at('run-2027-03-02')).organs.heart, 3);
  assert.equal(bodyLoad(at('run-2027-01-30')).organs.heart, 1); // footing facile
  assert.equal(bodyLoad(at('foot-2027-01-29')).muscles.adductors, 3);
  const renfo = bodyLoad(at('muscu-2027-01-28'));
  assert.equal(renfo.muscles.forearm_muscles, 3); // farmer carry
  assert.equal(renfo.joints.patellar, 3); // burpees sautés
});

test('corps : fiches des structures du modèle 3D', () => {
  assert.equal(infoFor('quadriceps_l').name, 'Quadriceps');
  assert.equal(infoFor('lung_r').key, 'lungs');
  assert.equal(infoFor('heart').kind, 'organ');
  assert.equal(infoFor('achilles_r').name, 'Tendon d’Achille');
  assert.equal(infoFor('liver'), null);
  assert.equal(levelOf(PROFILES.vma, infoFor('hamstrings_l')), 3);
  for (const e of Object.values(EXERCISES)) for (const k of Object.keys(e.muscles)) assert.ok(MUSCLES[k], k);
});

// ───────── Équipement ─────────
import { gearFor, renfoExtras, DEFAULT_OWNED } from '../public/js/equipment.js';

test('équipement : à prévoir selon la séance et le matériel', () => {
  const at = (id) => allSessions().find(s => s.id === id);
  assert.deepEqual(gearFor(at('muscu-2027-01-28'), DEFAULT_OWNED), ['corde', 'elastiques', 'sac-leste', 'sac-sable', 'bidons', 'roulette']);
  // Sans sac lesté : le gilet lesté le remplace
  assert.ok(gearFor(at('muscu-2027-01-28'), DEFAULT_OWNED.filter(x => x !== 'sac-leste')).includes('gilet-leste'));
  assert.ok(gearFor(at('run-2027-07-04'), DEFAULT_OWNED).includes('gilet-hydratation')); // sortie longue d'été
  assert.deepEqual(gearFor(at('run-2027-01-30'), DEFAULT_OWNED), ['montre']); // footing facile
  assert.deepEqual(gearFor(at('run-2027-01-30'), []), []);
  assert.equal(renfoExtras(DEFAULT_OWNED).warmup.length, 2);
  assert.equal(renfoExtras([]).bonus, '');
});

// ───────── Trophées ─────────
import { TROPHIES, evaluateTrophies, newTrophies } from '../public/js/trophies.js';
import { badgeSvg } from '../public/js/badge.js';

test('trophées : catalogue de 36, dessin SVG valide', () => {
  assert.equal(TROPHIES.length, 36);
  assert.equal(new Set(TROPHIES.map(t => t.id)).size, 36);
  for (const t of TROPHIES) {
    const svg = badgeSvg(t);
    assert.match(svg, /^<svg[\s\S]*<\/svg>$/);
    assert.ok(svg.includes(t.big));
    if (t.next) assert.ok(TROPHIES.find(x => x.id === t.next), t.next);
  }
  assert.ok(badgeSvg(TROPHIES[0], { locked: true }).includes('à débloquer'));
});

test('trophées : déblocage à partir des sorties, des courses et du renfo', () => {
  const sessions = allSessions();
  const acts = [
    run('a', '2026-11-20', 5.1, 27),
    run('b', '2026-12-06', 8.2, 44),
    run('defi', '2027-01-09', 8.05, 43),
    run('cholet', '2027-10-31', 10.1, 49.5),
  ];
  const runMap = new Map([['run-2027-01-09', acts[2]], ['run-2027-10-31', acts[3]]]);
  const ctx = {
    activities: acts, workouts: [], sessions, today: '2027-11-02', vmaHistory: [{ date: '2027-01-26', vma: 13.4 }],
    runFor: (s) => runMap.get(s.id) ?? null, doneFor: (s) => runMap.has(s.id),
  };
  const won = evaluateTrophies(ctx);
  assert.equal(won.get('first-5').date, '2026-11-20');
  assert.equal(won.get('first-8').date, '2026-12-06');
  assert.equal(won.get('first-10').date, '2027-10-31');
  assert.ok(!won.has('first-14'));
  assert.ok(won.has('fin-defi') && won.has('sub-defi')); // 43:00 < 43:30
  assert.ok(won.has('fin-cholet') && won.has('sub-50') && !won.has('sub-48'));
  assert.equal(won.get('pr-vma').detail, '13,4 km/h');
  assert.ok(!won.has('km-50'));
  assert.ok(!won.has('saison')); // pas 80 % des séances
  assert.equal(newTrophies(won, ['first-5'])[0], 'first-8'); // du plus ancien au plus récent
  assert.equal(newTrophies(won, [...won.keys()]).length, 0);
});

import { raceMedalSvg, RACE_MEDALS } from '../public/js/racemedal.js';

test('médailles de course : 6 motifs, dos gravé, diamants si record perso', () => {
  for (const id of Object.keys(RACE_MEDALS)) assert.match(raceMedalSvg(id), /^<svg[\s\S]*<\/svg>$/);
  const res = { time: '43:12', pace: '5:24 /KM', date: 'SAM. 9 JANV. 2027', goal: 'SUB 43:30', pr: true };
  const back = raceMedalSvg('defi', { side: 'back', result: res });
  assert.ok(back.includes('43:12') && back.includes('SUB 43:30 ✓') && back.includes('record perso'));
  assert.ok(!raceMedalSvg('defi', { side: 'back', result: { ...res, pr: false } }).includes('record perso'));
});

test('médaille de course : record perso détecté au jour de la course', () => {
  const sessions = allSessions();
  const slow = run('a', '2026-12-06', 8.2, 46);
  const race = run('defi', '2027-01-09', 8.05, 43);
  const runMap = new Map([['run-2027-01-09', race]]);
  const ctx = { activities: [slow, race], workouts: [], sessions, today: '2027-01-10', vmaHistory: [], runFor: (s) => runMap.get(s.id) ?? null, doneFor: (s) => runMap.has(s.id) };
  assert.equal(evaluateTrophies(ctx).get('fin-defi').race.pr, true);
  const fast = run('b', '2026-12-20', 8.1, 40);
  assert.equal(evaluateTrophies({ ...ctx, activities: [slow, fast, race] }).get('fin-defi').race.pr, false);
});

import { athleteStats, runDebrief, pacePlan, decodePolyline, trackPath, ghostsFor, bodyLoadOver, parsePace } from '../public/js/hybrid.js';

test('hybride : carte d’athlète, stats bornées et rang', () => {
  const acts = [run('a', '2027-02-01', 8, 44), run('b', '2027-02-15', 12, 70)];
  const a = athleteStats({ activities: acts, workouts: [], sessions: allSessions(), doneFor: () => false, vma: 13, trophies: new Map(), today: '2027-02-20' });
  for (const v of Object.values(a.stats)) assert.ok(v >= 1 && v <= 99);
  assert.ok(a.rank.name && a.overall >= 1);
});

test('hybride : plan d’allure, polyline, fantômes, débrief, corps 4 semaines', () => {
  const plan = pacePlan({ distanceKm: 10, targetTimeS: 3000 });
  assert.equal(plan.length, 10);
  assert.equal(Math.round(plan[9].cum), 3000);
  assert.equal(plan[0].pace, 305);
  assert.deepEqual(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@').map(p => p.map(x => +x.toFixed(3))), [[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]);
  assert.ok(trackPath({ polyline: '_p~iF~ps|U_ulLnnqC_mqNvxq`@' }).gps);
  assert.ok(!trackPath({}).gps);
  assert.deepEqual(parsePace('6:41–7:20'), [401, 440]);
  const acts = [run('a', '2027-02-01', 8, 44), run('b', '2027-02-15', 8.1, 42)];
  assert.ok(ghostsFor(acts[1], acts, '2027-02-16').some(g => g.id === 'pr'));
  assert.ok(runDebrief(acts[1], null, acts).length >= 1);
  const sessions = allSessions();
  const load = bodyLoadOver(sessions, (s) => s.date >= '2027-02-01' && s.date <= '2027-02-28', '2027-02-01', '2027-02-28');
  assert.ok(load.count > 0 && Object.values(load.muscles).every(v => v >= 1 && v <= 3));
});

import { athleteCardSvg } from '../public/js/athletecard.js';

test('carte d’athlète : 5 paliers, diamants seulement en légende', () => {
  const st = { vit: 50, end: 50, for: 50, exp: 50, reg: 50, men: 50 };
  for (const tier of ['bronze', 'silver', 'gold', 'platine', 'legend']) {
    const svg = athleteCardSvg({ stats: st, overall: 50, rank: { name: 'X', tier } }, 'Moi');
    assert.match(svg, /^<svg[\s\S]*<\/svg>$/);
    assert.equal(svg.includes('#2a1a02'), tier === 'legend');
  }
});
