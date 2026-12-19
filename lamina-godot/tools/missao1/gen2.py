import json, math
exec(open('gen.py').read().split('# ---------- saida ----------')[0])
from fix import fixroute
r2=lambda p:[round(p[0],1),round(p[1],1)]
HR={
 'principal': rota(['sul','m1m2','m2m3','m3sino']),
 'a1Troncos': fixroute([(-3,-100),(14,-86),(18,-75.5),(18,-56),(2,-46)],{((18,-75.5),(18,-56))}),
 'seguroVau': fixroute([(-3,-100),(-22,-84),(-38,-66),(-48,-42),(-30,-40),(-10,-44),(2,-46)]),
 'a2Capinzal': fixroute([(2,4),(24,20),(28,34),(30,44),(22,60),(12,66)]),
 'a3Vale': fixroute([(12,66),(4,64),(-6,76),(-6,90),(-2,98),(4,106),(22,112)]),
}
def rv_out(r):
    d={k:r[k] for k in ['id','nome','modelo','clan','cor','portao','ritmo','largada']}
    d['rota']=[r2(p) for p in r['rota']]; d['postos']=r['postos']; d['luta']=r['luta']; d['aoPerder']=r['aoPerder']
    d['encontraHaruki']=r['encontraHaruki']
    if r.get('embate'): d['embate']=r['embate']
    ev=r['_ev']; d['chegadaSemHaruki']=round(ev[-1][1]) if r['id']!='rv.jun' else None
    if r.get('nota'): d['nota']=r['nota']
    return d
SOLTA={'rv.tetsu':'antidoto','rv.sango':'raiz','rv.daigo':'erva','rv.ren':'antidoto','rv.gorou':'erva','rv.hotaru':'erva','rv.akane':'antidoto','rv.reiko':'erva','rv.jun':None,'rv.mizuchi':None}
rivais=[rv_out(r) for r in R]
for d in rivais: d['solta']=SOLTA[d['id']]
cands=[]
for c in C:
    d={k:c[k] for k in ['id','modelo','clan','cor','grupo','x','z','yaw']}
    d['rota']=[r2(p) for p in c['rota']]; d['ritmo']=c['ritmo']
    if c.get('postos'): d['postos']=c['postos']
    d['chegadaSemHaruki']=round(c['_ev'][-1][1]) if '_ev' in c else None
    cands.append(d)
