class_name Wardrobe
extends RefCounted
## Guarda-roupa do samurai: um traje no corpo e um acessorio em cada lugar.
## Cada peca tem peso e defesa; o peso decide a velocidade, a esquiva e o nado.
## Os corpos vestidos vem de tools/trajes/vestir.py; os acessorios, de Garments.

const DIR := "res://assets/characters/trajes/"
const START := "laca"  # a roupa com que ele nasce (o nome vem do primeiro protagonista, e os jogos salvos usam)
const SLOTS := ["traje", "tronco", "pernas", "cintura", "bracos", "pes", "cabeca", "rosto", "costas", "amuleto"]
const HALVES := ["tronco", "pernas"]  # vestem no lugar do traje inteiro
const LOOSE := ["tronco", "pernas", "cintura", "bracos", "pes"]  # pecas com malha propria
const HALF := {"weight": 1.0, "armor": -0.17}  # a metade do corpo que ficou so de quimono
const EVEN := 12.0  # peso da roupa de sempre: com ele tudo fica como sempre foi
const HEAVY := 24.0  # daqui para cima nao rola e nada mal
const SPEED := Vector2(0.75, 1.15)
const HARM := Vector2(0.4, 1.5)  # menor e maior parte do dano que chega
const FLINCH := 14.0  # com traje pesado, golpe mais fraco que isso nao interrompe o ataque

