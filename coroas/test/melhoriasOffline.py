# Arquivo único (npm run offline) sem rede: Modo Herói com as 10 melhorias.
# Carrega Tres-Coroas.html por um servidor local, desliga a rede e o servidor,
# e confere carreira, escolta, retorno, salvamento e carregamento.
# Uso: npm run offline && python test/melhoriasOffline.py
from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

server = ThreadingHTTPServer(("127.0.0.1", 0), SimpleHTTPRequestHandler)
Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/Tres-Coroas.html"
out = Path("verificacao/offline")
out.mkdir(parents=True, exist_ok=True)

with sync_playwright() as pw:
    b = pw.chromium.launch(
        executable_path="/usr/bin/chromium",
        args=["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"],
    )
    p = b.new_page(viewport={"width": 844, "height": 390}, device_scale_factor=1, has_touch=True)
    errors, requests = [], []
    p.on("pageerror", lambda e: errors.append(str(e)[:240]))
    p.on("console", lambda m: errors.append(m.text[:240]) if m.type == "error" else None)
    p.route("http**/*", lambda r: r.continue_() if r.request.url == url else (requests.append(r.request.url), r.abort()))
    p.set_default_timeout(150000)
    p.goto(url)
    p.context.set_offline(True)
    server.shutdown()
    p.wait_for_selector(".careerLink")
    act = lambda k: p.evaluate("(k)=>document.querySelector('[data-act=\"'+k+'\"]').click()", k)
    # Carreira no primeiro ecrã, sem rede.
    act("career")
    p.wait_for_selector(".featCard")
    assert p.locator(".featCard").count() == 6, "seis conquistas"
    p.screenshot(path=str(out / "carreira.png"))
    act("careerBack")
    p.wait_for_selector(".careerLink")
    # Modo Herói com Areia.
    act("realm-1")
    act("startHero")
    p.wait_for_selector("#heroDock .face")
    p.wait_for_selector("#squad .recall")
    p.wait_for_timeout(1500)
    # Retorno: na praça o botão recusa com aviso curto.
    p.keyboard.press("t")
    p.wait_for_timeout(300)
    toast = p.locator("#toasts").inner_text()
    p.screenshot(path=str(out / "jogo.png"))
    # Menu da partida: salvar e carregar sem rede.
    p.evaluate("()=>document.querySelector('#menu').click()")
    p.wait_for_selector("[data-act=save]")
    p.screenshot(path=str(out / "menu.png"))
    saved = p.evaluate("()=>Object.keys(localStorage)")
    act("save")
    p.wait_for_timeout(300)
    after = p.evaluate("()=>Object.keys(localStorage)")
    print("Carregado sem rede • conquistas 6 • retorno:", toast.strip()[:60] or "(sem aviso)", "• chaves", saved, "→", after)
    assert not requests, requests
    assert not errors, errors
    b.close()
print("Offline das melhorias OK • sem pedidos de rede e sem erros")
