# 2.1 • Combate de Lâmina no navegador: arcos dos 3 cortes (o 3º vermelho e
# largo), faíscas e sangue no alvo, contador da série, rastro da esquiva,
# cargas no botão, esquiva perfeita (câmera lenta + clarão) e aparar
# (pausa de impacto + choque de lâminas). Salva quadros em verificacao/lamina.
# Uso: servidor na porta 5198; python3 test/laminaUI.py [porta]
import json
import sys
from base64 import b64decode
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path("verificacao/lamina")
out.mkdir(exist_ok=True, parents=True)
port = next((a for a in sys.argv[1:] if a.isdigit()), "5198")
# --tela 568x320 repete tudo numa tela menor (quadros com sufixo).
size = next((sys.argv[i + 1] for i, a in enumerate(sys.argv) if a == "--tela"), "844x390")
VW, VH = map(int, size.split("x"))
tag = "" if size == "844x390" else "-" + size
ARGS = ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"]
errors = []

SETUP = """async()=>{
const a=inspectGame,s=a.state,v=a.v,w=a.w,f=s.teams[s.player];
const game=await import('/src/game.js'),pilot=await import('/src/pilot.js'),fx=await import('/src/laminaFX.js');
const h=game.champion(s,f);
s.teams.forEach(t=>t.auto=false);
const t=w.towns[f.id],spot=w.near({x:t.x,z:t.z-40});
const foes=s.units.filter(u=>u.team!==s.player&&u.kind==='w'&&u.hp>0).slice(0,4);
s.units=[h,...foes];
s.strikes.length=0;
Object.assign(h,{x:spot.x,z:spot.z,hp:5000,dest:null,wp:null,mark:null,angle:0,prevX:spot.x,prevZ:spot.z});
foes.forEach((u,i)=>Object.assign(u,{kind:'sw',hp:100000,x:spot.x+[-0.6,1.6,-2.2,2.6][i],z:spot.z+[2.2,2.8,3.6,4.4][i],stun:999,cd:99,dest:null,wp:null,prevX:0,prevZ:0}));
foes.forEach(u=>{u.prevX=u.x;u.prevZ=u.z});
window.L={a,s,v,w,f,h,foes,game,pilot,fx,acc:0,paces:[]};
L.step=(n=1,stick=null,draw=false,raw=false)=>{for(let i=0;i<n;i++){const felt=fx.feel(s,performance.now(),h),pace=raw?1:felt;L.paces.push(pace);
 for(const u of s.units){if(u!==h){u.prevX=u.x;u.prevZ=u.z}}
 L.acc=game.advanceFrame(w,s,L.acc,pace/60,stick);if(draw)L.draw()}};
L.draw=()=>{v.panTo(h);v.draw(s,new Set(),null,1/60,L.acc)};
L.shot=()=>{L.draw();const sc=document.querySelector('#scene'),ov=document.querySelector('#overlay');
 const c=document.createElement('canvas');c.width=ov.width;c.height=ov.height;const g=c.getContext('2d');
 g.drawImage(sc,0,0,c.width,c.height);g.drawImage(ov,0,0);
 const d=ov.getContext('2d').getImageData(0,0,ov.width,ov.height).data;let red=0,white=0,blood=0;
 for(let i=0;i<d.length;i+=4){if(d[i+3]<40)continue;const r=d[i],gg=d[i+1],b=d[i+2];
  if(r>200&&gg<110&&b<110)red++;else if(r>150&&gg>200&&b>230)white++;if(r>120&&r<230&&gg<50&&b<60)blood++;}
 return {img:c.toDataURL('image/png').split(',')[1],red,white,blood}};
return {spot,foes:foes.length};
}"""

