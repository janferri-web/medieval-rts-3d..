from playwright.sync_api import sync_playwright
import pathlib
import sys

dest = pathlib.Path(sys.argv[1] if len(sys.argv)>1 else "verificacao/interface")
dest.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox","--enable-unsafe-swiftshader","--use-angle=swiftshader","--disable-dev-shm-usage"])
    page=browser.new_page(viewport={"width":844,"height":390}, has_touch=True)
    page.set_default_timeout(100000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("console",lambda e:errors.append(e.text) if e.type=="error" else None)
    page.goto("http://localhost:5173/")
    page.wait_for_selector("[data-act=start]")
    def run(body):
        return page.evaluate("()=>{const a=inspectGame,s=a.state,act=a.action,panel=document.getElementById('panel');"+body+"}")
    def shot(name):
        page.screenshot(path=str(dest/(name+".png")))
    def frame():
        page.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))")
    run("act('start');document.getElementById('pause').click();act('king')")
    frame()
    for name,action in [('conselho','king'),('obras','build'),('exercito','army')]:
        run("act('close');act('"+action+"')")
        if name=="obras":
            assert page.locator('.lotTitle img').first.evaluate('(im)=>im.complete && im.naturalWidth===160')
        shot(name)
    page.locator("#stats button").first.tap()
    assert page.locator(".ledger tbody tr").count()==4
    run("act('close');act('idle')")
    page.locator("[data-act=task-madeira]").tap()
    run("for(let i=0;i<160&&!s.units.slice(0,10).some(u=>u.bag);i++)a.advance(.25)")
    page.locator("#stats button").nth(2).tap()
    report=page.locator(".ledger tbody tr").first.locator('td').all_text_contents()
    print("Madeira em estoque, equipe, em transporte, entregue", report, flush=True)
    assert int(report[1])==12 and int(report[2])>0
    shot('entregas')
    run("act('start');document.getElementById('pause').click();a.advance(33)")
    for x,y in [(844,390),(740,360),(667,375),(920,540),(1280,720),(390,844)]:
        page.set_viewport_size({"width":x,"height":y})
        issues=run("""
        const rect=k=>document.querySelector(k).getBoundingClientRect()
        let fails=[]
        if(rect("header").bottom>rect("#goal").top)fails.push("trégua")
        if(rect("header").right>innerWidth||rect("#menu").right>innerWidth)fails.push("cabeçalho")
        if([...document.querySelectorAll("#stats .art use")].filter(o=>o.getBBox().width>0).length!==6)fails.push("ícones")
        for(let panelName of ["army","build","idle","king","open-laws","open-hunt","open-stock","open-intel"]){
          act("close");act(panelName)
          if(panel.hidden)fails.push([panelName,"fechado"])
          if(panel.scrollWidth>panel.clientWidth+1)fails.push([panelName,"largura",panel.scrollWidth,panel.clientWidth])
          if(panel.querySelector("use")&&!Array.from(panel.querySelectorAll('use')).every(x=>x.getBBox().width>0))fails.push([panelName,"ícones"])
          if(rect("#panel").top<rect("header").bottom)fails.push([panelName,"sobreposição"])
        }
        return fails
        """)
        print(x,y,issues,flush=True)
        if issues: errors.append([x,y,issues])
    page.set_viewport_size({"width":1280,"height":720})
    run("act('close');act('open-laws')")
    frame()
    shot('decretos')
    run("act('close');act('idle')")
    shot('tarefas')
    print("Erros", errors,flush=True)
    browser.close()
    assert not errors
