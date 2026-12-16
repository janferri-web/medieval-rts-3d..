# 1.20 • Campanha pela interface (navegador real, 844×390 e 568×320):
# mapa antes da vitória (Valdória na névoa), vitória com o herói → cerimônia
# com retrato do rei e herói 3D → escolha do presente → mapa revelado →
# nova partida com o presente equipado → recarregar a página (persistência,
# sem nova escolha) → derrota sem cerimônia; perfil antigo com vitória.
# Uso: python test/campanhaUI.py [porta]
import sys, time, json
from pathlib import Path
from playwright.sync_api import sync_playwright

port = sys.argv[1] if len(sys.argv) > 1 else "5198"
out = Path("verificacao/campanha")
out.mkdir(parents=True, exist_ok=True)
errors = []
KEY = "tres-coroas-carreira"


def inside(p, sel, W, H):
    for el in p.locator(sel).all():
        if not el.is_visible():
            continue
        b = el.bounding_box()
        assert b["x"] >= -1 and b["y"] >= -1 and b["x"] + b["width"] <= W + 1 and b["y"] + b["height"] <= H + 1, (sel, b)


def no_overlap(p, sel):
    boxes = [e.bounding_box() for e in p.locator(sel).all() if e.is_visible()]
    for i, a in enumerate(boxes):
        for c in boxes[i + 1:]:
            ox = min(a["x"] + a["width"], c["x"] + c["width"]) - max(a["x"], c["x"])
            oy = min(a["y"] + a["height"], c["y"] + c["height"]) - max(a["y"], c["y"])
            assert ox <= 1 or oy <= 1, (sel, a, c)