## armor: parte do dano que some (negativo = recebe mais). weight: peso.
## power: forca dos golpes de mao. stealth: de que distancia o inimigo percebe.
## swim: rapidez no nado. parry: segundos a mais para aparar. coins: moedas dos inimigos.
const WARES := {
	"viajante": {"slot": "traje", "name": "Quimono do viajante", "price": 120, "weight": 2.0, "armor": -0.35, "about": "Só pano entre você e a lâmina. Ninguém corre mais, e ninguém sangra mais."},
	"laca": {"slot": "traje", "name": "Roupa do andarilho", "price": 0, "weight": 12.0, "armor": 0.0, "about": "A que veio com você de longe. Equilibrada em tudo."},
	"general": {"slot": "traje", "name": "Armadura do general", "price": 1400, "weight": 30.0, "armor": 0.48, "helm": "Elmo do general", "about": "Ferro laqueado e ouro. Quem a veste não recua."},

	# as pranchas da Bellavalle (docs/catalogo): cada traje entra quando o modelo chega
	"guarda_cais": {"code": "A01", "slot": "traje", "name": "Guarda do Cais", "price": 240, "weight": 13.0, "armor": 0.08, "helm": "Chapéu de ferro", "about": "Couro rebitado sobre algodão grosso. Cheira a sal e a turno da noite."},
	"sentinela": {"code": "A02", "slot": "traje", "name": "Sentinela", "price": 820, "weight": 25.0, "armor": 0.36, "helm": "Elmo da ponte", "about": "Aço polido com a ponte da vila gravada no peito."},
	"ferro_serra": {"code": "A03", "slot": "traje", "name": "Ferro da Serra", "price": 1500, "weight": 31.0, "armor": 0.5, "helm": "Elmo da serra", "about": "Placas forjadas para o inverno, com pele nos ombros. Nada passa. Nem você."},
	"ronin_chuva": {"code": "A04", "slot": "traje", "name": "Rônin da Chuva", "price": 360, "weight": 14.0, "armor": 0.1, "stealth": 0.88, "helm": "Chapéu do rônin", "about": "Palha contra a chuva, laca velha contra o resto."},
	"garca_indigo": {"code": "A05", "slot": "traje", "name": "Garça de Índigo", "price": 680, "weight": 19.0, "armor": 0.24, "helm": "Kabuto da garça", "about": "Lâminas azuis atadas à mão e uma pena de prata no peito."},
	"laca_carmesim": {"code": "A06", "slot": "traje", "name": "Laca Carmesim", "price": 980, "weight": 22.0, "armor": 0.32, "power": 1.05, "helm": "Kabuto carmesim", "about": "Vermelha para que ninguém veja o que é sangue."},
	"sombra": {"code": "A07", "slot": "traje", "name": "Sombra", "price": 320, "weight": 4.0, "armor": -0.2, "stealth": 0.6, "helm": "Capuz da sombra", "about": "Pano escuro que não faz barulho."},
	"pele_cobra": {"code": "A08", "slot": "traje", "name": "Pele de Cobra", "price": 420, "weight": 9.0, "armor": 0.04, "swim": 1.1, "helm": "Elmo de cobra", "about": "Escama sobre escama. Dobra com o corpo e escorre na água."},
	"cinza_fria": {"code": "A09", "slot": "traje", "name": "Cinza Fria", "price": 300, "weight": 7.0, "armor": -0.08, "parry": 0.04, "helm": "Turbante cinza", "about": "Algodão acolchoado da cor do que sobra da fogueira."},
	"leao": {"code": "A10", "slot": "traje", "name": "Leão de Bellavalle", "price": 2400, "weight": 28.0, "armor": 0.44, "coins": 1.15, "helm": "Elmo do leão", "about": "A armadura dos donos da vila. O leão no peito já viu três cercos."},
	"ametista": {"code": "A11", "slot": "traje", "name": "Véu de Ametista", "price": 2000, "weight": 18.0, "armor": 0.22, "power": 1.12, "helm": "Kabuto de ametista", "about": "A pedra pulsa quando a lâmina acerta."},
	"ebano": {"code": "A12", "slot": "traje", "name": "Raiz de Ébano", "price": 1800, "weight": 16.0, "armor": 0.2, "stealth": 0.82, "helm": "Elmo de raiz", "about": "Madeira que ainda cresce. Na mata, ninguém sabe onde ela acaba."},
	"vigia_rio": {"code": "A13", "slot": "traje", "name": "Vigia do Rio", "price": 420, "weight": 16.0, "armor": 0.16, "swim": 0.9, "helm": "Elmo do vigia", "about": "Malha de ferro sobre linho bordado. Cada família borda o seu losango."},
	"novgorod": {"code": "A14", "slot": "traje", "name": "Guarda de Novgorod", "price": 760, "weight": 20.0, "armor": 0.27, "helm": "Elmo de Novgorod", "about": "Lâminas costuradas com couro, capa verde presa num ombro só."},
	"drujina": {"code": "A15", "slot": "traje", "name": "Drujina Real", "price": 1700, "weight": 27.0, "armor": 0.43, "coins": 1.1, "helm": "Elmo do príncipe", "about": "Escamas de prata da guarda do príncipe. O manto é promessa e alvo."},
	"arqueiro_estepe": {"code": "A16", "slot": "traje", "name": "Arqueiro da Estepe", "price": 340, "weight": 8.0, "armor": 0.0, "stealth": 0.92, "helm": "Gorro de pele", "about": "Algodão amarelo e couro cozido. Feito para virar o corpo na sela."},
	"lobo_inverno": {"code": "A17", "slot": "traje", "name": "Lobo de Inverno", "price": 880, "weight": 23.0, "armor": 0.33, "swim": 0.8, "helm": "Elmo do lobo", "about": "Azul da noite, cravos de latão e a gola de um lobo inteiro."},
	"urso_ferro": {"code": "A18", "slot": "traje", "name": "Urso de Ferro", "price": 1600, "weight": 32.0, "armor": 0.48, "power": 1.08, "helm": "Rosto de ferro", "about": "Quem encontrou o rosto de ferro no nevoeiro não contou a ninguém."},
	"discipulo": {"code": "R04", "slot": "traje", "name": "Discípulo", "price": 180, "weight": 5.0, "armor": -0.18, "parry": 0.05, "about": "A roupa de quem ainda ouve o mestre."},
	"monge_brasa": {"code": "R05", "slot": "traje", "name": "Monge da Brasa", "price": 260, "weight": 3.0, "armor": -0.25, "power": 1.12, "about": "Pano da cor do fogo e punhos que não esfriam."},
	"mestre_vento": {"code": "R06", "slot": "traje", "name": "Mestre do Vento", "price": 480, "weight": 1.0, "armor": -0.32, "parry": 0.05, "about": "Seda larga com andorinhas. O golpe acerta a manga, nunca o braço."},
	"barqueiro": {"code": "R07", "slot": "traje", "name": "Barqueiro", "price": 200, "weight": 5.0, "armor": -0.15, "swim": 1.25, "about": "Rolhas no cinto e ondas na barra. O rio já o conhece."},
	"cavaleiro_vale": {"code": "R08", "slot": "traje", "name": "Cavaleiro do Vale", "price": 300, "weight": 9.0, "armor": -0.02, "coins": 1.1, "about": "Couro de sela, botas altas e um bolso para o pedágio."},
	"lobo_norte": {"code": "R09", "slot": "traje", "name": "Lobo do Norte", "price": 440, "weight": 15.0, "armor": 0.14, "swim": 0.8, "about": "Três camadas de lã e uma de lobo. Pesa molhada."},
	"peregrino": {"code": "R10", "slot": "traje", "name": "Peregrino", "price": 150, "weight": 3.0, "armor": -0.22, "coins": 1.12, "about": "Linho bordado com pássaros. Ninguém nega esmola a quem anda tanto."},
	"cacador_marta": {"code": "R11", "slot": "traje", "name": "Caçador de Marta", "price": 380, "weight": 10.0, "armor": 0.02, "stealth": 0.8, "about": "Couro remendado e botões de osso. O mato já não o estranha."},
	"mercador_volga": {"code": "R12", "slot": "traje", "name": "Mercador do Volga", "price": 650, "weight": 8.0, "armor": -0.1, "coins": 1.3, "about": "Brocado azul e bolsa de prata. Vestido assim, pagam melhor."},
	"lenhador": {"code": "R13", "slot": "traje", "name": "Lenhador", "price": 280, "weight": 12.0, "armor": 0.07, "power": 1.08, "swim": 0.85, "about": "Pele de carneiro de quem racha lenha na neve. O braço lembra."},
	"mensageiro_neve": {"code": "R14", "slot": "traje", "name": "Mensageiro da Neve", "price": 360, "weight": 6.0, "armor": -0.12, "stealth": 0.85, "about": "Lã verde, passo leve e um lacre que ninguém pode quebrar."},
	"boiardo": {"code": "R15", "slot": "traje", "name": "Boiardo", "price": 1300, "weight": 17.0, "armor": 0.1, "coins": 1.25, "swim": 0.75, "about": "Veludo, ouro e zibelina. Metade da defesa é o respeito."},

	"chapeu_palha": {"slot": "cabeca", "code": "X01", "name": "Chuva de Palha", "price": 60, "about": "Sombra no sol e abrigo na chuva."},
	"capuz": {"slot": "cabeca", "name": "Capuz de lã", "price": 140, "stealth": 0.85, "parry": -0.05, "about": "Esconde o rosto, mas tapa os ouvidos."},
	"barbuta": {"slot": "cabeca", "name": "Barbuta", "price": 280, "weight": 4.0, "armor": 0.08, "about": "Elmo italiano de uma peça só, com a fenda em T."},
	"kabuto": {"slot": "cabeca", "name": "Kabuto da lua", "price": 460, "weight": 6.0, "armor": 0.13, "about": "Elmo de lâminas de ferro, com a meia-lua dourada na testa."},
	"gaviao": {"code": "X02", "slot": "cabeca", "name": "Gavião", "price": 420, "weight": 5.0, "armor": 0.1, "parry": 0.03, "about": "Asas de prata na testa. Vê o golpe antes de ele nascer."},
	"sol_bronze": {"code": "X03", "slot": "cabeca", "name": "Sol de Bronze", "price": 400, "weight": 6.0, "armor": 0.1, "power": 1.06, "about": "Laca vermelha e um sol que não se põe."},

	"faixa": {"slot": "rosto", "name": "Faixa na testa", "price": 40, "about": "Um pano vermelho com um nó firme. Só pela promessa."},
	"mascara_veneza": {"slot": "rosto", "name": "Máscara de Veneza", "price": 90, "about": "Porcelana e ouro, de um carnaval que já acabou."},
	"mascara_oni": {"slot": "rosto", "name": "Máscara oni", "price": 350, "power": 1.2, "armor": -0.15, "about": "Quem a usa bate sem pensar em se defender."},
	"raposa": {"code": "X04", "slot": "rosto", "name": "Raposa de Neve", "price": 280, "stealth": 0.82, "armor": -0.08, "about": "Papel e verniz. Quem a vê passar jura que era bicho."},
	"dentes_ferro": {"code": "X05", "slot": "rosto", "name": "Dentes de Ferro", "price": 300, "weight": 2.0, "armor": 0.07, "about": "Meia máscara de guerra. O sorriso é por conta dela."},
	"corvo": {"code": "X06", "slot": "rosto", "name": "Corvo", "price": 220, "coins": 1.15, "power": 0.95, "about": "Penas de azeviche e olho para tudo o que brilha."},

	"estandarte": {"slot": "costas", "name": "Estandarte", "price": 110, "about": "O seu sinal, alto, para todo o campo ver."},
	"capa": {"slot": "costas", "name": "Capa de viagem", "price": 160, "stealth": 0.8, "swim": 0.75, "about": "Lã grossa cor de musgo. Some na mata e pesa na água."},
	"manto_lobo": {"slot": "costas", "name": "Manto de lobo", "price": 300, "weight": 4.0, "armor": 0.08, "about": "Pele de inverno sobre os ombros. Amortece o golpe."},

	"pluma": {"slot": "amuleto", "name": "Pluma de corvo", "price": 220, "weight": -4.0, "armor": -0.07, "about": "Dizem que quem a leva pisa mais leve."},
	"dente": {"slot": "amuleto", "name": "Dente de lobo", "price": 260, "parry": 0.08, "power": 0.93, "about": "Paciência de caçador: espera o bote e responde."},
	"medalhao": {"slot": "amuleto", "name": "Medalhão do leão", "price": 340, "armor": 0.08, "coins": 0.75, "about": "Prata benzida. Guarda o corpo, não a bolsa."},
	"moeda": {"slot": "amuleto", "name": "Moeda da sorte", "price": 240, "coins": 1.3, "armor": -0.08, "about": "O dinheiro vem até você. As lâminas também."},

	# pecas soltas das pranchas (docs/catalogo/pecas), feitas por tools/trajes/pecas.py
	"brisa_cais": {"code": "T01", "slot": "tronco", "name": "Brisa do Cais", "price": 90, "weight": 1.0, "armor": -0.16, "swim": 1.12},
	"batedor": {"code": "T02", "slot": "tronco", "name": "Batedor", "price": 190, "weight": 3.0, "armor": -0.08, "stealth": 0.92},
	"punho_brasa": {"code": "T03", "slot": "tronco", "name": "Punho de Brasa", "price": 210, "weight": 1.0, "armor": -0.17, "power": 1.08},
	"vulto": {"code": "T04", "slot": "tronco", "name": "Vulto", "price": 260, "weight": 2.0, "armor": -0.12, "stealth": 0.85},
	"linho_volga": {"code": "T05", "slot": "tronco", "name": "Linho do Volga", "price": 200, "weight": 2.0, "armor": -0.13, "coins": 1.1},
	"garca_azul": {"code": "T06", "slot": "tronco", "name": "Garça Azul", "price": 320, "weight": 1.0, "armor": -0.16, "parry": 0.04},

	"mare_baixa": {"code": "P01", "slot": "pernas", "name": "Maré Baixa", "price": 70, "weight": 1.0, "armor": -0.15, "swim": 1.12},
	"trilha": {"code": "P02", "slot": "pernas", "name": "Trilha", "price": 150, "weight": 3.0, "armor": -0.06, "stealth": 0.95},
	"arena": {"code": "P03", "slot": "pernas", "name": "Arena", "price": 180, "weight": 2.0, "armor": -0.12, "power": 1.05},
	"passo_noturno": {"code": "P04", "slot": "pernas", "name": "Passo Noturno", "price": 220, "weight": 1.0, "armor": -0.13, "stealth": 0.88},
	"caminho_volga": {"code": "P05", "slot": "pernas", "name": "Caminho do Volga", "price": 190, "weight": 3.0, "armor": -0.09, "coins": 1.08},
	"asa_garca": {"code": "P06", "slot": "pernas", "name": "Asa de Garça", "price": 280, "weight": 2.0, "armor": -0.13, "parry": 0.03},
	"companhia_livre": {"code": "P07", "slot": "pernas", "name": "Companhia Livre", "price": 230, "weight": 4.0, "armor": -0.03},
	"corte_vinho": {"code": "P08", "slot": "pernas", "name": "Corte de Vinho", "price": 360, "weight": 4.0, "armor": -0.1, "coins": 1.15},
	"vento_sul": {"code": "P09", "slot": "pernas", "name": "Vento Sul", "price": 60, "weight": 1.0, "armor": -0.16, "swim": 1.1},
	"areia_indigo": {"code": "P10", "slot": "pernas", "name": "Areia e Índigo", "price": 210, "weight": 0.0, "armor": -0.14},
	"telhados": {"code": "P11", "slot": "pernas", "name": "Telhados", "price": 260, "weight": 1.0, "armor": -0.13, "stealth": 0.9},
	"praca_festa": {"code": "P12", "slot": "pernas", "name": "Praça em Festa", "price": 240, "weight": 2.0, "armor": -0.13, "coins": 1.12},
	"caminho_sol": {"code": "P13", "slot": "pernas", "name": "Caminho do Sol", "price": 250, "weight": 2.0, "armor": -0.11, "power": 1.05},
	"estocada": {"code": "P14", "slot": "pernas", "name": "Estocada", "price": 340, "weight": 2.0, "armor": -0.12, "parry": 0.05},
	"jardim_bambu": {"code": "P15", "slot": "pernas", "name": "Jardim de Bambu", "price": 230, "weight": 1.0, "armor": -0.14, "stealth": 0.93},
	"pele_serpente": {"code": "P16", "slot": "pernas", "name": "Pele de Serpente", "price": 380, "weight": 4.0, "armor": -0.03, "swim": 1.05},
	"fio_ametista": {"code": "P17", "slot": "pernas", "name": "Fio de Ametista", "price": 420, "weight": 2.0, "armor": -0.12, "power": 1.08},
	"serra_cinzas": {"code": "P18", "slot": "pernas", "name": "Serra de Cinzas", "price": 460, "weight": 3.0, "armor": -0.08, "parry": 0.04},

	"no_marinheiro": {"code": "C01", "slot": "cintura", "name": "Nó de Marinheiro", "price": 60, "weight": 1.0, "swim": 1.1},
	"cinto_caca": {"code": "C02", "slot": "cintura", "name": "Cinto de Caça", "price": 130, "weight": 2.0, "coins": 1.12},
	"faixa_luta": {"code": "C03", "slot": "cintura", "name": "Faixa de Luta", "price": 120, "armor": -0.03, "power": 1.05},
	"cinto_vulto": {"code": "C04", "slot": "cintura", "name": "Cinto do Vulto", "price": 170, "weight": 2.0, "armor": 0.04},
	"tranca_volga": {"code": "C05", "slot": "cintura", "name": "Trança do Volga", "price": 140, "armor": -0.02, "coins": 1.1},
	"mar_seda": {"code": "C06", "slot": "cintura", "name": "Mar de Seda", "price": 220, "parry": 0.04, "swim": 0.92},

	"punhos_cais": {"code": "B01", "slot": "bracos", "name": "Punhos do Cais", "price": 50, "weight": 1.0, "armor": 0.02},
	"bracais_caca": {"code": "B02", "slot": "bracos", "name": "Braçais de Caça", "price": 180, "weight": 2.0, "armor": 0.06},
	"ataduras_luta": {"code": "B03", "slot": "bracos", "name": "Ataduras de Luta", "price": 160, "armor": -0.03, "power": 1.08},
	"luvas_vulto": {"code": "B04", "slot": "bracos", "name": "Luvas do Vulto", "price": 190, "stealth": 0.92, "parry": -0.02},
	"punhos_volga": {"code": "B05", "slot": "bracos", "name": "Punhos do Volga", "price": 130, "coins": 1.08, "power": 0.97},
	"mangas_garca": {"code": "B06", "slot": "bracos", "name": "Mangas de Garça", "price": 230, "armor": -0.04, "parry": 0.05},

	"corda_cais": {"code": "S01", "slot": "pes", "name": "Corda do Cais", "price": 40, "armor": -0.02, "swim": 1.08},
	"botas_trilha": {"code": "S02", "slot": "pes", "name": "Botas de Trilha", "price": 140, "weight": 2.0, "armor": 0.04},
	"sola_treino": {"code": "S03", "slot": "pes", "name": "Sola de Treino", "price": 120, "weight": -2.0, "armor": -0.03},
	"passo_vulto": {"code": "S04", "slot": "pes", "name": "Passo do Vulto", "price": 240, "armor": -0.03, "stealth": 0.86},
	"sapatilhas_rus": {"code": "S05", "slot": "pes", "name": "Sapatilhas da Rus", "price": 260, "weight": 1.0, "coins": 1.12},
	"ondas_seda": {"code": "S06", "slot": "pes", "name": "Ondas de Seda", "price": 200, "parry": 0.04, "swim": 0.92},

	"lenco_cais": {"code": "H01", "slot": "cabeca", "name": "Lenço do Cais", "price": 50, "armor": -0.02, "swim": 1.08},
	"pluma_bosque": {"code": "H02", "slot": "cabeca", "name": "Pluma do Bosque", "price": 160, "armor": -0.03, "stealth": 0.9},
	"faixa_brasa": {"code": "H03", "slot": "cabeca", "name": "Faixa da Brasa", "price": 90, "armor": -0.03, "power": 1.06},
	"capuz_vulto": {"code": "H04", "slot": "cabeca", "name": "Capuz do Vulto", "price": 240, "stealth": 0.8, "parry": -0.05},
	"gorro_volga": {"code": "H05", "slot": "cabeca", "name": "Gorro do Volga", "price": 130, "weight": 1.0, "armor": 0.03},
	"bambu_garca": {"code": "H06", "slot": "cabeca", "name": "Bambu da Garça", "price": 260, "weight": 1.0, "armor": 0.05, "swim": 0.9},

	"bruma_cais": {"code": "M01", "slot": "costas", "name": "Bruma do Cais", "price": 110, "weight": 1.0, "stealth": 0.9},
	"folha_seca": {"code": "M02", "slot": "costas", "name": "Folha Seca", "price": 240, "weight": 2.0, "stealth": 0.78, "swim": 0.8},
	"meia_capa": {"code": "M03", "slot": "costas", "name": "Meia-Capa Rubra", "price": 320, "weight": 2.0, "parry": 0.04},
	"voo_noturno": {"code": "M04", "slot": "costas", "name": "Voo Noturno", "price": 420, "armor": -0.05, "stealth": 0.72, "swim": 0.8},
	"bosque_volga": {"code": "M05", "slot": "costas", "name": "Bosque do Volga", "price": 340, "weight": 3.0, "armor": 0.05, "swim": 0.8},
	"garca_luar": {"code": "M06", "slot": "costas", "name": "Garça ao Luar", "price": 480, "armor": -0.04, "parry": 0.06},
}

