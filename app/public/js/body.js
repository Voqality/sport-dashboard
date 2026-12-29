// Corps humain : ce que chaque séance fait travailler (muscles, cœur et poumons, articulations et tendons),
// et la fiche de chaque structure. Niveaux : 3 = principal, 2 = secondaire, 1 = stabilisation / léger.
// Les clés correspondent aux noms des structures du modèle 3D (sans _l / _r).

export const LEVELS = { 3: 'Principal', 2: 'Secondaire', 1: 'Léger' };

// ───────── Fiches ─────────

/** Muscles : nom, rôle, conseil, étirement, signes à surveiller. */
export const MUSCLES = {
  quadriceps: { name: 'Quadriceps', role: 'Avant de la cuisse. Tend le genou, amortit chaque foulée et chaque réception, travaille énormément en descente.', tip: 'Dans les fentes, le genou avant reste au-dessus de la cheville, il ne part pas vers l’intérieur.', stretch: 'Debout, attrape ta cheville derrière toi, genoux serrés, bassin vers l’avant. 30 s par jambe.', watch: 'Courbatures 24 à 48 h après les descentes ou les fentes : normal. Douleur sous la rotule qui revient à chaque sortie : réduis le volume et parles-en à un kiné.' },
  hamstrings: { name: 'Ischio-jambiers', role: 'Arrière de la cuisse. Freinent la jambe avant qu’elle se pose et la ramènent vers l’arrière : très sollicités en sprint et en fractionné.', tip: 'Échauffe-toi bien avant le fractionné et les sprints au foot : c’est le muscle qui claque le plus souvent.', stretch: 'Talon posé sur une marche, jambe tendue, penche le buste dos droit. 30 s par jambe.', watch: 'Douleur vive et soudaine à l’arrière de la cuisse pendant un sprint : arrête-toi tout de suite (risque de déchirure).' },
  gluteal: { name: 'Fessiers', role: 'Le moteur de la propulsion. Ils poussent dans les côtes, stabilisent le bassin à chaque appui et protègent les genoux.', tip: 'Serre les fessiers en haut de chaque fente et à la fin de chaque wall ball.', stretch: 'Allongé sur le dos, cheville posée sur le genou opposé, tire la cuisse vers toi. 30 s par côté.', watch: 'Fessiers faibles = genoux qui rentrent et douleurs sur le côté du genou ou de la hanche.' },
  calf: { name: 'Mollets', role: 'Propulsent à chaque foulée et amortissent la réception. Ils encaissent jusqu’à 6 à 8 fois ton poids en course.', tip: 'Augmente le fractionné et les côtes progressivement : les mollets et le tendon d’Achille s’adaptent lentement.', stretch: 'Mains contre un mur, jambe arrière tendue, talon au sol. 30 s, puis genou fléchi pour le soléaire.', watch: 'Crampes en fin de sortie longue : hydratation et sel. Douleur en bas du mollet au réveil : surveille le tendon d’Achille.' },
  shin_muscles: { name: 'Jambiers (tibia)', role: 'Avant de la jambe. Relèvent le pied à chaque pas et contrôlent la pose du pied.', tip: 'Évite d’augmenter brusquement les kilomètres, surtout sur route.', stretch: 'À genoux, assis sur tes talons, pieds à plat. 30 s.', watch: 'Douleur le long du tibia qui augmente pendant la course (périostite) : baisse le volume.' },
  adductors: { name: 'Adducteurs', role: 'Intérieur de la cuisse. Ramènent la jambe vers le centre et stabilisent le bassin. Très sollicités au foot (frappes, changements de direction).', tip: 'Après le foot, 2 min d’étirement des adducteurs évitent bien des pubalgies.', stretch: 'Assis, plantes de pieds collées, genoux vers le sol (papillon). 30 s.', watch: 'Douleur à l’aine ou au pubis qui revient après chaque match : parles-en à un kiné.' },
  iliopsoas: { name: 'Psoas (fléchisseurs de hanche)', role: 'Muscles profonds qui montent la cuisse. Ils font avancer la jambe à chaque foulée et chaque montée de genou.', tip: 'Monte bien les genoux dans les côtes et sur les sprints.', stretch: 'Fente basse, genou arrière au sol, pousse le bassin vers l’avant. 30 s par côté.', watch: 'Psoas raides = bas du dos qui tire après les sorties longues.' },
  abdominal_muscles: { name: 'Abdominaux (gainage)', role: 'Tiennent le buste droit, transmettent la force entre le haut et le bas du corps, protègent le dos.', tip: 'Ventre légèrement rentré pendant le farmer carry et le wall ball : le dos reste neutre.', stretch: 'Allongé sur le ventre, pousse sur les mains pour lever le buste (cobra). 20 s.', watch: 'Gainage faible = buste qui s’affaisse en fin de course et dos qui souffre.' },
  back_muscles: { name: 'Muscles du dos (lombaires)', role: 'Le long de la colonne. Gardent le dos droit quand tu portes une charge et en fin de course.', tip: 'Dos plat, jamais rond, quand tu ramasses le sac de sable ou les bidons.', stretch: 'À quatre pattes, arrondis puis creuse le dos lentement (chat-vache). 10 fois.', watch: 'Douleur dans le bas du dos pendant le renfo : allège la charge et vérifie ta posture.' },
  chest_muscles: { name: 'Pectoraux', role: 'Poussent les bras vers l’avant : travaillent quand tu te relèves au sol pendant les burpees.', tip: 'Descends le buste en un bloc au burpee, sans casser le dos.', stretch: 'Avant-bras contre un encadrement de porte, avance doucement le buste. 30 s.', watch: '' },
  deltoid: { name: 'Épaules (deltoïdes)', role: 'Lèvent les bras. Travaillent au lancer du wall ball et balancent les bras en course.', tip: 'En course, bras à 90°, épaules basses et relâchées.', stretch: 'Bras tendu devant toi ramené contre la poitrine avec l’autre main. 30 s.', watch: 'Douleur en levant le bras au-dessus de la tête : baisse la charge du wall ball.' },
  shoulder_muscles: { name: 'Muscles de l’épaule', role: 'Stabilisent l’épaule et tiennent l’omoplate en place quand tu portes ou lances une charge.', tip: 'Épaules en arrière et vers le bas pendant le farmer carry.', stretch: 'Main dans le dos, tire doucement le coude avec l’autre main. 30 s.', watch: '' },
  rotator_cuff: { name: 'Coiffe des rotateurs', role: 'Petits muscles profonds qui centrent l’articulation de l’épaule.', tip: 'Échauffe les épaules avant le wall ball : cercles de bras, 20 secondes.', stretch: 'Allongé sur le côté, coude à 90°, pousse doucement l’avant-bras vers le sol. 30 s.', watch: 'Douleur profonde dans l’épaule la nuit : consulte.' },
  trapezius: { name: 'Trapèzes', role: 'Haut du dos et du cou. Retiennent les bidons pendant le farmer carry et tiennent les épaules.', tip: 'Ne hausse pas les épaules pendant le port de charge : bras longs.', stretch: 'Tête penchée sur le côté, main sur la tête, l’autre épaule descend. 20 s par côté.', watch: 'Trapèzes tendus = maux de tête et nuque raide.' },
  upper_arm_muscles: { name: 'Bras (biceps, triceps)', role: 'Le triceps pousse quand tu te relèves au burpee et que tu lances le sac. Le biceps tient la charge.', tip: 'Au burpee, mains sous les épaules.', stretch: 'Main derrière la nuque, l’autre main pousse le coude vers le bas. 20 s.', watch: '' },
  forearm_muscles: { name: 'Avant-bras', role: 'Ferment la main et tiennent la prise : ce sont eux qui lâchent en premier au farmer carry.', tip: 'Serre fort les poignées des bidons, poignets droits.', stretch: 'Bras tendu, paume vers l’avant, tire les doigts vers toi. 20 s par côté.', watch: 'Douleur sur la face externe du coude : baisse la charge.' },
  hand_muscles: { name: 'Mains', role: 'La poigne. Indispensable au farmer carry et au HYROX.', tip: 'Garde une serviette pour bien sécher tes mains avant le farmer carry.', stretch: 'Ouvre et ferme les mains lentement, doigts bien écartés. 10 fois.', watch: '' },
  foot_muscles: { name: 'Muscles du pied', role: 'Forment la voûte plantaire et amortissent la pose du pied.', tip: 'Marche pieds nus chez toi : ça les renforce.', stretch: 'Fais rouler une balle sous ton pied. 1 min.', watch: 'Douleur sous le talon au réveil (aponévrosite) : baisse le volume.' },
  neck_muscles: { name: 'Cou', role: 'Tiennent la tête droite pendant l’effort.', tip: 'Regard à 10 m devant toi en courant, pas sur tes pieds.', stretch: 'Penche doucement l’oreille vers l’épaule. 20 s par côté.', watch: '' },
  intercostals: { name: 'Intercostaux', role: 'Entre les côtes. Ouvrent la cage thoracique pour respirer plus fort quand l’effort monte.', tip: 'Souffle à fond pour vider tes poumons pendant les fractions.', stretch: 'Bras au-dessus de la tête, penche-toi sur le côté. 20 s par côté.', watch: 'Point de côté : ralentis et souffle longuement en serrant le ventre.' },
  diaphragm: { name: 'Diaphragme', role: 'Le muscle principal de la respiration, sous les poumons. Il descend pour faire entrer l’air.', tip: 'Respire par le ventre : il se gonfle à l’inspiration.', stretch: 'Allongé, mains sur le ventre, inspire 4 s, expire 6 s. 10 fois.', watch: 'Point de côté : souvent un diaphragme qui fatigue. Ralentis et expire longuement.' },
  pelvic_floor: { name: 'Plancher pelvien', role: 'Ferme le bas du bassin et encaisse les impacts des sauts.', tip: 'Il travaille avec le gainage : expire en te relevant au burpee.', stretch: '', watch: '' },
};