with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"])
    for W, H in [(844, 390), (568, 320)]:
        ctx = b.new_context(viewport={"width": W, "height": H}, has_touch=True, is_mobile=True)
        p = ctx.new_page()
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("console", lambda e: errors.append(e.text) if e.type == "error" else None)
        p.set_default_timeout(240000)
        p.goto(f"http://127.0.0.1:{port}/")
        p.evaluate(f"localStorage.removeItem('{KEY}')")
        p.reload()
        p.wait_for_function("!!window.inspectGame")
        time.sleep(1)
        career = lambda: p.evaluate(f"JSON.parse(localStorage.getItem('{KEY}')||'null')")

        # 1. Mapa antes de vencer: Valdória coberta, marcha bloqueada.
        assert "Capítulo 1" in p.locator(".campaignLink").text_content()
        p.locator(".campaignLink").click()
        p.wait_for_selector(".worldMap")
        assert "won" not in p.locator(".worldMap").get_attribute("class")
        assert p.locator(".worldMap .fogValdoria").count() == 1
        assert p.locator("[data-act=march]").is_disabled()
        assert "bloqueada" in p.locator("[data-act=march]").text_content()
        inside(p, "#modal footer button", W, H)
        p.screenshot(path=str(out / f"mapa_antes_{W}.png"))
        p.locator("[data-act=mapBack]").click()
        assert p.locator(".realmIntro").count() == 1, "voltou ao primeiro menu"

        # 2. Partida com o herói de Areia, vitória → cerimônia.
        p.locator("[data-act=realm-1]").click()
        p.locator("[data-act=startHero]").click()
        time.sleep(1.5)
        # Vitória real: os dois rivais caem e o passo da simulação decide (e ocupa a ilha).
        p.evaluate("()=>{const g=inspectGame,s=g.state;s.teams.forEach((t,i)=>{if(i!==s.player)t.dead=true});s.teams[s.player].earned=180;g.advance(0.25)}")
        p.wait_for_selector(".ceremony", timeout=60000)
        time.sleep(2.5)
        txt = p.locator(".ceremony").text_content()
        assert "O chamado do rei" in txt and "Rei de Areia" in txt and "três coroas" in txt
        assert p.locator(".ceremony .king img").get_attribute("src").endswith(".webp")
        assert p.evaluate("(()=>{const c=document.querySelector('.ceremony canvas');return c&&c.width>50})()"), "herói 3D"
        assert "180" in p.locator(".prizes").text_content()
        inside(p, ".ceremony footer button", W, H)
        no_overlap(p, ".prize")
        p.screenshot(path=str(out / f"cerimonia_{W}.png"))
        c = career()
        assert c["campanha"]["pendente"] and "valdoria" in c["campanha"]["regioes"] and c["campanha"]["vencidos"] == [1]
        assert c["campanha"]["territorio"]["bases"] == 4 and c["campanha"]["territorio"]["trabalhadores"] > 0
        assert "4 bases" in p.locator(".prize.land").text_content()

        # 2b. Passeio pela ilha ocupada: base militar e minas com nossos trabalhadores.
        p.locator(".ceremony [data-act=tour]").click()
        p.wait_for_selector(".tourBar")
        assert "Base militar em" in p.locator(".tourBar").text_content()
        assert p.locator("header").evaluate("e=>getComputedStyle(e).visibility") == "hidden"
        time.sleep(5)
        p.screenshot(path=str(out / f"ilha_base_{W}.png"))
        p.locator("[data-act=tourNext]").click()
        assert "Mina de" in p.locator(".tourBar").text_content() and "trabalhadores nossos" in p.locator(".tourBar").text_content()
        time.sleep(5)
        p.screenshot(path=str(out / f"ilha_mina_{W}.png"))
        inside(p, ".tourBar button", W, H)
        p.locator(".tourBar [data-act=summary]").click()
        # O resumo da vitória (a cerimônia já foi vista) oferece "Ver a ilha" de novo.
        p.wait_for_selector("#modal .endBanner.win")
        assert p.locator("#modal footer [data-act=tour]").count() == 1
        p.locator("#modal footer [data-act=worldmap]").click()
        p.wait_for_selector(".worldMap")
        p.locator("[data-act=rewards]").click()

        # 3. Escolha do presente (uma só), aberta pelo mapa.
        p.wait_for_selector(".giftCard")
        assert p.locator(".giftCard").count() == 3
        inside(p, ".giftCard button", W, H)
        no_overlap(p, ".giftCard")
        p.screenshot(path=str(out / f"presente_{W}.png"))
        p.locator("[data-act=gift-coroa_comandante]").click()
        p.wait_for_selector(".worldMap.won")
        time.sleep(1.0)
        p.screenshot(path=str(out / f"mapa_revelando_{W}.png"))
        time.sleep(3.5)
        p.screenshot(path=str(out / f"mapa_depois_{W}.png"))
        c = career()
        assert c["campanha"]["recompensa"] == "coroa_comandante" and not c["campanha"]["pendente"] and c["campanha"]["revelada"]
        assert "na 2.0" in p.locator("[data-act=march]").text_content()
        assert p.locator("[data-act=rewards]").count() == 0, "escolha não aparece de novo"
        # Uma segunda escolha pela ação direta não muda nada.
        p.evaluate("inspectGame.action('gift-guarda_imperial')")
        assert career()["campanha"]["recompensa"] == "coroa_comandante"

        # 4. Nova partida pelo mapa: o presente vem equipado (e uma vez só).
        p.locator("[data-act=startHero]").click()
        time.sleep(1.5)
        g = p.evaluate("(()=>{const s=inspectGame.state,f=s.teams[s.player];return {gear:f.gear,owned:f.owned,player:s.player,rivals:s.teams.filter(t=>t.id!==s.player).map(t=>t.owned||[])}})()")
        assert g["gear"].get("elmo") == "coroa_comandante" and g["owned"].count("coroa_comandante") == 1, g
        assert all("coroa_comandante" not in r for r in g["rivals"])
        # Loja: o presente aparece no espaço do elmo, sem botão de venda.
        p.evaluate("inspectGame.action('shop');inspectGame.action('slot-elmo')")
        p.wait_for_selector(".loja .ware.worn")
        assert "Presente do rei" in p.locator(".loja .ware.worn").text_content()
        assert p.locator(".loja .ware.worn [data-act^=vend]").count() == 0
        time.sleep(2)
        p.screenshot(path=str(out / f"loja_presente_{W}.png"))
        p.evaluate("inspectGame.action('resume')")

        # 5. Recarregar: a campanha persiste; o menu do jogo abre o mapa revelado.
        p.reload()
        p.wait_for_function("!!window.inspectGame")
        time.sleep(1)
        assert "Valdória revelada" in p.locator(".campaignLink").text_content()
        p.locator("[data-act=startHero]").click()
        time.sleep(1)
        p.locator('#menu').click()
        p.locator("#modal [data-act=worldmap]").click()
        p.wait_for_selector(".worldMap.won")
        assert "lift" not in p.locator(".worldMap").get_attribute("class"), "névoa sobe só uma vez"
        p.locator("[data-act=mapBack]").click()
        assert p.locator("#modal [data-act=togglePilot]").count() == 1, "voltou ao menu do jogo"
        p.locator("#modal [data-act=resume]").click()

        # 6. Derrota com o herói: sem cerimônia; nada se perde; resumo tem "Mapa".
        p.evaluate("()=>{const g=inspectGame,s=g.state;s.winner=(s.player+1)%3;s.reason='conquista';g.advance(0.25)}")
        p.wait_for_selector("#modal .endBanner.lose", timeout=60000)
        assert p.locator(".ceremony").count() == 0
        assert p.locator("#modal footer [data-act=worldmap]").count() == 1
        c = career()
        assert "valdoria" in c["campanha"]["regioes"] and c["campanha"]["recompensa"] == "coroa_comandante"
        assert c["campanha"]["historico"][-1]["resultado"] == "derrota"
        ctx.close()

    # 7. Perfil antigo (antes da 1.20) com vitórias: a escolha fica disponível.
    ctx = b.new_context(viewport={"width": 844, "height": 390})
    p = ctx.new_page()
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto(f"http://127.0.0.1:{port}/")
    p.evaluate(f"localStorage.setItem('{KEY}', JSON.stringify({{versao:1,pontos:500,partidas:6,vitorias:2,derrotas:4,contadores:{{}},processadas:['a','b']}}))")
    p.reload()
    p.wait_for_function("!!window.inspectGame")
    time.sleep(1)
    assert "pendente" in p.locator(".campaignLink").text_content()
    p.locator(".campaignLink").click()
    p.wait_for_selector(".worldMap.won")
    p.locator("[data-act=rewards]").click()
    p.locator("[data-act=gift-guarda_imperial]").click()
    p.wait_for_selector(".worldMap")
    c = p.evaluate(f"JSON.parse(localStorage.getItem('{KEY}'))")
    assert c["campanha"]["recompensa"] == "guarda_imperial" and c["pontos"] == 500 and c["vitorias"] == 2
    ctx.close()
    b.close()

errors = [e for e in errors if "favicon" not in e and "GPU stall" not in e]
assert not errors, errors
print("Campanha pela interface OK (844×390 e 568×320)")