## Paginas do catalogo de trajes, como nas pranchas.
const BOOK := [
	["Da casa", ["laca", "viajante", "general"]],
	["Guarda da Cidade", ["guarda_cais", "sentinela", "ferro_serra"]],
	["Armaduras de Guerra", ["ronin_chuva", "garca_indigo", "laca_carmesim"]],
	["Armaduras Leves", ["sombra", "pele_cobra", "cinza_fria"]],
	["Armaduras Raras", ["leao", "ametista", "ebano"]],
	["Guerreiros da Rus", ["vigia_rio", "novgorod", "drujina"]],
	["Cavaleiros do Norte", ["arqueiro_estepe", "lobo_inverno", "urso_ferro"]],
	["Escolas de Luta", ["discipulo", "monge_brasa", "mestre_vento"]],
	["Trajes de Viagem", ["barqueiro", "cavaleiro_vale", "lobo_norte"]],
	["Rotas da Rus", ["peregrino", "cacador_marta", "mercador_volga"]],
	["Inverno da Rus", ["lenhador", "mensageiro_neve", "boiardo"]],
]
## Premios do Livro dos Procurados: nao se vendem; so a guarda entrega.
const PRIZES := {
	"no_cais": {"only": true, "slot": "cintura", "name": "Nó do Cais", "price": 0, "weight": 1.0, "swim": 1.1, "about": "Índigo, com um fio cor de cobre na trança."},
	"fita_rubra": {"only": true, "slot": "cintura", "name": "Fita Rubra", "price": 0, "about": "Escarlate e curta, com duas pontas desiguais."},
	"capa_portao": {"only": true, "slot": "costas", "name": "Meia-capa do Portão", "price": 0, "weight": 2.0, "parry": 0.04, "about": "Azul, sem brasão. O fecho de bronze foi consertado."},
	"mascara_copista": {"only": true, "slot": "rosto", "name": "Máscara do Copista", "price": 0, "about": "Marfim fosco, um traço vermelho e laço preto."},
}
const HELM := "_elmo"  # o elmo que vem com a armadura: peca separada, no lugar da cabeca