/** Organes du cœur et de la respiration. Le texte change avec l'intensité de la séance. */
export const ORGANS = {
  heart: { name: 'Cœur', role: 'Pompe le sang vers les muscles. L’endurance le rend plus gros et plus efficace : il envoie plus de sang à chaque battement, ton pouls au repos baisse.',
    levels: { 1: 'Effort calme : vers 65 à 75 % de ta fréquence cardiaque max. Tu peux parler. C’est là que le cœur se muscle le mieux.', 2: 'Effort soutenu : vers 80 à 90 % de ta fréquence cardiaque max. Tu ne parles plus que par mots.', 3: 'Effort à fond : 90 à 100 % de ta fréquence cardiaque max. Le cœur est au maximum pendant les fractions.' } },
  lungs: { name: 'Poumons', role: 'Font entrer l’oxygène dans le sang et rejettent le CO₂. Ta VMA dépend en partie de la quantité d’oxygène que tu peux utiliser.',
    levels: { 1: 'Respiration ample et calme, souvent par le ventre.', 2: 'Respiration rapide et profonde, au rythme de tes pas.', 3: 'Essoufflement fort : tu respires au maximum, c’est ce qui fait progresser ta VMA.' } },
  airways: { name: 'Trachée et bronches', role: 'Conduisent l’air jusqu’aux poumons.',
    levels: { 1: 'Débit d’air modéré.', 2: 'Débit d’air élevé : par temps froid, respire à travers un tour de cou.', 3: 'Débit d’air maximal : l’air froid et sec peut irriter les bronches, échauffe-toi bien.' } },
};

