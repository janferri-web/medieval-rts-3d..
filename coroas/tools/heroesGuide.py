from pathlib import Path
import base64,json
views=[
('heroi','Barra do herói','H','Recrute o herói em Exército após construir o Quartel. Pressione H para centralizá-lo. Toque no nome dele para abrir a ficha de habilidades.'),
('loja','Arsenal Real','I','Escolha uma peça e confirme a compra. Quatro dos seis equipamentos cabem no inventário. Cada compra usa o ouro da aldeia. A loja pausa a partida.'),
('mobile','Inventário','Toque','A coroa e o anel já estão equipados. Para liberar uma vaga, toque na peça e escolha Vender. A revenda devolve 70% do preço, arredondado para baixo.'),
('livro','Ficha de Aurel','Grau 1','A cada 50 XP, o dano básico aumenta 8%, até o grau 3. A suprema exige o grau 1. Participar de um abate próximo dá 15 XP por soldado e 30 por herói.'),
('mira2','Mira da investida','3','Escolha a direção antes de avançar. A área dourada indica a trajetória. Toque no chão para confirmar ou cancele a mira sem gastar a habilidade.'),
('0linha','Aurel · Investida imperial','3','Aurel avança até 11 m. Os inimigos atingidos sofrem 34 de dano, são empurrados e ficam atordoados por meio segundo.'),
('0suprema','Aurel · Julgamento do Sol','4','Após 1,25 s, o sol atinge a área. Aliados dentro do círculo recebem proteção por 5 s. Os adversários têm tempo para sair antes do impacto.'),
('impacto3','Aurel · Impacto em área','4','Três inimigos permaneceram no raio e receberam 60 de dano cada. O círculo azul nos pés de Aurel indica a proteção.'),
('1linha','Nadir · Lâmina do deserto','3','Nadir avança até 5 m e atinge inimigos numa linha de 19 m. Ao sair do capim, ele ganha velocidade por 3 s.'),
('1suprema','Nadir · Tempestade de areia','4','A tempestade atinge uma área de 10 m de raio. Tropas atingidas perdem 45% de visão e 35% de velocidade por 6 s.'),
('2linha','Elara · Flecha perfurante','3','Elara dispara numa linha de 28 m e recua até 4 m se houver espaço. Procure alinhar vários inimigos antes de disparar.'),
('2suprema','Elara · Chuva de prata','4','O impacto acontece após 1,5 s. Mire no caminho da tropa inimiga ou proteja um ponto de passagem estreito.')]
for n,v in enumerate(views):views[n]=[base64.b64encode(Path('verificacao/herois/'+v[0]+'.png').read_bytes()).decode(),*v[1:]]
html='''<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Três Coroas • Heróis e Arsenal Real</title>
<style>
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at top left,#213e3d,transparent 65%),#08171c;color:#f6e6bf;font:16px/1.45 system-ui}main{width:min(96%,1280px);margin:2.5vh auto}header,footer{display:flex;align-items:center;gap:10px;justify-content:space-between}h1,h2{font:normal clamp(27px,3.6vw,50px) Georgia;margin:6px 0 18px}small{color:#dbb874;font-size:12px;font-weight:700;letter-spacing:.15em}h2{font-size:26px;margin:0}section{display:grid;grid-template-columns:minmax(220px,24%) 1fr;gap:18px}nav{display:grid;gap:5px;align-content:start}button,kbd{font:600 14px system-ui;color:#e7dcc8;background:#182e34;border:1px solid #927d505e;padding:10px;border-radius:6px;cursor:pointer;text-align:left}button:hover{background:#34504b}button[aria-pressed=true],kbd{background:#eacc89;color:#172528}kbd{flex-shrink:0;padding:5px 11px;cursor:default}img{display:block;width:100%;border:1px solid #bda46e;border-radius:7px;margin-bottom:12px}p{margin:8px 0;color:#c2d5cb}footer{padding:14px 0;font-size:13px;color:#94aaab}footer div{display:flex;gap:7px}@media(max-width:880px){section{display:flex;flex-direction:column;gap:9px}nav{display:flex;overflow:auto}button{white-space:nowrap}h2{font-size:21px}h1{margin-bottom:8px}small{font-size:10px}p{font-size:14px}}
</style>
<main><header><small>♛ &nbsp; TRÊS COROAS</small><small id="number"></small></header><h1>Heróis e Arsenal Real</h1>
<section><nav></nav><div><img id="shot" alt=""><header><h2></h2><kbd></kbd></header><p></p></div></section><footer>Capturas de combates controlados no jogo. O ouro e a experiência iniciais foram definidos para o teste.<div><button onclick="selectView(i-1)">←</button><button onclick="selectView(i+1)">→</button></div></footer></main>
<script>
const views=DATA;let i=0;const buttons=views.map((v,index)=>{const b=document.createElement('button');b.textContent=v[1];b.onclick=()=>selectView(index);document.querySelector("nav").append(b);return b});
function selectView(index){i=(index+views.length)%views.length;const [img,title,key,details]=views[i];document.querySelector("#shot").src="data:image/png;base64,"+img;document.querySelector("#shot").alt=title;document.querySelector('h2').textContent=title;document.querySelector('kbd').textContent=key;document.querySelector('p').textContent=details;document.querySelector('#number').textContent=(i+1)+' / '+views.length;buttons.forEach((b,j)=>b.setAttribute("aria-pressed",i===j));if(innerWidth<=880)buttons[i].scrollIntoView({inline:'center',block:'nearest'})}
document.onkeydown=e=>{if(e.key==='ArrowRight')selectView(i+1);if(e.key==='ArrowLeft')selectView(i-1)};selectView(0)
</script></html>'''
Path('Guia-Herois.html').write_text(html.replace('=DATA;','='+json.dumps(views)+';'))
