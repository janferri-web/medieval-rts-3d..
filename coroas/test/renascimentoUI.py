"""Rode com Vite em desenvolvimento: python test/renascimentoUI.py PORTA."""
import sys
from playwright.sync_api import sync_playwright

port = sys.argv[1] if len(sys.argv) > 1 else "5198"
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/chromium", args=[
        "--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader",
        "--disable-dev-shm-usage"])
    p = b.new_page(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(300000)
    # O relógio de renderização fica sob controle do teste.
    p.add_init_script("""const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = f => f.name === 'frame' && document.querySelector('[data-act=startHero]')
          ? (window.playFrame=f, -1) : raf(f);""")
    p.goto(f"http://127.0.0.1:{port}/", wait_until="domcontentloaded")
    p.wait_for_function("!!window.inspectGame && !!window.playFrame")
    assert "você perde" in p.locator("#modal").inner_text()
    print("Escolha de reino e aviso OK")
    for mode in ("startHero", "start"):
        result = p.evaluate("""mode => {
          const a = inspectGame;
          a.action(mode);
          const s = a.state;
          const hero = team => s.units.find(u=>u.team === team && u.kind === 'hero');
          const rival = (s.player + 1) % 3;
          hero(rival).hp = 0;
          a.advance(.25);
          if (s.winner != null || s.teams[rival].dead) throw Error("Rival eliminado");
          a.action("goals");
          const goals = document.querySelector("#modal").innerText;
          a.action("resume");
          hero(s.player).hp = 0;
          a.advance(.25);
          playFrame(performance.now()+500);
          return [goals,document.querySelector("#modal").innerText,s.winner];
        }""", mode)
        assert "Sem herói" in result[0], result[0]
        assert "Derrota" in result[1] and "caiu em batalha" in result[1] and result[2] == -2, result
        assert "Renasce" not in result[1] and p.locator("#returning").count() == 0
        assert p.locator(f'#modal [data-act="{mode}"]').is_visible()
        print(mode, "derrota e opção de nova partida OK")
    assert not errors, errors
    b.close()
