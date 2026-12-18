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
    jovem: { nome:"Lobo cinzento",modelo:"wolf",golpe:"bite",vida:105,dano:12,escala:1.13,xp:25,ouro:18,alerta:10,nucleo:6,aviso:1.25,limite:16,velocidade:6.3,alcance:3.2,preparo:.5,pausa:1 },
    javali: { nome:"Javali de ferro",modelo:"boar",golpe:"bite",vida:165,dano:18,escala:1.65,xp:35,ouro:32,alerta:14,nucleo:9,aviso:.5,limite:21,velocidade:4.9,alcance:3.3,preparo:.5,pausa:1.25 },
    alfa: { nome:"Urso ancestral",modelo:"bear",golpe:"swipe",vida:280,dano:34,escala:1.86,xp:65,ouro:60,alerta:18,nucleo:18,aviso:0,limite:25,velocidade:5.6,alcance:4.5,preparo:.75,pausa:1.25 },
    guardiao: { nome:"Golem de âmbar",modelo:"golem",golpe:"slam",vida:320,dano:44,escala:1.62,xp:85,ouro:80,alerta:20,nucleo:20,aviso:0,limite:26,velocidade:3.65,alcance:5.4,preparo:1,pausa:1.5 },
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
    [1, 50], // Com uma vida por herói, só há dois rivais. Faixas altas ficam para saves antigos.
  ],
  janela: 12, // s de participação recente
  ultimoGolpe: 0.6, // parte do último golpe; o resto pelo dano recente
  raioParticipacao: 28,
  repeticao: 90, // s: mortes repetidas do mesmo herói pelo mesmo matador não reiniciam a sequência
};

// 7. Varkor e o Coração
export const VARKOR = {
  bolsa: 150,
  xp: 95, ouro: 105, alerta: 23,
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
    { id: "valdoria", nome: "Queda de Valdória", desc: "Vença a guerra imperial do Capítulo 2", meta: 1, conta: "imperio", cosmetico: "Moldura da águia" },
  ],
};

// Companhia Negra. Segundos de jogo e limites para o bando inteiro.
export const PIRATAS = {
  paz: 300, aviso: 25, intervalo: 480, prazo: 75,
  producao: 600, estoque: 350, reserva: 120,
  fracao: 0.09, limite: 90, saque: 4, pausa: 5,
  vida: 82, dano: 6, ida: 4.8, fuga: 3.6,
};

// Somente heróis reais carregam estas pedras. A bolsa é da partida.
export const GEMAS = {
  coleta: 2.7,
  entrega: 7,
  retorno: 240,
  queda: 1,
  tipos: [
    {
      nome: "Esmeralda",
      cor: "#43edac",
      renda: [80, 140, 0, 0],
      bonus: "+140 alimento · +80 madeira",
    },
    {
      nome: "Rubi",
      cor: "#ff5268",
      renda: [0, 0, 80, 90],
      bonus: "+90 ferro · +80 ouro",
    },
    {
      nome: "Diamante",
      cor: "#80dfff",
      renda: [0, 0, 180, 0],
      reparo: 250,
      bonus: "+180 ouro · até +250 PV no Salão",
    },
  ],
};
export const REGENERACAO = { espera: 7, taxa: 0.0125 };

// 1.17 • Recuperação espontânea das tropas (fora de combate).
// espera: segundos sem perder vida; taxa: fração da vida máxima por segundo.
export const RECUPERACAO = {
  sw: { espera: 12, taxa: 0.008 }, // infantaria (espadachim)
  sp: { espera: 12, taxa: 0.008 }, // lanceiro
  ar: { espera: 12, taxa: 0.007 }, // arqueiro
  lc: { espera: 15, taxa: 0.007 }, // cavalaria leve
  ha: { espera: 15, taxa: 0.007 }, // cavalaria arqueira
  hc: { espera: 15, taxa: 0.006 }, // cavalaria pesada
  // Perto do próprio Salão Real (a partir do portão): recuperação dobrada.
  salao: { raio: 30, fator: 2 },
};

