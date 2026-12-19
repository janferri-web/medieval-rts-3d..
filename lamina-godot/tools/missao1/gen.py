import json, math
from build import *
mmss=lambda t: f"{int(t//60)}:{int(round(t%60)):02d}" if t is not None else None
# ---------- rivais nomeados ----------
R=[]
def rival(id,nome,modelo,clan,cor,keys,ins,postos,alvo_pt,alvo_t,aoPerder,encontra,luta,embate=None,nota=None):
    r=rota(keys,ins)
    pst={tuple(k):v for k,v in postos.items()}
    rit=resolve(r,alvo_pt,alvo_t,pst) if alvo_t else 1.0
    ev=agenda(r,rit,0,pst)
    R.append(dict(id=id,nome=nome,modelo=modelo,clan=clan,cor=cor,portao=keys[0] if keys[0] in PORT else 'sul',
      rota=[list(p) for p in r],ritmo=rit,largada=0,
      postos=[{"x":k[0],"z":k[1],"ate":v} for k,v in pst.items()],
      luta=luta,aoPerder=aoPerder,encontraHaruki=encontra,
      _ev=ev,_alvo=alvo_pt,embate=embate,nota=nota))
A=lambda nome,dano,alc,arco,*fl: [nome,dano,alc,arco]+list(fl)
rival('rv.reiko','Reiko Himuro','samurai','himuro','#9fc7e8',['leste','m1m2','m2m3','m3sino'],{M1:(9,-40)},{(9,-40):360},SINO,630,'rende','marco1',
 dict(vida=320,postura=220,corrida=4.8,guarda=0.6,recuo=0.2,riposta=0.6,armadura=0.3,cerebro='aparo',
      ataques=[A('corte',17,2.5,110,'encadeia'),A('corte2',18,2.5,90,'encadeia'),A('pesado',26,2.8,140),A('estocadaVermelha',32,4.6,40,'vermelho')]))
rival('rv.mizuchi','«Mizuchi»','shinobi','corvos','#6d6d6d',['oeste','m1m2','m2m3','m3sino'],{(22,96):(34,106)},{(34,106):570},SINO,700,'foge','marco3',
 dict(vida=200,postura=130,corrida=6.2,guarda=0.15,recuo=0.55,riposta=0.4,armadura=0,cerebro='shinobi',
      ataques=[A('lamina',11,2.2,100,'encadeia'),A('lamina2',11,2.2,100,'encadeia'),A('golpeBaixo',14,2.3,140,'baixo'),A('kunai',7,14,6,'projetil','x2')]),
 nota='foge com fumaca ao quebrar a postura ou com vida <= 30%: nunca morre nem se rende na M1')
rival('rv.sango','Sango Hasunuma','shinobi','hasunuma','#4f8a7a',['sango','m1m2','m2m3','m3sino'],{},{(20,-66):420},SINO,780,'morre','troncos',
 dict(vida=150,postura=100,corrida=6.0,guarda=0.15,recuo=0.5,riposta=0.4,armadura=0,cerebro='agua',
      ataques=[A('foice',10,2.2,110,'encadeia'),A('foice2',10,2.2,110,'encadeia'),A('ganchoBaixo',13,2.4,150,'baixo'),A('puxao',8,3.2,40,'vermelho','derruba')]))
rival('rv.daigo','Daigo Somaya','brutamontes','somaya','#a0522d',['sul','m1m2','m2m3','m3sino'],{(2,4):(2,8)},{(2,8):510},SINO,870,'rende','clareira',
 dict(vida=300,postura=200,corrida=3.6,guarda=0,recuo=0,riposta=0,armadura=1,cerebro='comum',
      ataques=[A('machadoVertical',28,2.9,110,'derruba'),A('varreduraVermelhaBaixa',32,3.5,210,'vermelho','baixo','derruba'),A('ombrada',20,2.2,80,'quebraGuarda')]),
 embate='E1')
rival('rv.akane','Akane Yamabe','arqueiro','yamabe','#7a9a3a',['leste','m1m2','m2m3vale','m3sino'],{(-2,98):(0,104)},{(0,104):810},SINO,930,'morre','encosta',
 dict(vida=140,postura=90,corrida=4.4,guarda=0,recuo=0.45,riposta=0,armadura=0,cerebro='arqueiroJ',
      ataques=[A('flecha',15,32,4,'projetil'),A('flechaCarregada',24,32,4,'projetil','vermelho'),A('faca',10,2.0,100,'encadeia'),A('chute',7,2.0,90)]))
