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
  desvio: 3, // rivais vistos perto da praça para desviar uma marcha já em curso (ou o herói rival)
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
  // Aurel · Assassino das Marés: o dragão mira um só alvo.
  assassinoRecarga: 0.7, // × recarga do Dragão d'água
  assassinoIsolado: 1.4, // × dano no alvo sem aliados a 5 m
  isoladoRaio: 5,
  // Aurel · Mestre dos Clones
  clonesDuracao: 3, // s a mais no Duplo
  clonesDano: 1.25,
  clonesCura: 20, // PV em Aurel quando o Duplo surge
  clonesRecargaDragao: 1.2, // perda: Dragão recarrega mais devagar
  // Aurel · Guardião das Águas
  guardiaoRaio: 10,
  guardiaoDefesa: 0.88, // × dano recebido pelos aliados perto de Aurel
  guardiaoBasico: 0.85, // perda: ataques básicos
  // Nadir · Imperador do Deserto
  imperadorRaio: 1.5,
  imperadorPrisao: 0.3,
  imperadorRecargaMao: 3, // perda: s a mais na Mão do deserto
  // Nadir · Muralha de Areia (reparte a proteção com a escolta)
  muralhaRaio: 8,
  muralhaHeroi: 45, // PV de barreira em Nadir quando a Mão agarra
  muralhaEscolta: 25, // PV de barreira em cada soldado perto
  muralhaAlvos: 6,
  muralhaDuracao: 4,
  muralhaBasico: 0.9, // perda
  // Nadir · Carrasco das Dunas
  carrascoDano: 1.3, // × dano contra alvo imobilizado
  carrascoPrende: 0.4, // s a mais na Mão
  // Elara · Senhora da Tempestade
  tempestadeAlvos: 3, // limite de raios secundários por técnica
  tempestadeDano: 0.45,
  tempestadeRaio: 7,
  // Elara · Caçadora Venenosa
  venenoDano: 5, // por segundo
  venenoTiques: 4,
  venenoSaltos: 2,
  venenoRaio: 5,
  venenoCriaturas: 2, // × contra criaturas e guardiões
  venenoAlcance: 12, // perda: arco com 12 m em vez de 14 m
  // Elara · Espadachim Elétrica
  eletricaCargas: 4,
  eletricaDano: 40,
  eletricaRaio: 4,
  eletricaChoque: 0.4,
  eletricaArco: 0.8, // perda: flechas
  arcoAlcance: 14,
};

// Criaturas e zonas ricas (redesenho): o herói evolui caçando. Cada abate de
// criatura dá XP e ouro pessoal ao herói de cada reino que causou dano (com o
// herói a até 28 m). As zonas ricas, guardadas por um guardião, rendem
// recursos ao reino que as liberta até as criaturas voltarem.
export const CRIATURAS = {
  tipos: {
    jovem: { nome: "Lobo jovem", vida: 90, dano: 10, escala: 0.95, xp: 15, ouro: 12 },
    lobo: { nome: "Lobo cinzento", vida: 145, dano: 17, escala: 1.17, xp: 25, ouro: 24 },
    alfa: { nome: "Lobo alfa", vida: 270, dano: 24, escala: 1.5, xp: 45, ouro: 40 },
    guardiao: { nome: "Guardião", vida: 320, dano: 26, escala: 1.6, xp: 50, ouro: 45 },
  },
  retorno: 90, // s até uma toca voltar a ter criatura
  zona: {
    captura: 6, // s ocupando a zona, sem rivais, depois do guardião cair
    raio: 8,
    duracao: 300, // s de posse; depois o guardião volta e a zona fica neutra
    intervalo: 60, // s entre entregas de recursos
    heroiOuro: 15,
    heroiXP: 10,
  },
  // Renda por entrega: madeira, alimento, ouro, ferro.
  zonas: [
    { nome: "Vale Fértil", renda: [30, 40, 0, 0] },
    { nome: "Mina Velha", renda: [0, 0, 35, 0] },
    { nome: "Veio de Ferro", renda: [0, 0, 15, 30] },
  ],
};

// Progressão do herói (redesenho): XP dá nível e pontos; ouro pessoal compra
// equipamento e também paga cada grau de técnica. Guerreiros rivais
// derrubados pelo herói (último golpe) somam Glória: mais dano e mais vida.
export const PROGRESSAO = {
  tecnicaOuro: [30, 55, 85, 120], // ouro do grau 2, 3, 4 e 5 de cada técnica
  soldado: { ouro: 16, apoio: 9, xp: 15 }, // último golpe / ajuda a até 28 m
  heroi: { ouro: 50, apoio: 30, xp: 30 },
  gloria: { passo: 6, dano: 0.03, vida: 10, max: 8 }, // a cada 6 abates
};
export const gloryLevel = (f) =>
  Math.min(
    PROGRESSAO.gloria.max,
    Math.floor((f?.glory || 0) / PROGRESSAO.gloria.passo),
  );

