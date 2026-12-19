# GERADO por lamina-godot/tools/trace-gerar-dados.mjs a partir de coroas/src/lamina/jornada/dados/equipamentos.js. Não edite à mão:
# mude o JS e rode o gerador de novo.
extends RefCounted

static var ARMADURAS = {
	"viagem": {"id": "viagem", "nome": "Roupas de Viagem", "raridade": "comum", "valor": 20.0, "peso": 2.5, "protecao": 0.0, "firmeza": 1.0, "folego": 1.0, "cor": "#6b5a45", "descricao": "Hakama gasta e um quimono de algodão. Leve, não protege quase nada."},
	"acolchoado": {"id": "acolchoado", "nome": "Quimono Acolchoado", "raridade": "comum", "valor": 70.0, "peso": 4.0, "protecao": 0.08, "firmeza": 0.95, "folego": 1.0, "cor": "#4b5563", "descricao": "Camadas de algodão costuradas. Amortece cortes de raspão sem pesar."},
	"manto": {"id": "manto", "nome": "Manto do Ronin", "raridade": "incomum", "valor": 190.0, "peso": 4.6, "protecao": 0.1, "firmeza": 0.9, "folego": 1.12, "cor": "#3f3a4a", "descricao": "Manto escuro de um guerreiro sem senhor. Folgado nos ombros: o fôlego volta mais rápido."},
	"couro": {"id": "couro", "nome": "Dō de Couro Laqueado", "raridade": "incomum", "valor": 240.0, "peso": 7.5, "protecao": 0.17, "firmeza": 0.85, "folego": 0.95, "cor": "#5a3424", "descricao": "Peitoral e ombreiras de couro endurecido com laca. Bom meio-termo entre proteção e agilidade."},
	"placas": {"id": "placas", "nome": "Armadura de Placas do Comandante", "raridade": "rara", "valor": 520.0, "peso": 13.5, "protecao": 0.3, "firmeza": 0.7, "folego": 0.85, "cor": "#2c2f36", "descricao": "Placas de ferro amarradas com cordões. Segura muito, mas pesa: a esquiva e o fôlego sentem."}
}

static var TECNICAS = {
	"basico": {"id": "basico", "nome": "Fundamentos", "golpes": ["L1", "K1", "L2", "L3", "L4", "H", "H2", "K", "R", "C"], "inicial": true, "descricao": "Cortes encadeados, golpe forte, chute, investida correndo e o contra-ataque depois da esquiva perfeita."},
	"clarao": {"id": "clarao", "nome": "Golpe do Clarão", "golpes": ["issen"], "descricao": "□ no instante exato em que a lâmina inimiga vai acertar: um corte que passa antes do golpe dele. Encadeia em quem mais estiver atacando."},
	"redemoinho": {"id": "redemoinho", "nome": "Redemoinho", "golpes": ["HC"], "descricao": "Segure △ para carregar e solte: giro completo que atravessa qualquer defesa."},
	"falcao": {"id": "falcao", "nome": "Saltos do Falcão", "golpes": ["JF", "JA", "JG", "P"], "descricao": "Correndo + △: Salto Fendente. Depois de acertar um corte, ✕: Salto Ascendente; no ar, △: Giro Aéreo e □: Queda do Falcão."},
	"raiz": {"id": "raiz", "nome": "Corte da Raiz", "golpes": ["U", "T"], "descricao": "Abaixe sob o golpe (esquiva sem direção) e responda: □ = corte ascendente, △ = estocada que atravessa."}
}

static var OUTROS = {
	"ervas": {"id": "ervas", "nome": "Ervas Medicinais", "raridade": "comum", "valor": 10.0, "consumivel": true, "descricao": "Mascar devolve um pouco de vida. Ficam guardadas como mais uma carga de cura (○)."},
	"moedas": {"id": "moedas", "nome": "Moedas de Cobre", "raridade": "comum", "valor": 1.0, "moeda": true, "descricao": "Mon furados, amarrados em cordão."}
}