rival('rv.ren','Ren Tōmori','sohei','tomori','#5a4a7a',['oeste','m1m2','m2m3','m3sino'],{(8,28):(4,44)},{(4,44):780},SINO,990,'morre','nevoa',
 dict(vida=220,postura=150,corrida=4.3,guarda=0.4,recuo=0.2,riposta=0.45,armadura=0.3,cerebro='lanterna',
      ataques=[A('giroCajado',16,2.8,250,'encadeia'),A('estocadaCajado',14,3.6,40),A('lanternaVermelha',22,3.0,120,'vermelho','derruba')]),
 embate='E2')
rival('rv.gorou','Gorou Iwafune','samurai','iwafune','#8a8a6a',['sul','m1m2','m2m3','m3sino'],{},{(22,96):900},SINO,1040,'morre','torii',
 dict(vida=260,postura=240,corrida=4.0,guarda=0.85,recuo=0,riposta=0.3,armadura=0.5,cerebro='escudo',
      ataques=[A('maca',22,2.6,110,'encadeia'),A('empurraoEscudo',10,2.0,90,'postura30'),A('macaDeCimaVermelha',30,2.8,60,'vermelho','derruba')]),
 embate='E3')
rival('rv.tetsu','Tetsu Kanaya','lanceiro','kanaya','#b03030',['sul','m1m2','m2m3','m3sino'],{(0,-84):(0,-82)},{(0,-82):450},M3,630,'morre','ponte',
 dict(vida=180,postura=110,corrida=4.6,guarda=0.15,recuo=0.45,riposta=0.3,armadura=0,cerebro='comum',
      ataques=[A('estocada',15,3.4,40,'encadeia'),A('varredura',14,3.0,140),A('estocadaVermelha',26,4.2,36,'vermelho')]),
 embate='E4')
rival('rv.hotaru','Hotaru Hibana','arqueiro','hibana','#e07a20',['leste','m1m2capim','m2m3','m3sino'],{},{(28,34):480},(22,96),540,'morre','capinzal',
 dict(vida=140,postura=90,corrida=4.6,guarda=0.1,recuo=0.45,riposta=0.2,armadura=0,cerebro='bomba',
      ataques=[A('espadaCurta',11,2.1,100,'encadeia'),A('espadaCurta2',11,2.1,100),A('bombaFogo',14,14,0,'projetil','raio2.2','fogo')]),
 embate='E3')
rival('rv.jun','Jun Shiose','shinobi','shiose','#3a6ab0',['oeste','m1m2'],{(10,50):(12,60)},{(12,60):None},(12,60),450,'rende','marco2',
 dict(vida=180,postura=120,corrida=6.2,guarda=0.15,recuo=0.55,riposta=0.4,armadura=0,cerebro='shinobi',
      ataques=[A('laminaDupla',9,2.0,110,'encadeia'),A('laminaDupla2',9,2.0,110,'encadeia'),A('cruzado',11,2.2,140),A('kunai',6,14,6,'projetil','x2')]),
 nota='espera Haruki no marco 2 sem limite; depois do Javali segue Haruki e toca o sino junto (vaga reservada)')
# ---------- candidatos genericos ----------
C=[]; G=[]
GEN={'ronin':(70,60,4.6,'corte 14 enc / pesado 20 / vermelho estocada 24'),'soldado':(70,70,4.3,'escudo; horizontal 14 enc / vertical 13'),
 'lanceiro':(60,60,4.5,'estocada 15 / vermelha 26'),'lanceiroBandido':(58,55,4.4,'estocada 14 / vermelha 24'),
 'sohei':(80,75,4.2,'giro 16 / estocada 14'),'arqueiro':(46,40,4.4,'flecha 15 / faca 9'),'shinobi':(52,45,6.2,'10 enc / 12 / kunai 2x7'),'bruto':(240,170,3.5,'vertical 30 derruba / vermelha baixa 32')}
def grupo(gid,clan,cor,papel,x,z,mods,yaw=0,keys=None,ins={},postos={},alvo=None,alvo_t=None,acorda=None,nota=None):
    ids=[]
    for k,m in enumerate(mods):
        n=len(C)+1; cid=f"cd.{n:02d}"; ids.append(cid)
        ox,oz=[(0,0),(2.5,1.5),(-2.5,1.5),(0,3)][k]
        e=dict(id=cid,modelo=m,clan=clan,cor=cor,grupo=gid,x=x+ox,z=z+oz,yaw=yaw)
        if keys:
            r=rota(keys,ins); pst={tuple(a):b for a,b in postos.items()}
            rit=resolve(r,alvo,alvo_t+12*k,pst); e.update(rota=[list(p) for p in r],ritmo=rit,largada=0,postos=[{"x":a[0],"z":a[1],"ate":b} for a,b in pst.items()])
            e['_ev']=agenda(r,rit,0,pst)
        else:
            e.update(rota=[[e['x'],e['z']]],ritmo=0)
        C.append(e)
    G.append(dict(id=gid,clan=clan,papel=papel,membros=ids,x=x,z=z,acorda=acorda,nota=nota))