static var ITEMS := _all()
static var owned: Array[String] = [START]
static var worn := {"traje": START}


## As pecas da loja mais o elmo de cada armadura.
static func _all() -> Dictionary:
	var out := WARES.duplicate()
	out.merge(PRIZES)
	for id: String in WARES:
		if WARES[id].has("helm"):
			out[id + HELM] = {"slot": "cabeca", "name": WARES[id]["helm"], "price": 0, "set": id, "armor": 0.04, "weight": 2.0, "about": "Faz par com o traje %s." % WARES[id]["name"]}
	return out


static func reset() -> void:
	owned = [START]
	worn = {"traje": START}


static func pack() -> Dictionary:
	return {"owned": owned, "worn": worn}


static func unpack(d: Dictionary) -> void:
	reset()
	if d.get("owned") is Array:
		for id: Variant in d["owned"]:
			if ITEMS.has(id) and not has(id) and ready(id):
				owned.append(String(id))
	if d.get("worn") is Dictionary:
		for s: Variant in d["worn"]:
			var id := String(d["worn"][s])
			if has(id) and ITEMS[id]["slot"] == s:
				worn = with(id)


static func has(id: String) -> bool:
	return id in owned


static func on(id: String) -> bool:
	return worn.get(ITEMS[id]["slot"], "") == id


