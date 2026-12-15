# Melhoria 10 — carreira renderizada. Um perfil "real" é gravado antes e
# conferido depois (nada é perdido). Tela da carreira no menu inicial,
# equipar moldura, resumo ao fim da partida, fechar/reabrir e recarregar o
# save sem contar a partida duas vezes; tudo com a rede desligada.
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path("verificacao/carreira")
out.mkdir(exist_ok=True, parents=True)
port = sys.argv[1] if len(sys.argv) > 1 else "5198"
ARGS = ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"]
KEY = "tres-coroas-carreira"
REAL = {"versao": 1, "pontos": 950, "partidas": 4, "vitorias": 2, "derrotas": 2, "empates": 0, "abates": 61,
        "contadores": {"varkor": 10, "roubos": 1, "emboscadas": 7, "defesas": 12, "invicto": 1, "edificios": 18},
        "cosmetico": None, "processadas": ["a", "b", "c", "d"], "ultima": None}
PRE = 'const a=inspectGame,s=a.state,v=a.v,f=s.teams[s.player];'
errors = []
rows = []
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/chromium", args=ARGS)
    for realm, vw, vh, touch in [(0, 844, 390, True), (2, 1280, 720, False)]:
        ctx = b.new_context(viewport={"width": vw, "height": vh}, has_touch=touch, is_mobile=touch)
        p = ctx.new_page()
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.set_default_timeout(180000)
        p.goto(f"http://localhost:{port}/")
        p.wait_for_function("!!window.inspectGame")
        p.evaluate(f"localStorage.setItem('{KEY}', {json.dumps(json.dumps(REAL))})")
        p.reload()
        p.wait_for_function("!!window.inspectGame")
        ctx.set_offline(True)
        run = lambda code: p.evaluate("()=>{" + PRE + code + "}")
        stored = lambda: json.loads(p.evaluate(f"localStorage.getItem('{KEY}')"))
        click = (lambda sel: p.locator(sel).first.tap()) if touch else (lambda sel: p.locator(sel).first.click())

        link = p.locator(".careerLink")
        assert link.is_visible() and "Capitão" in link.inner_text(), link.inner_text()
        click(".careerLink")
        p.wait_for_selector(".featCard")
        assert p.locator(".featCard").count() == 6
        assert p.locator(".featCard.won").count() == 1  # Matador de Dragões (10/10)
        p.screenshot(path=str(out / f"carreira-{realm}-{vw}.png"))
        click("[data-act=equip-dragao]")
        assert p.evaluate("document.body.dataset.frame") == "dragao"
        assert stored()["cosmetico"] == "dragao"
        click("[data-act=careerBack]")
        p.wait_for_selector(".careerLink")
        # Partida no Modo Herói, salva e encerrada pela vitória.
        run(f"a.action('realm-{realm}');a.action('startHero')")
        mid = run("return s.matchId")
        assert mid
        run("a.advance(5);v.refresh(s)")
        p.wait_for_timeout(400)
        p.screenshot(path=str(out / f"moldura-{realm}-{vw}.png"))
        assert p.locator(".face").first.evaluate("e=>getComputedStyle(e).boxShadow") != "none"
        run("a.action('save')")
        run("s.teams.forEach(t=>{if(t.id!==s.player){const h=s.sites.find(b=>b.team===t.id&&b.type==='salao');h.hp=0}});a.advance(1)")
        p.wait_for_selector(".careerEnd")
        end_text = p.locator(".careerEnd").inner_text()
        assert "+" in end_text and "pontos" in end_text, end_text
        p.screenshot(path=str(out / f"fim-{realm}-{vw}.png"))
        after = stored()
        assert after["partidas"] == 5 and mid in after["processadas"], after
        for k in ["vitorias", "abates"]:
            assert after[k] >= REAL[k]
        assert all(after["contadores"][k] >= REAL["contadores"][k] for k in REAL["contadores"])
        assert after["processadas"][:4] == REAL["processadas"]
        # Fecha e reabre; carrega o save e encerra de novo: não conta outra vez.
        # O servidor de desenvolvimento não tem cache offline: a rede volta só
        # para recarregar a página (o pacote offline é testado à parte).
        ctx.set_offline(False)
        p.reload()
        p.wait_for_function("!!window.inspectGame")
        ctx.set_offline(True)
        assert p.evaluate("document.body.dataset.frame") == "dragao"
        run("a.action('load')")
        assert run("return s.matchId") == mid
        run("s.teams.forEach(t=>{if(t.id!==s.player){const h=s.sites.find(b=>b.team===t.id&&b.type==='salao');h.hp=0}});a.advance(1)")
        p.wait_for_selector(".careerEnd")
        again = p.locator(".careerEnd").inner_text()
        assert "já registrada" in again, again
        assert stored()["partidas"] == 5
        assert stored()["pontos"] == after["pontos"]
        rows.append((realm, vw, end_text.replace("\n", " · ")[:90], after["pontos"], after["partidas"]))
        ctx.close()
    for r in rows:
        print(r)
    print("erros:", errors)
    assert not errors, errors
    b.close()
print("Carreira renderizada OK")
