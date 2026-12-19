import json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from lib import B,H
J=json.load(open('/home/user/medieval-rts-3d../lamina-godot/data/missoes/m1_prova.json'))
import os
INSET=os.environ.get('INSET')
x0,x1,z0,z1,S=(-130,120,-200,200,2.8) if not INSET else (-28,54,64,126,4.1)
W=int((x1-x0)*S); HH=int((z1-z0)*S); LEG=360
# fundo do terreno
xs=x0+(np.arange(W)+0.5)/S; zs=z1-(np.arange(HH)+0.5)/S
I=((xs+200)/0.5).astype(int); Jz=((zs+215)/0.5).astype(int)
bb=B[Jz[:,None],I[None,:]]
hi=((xs+200)).astype(int); hj=((zs+215)).astype(int)
hh=H[hj[:,None],hi[None,:]]
g=(60+120*np.clip(hh/60,0,1))
img=np.stack([g*0.85,g,g*0.8],-1)
# sombreado simples
dx=np.gradient(hh,axis=1); img*= (1-np.clip(dx*0.8,-0.3,0.3))[...,None]
img[bb==1]=[125,70,60]; img[bb==2]=[55,85,165]
im=Image.new('RGB',(W+LEG,HH),(245,240,228)); im.paste(Image.fromarray(img.clip(0,255).astype(np.uint8)),(0,0))
d=ImageDraw.Draw(im,'RGBA')
try:
    F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',13); FB=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',15); FS=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',11)
except: F=FB=FS=ImageFont.load_default()
def P(x,z): return ((x-x0)*S,(z1-z)*S)
def circ(x,z,r,fill=None,outline=None,w=1):
    c=P(x,z); d.ellipse([c[0]-r*S,c[1]-r*S,c[0]+r*S,c[1]+r*S],fill=fill,outline=outline,width=w)
def dot(x,z,rad,fill,outline=(0,0,0)):
    c=P(x,z); d.ellipse([c[0]-rad,c[1]-rad,c[0]+rad,c[1]+rad],fill=fill,outline=outline)
def label(x,z,t,col=(255,255,255),font=None,dx=6,dy=-7):
    c=P(x,z); f=font or FS
    d.text((c[0]+dx+1,c[1]+dy+1),t,fill=(0,0,0),font=f); d.text((c[0]+dx,c[1]+dy),t,fill=col,font=f)
# grade
for gx in range(-100,121,50): d.line([P(gx,z0),P(gx,z1)],fill=(255,255,255,40))
for gz in range(-200,201,50): d.line([P(x0,gz),P(x1,gz)],fill=(255,255,255,40)); label(x0,gz,f'z {gz}',(230,230,230),dx=2,dy=-12)
# zonas
ZC={'nevoa':(220,220,235,90),'nevoaVenenosa':(140,200,60,110),'capimSeco':(230,200,60,90),'lamacal':(110,80,40,140)}
for zn in J['zonas']: circ(zn['x'],zn['z'],zn['r'],fill=ZC[zn['tipo']],outline=(0,0,0,120))
label(-6,86+12,'névoa venenosa',(200,255,120)); label(6,40+20,'névoa do vale (12 m)',(240,240,255)); label(26,32-16,'capinzal seco',(255,230,120)); label(-6,-102-7,'lamaçal',(230,200,150))
# rotas
def line(pts,col,w,dash=None):
    pts=[P(*p) for p in pts]
    if not dash: d.line(pts,fill=col,width=w,joint='curve'); return
    for a,c in zip(pts,pts[1:]):
        L=math.dist(a,c); n=max(1,int(L/dash))
        for k in range(0,n,2):
            t0=k/n; t1=min(1,(k+1)/n)
            d.line([(a[0]+(c[0]-a[0])*t0,a[1]+(c[1]-a[1])*t0),(a[0]+(c[0]-a[0])*t1,a[1]+(c[1]-a[1])*t1)],fill=col,width=w)