// 1.17 • Equipamento do herói em seis espaços (um item ativo por espaço).
// Atributos em pontos percentuais, exceto vida (PV):
//   dano (ataque básico) · defesa (dano recebido) · vel (velocidade)
//   vida · tecnica (dano de técnica) · escolta (dano da escolta)
//   recarga (tempo de recarga) · alcance / raio (das técnicas)
// modelo: arquivo em public/equipamentos/; tom: variante de material.
export const RARIDADES = {
  comum: { nome: "Comum", cor: "#a9b2bc", ordem: 0 },
  raro: { nome: "Raro", cor: "#4f9bff", ordem: 1 },
  epico: { nome: "Épico", cor: "#b77dff", ordem: 2 },
  lendario: { nome: "Lendário", cor: "#ffc24a", ordem: 3 },
  // 1.20 • Presentes do rei (recompensa da campanha): não se compram nem vendem.
  real: { nome: "Presente do rei", cor: "#ff7a4e", ordem: 4 },
};
export const ESPACOS = [
  { id: "arma", nome: "Arma", icone: "battle", papel: "Dano" },
  { id: "armadura", nome: "Armadura", icone: "shield", papel: "Defesa" },
  { id: "botas", nome: "Botas", icone: "boots", papel: "Velocidade" },
  { id: "elmo", nome: "Elmo", icone: "helmet", papel: "Vida" },
  { id: "amuleto", nome: "Amuleto", icone: "heal", papel: "Técnicas" },
  { id: "anel", nome: "Anel", icone: "storm", papel: "Recarga e área" },
];
export const EQUIPAMENTOS = {
  espada_guarda: { espaco: "arma", nome: "Espada da guarda", preco: 40, raridade: "comum", dano: 10, modelo: "espada_guarda_medieval", tom: "ferro" },
  espada_real: { espaco: "arma", nome: "Espada real", preco: 75, raridade: "raro", dano: 20, modelo: "espada_guarda_medieval", tom: "real" },
  sol_imperial: { espaco: "arma", nome: "Sol imperial", preco: 160, raridade: "lendario", dano: 28, tecnica: 6, modelo: "espada_guarda_medieval", tom: "sol" },

  armadura_ferro: { espaco: "armadura", nome: "Armadura de ferro", preco: 50, raridade: "comum", defesa: 8, modelo: "armadura_ferro", tom: "ferro" },
  couraca_ancestral: { espaco: "armadura", nome: "Couraça ancestral", preco: 85, raridade: "raro", defesa: 14, modelo: "armadura_ferro", tom: "real" },
  egide_alvorada: { espaco: "armadura", nome: "Égide da alvorada", preco: 155, raridade: "lendario", defesa: 18, vida: 40, modelo: "armadura_ferro", tom: "sol" },

  botas_marcha: { espaco: "botas", nome: "Botas de marcha", preco: 35, raridade: "comum", vel: 8, modelo: "botas_marcha_couro", tom: "couro" },
  botas_imperiais: { espaco: "botas", nome: "Botas imperiais", preco: 60, raridade: "raro", vel: 15, modelo: "botas_marcha_couro", tom: "couroReal" },
  botas_vento: { espaco: "botas", nome: "Botas do vento", preco: 105, raridade: "epico", vel: 18, defesa: 3, modelo: "botas_marcha_couro", tom: "couroVento" },

  bacinete: { espaco: "elmo", nome: "Bacinete aberto", preco: 40, raridade: "comum", vida: 60, modelo: "elmo_bacinete_aberto", tom: "ferro" },
  elmo_real: { espaco: "elmo", nome: "Elmo real", preco: 75, raridade: "raro", vida: 100, defesa: 4, modelo: "elmo_bacinete_aberto", tom: "real" },

  amuleto_vital: { espaco: "amuleto", nome: "Amuleto vital", preco: 45, raridade: "comum", tecnica: 6, vida: 30, modelo: "amuleto_conquistadores", tom: "ferro" },
  amuleto_elemento: { espaco: "amuleto", nome: "Amuleto do elemento", preco: 70, raridade: "raro", tecnica: 14, modelo: "amuleto_conquistadores", tom: "vento" },
  insignia_conquista: { espaco: "amuleto", nome: "Insígnia da conquista", preco: 80, raridade: "raro", escolta: 15, modelo: "amuleto_conquistadores", tom: "real" },
  medalhao_estandarte: { espaco: "amuleto", nome: "Medalhão do estandarte", preco: 145, raridade: "lendario", tecnica: 14, escolta: 15, modelo: "amuleto_conquistadores", tom: "sol" },

  anel_sinete: { espaco: "anel", nome: "Anel de sinete", preco: 40, raridade: "comum", recarga: 8, modelo: "anel_sinete", tom: "ferro" },
  anel_energia: { espaco: "anel", nome: "Anel de energia", preco: 65, raridade: "raro", recarga: 15, modelo: "anel_sinete", tom: "real" },
  anel_horizonte: { espaco: "anel", nome: "Anel do horizonte", preco: 110, raridade: "epico", recarga: 12, alcance: 12, raio: 10, modelo: "anel_sinete", tom: "vento" },

  // 1.20 • Recompensas da primeira conquista (uma, escolhida na cerimônia).
  // Valor parecido com um item raro/lendário, cada uma num papel diferente.
  // ouro: % a mais no ouro pessoal ganho.
  guarda_imperial: { espaco: "armadura", nome: "Armadura da Guarda Imperial", preco: 0, raridade: "real", real: true, defesa: 6, vida: 20, escolta: 5, modelo: "armadura_guarda_imperial", tom: "ferro" },
  amuleto_conquistadores: { espaco: "amuleto", nome: "Amuleto dos Conquistadores", preco: 0, raridade: "real", real: true, tecnica: 8, ouro: 15, modelo: "amuleto_conquistadores", tom: "conquista" },
  coroa_comandante: { espaco: "elmo", nome: "Coroa do Comandante", preco: 0, raridade: "real", real: true, vida: 40, escolta: 8, modelo: "coroa_comandante", tom: "ferro" },
};
// Venda: fração do preço devolvida. Itens antigos (mochila de 6) → novos espaços.
export const LOJA = {
  revenda: 0.7,
  antigos: [
    ["botas_imperiais"],
    ["espada_real"],
    ["couraca_ancestral"],
    ["anel_energia"],
    ["elmo_real"],
    ["insignia_conquista"],
    ["sol_imperial", "elmo_real"],
    ["egide_alvorada", "anel_energia"],
    ["botas_imperiais", "medalhao_estandarte"],
  ],
};