// Conselhos do rei (advice.js): limiares de cada fala curta.
export const CONSELHOS = {
  vida: 0.3, // fração de vida do herói com rival a 18 m
  escortaEspera: 4, // s de escolta pedida sem recursos antes do aviso
  varkorNivel: 3, // só sugere Varkor a partir deste nível
  salaoFraco: 0.45, // fração de vida do Salão rival
  zonaRaio: 110, // m do herói até a zona rica livre
  tocaRaio: 80,
  cacaDe: 40, // s: janela das dicas de caça
  cacaAte: 420,
  torreDe: 300, // s: a partir daqui sugere torre de campo
};

// Torres de defesa: o rei e o herói erguem torres (a da aldeia conta no
// limite). Abrigam soldados de infantaria e arqueiros, ampliam a visão e dão
// alcance longo aos arqueiros lá em cima. Custo: tabela `cost.torre`.
export const TORRES = {
  max: 4, // torres de pé ou em obra por reino
  obra: 18, // s de obra com um construtor (herói ou soldado) por perto
  ajudante: 0.5, // cada construtor extra acelera +50% (até 4 extras)
  raioObra: 7, // m da torre para ajudar na obra
  vagas: 4, // soldados abrigados por torre
  tipos: ["sp", "sw", "ar"], // a cavalaria não sobe
  entrada: 3.5, // m da porta para entrar
  chamado: 45, // m: soldados livres que atendem ao herói
  visao: 72, // raio de visão da torre pronta (a obra vê 13 m)
  alcance: 30, // tiro da própria torre
  dano: 25,
  cadencia: 2, // s entre tiros da torre
  arqueiro: { alcance: 34, recarga: 1.5, dano: 1.15 }, // arqueiro abrigado
  protecao: 0.75, // parte do dano evitada pelos abrigados
  cura: 3, // PV/s dos abrigados
  rival: 75, // m mínimos até o Salão rival para erguer
  ia: { inicio: 240, campo: 2, vagas: 2, distancia: 58 }, // rei: torres de campo
};

// 5. Visão: memória da última posição vista (batedor e torres de observação
// foram retirados no redesenho).
export const RECONHECIMENTO = {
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
  ultimoGolpe: 0.6, // parte do último golpe; o resto pelo dano recente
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
  segundo: {
    asaRaio: 9,
    asaDano: 26,
    asaRecarga: 11,
    aviso: 1.25, // s de anel de aviso antes da varredura
    escamas: 0.85, // dano recebido fora da abertura
    exposto: 1.25, // dano recebido logo após a varredura (contra-jogada)
    exposto_s: 2.5,
  },
  mordida: 0.75, // s entre o aviso da mordida e o fechamento
  retorno: 420, // s entre a captura do Coração e o próximo despertar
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
    criatura: 2, // por criatura abatida com o herói
    zona: 12, // por zona rica libertada
    varkor: 30,
    coracao: 25,
    defesa: 20,
    vitoria: 120,
    derrota: 25,
    minutoAtivo: 2,
  },
  ativoMinimo: 0.25, // fração da partida em combate para valer "participação"
  emboscadaJanela: 12, // s entre o disparo e a primeira baixa inimiga
  minutosMax: 30, // minutos de partida que contam pontos
  // Conquistas: contador da partida, meta e cosmético (só visual).
  conquistas: [
    { id: "dragao", nome: "Matador de Dragões", desc: "Dê o golpe final em Varkor", meta: 10, conta: "varkor", cosmetico: "Moldura de brasas" },
    { id: "coroa", nome: "Ladrão de Coroas", desc: "Tome o Coração depois do golpe final de outro reino", meta: 5, conta: "roubos", cosmetico: "Moldura da coroa roubada" },
    { id: "sombra", nome: "Senhor das Sombras", desc: "Emboscadas com baixa inimiga em até 12 s do disparo", meta: 20, conta: "emboscadas", cosmetico: "Moldura do capim" },
    { id: "muralha", nome: "Protetor do Reino", desc: "Derrube inimigos a até 30 m do seu Salão", meta: 40, conta: "defesas", cosmetico: "Moldura de pedra" },
    { id: "invicto", nome: "Invencível", desc: "Vença sem que seu herói caia", meta: 3, conta: "invicto", cosmetico: "Moldura de luz" },
    { id: "conquista", nome: "Conquistador", desc: "Derrube edifícios inimigos", meta: 50, conta: "edificios", cosmetico: "Moldura do estandarte" },
  ],
};