# rotas de rivais (finas)
for r in J['rivais']: line(r['rota'],tuple(int(r['cor'][i:i+2],16) for i in (1,3,5))+(150,),1)
RH=J['rotasHaruki']
line(RH['seguroVau'],(60,220,90),4,dash=7)
for k in ('a1Troncos','a2Capinzal','a3Vale'): line(RH[k],(255,120,30),4,dash=7)
line(RH['principal'],(255,235,40),5)
label(16,-82,'A1 troncos',(255,160,80),FS); label(-46,-60,'caminho seguro (vau)',(120,255,140),FS,dx=-130); label(30,24,'A2 capinzal',(255,160,80),FS); label(-6,72,'A3 vale',(255,160,80),FS,dx=-60)
# obstaculos
for o in J['obstaculos']:
    t=o['tipo']
    if t=='troncos':
        for p in o['pontos']: c=P(*p); d.rectangle([c[0]-6,c[1]-2,c[0]+6,c[1]+2],fill=(140,90,40),outline=(0,0,0))
        label(*o['pontos'][0],'troncos à deriva',(255,220,180))
    elif t=='pedras':
        line([o['de'],o['ate']],(120,120,120),3,dash=4); label(-14,92,'pedras rolando',(220,220,220))
    else:
        x,z=o['x'],o['z']
        sym={'ponteCorda':('▭','ponte de corda quebrada',(200,170,120)),'vau':('≈','vau (desvio pelo riacho)',(150,200,255)),'palicada':('▬','paliçada caída',(200,150,90)),
             'barranco':('▲','barranco + muro baixo',(220,200,170)),'fioSino':('♪','fio com sininhos',(255,255,140)),'estacas':('✖','estacas no fosso',(255,90,90)),
             'rede':('#','rede',(255,140,220)),'tora':('⊘','tora na corda',(255,170,90)),'vespeiro':('✱','vespeiro',(255,210,0))}[t]
        dot(x,z,5,sym[2]); label(x,z,sym[1],sym[2],dy=(-7 if t!='barranco' else 2),dx=(6 if t!='barranco' else -60))
# grupos de candidatos
for gq in J['grupos']:
    if gq['papel']=='corredor': continue
    dot(gq['x'],gq['z'],5,(240,240,240)); 
    label(gq['x'],gq['z'],f"{gq['id'][2:]} ({len(gq['membros'])})",(235,235,235),dy=4)
# infiltrados
for i in J['infiltrados']: dot(i['x'],i['z'],6,(60,60,60),(255,255,255)); label(i['x'],i['z'],f"Corvos ×{i['n']}",(200,200,200),dy=4)
# monstros
for m in J['monstros']:
    if 'pontos' in m:
        for p in m['pontos']: dot(*p,3,(120,255,120))
        label(*m['pontos'][0],'víboras',(160,255,160),dy=4); continue
    col=(170,40,40) if m.get('chefe') else (150,150,170)
    if 'arena' in m: circ(m['arena']['x'],m['arena']['z'],m['arena']['r'],outline=(220,40,40,200),w=2)
    dot(m['x'],m['z'],8 if m.get('chefe') else 6,col,(255,255,255))
    nm={'lobo':f"lobos ×{m['n']}",'javali':'JAVALI DE MUSGO','urso':'URSO DE CICATRIZ'}[m['tipo']]
    label(m['x'],m['z'],nm,(255,150,150) if m.get('chefe') else (210,210,240),FB if m.get('chefe') else FS)
# rivais nos postos/encontros
for r in J['rivais']:
    col=tuple(int(r['cor'][i:i+2],16) for i in (1,3,5))
    if r['postos']:
        p=r['postos'][0]; x,z=p['x'],p['z']
    else: x,z=r['rota'][0]
    c=P(x,z); d.polygon([(c[0],c[1]-9),(c[0]+8,c[1]+6),(c[0]-8,c[1]+6)],fill=col,outline=(255,255,255))
    label(x,z,r['nome'].split()[0].strip('«»'),(255,255,255),F,dx=9,dy=-2)
# embates
for k,e in enumerate(J['embates']):
    label(e['x'],e['z'],f"{e['id']} {e['t']//60}:{e['t']%60:02d}",(255,90,90),FS,dx=-38,dy=6+(12 if e['id']=='E5' else 0))
# marcos, sino, santuarios
for s in J['respiros']: c=P(s['x'],s['z']); d.rectangle([c[0]-4,c[1]-4,c[0]+4,c[1]+4],fill=(0,230,230),outline=(0,0,0))
for i,m in enumerate(J['marcos']):
    c=P(m['x'],m['z']); d.ellipse([c[0]-10,c[1]-10,c[0]+10,c[1]+10],fill=(220,30,30),outline=(255,255,255),width=2); d.text((c[0]-4,c[1]-8),str(i+1),fill=(255,255,255),font=FB)
s=J['sino']; c=P(s['x'],s['z']); d.ellipse([c[0]-11,c[1]-11,c[0]+11,c[1]+11],fill=(255,200,0),outline=(0,0,0),width=2); label(s['x'],s['z'],'SINO DO TOPO',(255,220,60),FB,dx=14)
for k,(x,z) in J['portoes'].items():
    c=P(x,z); d.rectangle([c[0]-7,c[1]-7,c[0]+7,c[1]+7],fill=(255,255,255),outline=(0,0,0)); label(x,z,f'portão {k}',(255,255,255),F,dx=(10 if k!='leste' else -90),dy=(-7 if k!='leste' else 8))