J={
 "id":"m1.prova","versao":1,"canon":"Provisório","regiao":"floresta","vagas":6,
 "velBase":VB,"paradaMarco":MP,
 "inicio":{"x":0,"z":-190,"yaw":0},
 "portoes":{"sul":[0,-190],"oeste":[-120,-160],"leste":[110,-162]},
 "marcos":[{"id":"marco1","x":2,"z":-46,"r":3,"santuario":"santuarioPonte"},
           {"id":"marco2","x":12,"z":66,"r":3,"santuario":"santuarioEscadaria"},
           {"id":"marco3","x":22,"z":112,"r":3,"santuario":None}],
 "sino":{"x":22,"z":188,"r":4},
 "respiros":[{"santuario":"santuarioEntrada","x":5,"z":-186},{"santuario":"santuarioPonte","x":11,"z":-38},
             {"santuario":"santuarioClareira","x":-14,"z":-6},{"santuario":"santuarioEscadaria","x":16,"z":68},
             {"santuario":"santuarioDojo","x":26.5,"z":164}],
 "rotasHaruki":{k:[r2(p) for p in v] for k,v in HR.items()},
 "rivais":rivais,
 "candidatos":cands,
 "grupos":[{k:v for k,v in g.items() if v is not None} for g in G],
 "monstros":[
  {"id":"mo.lobos1","tipo":"lobo","n":3,"x":26,"z":-96,"r":14},
  {"id":"mo.lobos2","tipo":"lobo","n":4,"x":-24,"z":96,"r":16},
  {"id":"mo.javali","tipo":"javali","n":1,"x":30,"z":58,"r":14,"chefe":"mini","arena":{"x":16,"z":58,"r":14},"desperta":"duelo.jun"},
  {"id":"mo.urso","tipo":"urso","n":1,"x":44,"z":112,"r":14,"chefe":"mini","arena":{"x":28,"z":110,"r":14},"desperta":"marco3"},
  {"id":"mo.viboras1","tipo":"cobra","n":5,"pontos":[[20,22],[26,28],[30,38],[24,44],[32,30]]},
  {"id":"mo.viboras2","tipo":"cobra","n":2,"pontos":[[-3,83],[-8,94]]}],
 "infiltrados":[
  {"id":"in.cinza1","modelo":"ashigaru","n":3,"x":32,"z":104},
  {"id":"in.cinza2","modelo":"ashigaru","n":1,"x":6,"z":110},
  {"id":"in.cinza3","modelo":"arqueiro","n":1,"x":10,"z":116}],
 "obstaculos":[
  {"id":"f.troncos","tipo":"troncos","pontos":[[18,-70],[18,-66.5],[18,-63]],"amp":1.5,"periodo":5,"arrasta":12,"dano":8,"saida":[32,-78]},
  {"id":"f.ponteCorda","tipo":"ponteCorda","x":-34,"z":-58,"rot":0,"comp":14,"quebrada":True},
  {"id":"f.vau","tipo":"vau","x":-48,"z":-42,"r":6,"veloc":0.75},
  {"id":"f.palicada","tipo":"palicada","x":6,"z":-22,"rot":0,"comp":10,"h":2.2},
  {"id":"f.barranco","tipo":"barranco","x":-2,"z":98,"rot":0.46,"comp":8,"h":1.2},
  {"id":"f.fio1","tipo":"fioSino","x":9,"z":32,"rot":0,"comp":4,"acorda":"g.tomori"},
  {"id":"f.fio2","tipo":"fioSino","x":10,"z":108.3,"rot":1.2,"comp":4,"acorda":"in.cinza2"},
  {"id":"f.estacas1","tipo":"estacas","x":-2,"z":-138,"r":1.6,"dano":30},
  {"id":"f.estacas2","tipo":"estacas","x":24,"z":20,"r":1.6,"dano":30},
  {"id":"f.rede1","tipo":"rede","x":12,"z":-22,"r":1.2,"prende":2.0,"acorda":"g.hasunuma"},
  {"id":"f.rede2","tipo":"rede","x":21,"z":145,"r":1.2,"prende":2.0,"acorda":"g.kanaya"},
  {"id":"f.tora1","tipo":"tora","x":10,"z":52,"rot":0.1,"gatilho":[9.5,47],"dano":34,"periodo":3.2,"ciclos":3},
  {"id":"f.tora2","tipo":"tora","x":9,"z":84,"rot":0.79,"gatilho":[7,81],"dano":34,"periodo":3.2,"ciclos":3},
  {"id":"f.pedras","tipo":"pedras","de":[6,108],"ate":[-6,88],"largura":1.2,"intervalo":[4,6],"aviso":1.2,"veloc":9,"dano":26},
  {"id":"f.vespeiro1","tipo":"vespeiro","x":32,"z":48,"r":1.5,"enxame":{"dps":3,"dur":10,"raio":8}},
  {"id":"f.vespeiro2","tipo":"vespeiro","x":-8,"z":16,"r":1.5,"enxame":{"dps":3,"dur":10,"raio":8}}],
 "zonas":[
  {"id":"z.nevoaVale","tipo":"nevoa","x":6,"z":40,"r":22,"visao":12},
  {"id":"z.venenosa","tipo":"nevoaVenenosa","x":-6,"z":86,"r":12,"dosePor":3,"dosesMax":2,"visao":12},
  {"id":"z.capinzal","tipo":"capimSeco","x":26,"z":32,"r":16,"fogo":{"espalha":0.8,"raioMax":10,"queima":12,"dps":8}},
  {"id":"z.lamacal1","tipo":"lamacal","x":-6,"z":-102,"r":7,"veloc":0.5},
  {"id":"z.lamacal2","tipo":"lamacal","x":22,"z":61,"r":4,"veloc":0.5}],
 "embates":[
  {"id":"E1","t":360,"x":2,"z":8,"lados":[["rv.daigo"],["g.iwafune"]],"morrem":["g.iwafune"],"custo":{"rv.daigo":{"vida":-0.3}},"nota":"um Iwafune foge e sai da prova"},
  {"id":"E2","t":400,"x":4,"z":44,"lados":[["rv.ren"],["g.shiose"]],"morrem":["g.shiose"]},
  {"id":"E3","t":540,"x":22,"z":96,"lados":[["rv.gorou"],["rv.hotaru"]],"morrem":["rv.hotaru"]},
  {"id":"E4","t":630,"x":22,"z":112,"lados":[["in.cinza1"],["rv.tetsu"]],"morrem":["rv.tetsu"]},
  {"id":"E5","t":690,"x":22,"z":112,"lados":[["mo.urso"],["g.yamabe"]],"morrem":["g.yamabe"]}],
 "regras":{"vivoSeAproxima":30,"jun":{"reservaVaga":"mo.javali.morto","segue":4.0,"tocaDepois":1.0},
           "falha":{"volta":"ultimoMarco","folgaPorFalha":30,"folgaMax":90},
           "morteHaruki":{"volta":"ultimoMarco","relogioContinua":True},
           "rende":["rv.jun","rv.reiko","rv.daigo"],"foge":["rv.mizuchi"]},
 "cenas":{"abertura":"m1.abertura","marco1":"m1.marco1","marco2":"m1.marco2","marco3":"m1.marco3","fim":"m1.fim","falha":"m1.falha",
          "reiko":"m1.reiko","jun":"m1.jun","javali":"m1.javali","urso":"m1.urso","mizuchi":"m1.mizuchi"}
}
json.dump(J,open('/home/user/medieval-rts-3d../lamina-godot/data/missoes/m1_prova.json','w'),ensure_ascii=False,indent=1)
# compactar listas curtas
import re
s=open('/home/user/medieval-rts-3d../lamina-godot/data/missoes/m1_prova.json').read()
s=re.sub(r'\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]',r'[\1, \2]',s)
open('/home/user/medieval-rts-3d../lamina-godot/data/missoes/m1_prova.json','w').write(s+'\n')
json.dump({'HR':{k:plen(v) for k,v in HR.items()}},open('hr.json','w'))
print({k:round(plen(v),1) for k,v in HR.items()})
