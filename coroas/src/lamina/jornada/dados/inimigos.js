// Inimigos da jornada (Floresta dos Antigos). Mesmo formato de FOES em sim.js:
//   ataques: clip, dur (total), hit (impacto), dmg, range, arc (graus), lunge (avanço), chain (encadeia),
//   red (imbloqueável: brilho vermelho), knock (derruba), low (rasteiro: pule por cima), weight (peso no sorteio).
// Cada tipo tem visual próprio (modelo base + tinta + traje do kit `trajes.js`) e um jeito de lutar:
//   bandido — afoito, golpes largos, recua pouco;
//   lanceiro bandido / ashigaru — mantêm a distância com a lança, estocada vermelha;
//   arqueiro — fica longe e atira (flecha telegrafada: defender, aparar no tempo ou esquivar);
//   shinobi — rápido, joga kunai e some na fumaça para reaparecer nas costas;
//   brutamontes — clava (kanabo), não se abala com cortes leves, derruba;
//   samurai — guarda alta, responde (riposte) e estoca;
//   ronin (mini chefe) — combos encadeados, estocada vermelha e rasteira;
//   monge guerreiro (mini chefe) — naginata em arcos largos, giro rasteiro vermelho;
//   mestre ancestral (mini chefe) — espírito: some e reaparece, lâmina fantasma à distância;
//   comandante Kurogane (mini chefe) — armadura pesada, golpe no chão em área, chama reforços.