with sync_playwright() as pw:
    b = pw.chromium.launch(args=ARGS)
    ctx = b.new_context(viewport={"width": VW, "height": VH}, has_touch=True, is_mobile=True)
    p = ctx.new_page()
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("console", lambda m: m.type == "error" and errors.append(m.text))
    p.set_default_timeout(240000)
    p.goto(f"http://127.0.0.1:{port}/")
    p.wait_for_function("!!window.inspectGame")
    p.evaluate("()=>inspectGame.action('startHero')")
    p.wait_for_timeout(1500)
    p.evaluate("()=>document.querySelector('#pause').click()")
    p.wait_for_timeout(300)
    print("arena", p.evaluate(SETUP))
    # Câmera mais próxima (o jogador também pode aproximar) para ver os detalhes.
    p.evaluate("()=>{L.v.rts.zoomTo(0)}")
    p.wait_for_timeout(1500)
    report = {}

    def save(name, r):
        (out / (name + tag + ".png")).write_bytes(b64decode(r.pop("img")))
        report[name] = r
        print(name, r, flush=True)

    # 1) Três cortes: captura logo depois do contato de cada um.
    p.evaluate("()=>{L.pilot.attackNearest(L.w,L.s)}")
    for cut in (1, 2, 3):
        r = p.evaluate("""(cut)=>{const {s,h}=L;
          for(let k=0;k<400;k++){
            if(h.slashCut===cut&&h.contact>0&&s.time+L.acc>=h.contact+0.035&&h.contact!==L.lastShot)break;
            L.step(1)}
          L.lastShot=h.contact;const r=L.shot();r.cut=h.slashCut;r.chain=L.f.chain?.n||0;
          r.slashes=(s.slashes||[]).filter(e=>e.at>=h.contact-0.01).length;return r}""", cut)
        assert r["cut"] == cut, r
        save(f"corte{cut}", r)
    assert report["corte1"]["white"] > 150, "arco claro no 1º corte"
    assert report["corte3"]["red"] > 150, "arco vermelho no 3º corte"
    assert report["corte3"]["red"] > report["corte1"]["red"] + 100
    assert any(report[k]["blood"] > 0 for k in report), "gotas de sangue"
    stops = p.evaluate("()=>L.paces.filter(x=>x<0.1).length")
    report["quadrosPausa"] = stops
    assert stops >= 3, "pausa de impacto nos acertos"

    # 2) Série: mais alguns cortes e o contador aparece na tela.
    # (O teste roda mais rápido que o relógio real; sem a pausa de impacto aqui.)
    p.evaluate("()=>L.step(60*5,null,false,true)")
    for _ in range(4):
        p.wait_for_timeout(250)
        if p.evaluate("()=>!document.querySelector('#series').hidden"):
            break
    serie = p.evaluate("()=>{const e=document.querySelector('#series');return {hidden:e.hidden,text:e.textContent,n:L.f.chain.n,box:e.getBoundingClientRect().toJSON()}}")
    print("série", serie)
    assert not serie["hidden"] and str(serie["n"]) + " golpes" in serie["text"], serie
    assert "Feroz!" in serie["text"] if serie["n"] >= 10 else True
    p.screenshot(path=str(out / ("serie" + tag + ".png")))
    box = serie["box"]
    for sel in ["#map", "header", "#pilot .orb.c3"]:
        o = p.evaluate("(s)=>document.querySelector(s)?.getBoundingClientRect().toJSON()", sel)
        if o:
            sobre = not (box["right"] <= o["left"] or o["right"] <= box["left"] or box["bottom"] <= o["top"] or o["bottom"] <= box["top"])
            assert not sobre, ("série sobre", sel, o)
    report["serie"] = serie

    # 3) Esquiva: rastro no meio do movimento e cargas no botão.
    r = p.evaluate("""()=>{const {s,h,foes}=L;foes.forEach(u=>{u.x+=40;u.prevX=u.x});L.h.mark=null;h.target=null;
       L.step(30,null,false,true);L.paces.length=0;
       const ok=L.pilot.sidestep(L.w,s,{x:1,z:0},L.acc);
       for(let k=0;k<9;k++)L.step(1,null,true);
       const r=L.shot();r.ok=ok;r.rolling=!!h.roll;r.hx=h.x;return r}""")
    assert r["ok"], "esquivou"
    save("esquiva", r)
    assert report["esquiva"]["white"] > 300, "rastro da esquiva"
    p.wait_for_timeout(400)
    charges = p.evaluate("()=>document.querySelector('#pilot .evade').dataset.charges")
    report["cargasDepoisDeUma"] = charges
    print("cargas no botão", charges)
    assert charges == "1", charges
    p.locator("#pilot .evade").screenshot(path=str(out / ("botaoEsquiva" + tag + ".png")))

    # 4) Esquiva perfeita: golpe chegando; câmera lenta e clarão.
    r = p.evaluate("""()=>{const {s,h,foes}=L;L.step(60*3,null,false,true);
       const t=foes[0];Object.assign(t,{hp:100000,x:h.x+1.5,z:h.z+1.2,stun:0});
       s.strikes.push({target:h.id,from:t.id,team:t.team,d:300,travel:0,at:s.time+0.25,x:t.x,z:t.z,tx:h.x,tz:h.z});
       const hp=h.hp;L.paces.length=0;
       const ok=L.pilot.sidestep(L.w,s,{x:-1,z:0},L.acc);
       for(let k=0;k<6;k++)L.step(1,null,true);
       const r=L.shot();r.ok=ok;r.perfect=h.perfectAt!=null;r.slow=L.paces.filter(x=>x>0.3&&x<0.4).length;
       L.step(40);r.hpPerdido=hp-h.hp;return r}""")
    assert r["ok"] and r["perfect"] and r["slow"] >= 5 and r["hpPerdido"] == 0, r
    save("esquivaPerfeita", r)

    # 5) Aparar: guarda no instante do golpe; pausa, lentidão e choque.
    r = p.evaluate("""()=>{const {s,h,foes}=L;L.step(60*2,null,false,true);
       const t=foes[1];Object.assign(t,{hp:100000,x:h.x,z:h.z+2.2,stun:0,cd:99});t.prevX=t.x;t.prevZ=t.z;
       s.strikes.push({target:h.id,from:t.id,team:t.team,d:100,travel:0,at:s.time+0.25,x:t.x,z:t.z,tx:h.x,tz:h.z});
       L.paces.length=0;const ok=L.pilot.defend(s,true,L.acc);
       for(let k=0;k<40&&h.parryClash==null;k++)L.step(1);
       for(let k=0;k<3;k++)L.step(1,null,true);
       const r=L.shot();r.ok=ok;r.clash=h.parryClash!=null;r.stun=t.stun-s.time;
       r.pause=L.paces.filter(x=>x<0.1).length;r.slow=L.paces.filter(x=>x>0.3&&x<0.4).length;return r}""")
    assert r["ok"] and r["clash"] and r["stun"] > 0.5 and r["pause"] >= 1, r
    save("aparar", r)
    p.evaluate("()=>L.pilot.defend(L.s,false,L.acc)")

    b.close()

(out / ("relatorio" + tag + ".json")).write_text(json.dumps(report, indent=1, ensure_ascii=False))
assert not errors, errors
print("Lâmina na tela OK")