# legenda
lx=W+14; y=14
d.text((lx,y),'Missão 1 — A Prova da Floresta',fill=(30,30,30),font=FB); y+=22
d.text((lx,y),'rota, encontros e perigos (x leste, z norte, m)',fill=(70,70,70),font=FS); y+=24
items=[('linha',(255,235,40),'rota principal (413 m)'),('dash',(255,120,30),'atalhos arriscados A1, A2, A3'),('dash',(60,220,90),'caminho seguro (vau, +108 m)'),
 ('linha',(150,150,150),'rotas dos rivais (cor do clã)'),('marco',(220,30,30),'marco (torii) 1, 2, 3'),('sino',(255,200,0),'Sino do Topo (22, 188)'),
 ('quad',(0,230,230),'santuário = respiro'),('tri',(200,200,200),'rival nomeado (posto)'),('dot',(240,240,240),'grupo de candidatos (n)'),
 ('dot',(60,60,60),'infiltrados dos Corvos'),('dotg',(170,40,40),'mini-chefe (arena)'),('dot',(150,150,170),'matilha de lobos'),('dot',(120,255,120),'víbora do capim'),
 ('dot',(255,90,90),'estacas no fosso'),('dot',(255,140,220),'rede'),('dot',(255,170,90),'tora na corda'),('dot',(255,255,140),'fio com sininhos'),
 ('dot',(255,210,0),'vespeiro'),('dot',(220,200,170),'barranco / muro baixo'),('dot',(200,150,90),'paliçada caída'),
 ('area',(220,220,235),'névoa do vale (visão 12 m)'),('area',(140,200,60),'névoa venenosa'),('area',(230,200,60),'capim seco (fogo)'),('area',(110,80,40),'lamaçal'),
 ('txt',(255,90,90),'E1–E5: embates roteirizados (hora)')]
for kind,col,t in items:
    if kind=='linha': d.line([(lx,y+7),(lx+26,y+7)],fill=col,width=4)
    elif kind=='dash': d.line([(lx,y+7),(lx+10,y+7)],fill=col,width=4); d.line([(lx+16,y+7),(lx+26,y+7)],fill=col,width=4)
    elif kind in('marco','sino','dot','dotg'): d.ellipse([lx+6,y,lx+20,y+14],fill=col,outline=(0,0,0))
    elif kind=='quad': d.rectangle([lx+8,y+2,lx+18,y+12],fill=col,outline=(0,0,0))
    elif kind=='tri': d.polygon([(lx+13,y),(lx+21,y+14),(lx+5,y+14)],fill=col,outline=(0,0,0))
    elif kind=='area': d.rectangle([lx,y,lx+26,y+14],fill=col)
    elif kind=='txt': d.text((lx,y),'E1',fill=col,font=FS)
    d.text((lx+34,y),t,fill=(30,30,30),font=F); y+=21
y+=10
d.text((lx,y),'Chegada dos rivais sem Haruki',fill=(30,30,30),font=FB); y+=20
rows=sorted([(r['chegadaSemHaruki'],r['nome']) for r in J['rivais'] if r['chegadaSemHaruki']])
dead={'rv.tetsu':'E4','rv.hotaru':'E3'}
for t,n in rows:
    rid=[r for r in J['rivais'] if r['nome']==n][0]['id']
    extra=f'  (morre em {dead[rid]})' if rid in dead else ''
    d.text((lx,y),f'{t//60:2d}:{t%60:02d}  {n}{extra}',fill=(30,30,30) if not extra else (150,60,60),font=F); y+=18
d.text((lx,y),'Jun: junto com Haruki',fill=(30,30,30),font=F); y+=18
if INSET:
    im.crop((0,0,W,HH)).save('inset.png')
else:
    ins=Image.open('inset.png'); ins.thumbnail((LEG-20,HH-y-40))
    yy=y+14; d.text((lx,yy),'Detalhe: marco 2 → marco 3',fill=(30,30,30),font=FB)
    im.paste(ins,(lx,yy+20)); d.rectangle([lx,yy+20,lx+ins.size[0],yy+20+ins.size[1]],outline=(0,0,0))
    im.save('/home/user/medieval-rts-3d../design/missao1/mapa-rota.png',optimize=True)
print(im.size)
