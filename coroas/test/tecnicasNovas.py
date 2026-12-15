# Captura quadro a quadro das três técnicas novas no jogo real (Chromium + SwiftShader).
# Gera PNG por quadro, uma folha de contato e um MP4 por técnica em verificacao/tecnicas.
# Uso: servidor de desenvolvimento na porta 5198; python3 test/tecnicasNovas.py
import base64, subprocess, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path("verificacao/tecnicas")
out.mkdir(exist_ok=True, parents=True)
port = sys.argv[1] if len(sys.argv) > 1 else "5198"
W, H = 960, 540
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"])
    p = b.new_page(viewport={"width": W, "height": H}, has_touch=True, is_mobile=True)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("console", lambda e: errors.append(e.text) if e.type == "error" else None)
    p.set_default_timeout(180000)
    p.goto(f"http://localhost:{port}/")
    p.wait_for_function("!!window.inspectGame")

    def run(code):
        return p.evaluate('()=>{const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero");' + code + "}")

    names = {0: "dragao", 1: "mao", 2: "investida"}
    for i in [0, 1, 2]:
        run(f"a.action('realm-{i}');a.action('startHero');document.querySelector('#pause').click()")
        run("""Object.assign(h,{x:0,z:%d,angle:0});""" % (44 if i == 2 else 40) + """
         s.teams.forEach(t=>t.auto=false);
         const foes=s.units.filter(u=>u.team!==f.id&&u.kind==='w').slice(0,5);
         foes.forEach((u,j)=>Object.assign(u,{kind:['sw','sp','sw','ar','sp'][j],hp:900,stun:300,mode:'idle',
           x:[0,1.6,-1.6,2.4,-2.4][j],z:[52,53.5,53.5,56,56][j],angle:Math.PI}));
         window.alvo=foes[0].id;
         a.advance(.25);v.refresh(s)""")
        p.evaluate("""async ()=>{const {cast}=await import('/src/game.js');window.fire=(s,h,i,p)=>cast(s,h,i,p,inspectGame.w)}""")
        # Câmera lateral e próxima, para ler o corpo, a mão e o rastro.
        run("v.rts.setProfile&&v.rts.setProfile('hero');v.panTo({x:0,z:48});v.rts.yaw=v.rts.yawGoal=1.05;v.rts.zoom=v.rts.zoomGoal=0;v.rts.update&&v.rts.update(1,false);v.refresh(s)")
        alvo = "{x:0,z:52}"
        ok = run(f"a.advance(.25);return fire(s,h,2,{alvo})")
        assert ok, "técnica não saiu"
        frames = []
        n = 30
        for k in range(n):
            sub = k % 4
            if k and sub == 0:
                run("a.advance(.25)")
            data = run(f"""v.draw(s,new Set([h.id]),null,1/16,{sub}*0.0625);
              const o=document.querySelector('#overlay'),base=document.querySelector('#scene'),cv=document.createElement('canvas');
              cv.width={W};cv.height={H};const c=cv.getContext('2d');c.drawImage(base,0,0,{W},{H});c.drawImage(o,0,0,{W},{H});
              return cv.toDataURL('image/png').split(',')[1]""")
            fn = out / f"{names[i]}_{k:02d}.png"
            fn.write_bytes(base64.b64decode(data))
            frames.append(fn)
        info = run("return {clip:v.actors.get(h.id).currentName,hp:s.units.filter(u=>u.team!==f.id&&u.hp<900).length,stun:s.units.filter(u=>u.team!==f.id&&u.stun>s.time&&u.stun<200).length, z:h.z}")
        print(names[i], info)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", "8", "-i", str(out / f"{names[i]}_%02d.png"),
                        "-vf", "tile=6x5:padding=4:color=0x161210,scale=1920:-1", "-frames:v", "1", "-q:v", "4", str(out / f"{names[i]}-folha.jpg")], check=True)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", "12", "-i", str(out / f"{names[i]}_%02d.png"),
                        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-vf", "scale=960:-2", str(out / f"{names[i]}.mp4")], check=True)
        p.goto(f"http://localhost:{port}/")
        p.wait_for_function("!!window.inspectGame")
    print("erros:", errors[:5])
    assert not [e for e in errors if "WebGL" not in e], errors
    b.close()