## O modelo ja chegou? (os trajes entram no jogo um a um)
static func ready(id: String) -> bool:
	if ITEMS[id]["slot"] in LOOSE:
		return ResourceLoader.exists(Garments.PIECES + id + ".glb")
	return ITEMS[id]["slot"] != "traje" and not ITEMS[id].has("set") or id == START or ResourceLoader.exists(DIR + id + ".glb")


## Comprou: a armadura traz o elmo dela.
static func gain(id: String) -> void:
	for k: String in [id, id + HELM]:
		if ITEMS.has(k) and ready(k) and not has(k):
			owned.append(k)


## Veste. Tocar de novo num acessorio tira; o traje so se troca por outro.
static func wear(id: String) -> void:
	var s: String = ITEMS[id]["slot"]
	if not has(id):
		return
	if not on(id):
		worn = with(id)
	elif s == "traje":
		worn[s] = START
	else:
		worn.erase(s)
		if not HALVES.any(func(h: String) -> bool: return worn.has(h)) and not worn.has("traje"):
			worn["traje"] = START


## Como ele ficaria com esta peca no lugar da que usa.
static func with(id: String) -> Dictionary:
	var w := worn.duplicate()
	var s: String = ITEMS[id]["slot"]
	w[s] = id
	if s == "traje":
		for h: String in HALVES:
			w.erase(h)
	elif s in HALVES:
		w.erase("traje")
	return w