// 1.18 • Graus das técnicas do Modo Herói (grau 1–5 = pontos investidos 0–4).
// Cada técnica tem alcance de lançamento, raio (ou meia largura, na Investida) e
// dano próprios por grau. O grau 1 é o valor de antes. Joias, equipamentos e o
// nível do herói somam por cima (seals.js). Toque no chão: a técnica vai ao ponto
// escolhido; toque sobre um inimigo (a mira recebe a própria unidade, ou um ponto
// a até `trava` m dela): ela persegue esse alvo. Nunca muda o centro sozinha.
export const GRAUS = {
  trava: 0.6,
  dragao: { alcance: [20, 21.5, 23, 24.5, 26], raio: [3, 3.3, 3.6, 4, 4.4], dano: [44, 50, 56, 63, 70] },
  duplo: { alcance: [0, 0, 0, 0, 0], raio: [0, 0, 0, 0, 0], dano: [15, 17, 19, 21, 23] },
  mao: { alcance: [18, 19.5, 21, 22.5, 24], raio: [2.5, 2.8, 3.2, 3.6, 4], dano: [30, 34, 38, 43, 48] },
  sepulcro: { alcance: [23, 24.5, 26, 27.5, 29], raio: [6, 6.3, 6.7, 7.1, 7.5], dano: [86, 96, 107, 119, 132] },
  investida: { alcance: [12, 13, 14, 15, 16], raio: [1.8, 1.9, 2, 2.1, 2.2], dano: [42, 47, 53, 59, 66] },
  raio: { alcance: [18, 19.5, 21, 22.5, 24], raio: [6, 6.4, 6.8, 7.3, 7.8], dano: [94, 105, 117, 130, 144] },
  // Lançado no chão (sem alvo): fração do dano em cada inimigo da área.
  chao: { dragao: 0.85, mao: 0.8 },
};