/** Articulations et tendons. */
export const JOINTS = {
  hip: { name: 'Hanche', role: 'Articulation la plus puissante du corps : chaque foulée, fente et frappe de balle part d’elle.', tip: 'La mobilité de hanche améliore ta foulée : fentes basses et papillon après les séances.', watch: 'Douleur à l’aine profonde, ou sur le côté de la hanche en descente.' },
  knee: { name: 'Genou', role: 'Encaisse 2 à 3 fois ton poids en course, bien plus en descente et en réception de saut. Les quadriceps et les fessiers le protègent.', tip: 'Genou dans l’axe du pied pendant les fentes et les sauts.', watch: 'Douleur sur le côté externe (bandelette) ou sous la rotule : réduis la descente et le volume.' },
  ankle: { name: 'Cheville', role: 'Absorbe le choc à chaque pose du pied et oriente l’appui. Très sollicitée au foot (appuis, contacts).', tip: 'Sur terrain irrégulier, des appuis courts et rapides.', watch: 'Entorse : glace, repos, puis renforcement avant de reprendre le foot.' },
  achilles: { name: 'Tendon d’Achille', role: 'Relie le mollet au talon. C’est un ressort : il stocke et rend l’énergie à chaque foulée.', tip: 'Il s’adapte lentement : augmente les côtes et le fractionné progressivement.', watch: 'Raideur le matin ou douleur au-dessus du talon : ne force pas, réduis l’intensité. Un tendon enflammé peut traîner des mois.' },
  patellar: { name: 'Tendon rotulien', role: 'Sous la rotule. Transmet la force du quadriceps au tibia : très sollicité dans les sauts et les fentes.', tip: 'Réceptions souples, genoux fléchis, pendant les burpees.', watch: 'Douleur juste sous la rotule après les sauts : diminue les burpees sautés.' },
  shoulder: { name: 'Épaule', role: 'L’articulation la plus mobile, donc la plus instable. Elle travaille au wall ball et au port de charge.', tip: 'Échauffe-la avant le renfo.', watch: 'Douleur en levant le bras : allège.' },
  elbow: { name: 'Coude', role: 'Plie et tend le bras : travaille au lancer et au burpee.', tip: '', watch: 'Douleur sur la face externe après le port de charge.' },
  wrist: { name: 'Poignet', role: 'Tient la charge au farmer carry et ton poids au burpee.', tip: 'Poignets droits, pas cassés.', watch: '' },
};