## Tudo o que conta no corpo: as pecas e, com pecas soltas, a metade que ficou de quimono.
static func _all_on(w: Dictionary) -> Array:
	var out := w.values().map(func(id: String) -> Dictionary: return ITEMS[id])
	if not w.has("traje"):
		for h: String in HALVES:
			if not w.has(h):
				out.append(HALF)
	return out


static func _sum(k: String, w: Dictionary) -> float:
	var t := 0.0
	for d: Dictionary in _all_on(w):
		t += float(d.get(k, 0.0))
	return t


static func _times(k: String, w: Dictionary) -> float:
	var t := 1.0
	for d: Dictionary in _all_on(w):
		t *= float(d.get(k, 1.0))
	return t


static func weight(w := worn) -> float:
	return maxf(_sum("weight", w), 0.0)


static func heavy(w := worn) -> bool:
	return weight(w) >= HEAVY


## Corrida: 1 = a de sempre.
static func speed(w := worn) -> float:
	var over := weight(w) - EVEN
	return clampf(1.0 - over * (0.0125 if over > 0.0 else 0.015), SPEED.x, SPEED.y)


## Parte do dano que chega nele.
static func harm(w := worn) -> float:
	return clampf(1.0 - _sum("armor", w), HARM.x, HARM.y)


## Distancia da esquiva: leve rola longe, pesado da so um passo.
static func dodge(w := worn) -> float:
	if heavy(w):
		return 0.42
	return clampf(1.0 - (weight(w) - EVEN) * 0.02, 0.8, 1.2)