// 1.19 • Acampamentos militares. O herói pede ao rei; o rei avalia e manda
// um destacamento que caminha até o local e constrói. Custos em
// [madeira, alimento, ouro, ferro], tirados do estoque do reino.
export const ACAMPAMENTO = {
  custo: [90, 40, 40, 10],
  reconstrucao: 0.5, // fração do custo para reerguer sobre as ruínas
  max: 2, // acampamentos simultâneos (de pé ou em obra) por reino
  destacamento: 4, // soldados enviados para construir (ficam de guarda)
  minimo: 3, // menos que isso o rei recusa
  guarnicao: 6, // vagas: 2 arqueiros na torre de vigia + 4 de guarda
  vigias: 2, // arqueiros no alto da torre
  obra: 30, // s de obra com um soldado; cada ajudante +50% (até 3)
  ajudante: 0.5,
  raioObra: 6, // m do núcleo para ajudar na obra
  vida: 650,
  distancia: { min: 40, max: 175 }, // m da aldeia
  rival: 75, // m mínimos até o Salão rival
  entre: 45, // m mínimos entre dois acampamentos do mesmo reino
  inclinacao: 1.8, // m de desnível máximo dentro da área
  area: { w: 17, d: 15 }, // m: área ocupada pelo conjunto (tendas, paliçada)
  raio: 15, // m: área de descanso (recuperação acelerada)
  curaTropas: 2, // +100% na recuperação dos soldados próximos
  curaHeroi: 1.5, // +50% na recuperação do herói próximo
  alcanceArqueiro: 1.35, // +35% no alcance dos arqueiros da torre de vigia
  visaoTorre: 1.4, // +40% no campo de visão da torre de vigia
  guarda: 16, // m: guardas defendem dentro deste raio e voltam ao posto
  reforco: 2, // guardas que ficam no acampamento quando o rei manda reforços
  ia: { inicio: 300, max: [1, 1, 2], distancia: 72, exercito: 6, folga: 60, ataque: 50 },
};

// 1.20 • Campanha imperial. Capítulo 1 = a ilha das Três Coroas (mapa atual);
// vencer com o herói desbloqueia para sempre a região seguinte e a escolha de
// uma recompensa (uma única vez). Derrotas não apagam nada.
export const CAMPANHA = {
  regioes: [
    { id: "coroas", nome: "Ilha das Três Coroas", capitulo: 1 },
    { id: "valdoria", nome: "Império de Valdória", capitulo: 2, jogavel: true },
  ],
  recompensas: ["guarda_imperial", "amuleto_conquistadores", "coroa_comandante"],
  // Uma linha por recompensa, na cerimônia.
  lema: {
    guarda_imperial: "Aguenta a linha de frente",
    amuleto_conquistadores: "Técnicas fortes e mais ouro",
    coroa_comandante: "Sua escolta luta melhor",
  },
  historico: 30,
  // 2.0 • Vitória no Capítulo 2: pontos extras da carreira e a técnica nova.
  vitoriaImperial: 200,
};

// 1.20 • Ocupação da ilha depois da vitória: o Salão e o quartel de cada reino
// derrotado viram bases militares do vencedor; casas, oficinas e campos passam
// a ser dele; nossos trabalhadores ocupam as minas (até `porMina` em cada uma).
// O tributo da ilha (por minuto) vai para a guerra do Capítulo 2.
export const OCUPACAO = {
  bases: ["salao", "quartel"],
  porMina: 2,
  // [madeira, alimento, ouro, ferro] por minuto, por local ocupado com trabalhadores.
  tributo: { ouro: [0, 0, 6, 0], ferro: [0, 0, 0, 6], madeira: [8, 0, 0, 0], lavoura: [0, 8, 0, 0] },
};