export const INIMIGOS = {
  bandido: {
    name: 'Bandido', model: 'espadachim', traje: 'bandido', hp: 62, posture: 55, radius: 0.45, run: 4.6, walk: 1.9, regen: 12, scale: 0.98,
    guard: 0.18, evade: 0.12, riposte: 0.15, armor: 0, flinch: true, souls: 2,
    tint: { primary: '#5b4a36', secondary: '#2a2420', skin: '#c99772', hair: '#1c1612' },
    attacks: [
      { clip: 'swAttackH', dur: 1.0, hit: 0.55, dmg: 13, range: 2.3, arc: 120, lunge: 1.2, chain: 1 },
      { clip: 'swAttackV', dur: 0.95, hit: 0.5, dmg: 14, range: 2.2, arc: 70, lunge: 1.0 },
      { clip: 'blKick', dur: 0.9, hit: 0.42, dmg: 6, range: 1.6, arc: 70, lunge: 0.8, weight: 0.35, knock: false, post: 30 },
    ],
  },
  lanceiroBandido: {
    name: 'Lanceiro Bandido', model: 'lanceiro', traje: 'lanceiroBandido', view: 'sp', hp: 58, posture: 55, radius: 0.45, run: 4.4, walk: 1.8, regen: 12, scale: 1,
    guard: 0.12, evade: 0.42, riposte: 0.25, armor: 0, flinch: true, souls: 2,
    tint: { primary: '#6a5a3e', secondary: '#3a2c22', skin: '#c08c66' },
    attacks: [
      { clip: 'spThrust', dur: 1.1, hit: 0.66, dmg: 14, range: 3.3, arc: 40, lunge: 1.4 },
      { clip: 'spThrust', dur: 1.35, hit: 0.9, dmg: 24, range: 3.8, arc: 36, lunge: 2.4, red: true, weight: 0.3 },
    ],
  },
  ashigaru: {
    name: 'Ashigaru', model: 'lanceiro', traje: 'ashigaru', view: 'sp', hp: 72, posture: 70, radius: 0.45, run: 4.2, walk: 1.7, regen: 14, scale: 1,
    guard: 0.3, evade: 0.3, riposte: 0.3, armor: 0, flinch: true, souls: 3,
    tint: { primary: '#2d2f3a', secondary: '#7a1f1a', skin: '#c99772' },
    attacks: [
      { clip: 'spThrust', dur: 1.0, hit: 0.6, dmg: 15, range: 3.4, arc: 40, lunge: 1.2, chain: 1 },
      { clip: 'spThrust', dur: 0.95, hit: 0.55, dmg: 13, range: 3.4, arc: 44, lunge: 0.9 },
      { clip: 'spThrust', dur: 1.4, hit: 0.95, dmg: 26, range: 4.0, arc: 34, lunge: 2.8, red: true, weight: 0.3 },
    ],
  },
  arqueiro: {
    name: 'Arqueiro', model: 'arqueiro', traje: 'arqueiro', brain: 'arqueiroJ', hp: 46, posture: 40, radius: 0.42, run: 4.4, walk: 1.9, regen: 12, scale: 0.98,
    guard: 0, evade: 0.45, riposte: 0, armor: 0, flinch: true, souls: 2,
    tint: { primary: '#3c4636', secondary: '#5a3a22', skin: '#c99772' },
    tiro: { mira: 0.95, brilho: 0.4, vel: 30, dmg: 15, dist: [9, 17], cd: [1.8, 3.2], alcance: 32 },
    attacks: [
      { clip: 'blKick', dur: 0.85, hit: 0.4, dmg: 7, range: 1.6, arc: 80, lunge: 0.6 },
      { clip: 'swAttackH', dur: 0.95, hit: 0.5, dmg: 9, range: 1.9, arc: 100, lunge: 0.6 },
    ],
  },
  shinobi: {
    name: 'Shinobi', model: 'espadachim', traje: 'shinobi', brain: 'shinobi', hp: 52, posture: 45, radius: 0.42, run: 6.2, walk: 2.6, regen: 18, scale: 0.94,
    guard: 0.15, evade: 0.55, riposte: 0.4, armor: 0, flinch: true, souls: 3,
    tint: { primary: '#15171c', secondary: '#2c2f38', skin: '#b98a66', hair: '#0c0c0e' },
    kunai: { mira: 0.4, vel: 26, dmg: 7, n: 2, abre: 0.12, cd: [2.2, 3.6], dist: [4.5, 14] },
    fumaca: { cd: [5, 8], some: 0.75, atras: 2.0 },
    attacks: [
      { clip: 'swAttackH', dur: 0.72, hit: 0.34, dmg: 10, range: 2.1, arc: 110, lunge: 1.6, chain: 1 },
      { clip: 'blCutL3', dur: 0.7, hit: 0.32, dmg: 10, range: 2.1, arc: 90, lunge: 1.2, chain: 1 },
      { clip: 'swAttackV', dur: 0.75, hit: 0.36, dmg: 12, range: 2.1, arc: 70, lunge: 1.4 },
    ],
  },
  brutamontes: {
    name: 'Brutamontes', model: 'pirata_veterano', traje: 'brutamontes', hp: 240, posture: 170, radius: 0.62, run: 3.5, walk: 1.4, regen: 9, scale: 1.24,
    guard: 0, evade: 0, riposte: 0, armor: 1, flinch: false, souls: 5,
    tint: { primary: '#4a3a2c', secondary: '#2a221c', skin: '#b58260', hair: '#151110' },
    attacks: [
      { clip: 'swAttackV', dur: 1.55, hit: 0.98, dmg: 30, range: 2.9, arc: 100, lunge: 1.0, knock: true },
      { clip: 'swAttackH', dur: 1.7, hit: 1.08, dmg: 32, range: 3.4, arc: 210, lunge: 0.6, red: true, knock: true, low: true, weight: 0.4 },
      { clip: 'blThrust', dur: 1.6, hit: 1.0, dmg: 26, range: 3.6, arc: 50, lunge: 3.6, knock: true, weight: 0.4 },
    ],
  },
  samurai: {
    name: 'Samurai', model: 'cav_leve', traje: 'samurai', hp: 120, posture: 110, radius: 0.47, run: 4.5, walk: 1.8, regen: 16, scale: 1.02,
    guard: 0.55, evade: 0.2, riposte: 0.55, armor: 0.3, flinch: true, souls: 4,
    tint: { primary: '#1d1f26', secondary: '#8a2420', skin: '#c99772', hair: '#111' },
    attacks: [
      { clip: 'swAttackH', dur: 0.9, hit: 0.46, dmg: 16, range: 2.4, arc: 110, lunge: 1.2, chain: 1 },
      { clip: 'swAttackV', dur: 0.88, hit: 0.44, dmg: 17, range: 2.4, arc: 70, lunge: 1.0, chain: 1 },
      { clip: 'blHeavy', dur: 1.15, hit: 0.62, dmg: 24, range: 2.6, arc: 90, lunge: 1.4 },
      { clip: 'blThrust', dur: 1.3, hit: 0.86, dmg: 30, range: 4.6, arc: 40, lunge: 3.6, red: true, weight: 0.35 },
    ],
  },
  // ------------------------------------------------------------------ mini chefes
  ronin: {
    name: 'Ronin da Ponte', model: 'espadachim', traje: 'ronin', hp: 380, posture: 190, radius: 0.47, run: 4.9, walk: 2.0, regen: 15, scale: 1.04,
    guard: 0.5, evade: 0.3, riposte: 0.5, armor: 0.4, flinch: false, boss: true, mini: true, souls: 8,
    tint: { primary: '#463c34', secondary: '#7d6a4c', skin: '#c08c66', hair: '#2a2420' },
    attacks: [
      { clip: 'swAttackH', dur: 0.85, hit: 0.42, dmg: 15, range: 2.5, arc: 110, lunge: 1.3, chain: 1 },
      { clip: 'swAttackV', dur: 0.82, hit: 0.4, dmg: 16, range: 2.4, arc: 80, lunge: 1.0, chain: 1 },
      { clip: 'blCutL3', dur: 0.95, hit: 0.48, dmg: 20, range: 2.6, arc: 120, lunge: 1.5 },
      { clip: 'blThrust', dur: 1.3, hit: 0.86, dmg: 30, range: 5.0, arc: 46, lunge: 4.0, red: true, weight: 0.35 },
      { clip: 'swAttackH', dur: 1.25, hit: 0.78, dmg: 22, range: 2.8, arc: 200, lunge: 0.6, red: true, low: true, knock: true, weight: 0.3 },
    ],
  },
  sohei: {
    name: 'Monge Guardião', model: 'branor', traje: 'sohei', view: 'sp', hp: 460, posture: 230, radius: 0.52, run: 4.2, walk: 1.7, regen: 14, scale: 1.1,
    guard: 0.4, evade: 0.15, riposte: 0.45, armor: 0.6, flinch: false, boss: true, mini: true, souls: 9,
    tint: { primary: '#e2ddd2', secondary: '#7a3a1c', skin: '#b58260', hair: '#111' },
    attacks: [
      { clip: 'blSpin', dur: 1.15, hit: 0.6, dmg: 20, range: 3.6, arc: 250, lunge: 0.5, chain: 1 },
      { clip: 'spThrust', dur: 1.0, hit: 0.58, dmg: 18, range: 4.0, arc: 36, lunge: 1.4, chain: 1 },
      { clip: 'swAttackV', dur: 1.2, hit: 0.7, dmg: 26, range: 3.5, arc: 60, lunge: 1.0, knock: true },
      { clip: 'blSpin', dur: 1.45, hit: 0.92, dmg: 28, range: 3.8, arc: 360, lunge: 0.2, red: true, low: true, knock: true, weight: 0.35 },
    ],
  },
  mestre: {
    name: 'Mestre Ancestral', model: 'espadachim', traje: 'mestre', brain: 'mestre', hp: 420, posture: 200, radius: 0.45, run: 5.4, walk: 2.2, regen: 18, scale: 1.0,
    guard: 0.45, evade: 0.35, riposte: 0.55, armor: 0.4, flinch: false, boss: true, mini: true, souls: 10, fantasma: true,
    tint: { primary: '#8fb6d8', secondary: '#c8dff0', skin: '#b8d4e8', hair: '#e6f0f8' },
    fumaca: { cd: [4.5, 7], some: 0.6, atras: 2.2 },
    onda: { mira: 0.8, vel: 15, dmg: 22, cd: [5, 8], dist: [3.8, 16], largura: 1.3 },
    attacks: [
      { clip: 'swAttackH', dur: 0.8, hit: 0.4, dmg: 16, range: 2.5, arc: 120, lunge: 1.4, chain: 1 },
      { clip: 'blCutL3', dur: 0.8, hit: 0.4, dmg: 16, range: 2.5, arc: 110, lunge: 1.2, chain: 1 },
      { clip: 'swAttackV', dur: 0.9, hit: 0.46, dmg: 20, range: 2.5, arc: 70, lunge: 1.2 },
      { clip: 'blLeapCleave', dur: 1.3, hit: 0.8, dmg: 30, range: 3.0, arc: 70, lunge: 3.2, red: true, knock: true, weight: 0.3 },
    ],
  },
  comandante: {
    name: 'Comandante Kurogane', model: 'cav_pesada', traje: 'comandante', brain: 'comandante', hp: 620, posture: 280, radius: 0.6, run: 3.9, walk: 1.5, regen: 12, scale: 1.18,
    guard: 0.3, evade: 0, riposte: 0.35, armor: 1, flinch: false, boss: true, mini: true, souls: 12,
    tint: { primary: '#1a1a1e', secondary: '#9a7a2a', skin: '#b58260', hair: '#111' },
    golpeChao: { mira: 1.1, raio: 4.6, frente: 1.8, dmg: 34, cd: [6, 9] },
    reforcos: { em: 0.5, tipos: ['ashigaru', 'ashigaru'] },
    attacks: [
      { clip: 'swAttackV', dur: 1.35, hit: 0.84, dmg: 28, range: 3.0, arc: 90, lunge: 1.0, knock: true, chain: 1 },
      { clip: 'swAttackH', dur: 1.3, hit: 0.8, dmg: 26, range: 3.2, arc: 160, lunge: 0.8 },
      { clip: 'blThrust', dur: 1.5, hit: 1.0, dmg: 30, range: 4.2, arc: 46, lunge: 3.2, red: true, knock: true, weight: 0.35 },
    ],
  },
};

/** Nome do mini chefe / chefe para a barra (os comuns usam `name`). */
export const TITULOS = {
  ronin: 'Ronin da Ponte — o andarilho sem mestre',
  sohei: 'Monge Guardião do Templo',
  mestre: 'Mestre Ancestral da Gruta',
  comandante: 'Comandante Kurogane',
  general: 'General Silencioso',
};