static func swim(w := worn) -> float:
	return _times("swim", w) * (0.55 if heavy(w) else clampf(speed(w), 0.9, 1.1))


static func power(w := worn) -> float:
	return _times("power", w)


static func stealth(w := worn) -> float:
	return _times("stealth", w)


static func parry(w := worn) -> float:
	return _sum("parry", w)


static func coins(w := worn) -> float:
	return _times("coins", w)


static func _pct(v: float) -> String:
	return "%d%%" % roundi(absf(v) * 100.0)


## O que a peca muda: [texto, ajuda?] em cada linha (vazio = so visual).
static func marks(id: String) -> Array:
	var d: Dictionary = ITEMS[id]
	var out := []
	var a: float = d.get("armor", 0.0)
	if d["slot"] != "traje":
		if a != 0.0:
			out.append([("Defesa +" if a > 0.0 else "Defesa −") + _pct(a), a > 0.0])
		if d.has("weight"):
			out.append(["Peso %s%d" % ["+" if d["weight"] > 0.0 else "−", absi(int(d["weight"]))], d["weight"] < 0.0])
	if d.has("power"):
		out.append([("Golpes +" if d["power"] > 1.0 else "Golpes −") + _pct(d["power"] - 1.0), d["power"] > 1.0])
	if d.has("stealth"):
		out.append(["Percebem você %s mais perto" % _pct(1.0 - d["stealth"]), true])
	if d.has("parry"):
		out.append(["Aparar mais fácil" if d["parry"] > 0.0 else "Aparar mais difícil", d["parry"] > 0.0])
	if d.has("swim"):
		out.append([("Nado +" if d["swim"] > 1.0 else "Nado −") + _pct(d["swim"] - 1.0), d["swim"] > 1.0])
	if d.has("coins"):
		out.append([("Moedas +" if d["coins"] > 1.0 else "Moedas −") + _pct(d["coins"] - 1.0), d["coins"] > 1.0])
	if float(d.get("weight", 0.0)) >= HEAVY:
		out.append(["Golpe fraco não para o seu ataque", true])
		out.append(["Não rola e nada mal", false])
	return out