// 2.0 • Capítulo 2: a Guerra Imperial em Valdória (src/valdoria.js).
// O jogador controla só o herói; o rei conduz o nosso exército e o império
// reage. A guerra avança por fases ligadas ao que acontece no mapa.
export const GUERRA = {
  fases: ["Chegada", "Campos exteriores", "Avanço imperial", "Entrada na cidade", "Conquista imperial"],
  chegada: 40, // s de chegada antes das primeiras saídas
  // Pontos de controle fora da cidade (planície e os dois povoados).
  pontos: { raio: 18, posse: 18 }, // s com tropas sem rivais para tomar
  avanco: { pontos: 2, tempo: 480 }, // fase 3: dois pontos ou o relógio
  legiao: {
    intervalo: [72, 64, 56], // s entre saídas por dificuldade
    tamanho: [6, 7, 7],
    limite: [16, 19, 22], // soldados imperiais fora das muralhas
    tipos: ["sp", "sw", "ar", "sw", "sp", "lc", "ar", "hc"],
  },
  guarnicao: 24, // defensores dentro da cidade no início (patrulham ruas e portões)
  guardasPovoado: 6, // guardas que rondam cada povoado
  // O grande exército que o rei enviou (chega com o herói).
  exercito: [
    ...["sw", "sw", "sw", "sw", "sw", "sw", "sw", "sp", "sp", "sp", "sp", "sp", "sp"],
    ...["ar", "ar", "ar", "ar", "ar", "ar", "lc", "lc", "lc", "lc", "hc", "hc", "hc", "ha", "ha", "ha", "ar"],
  ], // 30 soldados
  reforcoGuarnicao: { intervalo: 120, maximo: 28, brecha: 1.5 }, // brecha: intervalo ×1,5 com a muralha aberta
  vida: { salao: 6000, portao: 3200, torre: 900, quartel: 900, estabulo: 800, ferreiro: 700, casa: 450 },
  cerco: {
    catapultas: 3,
    vida: 760,
    velocidade: 2.4,
    alcance: 44,
    distancia: 36, // m do portão onde a catapulta arma
    dano: 140, // por pedra no portão (as torres recebem 60%)
    cadencia: 8, // s entre pedras
    palacio: 0.5, // fração do dano de uma pedra no palácio
    ataque: 16, // dano por segundo de cada soldado imperial colado nela
    reposicao: 140, // s até o rei mandar outra catapulta perdida
  },
  reforcos: { intervalo: 70, tamanho: 8, tipos: ["sw", "ar", "sp", "lc", "sw", "ar", "hc", "sp"], cerco: { intervalo: 70, tamanho: 10 }, limite: 60 },
  // Tributo da ilha conquistada (por minuto) e nível inicial do herói.
  heroi: { xpInicial: 90 },
  defesaHeroi: 0.8, // dano recebido pelo herói do jogador na guerra
  ferido: 0.3, // vida do herói para o aviso "Recue e se cure!"
  torreHeroi: 0.5, // dano das torres da muralha no herói (elas miram a tropa)
  recue: 0.5, // vida do herói sob fogo das torres para o aviso de recuar
  exercitoRei: 45, // soldados que o rei mantém em campanha (fora das torres)
  reservaCivis: 6, // civis mínimos antes de recrutar no acampamento de guerra
  voluntarios: 1.5, // ritmo de novos civis no acampamento de guerra
  tendas: 40, // vagas extras de população do rei no acampamento de guerra
  guarda: 4, // soldados que ficam no acampamento quando há ameaça
  escoltaMinima: 4, // soldados junto da catapulta para ela marchar
  esperaEscolta: 50, // s no máximo esperando a escolta
  // Catapultas de apoio pedidas na escolta do herói (só na guerra).
  // Acampamentos de guerra: bases avançadas a caminho das muralhas. O rei
  // paga menos, aceita longe da aldeia e manda os soldados mais perto.
  acampamento: {
    custo: [70, 40, 0, 0],
    distancia: { min: 40, max: 300 }, // m da aldeia
    muralha: 45, // m mínimos até a muralha (fora do alcance das torres)
    ponto: 165, // m do portão: onde o rei sugere a base avançada (atrás da Planície)
    lado: 16, // m para o lado da estrada (a coluna e o exército passam livres)
    reenvio: 15, // s: obra sem ninguém vivo recebe novo destacamento
  },
  apoio: {
    max: 2,
    vida: 620,
    velocidade: 3.4, // m/s (seguem o herói de perto)
    distancia: 9, // m atrás do herói
    alcance: 38,
    cadencia: 6, // s entre pedras
    voo: 1.6, // s da pedra no ar
    danoEdificio: 110,
    danoTropa: 60, // em área, na queda
    raio: 3.6,
    reposicao: 90, // s até o rei mandar outra
  },
  // Ataque à cidade em onda: o exército junta diante da brecha e entra junto.
  onda: { minimo: 12, espera: 60, recuo: 3, raio: 18 },
  missoes: {
    intervalo: 22, // s entre ofertas
    prazo: 120, // s para cumprir (depois some sem castigo)
    socorro: { ouro: 40, xp: 30 },
    acampamento: { ouro: 30, xp: 20 },
    reforcos: { ouro: 35, xp: 25 },
    povoado: { recursos: [60, 60, 40, 20], ouro: 30, xp: 30 },
    criatura: { ouro: 30, xp: 30, bonus: 0.12, duracao: 150 },
    joia: { ouro: 60, xp: 30 },
    vitoria: { ouro: 50, xp: 25 },
    coluna: { ouro: 50, xp: 40 },
  },
};

