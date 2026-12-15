"""Experimentos isolados para medir o fim das partidas. Rode da raiz de coroas."""
import subprocess,shutil,tempfile
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
base=Path.cwd()
out=base/'verificacao/vanguarda'
out.mkdir(parents=True,exist_ok=True)
def run(mode):
    with tempfile.TemporaryDirectory(dir=base.parent) as temp:
        p=Path(temp)
        for name in ('src','test'):shutil.copytree(base/name,p/name)
        for name in ('public','node_modules','package.json'):(p/name).symlink_to(base/name)
        game=p/'src/game.js'
        js=game.read_text().replace('f.dead = true;', 'f.dead = true; s.duelAt ??= Math.min(warTime, s.time + 180);')
        if mode=='guerra':
            js=js.replace('s.time >= warTime','s.time >= (s.duelAt ?? warTime)').replace('s.time < warTime','s.time < (s.duelAt ?? warTime)')
        game.write_text(js)
        rules=p/'src/conquest.js'
        text=rules.read_text().replace('s.time < warTime','s.time < (s.duelAt ?? warTime)').replace('s.time - warTime','s.time - (s.duelAt ?? warTime)')
        if mode=='guerra':text=text.replace('s.time >= warTime','s.time >= (s.duelAt ?? warTime)')
        rules.write_text(text)
        subprocess.run(['node','test/matches.js','81',out/(mode+'.json'),'8102','--aldeia'],cwd=p,check=True)
with ThreadPoolExecutor(max_workers=2) as pool:
    list(pool.map(run,['cerco','guerra']))
