// Valores de equilíbrio das dez melhorias, num só lugar. Nada aqui concede
// tropas, ouro ou recompensa por conta própria: os sistemas consultam estes
// números e continuam pagando com os recursos reais do reino.

// 1. Marchas militares do rei
export const MARCHA = {
  avaliar: 15, // o rei reavalia o plano a cada N s
  preparo: 20, // contagem entre o aviso e a partida
  guarnicao: 3, // soldados que sempre ficam na praça
  guarnicaoAmeaca: 5, // com rival avistado perto da praça
  minimo: 3, // menos que isso não vale uma marcha
  maximo: 8,
  intervalo: 70, // descanso entre o fim de uma marcha e o próximo aviso
  duracao: 110, // prazo máximo de uma marcha ofensiva depois da partida
  chegada: 12, // raio em que o grupo é considerado no destino
  inicio: 200, // nenhuma marcha antes desse tempo de partida
  estoqueMinimo: 45, // alimento mínimo para sustentar a saída
};

// 2. Escolta tática
export const ESCOLTA = {
  segurar: 0.38, // s para abrir o menu radial
  centro: 0.3, // fração do raio que cancela ao soltar no centro
  interceptar: 10, // Proteger: ameaças a até N m do herói
  coleira: 14, // Proteger: não persegue além disso do herói
  manter: 9, // Manter posição: raio da área
  focoAlcance: 26,
  emboscadaBusca: 34, // capim aceito a até N m do herói
  recuoSeguro: 18, // distância de segurança de rivais visíveis
  giro: 0.6, // rad por tique: giro máximo da formação em curvas fechadas
  disparo: 22, // Emboscar de novo: ataca o rival visível mais próximo até N m
};

// 3. Heróis adversários
export const HEROI_IA = {
  reacao: [1.25, 0.75, 0.5], // atraso humano por dificuldade (fácil, normal, difícil)
  recuoVida: [0.38, 0.32, 0.27],
  reagrupar: 0.75, // volta ao combate com esta fração de vida
  pontos: true, // gasta pontos de técnica como o jogador
};

// 4. Especializações (nível 7)
export const ESPECIALIZACAO = {
  nivel: 7,
  // Aurel
  saltoRecarga: 0.7,
  saltoPouso: 26,
  cloneVida: 1.6,
  cloneDuracao: 3,
  cloneCura: 6, // PV por segundo a aliados a até 6 m do Duplo
  cloneCuraRaio: 6,
  cloneCuraDano: 0.6, // o Duplo guardião bate mais fraco
  // Nadir
  sepulcroRaio: 2.5,
  sepulcroRecarga: 1.15,
  muralhaParte: 0.4, // fração do Manto repartida
  muralhaRaio: 8,
  muralhaVidaPropria: 0.75,
  carrascoDano: 1.45,
  carrascoJanela: 1.5, // s depois de o alvo sair da prisão
  carrascoBasico: 0.9, // fora da prisão
  // Elara
  tempestadeAlvos: 3,
  tempestadeDano: 0.45,
  tempestadeRaio: 7,
  tempestadeRecarga: 1.2,
  venenoSaltos: 2,
  venenoRaio: 5,
  venenoDano: 0.7,
  eletricaCargas: 4,
  eletricaDano: 40,
  eletricaRaio: 4,
  eletricaArco: 0.85, // flechas um pouco mais fracas
};

// 5. Visão e reconhecimento
export const RECONHECIMENTO = {
  batedorCusto: [0, 12, 8, 0], // madeira, alimento, ouro, ferro
  batedorDuracao: 45,
  batedorRecarga: 60,
  batedorAtivos: 1,
  batedorRaio: 30, // detecção ao redor do batedor
  batedorVida: 70,
  segurar: 0.5, // toque longo no minimapa
  torreRaio: 40,
  torreCaptura: 6,
  torreArea: 7,
  memoria: 12, // s que a última posição conhecida dura
};

// 6. Recompensa pela cabeça
export const RECOMPENSA = {
  faixas: [
    [7, 150],
    [5, 100],
    [3, 50],
  ],
  janela: 12, // s de participação recente
  raioParticipacao: 28,
  repeticao: 90, // s: mortes repetidas do mesmo herói pelo mesmo matador não reiniciam a sequência
};

// 7. Varkor e o Coração
export const VARKOR = {
  bolsa: 150,
  parteDano: 0.8,
  coracaoRaio: 8,
  coracaoTempo: 6,
  bonus: 90,
  cercoCoracao: 0.6,
  aviso: 35,
  furia: 0.4,
  // Segundo despertar: as asas varrem uma faixa e as escamas endurecem.
  segundo: { asaRaio: 9, asaDano: 26, asaRecarga: 11, aviso: 1.25, escamas: 0.85 },
  ajudaRei: 24, // raio para o rei pedir ajuda na disputa
};

// 8. Retorno voluntário
export const RETORNO = {
  canal: 6,
  cura: 12, // PV/s na praça
  curaRaio: 16,
  seguro: 4, // s sem dano antes da cura rápida
};

// 9. Renascimento por nível
export const RENASCIMENTO = [
  [3, 15],
  [6, 20],
  [9, 25],
  [12, 35],
  [15, 45],
];
export const respawnTime = (lvl) =>
  (RENASCIMENTO.find(([max]) => lvl <= max) || RENASCIMENTO.at(-1))[1];

// 10. Carreira
export const CARREIRA = {
  versao: 1,
  chave: "tres-coroas-carreira",
  titulos: [
    ["Escudeiro", 0],
    ["Cavaleiro", 300],
    ["Capitão", 900],
    ["General", 2000],
    ["Marechal", 3800],
    ["Senhor da Guerra", 6500],
    ["Lenda Imperial", 10500],
  ],
  pontos: {
    abate: 4,
    heroi: 18,
    assistencia: 3,
    edificio: 10,
    expedicao: 12,
    varkor: 30,
    coracao: 25,
    defesa: 20,
    vitoria: 120,
    derrota: 25,
    minutoAtivo: 2,
  },
  ativoMinimo: 0.25, // fração da partida em combate para valer "participação"
};