static func effects(id: String) -> String:
	var out := marks(id).map(func(m: Array) -> String: return m[0])
	return ". ".join(out) + ("." if out else "")


static func kind(id: String) -> String:
	var d: Dictionary = ITEMS[id]
	if d["slot"] == "traje":
		var w: float = d["weight"]
		return "Traje " + ("leve" if w < 10.0 else ("médio" if w < HEAVY else "pesado"))
	return {"tronco": "Tronco", "pernas": "Pernas", "cintura": "Cintura", "bracos": "Braços", "pes": "Pés", "cabeca": "Cabeça", "rosto": "Rosto", "costas": "Costas", "amuleto": "Amuleto"}[d["slot"]] + ("" if effects(id) != "" else " · só visual")


## Medidores do conjunto inteiro (corpo todo, com o que mais estiver vestido).
static func rows(w := worn) -> Array:
	var cut := 1.0 - harm(w)
	var quick := speed(w)
	var roll := dodge(w)
	return [["Defesa", (cut + 0.5) / 1.1, "%s%d%%" % ["+" if cut > 0.004 else ("−" if cut < -0.004 else ""), absi(roundi(cut * 100.0))]],
		["Corrida", (quick - 0.65) / 0.5, "%d%%" % roundi(quick * 100.0)],
		["Esquiva", (roll - 0.2) / 1.0, "Passo" if heavy(w) else ("Longa" if roll > 1.05 else ("Média" if roll > 0.93 else "Curta"))]]