// ───────── Profils d'effort ─────────

const merge = (...profiles) => {
  const out = { muscles: {}, organs: {}, joints: {} };
  for (const p of profiles) for (const part of ['muscles', 'organs', 'joints']) {
    for (const [k, v] of Object.entries(p[part] ?? {})) out[part][k] = Math.max(out[part][k] ?? 0, v);
  }
  return out;
};

const RUN_BASE = {
  muscles: { calf: 3, quadriceps: 2, hamstrings: 2, gluteal: 2, iliopsoas: 2, shin_muscles: 2, foot_muscles: 1, abdominal_muscles: 1, back_muscles: 1, diaphragm: 1, deltoid: 1 },
  joints: { ankle: 2, knee: 2, hip: 1, achilles: 2 },
};

export const PROFILES = {
  easy: { label: 'Footing en endurance', why: 'Effort calme et long : le cœur se renforce, les muscles apprennent à brûler les graisses, les tendons s’habituent aux chocs.',
    ...merge(RUN_BASE, { organs: { heart: 1, lungs: 1, airways: 1 } }) },
  long: { label: 'Sortie longue', why: 'Beaucoup de foulées : les mollets, les quadriceps et les tendons encaissent la durée. Le cœur reste calme mais tourne longtemps.',
    ...merge(RUN_BASE, { muscles: { quadriceps: 3, gluteal: 2, abdominal_muscles: 2 }, organs: { heart: 1, lungs: 1, airways: 1 }, joints: { knee: 3, achilles: 2, hip: 2 } }) },
  seuil: { label: 'Séance au seuil', why: 'Effort soutenu et régulier : tu repousses le moment où les jambes brûlent (l’acide lactique), la clé du 10 km.',
    ...merge(RUN_BASE, { muscles: { quadriceps: 3, gluteal: 3, intercostals: 2, diaphragm: 2 }, organs: { heart: 2, lungs: 2, airways: 2 }, joints: { knee: 2, achilles: 2, hip: 2 } }) },
  allure: { label: 'Allure course', why: 'Tu apprends à tes jambes et à ton souffle le rythme exact du jour de course.',
    ...merge(RUN_BASE, { muscles: { quadriceps: 3, gluteal: 3, intercostals: 2, diaphragm: 2 }, organs: { heart: 2, lungs: 2, airways: 2 }, joints: { knee: 2, achilles: 2, hip: 2 } }) },
  vma: { label: 'Fractionné / VMA', why: 'Des efforts courts à fond : le cœur et les poumons montent au maximum, les muscles de la vitesse (ischios, fessiers, psoas) s’activent.',
    ...merge(RUN_BASE, { muscles: { hamstrings: 3, gluteal: 3, iliopsoas: 3, quadriceps: 3, intercostals: 3, diaphragm: 3, abdominal_muscles: 2, deltoid: 2, upper_arm_muscles: 1 }, organs: { heart: 3, lungs: 3, airways: 3 }, joints: { achilles: 3, ankle: 3, knee: 2, hip: 2 } }) },
  cotes: { label: 'Côtes', why: 'Du renforcement en courant : les fessiers, les quadriceps et les mollets poussent fort, et le tendon d’Achille s’étire à chaque appui.',
    ...merge(RUN_BASE, { muscles: { gluteal: 3, quadriceps: 3, calf: 3, iliopsoas: 3, hamstrings: 2, abdominal_muscles: 2, deltoid: 2, diaphragm: 2, intercostals: 2 }, organs: { heart: 3, lungs: 3, airways: 2 }, joints: { achilles: 3, ankle: 3, knee: 2, hip: 2 } }) },
  race: { label: 'Course', why: 'Tout ton corps au service du chrono : le cœur et les poumons tournent fort du début à la fin.',
    ...merge(RUN_BASE, { muscles: { quadriceps: 3, gluteal: 3, hamstrings: 2, intercostals: 2, diaphragm: 3, abdominal_muscles: 2 }, organs: { heart: 3, lungs: 3, airways: 3 }, joints: { knee: 3, achilles: 3, ankle: 2, hip: 2 } }) },
  foot: { label: 'Football', why: 'Des sprints, des changements de direction, des frappes et des duels : les adducteurs et les ischios travaillent dur, les chevilles et les genoux encaissent.',
    muscles: { adductors: 3, quadriceps: 3, hamstrings: 3, iliopsoas: 3, gluteal: 2, calf: 2, abdominal_muscles: 2, shin_muscles: 1, back_muscles: 1, foot_muscles: 1, neck_muscles: 1, diaphragm: 2, intercostals: 2 },
    organs: { heart: 3, lungs: 2, airways: 2 }, joints: { knee: 3, ankle: 3, hip: 3, achilles: 2 } },
};