grupo('g.kuroha1','kuroha','#2a2a3a','emboscada',-10,-132,['ronin','lanceiroBandido','arqueiro'],yaw=1.2,nota='esperam atras do fosso de estacas (-2,-138); atacam quem cai')
grupo('g.somaya','somaya','#a0522d','briga',-10,-116,['bruto','soldado'],yaw=0.9,nota='brigam com g.hibana1 ate Haruki chegar a 14 m; ai os sobreviventes atacam o mais proximo')
grupo('g.hibana1','hibana','#e07a20','briga',-4,-112,['ronin','lanceiro'],yaw=-2.2)
grupo('g.hasunuma','hasunuma','#4f8a7a','emboscada',14,-18,['shinobi','lanceiroBandido','arqueiro'],yaw=-1.6,nota='rede (12,-22) no contorno leste da palicada')
grupo('g.iwafune','iwafune','#8a8a6a','embate',-2,12,['soldado','soldado','lanceiro'],yaw=2.6,nota='E1 com Daigo as 6:00')
grupo('g.tomori','tomori','#5a4a7a','acampamento',-6,38,['sohei','lanceiro'],nota='dormem junto da fogueira apagada; fio f.fio1 acorda')
grupo('g.shiose','shiose','#3a6ab0','corredor',0,-190,['shinobi','ronin'],keys=['sul','m1m2','m2m3','m3sino'],ins={(8,28):(4,44)},postos={(4,44):400},alvo=(8,28),alvo_t=360,nota='E2: morrem para Ren as 6:40')
grupo('g.yamabe','yamabe','#7a9a3a','corredor',110,-162,['arqueiro','ronin','lanceiro'],keys=['leste','m1m2','m2m3','m3sino'],alvo=M3,alvo_t=690,nota='E5: o Urso mata os tres no marco 3 as 11:30')
grupo('g.kanaya','kanaya','#b03030','emboscada',28,142,['lanceiro','lanceiroBandido'],yaw=-2.4,nota='rede f.rede2 (21,145) na escadaria final; vingam Tetsu')
grupo('g.kuroha2','kuroha','#2a2a3a','corredor',0,-190,['ronin','sohei'],keys=['sul','m1m2','m2m3','m3sino'],alvo=SINO,alvo_t=1160)
grupo('g.himuro','himuro','#9fc7e8','corredor',110,-162,['soldado','lanceiro'],keys=['leste','m1m2','m2m3','m3sino'],alvo=SINO,alvo_t=1220)
#grupo('g.somaya2','somaya','#a0522d','emboscada',-10,80,['bruto','arqueiro'],nota='no vale venenoso, com mascaras de pano: so caem se Haruki entra no vale')
#grupo('g.hibana2','hibana','#e07a20','briga',36,40,['shinobi','ronin'],nota='capinzal: brigam com g.yamabe? nao; brigam entre si com g.iwafune2 perto do vespeiro')
#grupo('g.iwafune2','iwafune','#8a8a6a','briga',30,46,['soldado','lanceiroBandido'])
# ---------- saida ----------
def arr(ev): return ev[-1][1]
out={}
json.dump(dict(R=[{k:v for k,v in r.items() if k!='_ev'} | {'_t':{'M1':tempo_em(r['_ev'],M1),'M2':tempo_em(r['_ev'],M2),'M3':tempo_em(r['_ev'],M3),'sino':arr(r['_ev'])}} for r in R],
   C=[{k:v for k,v in c.items() if k!='_ev'} | ({'_t':{'M1':tempo_em(c['_ev'],M1),'M2':tempo_em(c['_ev'],M2),'M3':tempo_em(c['_ev'],M3),'sino':arr(c['_ev'])}} if '_ev' in c else {}) for c in C],G=G),open('ents.json','w'),ensure_ascii=False)
for r in R:
    ev=r['_ev']; print(f"{r['id']:12} rit {r['ritmo']:.3f} L {plen([tuple(p) for p in r['rota']]):6.1f} M1 {mmss(tempo_em(ev,M1))} M2 {mmss(tempo_em(ev,M2))} M3 {mmss(tempo_em(ev,M3))} sino {mmss(arr(ev))}  postos {r['postos']}")
for c in C:
    if '_ev' in c: ev=c['_ev']; print(f"{c['id']} {c['clan']:8} rit {c['ritmo']:.3f} M1 {mmss(tempo_em(ev,M1))} M3 {mmss(tempo_em(ev,M3))} sino {mmss(arr(ev))} nevoa {mmss(tempo_em(ev,(4,44)))}")
print(len(C),'genericos')
