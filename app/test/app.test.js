import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  RACE, SESSIONS, PLAN_START, planWeek, mondayOf, sessionsOfWeek, sessionsWithMoves, nextSession, addDaysKey, daysBetween, formatDay,
} from '../public/js/plan.js';
import {
  fmtPace, fmtDuration, e1rm, suggestLoad, nextSetLoad, liftRecords, newRecords, weeklyKm, runRecords, predictRace, matchRun, streak,
} from '../public/js/stats.js';
import worker from '../worker/index.js';

const run = (id, day, km, min, type = 'Run') => ({ id, name: `Course ${id}`, sport_type: type, start_date_local: `${day}T08:00:00Z`, distance: km * 1000, moving_time: min * 60 });

test('plan : 7 semaines, du lundi 23 novembre au samedi 9 janvier', () => {
  assert.equal(PLAN_START, '2026-11-23');
  assert.equal(mondayOf(PLAN_START), PLAN_START);
  assert.equal(SESSIONS[SESSIONS.length - 1].date, RACE.date);
  assert.ok(SESSIONS[SESSIONS.length - 1].race);
  assert.equal(planWeek('2026-11-19'), 0);
  assert.equal(planWeek('2026-11-23'), 1);
  assert.equal(planWeek('2027-01-09'), 7);
  assert.equal(daysBetween('2026-11-19', RACE.date), 51);
  assert.equal(formatDay('2027-01-09'), 'samedi 9 janvier');
  assert.equal(formatDay('2026-11-23', { short: true }), 'Lun 23 nov.');
});

test('plan : chaque semaine a 1 muscu (sauf l’affûtage) et 2 courses obligatoires au moins', () => {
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

test('muscu : 1RM, charge proposée, ajustement entre séries', () => {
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

test('muscu : records et nouveaux records', () => {
  const w1 = { id: '1', date: '2026-11-26', endedAt: 1, sets: [{ exerciseId: 'squat', name: 'Squat', kg: 60, reps: 8, feel: 'correct' }] };
  const w2 = { id: '2', date: '2026-12-03', endedAt: 2, sets: [{ exerciseId: 'squat', name: 'Squat', kg: 65, reps: 8, feel: 'correct' }, { exerciseId: 'mollets', name: 'Mollets', kg: 40, reps: 12, feel: 'facile' }] };
  assert.equal(liftRecords([w1, w2])[0].kg, 65);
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

import { buildAdvent, caseStatus, GRID_ORDER } from '../public/js/advent.js';

test('Avent : 24 cases, séances du plan reprises, mini-sorties le reste du temps', () => {
  const cases = buildAdvent({});
  assert.equal(cases.length, 24);
  assert.deepEqual([...GRID_ORDER].sort((a, b) => a - b), Array.from({ length: 24 }, (_, k) => k + 1));
  const c = (d) => cases[d - 1];
  assert.equal(c(1).kind, 'plan');            // fractionné 8 × 1 min
  assert.equal(c(1).pace, '4:30–4:40');
  assert.equal(c(2).kind, 'recup');           // lendemain du fractionné
  assert.equal(c(2).km, 1.5);
  assert.equal(c(3).kind, 'muscu');
  assert.equal(c(4).kind, 'mini');            // jour de l'option : mini-sortie
  assert.equal(c(20).kind, 'plan');           // 8 km en endurance
  assert.equal(c(20).km, 8);
  assert.equal(c(21).kind, 'mini');           // pas de récup après une sortie facile
  assert.equal(c(24).kind, 'muscu');
  // Volume ajouté hors séances du plan raisonnable : moins de 30 km sur les 24 jours.
  const extra = cases.filter(x => x.kind !== 'plan').reduce((s, x) => s + x.km, 0);
  assert.ok(extra < 30, `${extra} km`);
});

test('Avent : les séances déplacées sont suivies', () => {
  const cases = buildAdvent({ 'run-2026-12-06': '2026-12-05' });
  assert.equal(cases[4].kind, 'plan');
  assert.equal(cases[5].kind, 'recup'); // le 6 suit désormais une séance avec allure course
});

test('Avent : état des cases', () => {
  const [d1, d2] = buildAdvent({});
  const acts = [run('a', '2026-12-02', 1.4, 9)];
  const base = { todayKey: '2026-12-02', activities: acts, jokers: [] };
  assert.equal(caseStatus(d2, base), 'done');                       // 1,4 km ≥ 90 % de 1,5 km
  assert.equal(caseStatus(d1, base), 'missed');
  assert.equal(caseStatus(d1, { ...base, sessionDone: () => true }), 'done');
  assert.equal(caseStatus(d1, { ...base, jokers: ['2026-12-01'] }), 'joker');
  assert.equal(caseStatus(d2, { ...base, activities: [] }), 'today');
  assert.equal(caseStatus(d2, { ...base, todayKey: '2026-12-01' }), 'locked');
});