// 2.0 • Corte da Lua Cheia — técnica de ataque liberada ao vencer o Capítulo 2.
// O herói vira um corpo de água e avança (não sofre dano no avanço),
// atravessa os inimigos no caminho e termina com um cutelo de água gigante:
// corte em meia-lua de 120° que empurra e deixa os alvos Encharcados (mais
// lentos e mais frágeis ao corte). Cada inimigo atingido cura o herói.
// Graus 1–5 (pontos do herói + ouro pessoal, como as outras técnicas).
export const LUA = {
  nome: "Corte da Lua Cheia",
  rotulo: "Lua",
  recarga: [14, 13.2, 12.4, 11.6, 10.8],
  preparo: 0.25, // s de carga antes do avanço
  velocidade: 30, // m/s do corpo de água
  corte: 0.25, // s entre chegar e o golpe
  alcance: [10, 11, 12, 13, 14],
  raio: [4.5, 5, 5.5, 6, 6.5],
  dano: [62, 70, 79, 89, 100],
  travessia: [16, 18, 21, 24, 27], // dano em quem é atravessado
  largura: 1.6, // m de cada lado do caminho
  cura: [6, 7, 8, 9, 10], // PV por inimigo atingido
  curaMax: 6, // inimigos que contam para a cura
  arco: 120, // graus do corte
  empurrao: 3, // m
  atordoa: 0.35, // s depois do empurrão
  encharcado: 3, // s
  lentidao: 0.3, // −30% de velocidade
  fragil: 1.15, // dano do corte em quem já está Encharcado
  niveis: [1, 6, 8, 10, 12], // nível do herói para cada grau
};

// 2.1 • Combate de Lâmina: só o herói controlado pelo jogador (rivais e
// soldados seguem as regras antigas). Cadeia de 3 cortes rápida, arranque até
// o alvo, recuo do golpe, série de acertos, esquiva com cargas e esquiva
// perfeita, aparar que desequilibra e impacto (pausa curta e câmera lenta).
export const LAMINA = {
  cadencia: [0.55, 0.55, 0.85], // s até o próximo corte (antes 1,25 s cada)
  contato: [0.12, 0.1, 0.2], // s mínimos de preparação; acerta no passo seguinte da simulação (antes 0,25–0,5)
  dano: [0.5, 0.5, 0.85], // × dano do corte antigo (o 3º ainda leva o ×1,25 do golpe final)
  janela: 1.1, // s depois do corte para emendar o próximo da cadeia
  arranque: 2.2, // × velocidade ao fechar a distância até o alvo
  arranqueAte: 6, // m: perto assim do alvo, o herói arranca
  recuo: [0.45, 0.45, 2.0], // m que cada corte empurra o inimigo
  recuoHeroi: 0.5, // fração do recuo num herói rival
  atordoa: 0.6, // s desequilibrado pelo 3º corte ou contra-golpe (soldados)
  atordoaHeroi: 0.3, // s num herói rival
  serie: {
    janela: 2.6, // s sem acertar e a série zera
    titulos: [
      [10, "Feroz!"],
      [20, "Implacável!"],
      [35, "Lendário!"],
    ],
  },
  esquiva: {
    cargas: 2,
    recarga: 2.6, // s por carga, uma de cada vez
    duracao: 0.26, // s do deslocamento (antes 0,32)
    distancia: 5.5, // m (antes 5)
    perfeita: 0.35, // s: golpe inimigo que chegaria até aqui = esquiva perfeita
    contra: 1.2, // s para usar o contra-golpe depois da esquiva perfeita
  },
  aparar: {
    atordoa: 1.0, // s: atacante aparado fica desequilibrado
    empurra: 1.6, // m que o atacante aparado recua
    escudo: 0.6, // m que o atacante recua ao bater na guarda erguida
  },
  impacto: {
    pausa: 0.05, // s de pausa ao acertar (só a tela)
    pausaFinal: 0.1, // no 3º corte e no contra-golpe
    lento: 0.35, // ritmo da câmera lenta (esquiva perfeita, aparar)
    lentoDur: 0.45, // s reais de câmera lenta
  },
};