/** Exercices de renfo maison / HYROX. */
export const EXERCISES = {
  'burpees-sauts': { label: 'Burpees sauts longs', muscles: { quadriceps: 3, gluteal: 3, chest_muscles: 2, deltoid: 2, upper_arm_muscles: 2, abdominal_muscles: 2, calf: 2, hamstrings: 1, pelvic_floor: 1, diaphragm: 2, intercostals: 2 }, organs: { heart: 3, lungs: 3, airways: 2 }, joints: { knee: 2, patellar: 3, ankle: 2, achilles: 2, shoulder: 2, wrist: 2 } },
  'fentes-lestees': { label: 'Fentes marchées lestées', muscles: { quadriceps: 3, gluteal: 3, adductors: 2, hamstrings: 2, calf: 1, abdominal_muscles: 1, back_muscles: 1, iliopsoas: 1 }, organs: { heart: 2, lungs: 1 }, joints: { knee: 3, patellar: 2, hip: 2, ankle: 1 } },
  'wall-ball': { label: 'Wall ball maison', muscles: { quadriceps: 3, gluteal: 3, deltoid: 3, upper_arm_muscles: 2, trapezius: 2, abdominal_muscles: 2, rotator_cuff: 1, back_muscles: 1, calf: 1, diaphragm: 2 }, organs: { heart: 3, lungs: 2, airways: 2 }, joints: { knee: 2, shoulder: 3, hip: 2, elbow: 1 } },
  'farmer-carry': { label: 'Farmer carry', muscles: { forearm_muscles: 3, hand_muscles: 3, trapezius: 3, abdominal_muscles: 2, back_muscles: 2, shoulder_muscles: 2, gluteal: 1, calf: 1, quadriceps: 1, neck_muscles: 1 }, organs: { heart: 2, lungs: 1 }, joints: { wrist: 3, shoulder: 2, hip: 1, ankle: 1 } },
};

