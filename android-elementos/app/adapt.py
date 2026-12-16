from pathlib import Path
def patch(file,old,new):
    p=Path(file)
    s=p.read_text()
    assert s.count(old)==1,(file,old)
    p.write_text(s.replace(old,new))
patch('src/main.js','  document.addEventListener("visibilitychange",', '''  window.pausarAndroid = () => {
    if (!modal) {paused = true;update();}
    last=performance.now();
  };
  window.voltarAndroid = () => {
    if (modal==="first" || modal==="end") return false;
    if (modal==="skills" || modal==="shop" || modal==="escort" || modal==="gemBag") action("resume");
    else if (modal==="new") action("cancel");
    else if (modal==="arsenal" || modal==="journal") action("returnHero");
    else if (modal==="menu") dialog("");
    else if (modal) dialog("menu");
    else if (placing()) action("cancelPlot");
    else if (aiming()) action("cancelAim");
    else if (me().heroMode) dialog("menu");
    else if (tool || panel || selection.size) clear();
    else dialog("menu");
    return true;
  };
  document.addEventListener("visibilitychange",''')
patch('src/main.js', '  progress(0, e.message);', '''  progress(0, /WebGL/i.test(e.message) ? "Este aparelho precisa de WebGL 2. Atualize o Android System WebView e o Chrome." : "Não foi possível iniciar o jogo. "+e.message);
  const retry=document.createElement("button");
  retry.innerText="Tentar novamente";
  retry.onclick=()=>location.reload();
  $("load").append(retry);''')
for file in ('src/view.js','src/varkor.js'):
    # Nitidez no celular: até 1,75× (antes 1,35×) com teto de ~1,9 milhão de pixels;
    # o ajuste adaptativo do jogo baixa até 1× se o aparelho ficar lento.
    patch(file,'Math.min(2, devicePixelRatio)','Math.min(1.75, devicePixelRatio, Math.sqrt(1900000 / (innerWidth * innerHeight)))')
patch('src/view.js','sun.shadow.mapSize.set(1536, 1536)','sun.shadow.mapSize.set(1024, 1024)')
patch('src/view.js','antialias: true','antialias: (navigator.deviceMemory || 4) >= 6')
patch('index.html','<head>','''<head>
    <meta http-equiv="Content-Security-Policy" content="default-src 'self' data: blob:; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none';">''')
with open('src/style.css','a') as css:css.write("""
#load span{max-width:80vw;text-align:center;line-height:1.4}
body.first #modal article footer{position:sticky;bottom:0;z-index:2;background:#102831;padding:8px 0}
@media(max-height:460px){
body.first #modal article{padding:12px 20px 0;max-height:96vh}
body.first #modal h1{font-size:25px;margin:3px 0 6px}
body.first #modal h4{margin:7px 0 3px}
body.first #modal p{font-size:12px;line-height:1.2;margin:6px 0}
body.first #modal footer{margin:6px 0 0}
}
""")

# A edição portátil usa um atalho HTML. No WebView, o mesmo treino é
# aberto pela tela de reinos e tem seu próprio salvamento, sem pontuar na carreira.
patch('src/main.js', '        btn("start", "Clássico") +', '''        btn("start", "Clássico") +
        (id === "first" ? btn("piratePractice", "Treino pirata") : "") +''')
patch('src/main.js','        btn("new", "Nova partida") +','''        (training ? btn("leavePractice", "Sair do treino") : btn("new", "Nova partida")) +''')
patch('src/main.js','  function action(id) {','''  function action(id) {
    if (id === "piratePractice" || id === "leavePractice" || (training && id === "new")) {
      const url = new URL(window.location.href);
      url.hash = id === "piratePractice" ? "treino-piratas" : "";
      history.replaceState(null, "", url.href);
      window.location.reload();
      return;
    }''')
