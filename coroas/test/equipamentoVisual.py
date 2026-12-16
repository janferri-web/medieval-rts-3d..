# 1.17 • Peças equipadas no corpo do herói (render 3D real, sem atalhos):
# para cada herói e várias animações, cada peça fica junto do seu osso
# (nada flutua) e as capturas vão para verificacao/equipamento/.
import base64, json, pathlib
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
out = root / "verificacao/equipamento"; out.mkdir(parents=True, exist_ok=True)
GEAR = {"elmo": "elmo_real", "armadura": "couraca_ancestral", "botas": "botas_imperiais", "amuleto": "medalhao_estandarte", "arma": "sol_imperial"}
CLIPS = ["swIdle", "crownRun", "crownCut1", "crownCut2", "crownCut3", "swBlock", "klDodgeB", "swKneel", "swDeath", "arShoot", "tideCut", "sandLift", "voltRush", "falconCall", "klClimb"]
# peça → (osso, distância máxima em metros do modelo entre o centro da peça e o osso)
NEAR = {"gearHelm": ("head", 0.2), "gearArmor": ("chest", 0.32), "gearBootL": ("foot_L", 0.24), "gearBootR": ("foot_R", 0.24), "gearAmulet": ("chest", 0.45), "main": ("hand_R", 0.75)}
CHECK = """async ([t, gear, clip, at, near]) => {
  const c = document.getElementById('cap');
  await inspectGame.v.showcase(c, t, gear, {still: true, clip, at, yaw: -0.5});
  const a = inspectGame.v.showcaseActor(t);
  a.root.updateMatrixWorld(true);
  const inv = a.root.matrixWorld.clone().invert(), V = a.root.position.constructor;
  const bad = [];
  for (const [slot, [bone, max]] of Object.entries(near)) {
    const o = a.getSlot(slot);
    if (!o) { bad.push(slot + ' ausente'); continue; }
    const box = new (await import('/node_modules/.vite/deps/three.js')).Box3().setFromObject(o);
    const p = box.getCenter(new V()).applyMatrix4(inv);
    const b = new V().setFromMatrixPosition(a.bone(bone).matrixWorld).applyMatrix4(inv);
    const d = p.distanceTo(b);
    if (!(d <= max)) bad.push(slot + ' a ' + d.toFixed(2) + ' m de ' + bone);
  }
  return {bad, png: c.toDataURL('image/webp', 0.86)};
}"""
fails, shots = [], 0
with sync_playwright() as pw:
  b = pw.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
  p = b.new_page(viewport={"width": 900, "height": 700})
  errors = []
  p.on("pageerror", lambda e: errors.append(str(e)))
  p.goto("http://127.0.0.1:5198/"); p.wait_for_function("!!window.inspectGame")
  p.evaluate("()=>{const a=inspectGame;a.state.player=0;a.action('startHero');document.querySelector('#pause').click()}")
  p.evaluate("()=>{const c=document.createElement('canvas');c.id='cap';c.style.cssText='position:fixed;left:0;top:0;width:360px;height:520px;z-index:99';document.body.append(c)}")
  for t in (0, 1, 2):
    clips = p.evaluate("async(t)=>{await inspectGame.v.showcase(document.getElementById('cap'),t,%s,{still:true});return [...inspectGame.v.showcaseActor(t).clips.keys()]}" % json.dumps(GEAR), t)
    for clip in CLIPS:
      if clip not in clips: continue
      for at in (0.2, 0.55, 0.85):
        r = p.evaluate(CHECK, [t, GEAR, clip, at, NEAR])
        shots += 1
        if r["bad"]: fails.append((t, clip, at, r["bad"]))
        if at == 0.55: (out / f"h{t}-{clip}.webp").write_bytes(base64.b64decode(r["png"].split(",")[1]))
  # Troca de equipamento: tirar tudo restaura a espada simples e remove as peças.
  r = p.evaluate("async()=>{const c=document.getElementById('cap');await inspectGame.v.showcase(c,2,{},{still:true});const a=inspectGame.v.showcaseActor(2);return ['gearHelm','gearArmor','gearBootL','gearAmulet'].filter(s=>a.getSlot(s)).concat(a.getSlot('main')?.userData.gear?['espada GLB']:[]).concat(a.getSlot('sheathed')?[]:['sem bainha'])}")
  if r: fails.append(("despir", r))
  # Elara no jogo: a espada comprada vai para a mão e para a bainha; a troca
  # arco/espada continua alternando o que aparece.
  p.goto("http://127.0.0.1:5198/"); p.wait_for_function("!!window.inspectGame")
  p.evaluate("()=>{const a=inspectGame;a.state.player=2;a.action('startHero');document.querySelector('#pause').click()}")
  p.evaluate("()=>{const a=inspectGame,s=a.state,f=s.teams[2];f.coins=500;a.action('shop');a.action('buy-espada_real');a.action('resume')}")
  p.wait_for_timeout(1500)
  r = p.evaluate("""async()=>{const g=inspectGame,s=g.state,h=s.units.find(u=>u.team===2&&u.kind==='hero');
    const look=()=>{for(let i=0;i<4;i++)g.v.draw(s,new Set([h.id]),null,.18,.05);const a=g.v.actors.get(h.id);return {gear:!!a.getSlot('main')?.userData.gear, sheath:!!a.getSlot('sheathed')?.children[0]?.isGroup||!!a.getSlot('sheathed')?.children.length, main:a.getSlot('main').visible, sheathed:a.getSlot('sheathed').visible, bow:a.bow?.obj.visible}};
    for(let i=0;i<4;i++)g.advance(.25);await new Promise(r=>setTimeout(r,800));for(let i=0;i<2;i++)g.advance(.25);
    const arco=look(); g.action('swap'); for(let i=0;i<5;i++)g.advance(.25);
    const espada=look(); return {arco,espada,blade:h.blade}}""")
  print("Elara:", r)
  if not (r["arco"]["gear"] and not r["arco"]["main"] and r["arco"]["sheathed"] and r["espada"]["main"] and not r["espada"]["sheathed"]):
    fails.append(("troca da Elara", r))
  b.close()
print("capturas:", shots, "| falhas:", len(fails), "| erros de página:", len(errors))
for f in fails[:20]: print("  ", f)
for e in errors[:5]: print("  erro:", e[:200])
raise SystemExit(1 if fails or errors else 0)