/** Type d'effort d'une séance de course, d'après son titre et ses étapes. */
export function runKind(s) {
  if (s.race || s.test) return s.test === 'vma' ? 'vma' : 'race';
  const t = `${s.title} ${s.detail ?? ''}`;
  if (/côte/i.test(t)) return 'cotes';
  if (/seuil/i.test(t)) return 'seuil';
  if (/allure|rappel/i.test(t)) return 'allure';
  if (/fartlek|30\/30|× (400|800|1 000)|VMA|accél|lignes droites/i.test(t) && !/^Footing/i.test(s.title)) return 'vma';
  if (/sortie longue/i.test(t)) return 'long';
  return 'easy';
}

/** Ce que travaille une séance : { label, why, muscles, organs, joints } (valeurs 1 à 3). */
export function bodyLoad(session) {
  if (session.sport === 'run') return PROFILES[runKind(session)];
  if (session.sport === 'foot') return PROFILES.foot;
  if (session.sport === 'hyrox') {
    return { label: 'HYROX', why: '8 km de course entrecoupés de 8 ateliers (traîneau, rameur, fentes, wall balls, farmer carry…) : tout le corps travaille.',
      ...merge(PROFILES.allure, ...Object.values(EXERCISES), { muscles: { upper_arm_muscles: 2, back_muscles: 2, forearm_muscles: 3 }, organs: { heart: 3, lungs: 3 } }) };
  }
  if (session.sport === 'muscu') {
    const exs = (session.exercises ?? []).map(e => EXERCISES[e.id]).filter(Boolean);
    return { label: session.title, why: 'Un circuit pour tout le corps : jambes plus solides dans les côtes, gainage pour garder ta posture en fin de course, poigne et épaules pour le HYROX.', ...merge(...exs) };
  }
  return null;
}

/** Les structures triées par niveau, pour un résumé texte. */
export function topMuscles(load, n = 4) {
  return Object.entries(load?.muscles ?? {}).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => ({ key: k, level: v, name: MUSCLES[k]?.name ?? k }));
}

/** Fiche d'une structure : clé du modèle (avec _l / _r éventuel) → { kind, key, name, ... }. */
export function infoFor(rawKey) {
  const key = rawKey.replace(/_(l|r)$/, '');
  if (MUSCLES[key]) return { kind: 'muscle', key, ...MUSCLES[key] };
  if (key === 'lung' || key === 'lungs') return { kind: 'organ', key: 'lungs', ...ORGANS.lungs };
  if (key === 'bronchi' || key === 'trachea') return { kind: 'organ', key: 'airways', ...ORGANS.airways };
  if (ORGANS[key]) return { kind: 'organ', key, ...ORGANS[key] };
  if (JOINTS[key]) return { kind: 'joint', key, ...JOINTS[key] };
  return null;
}

/** Niveau d'une structure dans une séance. */
export function levelOf(load, info) {
  if (!load || !info) return 0;
  const part = { muscle: 'muscles', organ: 'organs', joint: 'joints' }[info.kind];
  return load[part]?.[info.key] ?? 0;
}

/** Articulations et tendons : positions dans le modèle (mètres, y vers le haut, l'avant vers +z). */
export const JOINT_ANCHORS = {
  ankle_l: [0.0877, 0.0658, -0.0368], ankle_r: [-0.0867, 0.0658, -0.0374],
  knee_l: [0.0765, 0.4495, -0.025], knee_r: [-0.074, 0.4496, -0.025],
  hip_l: [0.0966, 0.8944, -0.024], hip_r: [-0.0948, 0.8943, -0.0244],
  shoulder_l: [0.1669, 1.3958, -0.0212], shoulder_r: [-0.1648, 1.394, -0.0181],
  elbow_l: [0.2106, 1.1238, -0.0315], elbow_r: [-0.2098, 1.1239, -0.0319],
  wrist_l: [0.2519, 0.8912, 0.0137], wrist_r: [-0.2533, 0.8911, 0.014],
  achilles_l: [0.085, 0.13, -0.085], achilles_r: [-0.084, 0.13, -0.085],
  patellar_l: [0.075, 0.405, 0.025], patellar_r: [-0.073, 0.405, 0.025],
};

export const BODY_CREDIT = 'Anatomie : BodyParts3D © The Database Center for Life Science (CC BY 4.0), modèle adapté par open-anatomy-3d (CC BY 4.0), simplifié pour HYBRID.';
