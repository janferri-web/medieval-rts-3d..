"""Resume os dois lotes de 135 partidas do teste conquestSeries."""
from pathlib import Path
from statistics import median
from collections import Counter
import csv
import json

folder = Path("verificacao/conquista")
records = sorted((json.loads(line) for label in ['final','controle']
                  for part in folder.glob(label+'-*.jsonl')
                  for line in part.read_text().splitlines()),key=lambda r:r['seed'])
assert [r['seed'] for r in records] == [n+i for n in (27810,96203) for i in range(135)]
names = ["Aurora","Areia","Falcão"]
plans = ["Economia","Centro","Ofensiva"]
levels = ["Fácil","Normal","Difícil"]
def clock(value):
    minutes, seconds = divmod(round(value),60)
    return f"{minutes}:{seconds:02}"
with (folder/"resultados.csv").open("w",encoding='utf-8-sig',newline='') as fp:
    table = csv.writer(fp,delimiter=';')
    table.writerow(["Semente","Dificuldade","Plano Aurora","Plano Areia","Plano Falcão","Vencedor","Plano vencedor","Motivo","Duração em segundos","Guerra Total","Trocas de controle incluindo a primeira captura","Primeiro Coração","Pontos de trajeto","Bloqueios","Ordens travadas","Estoques inválidos"])
    for r in records:
        table.writerow([r['seed'],levels[r['d']],*[plans[i] for i in r['plans']],names[r['winner']] if r['winner'] in range(3) else 'Sem vencedor',plans[r['plan']] if 'plan' in r else '',r['reason'],str(r['time']).replace('.',','),int(r['time']>=1500),r['changes'],names[r['firstHeart']] if 'firstHeart' in r else '',r['points'],r['blocked'],r['orders'],r['badStock']])
for name,group in [('Total',records)]+[(label,[r for r in records if r['d']==i])for i,label in enumerate(levels)]:
    wins = Counter(r['winner'] for r in group)
    print(name,len(group),[wins[i] for i in range(3)],clock(median(r['time'] for r in group)),sum(r['time']>=1500 for r in group))
print('Por plano',Counter(plans[r['plan']] for r in records if 'plan' in r))
print('Fortaleza',sum(r['changes']>0 for r in records),'Coração',Counter(names[r['firstHeart']] for r in records if 'firstHeart' in r))
print('Trajetos',sum(r['points'] for r in records))
print('Tempos',clock(min(r['time'] for r in records)),clock(max(r['time'] for r in records)),sum(900<=r['time']<=1500 for r in records))
assert all(r['winner'] in range(3) and r['reason']=='Conquista' and not (r['blocked'] or r['orders'] or r['badStock']) for r in records)
