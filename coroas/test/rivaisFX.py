# Melhoria 3 — técnicas dos heróis rivais renderizadas no jogo: a IA de cada
# reino percebe o herói do jogador, espera o tempo de reação e lança a técnica.
# Uso: servidor de desenvolvimento na porta 5198; python3 test/rivaisFX.py
import base64, subprocess, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path("verificacao/rivais")
out.mkdir(exist_ok=True, parents=True)
port = sys.argv[1] if len(sys.argv) > 1 else "5198"
W, H = 960, 540
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"])
    p = b.new_page(viewport={"width": W, "height": H}, has_touch=True, is_mobile=True)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(180000)

    def run(code):
        return p.evaluate('()=>{const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player],h=s.units.find(u=>u.team===s.player&&u.kind==="hero");' + code + "}")

    result = []
    # (reino do jogador, rival que vai agir)
    for player, rival in [(1, 0), (2, 1), (0, 2)]:
        p.goto(f"http://localhost:{port}/")
        p.wait_for_function("!!window.inspectGame")
        run(f"a.action('realm-{player}');a.action('startHero');document.querySelector('#pause').click()")
        run(f"""s.teams.forEach(t=>t.auto=t.id==={rival});
          const r=s.units.find(u=>u.team==={rival}&&u.kind==='hero');
          s.teams[{rival}].heroXP=95;r.xp=95;
          Object.assign(h,{{x:0,z:52,hp:900,stun:9999,dest:null}});
          Object.assign(r,{{x:0,z:38,angle:0,dest:null}});
          for(const u of s.units)if(u.team!=={rival}&&u!==h&&Math.hypot(u.x,u.z-45)<30)Object.assign(u,{{x:u.x+80}});
          v.panTo({{x:0,z:45}});v.rts.yaw=v.rts.yawGoal=1.05;v.rts.zoom=v.rts.zoomGoal=0;v.refresh(s)""")
        cast = None
        for k in range(40):
            run("a.advance(.25)")
            cast = run(f"const m=s.magic?.find(m=>m.team==={rival});return m?{{key:m.key,t:s.time,lvl:s.teams[{rival}].heroXP}}:null")
            if cast:
                break
        assert cast, f"rival {rival} não lançou"
        frames = []
        for k in range(16):
            sub = k % 4
            if k and sub == 0:
                run("a.advance(.25)")
            data = run(f"""v.draw(s,new Set([h.id]),null,1/16,{sub}*0.0625);
              const o=document.querySelector('#overlay'),base=document.querySelector('#scene'),cv=document.createElement('canvas');
              cv.width={W};cv.height={H};const c=cv.getContext('2d');c.drawImage(base,0,0,{W},{H});c.drawImage(o,0,0,{W},{H});
              return cv.toDataURL('image/jpeg',.85).split(',')[1]""")
            frames.append(data)
        # Painel 2×2 com quatro instantes da técnica.
        names = []
        for j, k in enumerate([3, 7, 11, 15]):
            fn = out / f"_q{j}.jpg"
            fn.write_bytes(base64.b64decode(frames[k]))
            names.append(str(fn))
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *sum([["-i", n] for n in names], []), "-filter_complex",
                        "[0][1][2][3]xstack=inputs=4:layout=0_0|w0_0|0_h0|w0_h0,scale=1280:-1", "-q:v", "4",
                        str(out / f"rival{rival}-{cast['key']}.jpg")], check=True)
        for n in names:
            Path(n).unlink()
        result.append((rival, cast))
    print(result)
    print("erros:", errors)
    assert not errors, errors
    b.close()
print("Técnicas dos rivais renderizadas OK")
