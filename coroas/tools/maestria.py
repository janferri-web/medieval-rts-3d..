from pathlib import Path
from base64 import b64encode
out=Path('verificacao/maestria')
scenes=[
('heroi','No campo','No canto direito, toque no retrato para selecionar o herói ou no nome para abrir o livro. As quatro casas marcam a disponibilidade das habilidades. H centraliza a câmera.'),
('escolha','Escolha aos 50 XP','A suprema é liberada no primeiro grau. Você também pode escolher uma especialização até o fim da partida. Aurel decide entre cura e proteção, Nadir entre mobilidade e enfraquecimento e Elara entre visão e precisão.'),
('par','O Arsenal Real','I abre a loja. Veja a peça complementar e confira o saldo previsto antes da compra. Se faltar ouro para manter a Prosperidade, o Arsenal avisa. Toque na peça sugerida para inspecioná-la.'),
('mobile','Duas peças, um bônus','Coroa e escudo protegem as tropas próximas. Botas e anel reduzem a recarga da primeira habilidade. Espada e amuleto recuperam vida ao ganhar experiência em caçadas. Vender uma peça desfaz a combinação.'),
('triunfo','Uma vitória do herói','Cada grau acrescenta uma luz ao redor do herói. Um clarão e um acorde acompanham o golpe final em um herói rival ou em Varkor. A divisão do ouro do dragão permanece igual.'),
('fim','A crônica da partida','Expanda o histórico para rever os momentos do herói e o total de ativações de cada habilidade. A crônica registra até 40 acontecimentos e acompanha a partida salva.')]
html='''<!doctype html><html lang="pt-BR"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Maestria • Três Coroas</title><style>*{box-sizing:border-box}body{font:16px/1.55 system-ui;color:#d3e5df;margin:auto;background:#08191d;max-width:940px;padding:24px}small{font-weight:700;letter-spacing:.17em;color:#e3b567}h1,h2{font:normal 44px/1.1 Georgia;color:#ffedc8;margin:14px 0}h2{font-size:30px}p{max-width:74ch}img{max-width:100%;width:100%;border-radius:9px;border:1px solid #53615b}figure{margin:22px 0}nav{display:flex;gap:6px;flex-wrap:wrap}button{border-radius:6px;border:1px solid #455d5c;background:#1b3536;color:#e4eacb;padding:10px 14px;cursor:pointer}button[aria-pressed=true]{background:#e6bc6a;color:#11211f}footer{font-size:13px;color:#a5b9b5}</style><small>IMPÉRIO MEDIEVAL　 /　 TRÊS COROAS</small><h1>Heróis e Arsenal</h1><nav>'''
for i,label in enumerate(['Comandos','Especializações','Arsenal','Pares','Efeitos','Crônica']):html+=f'<button onclick="show({i})">{label}</button>'
html+='</nav>'
for i,(name,h,p) in enumerate(scenes):
 image=b64encode((out/(name+'.png')).read_bytes()).decode()
 html+=f'<figure {"hidden" if i else ""}><img src="data:image/png;base64,{image}" alt="{h}"><figcaption><h2>{h}</h2><p>{p}</p></figcaption></figure>'
Path('Guia-Maestria.html').write_text(html+'''<footer>Cenas de teste da versão de desenvolvimento. A partida normal começa com dez trabalhadores. Recrute o herói no Exército após concluir o Quartel.</footer><script>function show(n){document.querySelectorAll('figure').forEach((f,i)=>f.hidden=i!==n);document.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',i===n))}show(0)</script></html>''')
