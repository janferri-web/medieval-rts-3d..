// Conselhos do rei (redesenho): falas curtas conforme o rumo da partida.
// Uma por vez, pela mesma voz de royalNotice (intervalo global de 18 s e
// espera própria por assunto). Só fala com o jogador no Modo Herói e nunca
// altera a simulação: lê o estado e anota no histórico.
import { royalNotice } from "./relief.js";
import {
  champion,
  encounters,
  names,
  openSite,
  isZone,
  isDen,
  recruitmentError,
} from "./game.js";
import { guards, outstanding, skillPoints, techniquePrice } from "./pilot.js";
import { announced } from "./dragon.js";
import { hallHP } from "./conquest.js";
import { level, life, catalog, shopError, nextUnlock } from "./legacy.js";
import { towersOf, towerError } from "./towers.js";
import { sources, inSight } from "./sight.js";
import { dist } from "./world.js";
import { CONSELHOS as C } from "./config/melhorias.js";

const nearest = (list, p) =>
  list.sort((a, b) => dist(a, p) - dist(b, p))[0];

export function kingAdvice(w, s, f, note) {
  if (f.id !== s.player || !f.heroMode || f.dead || s.winner != null) return;
  if (s.time % 1 !== 0) return;
  const h = champion(s, f);
  if (!h || h.kind !== "hero" || h.hp <= 0) return;
  const lights = sources(s, f.id);
  const foes = s.units.filter(
    (u) => u.team !== f.id && u.hp > 0 && u.kind !== "w" && inSight(lights, u),
  );
  const close = foes.filter((u) => dist(u, h) < 18).length;
  const say = (kind, text, point, wait) =>
    royalNotice(s, f, note, kind, text, point, wait);

  // 1. Herói muito ferido no meio da luta.
  if (h.hp < life(f) * C.vida && close)
    if (say("vida", "Recue! Volte à praça para se curar (T).", null, 60)) return;

  // 2. Escolta pedida sem recursos para formar.
  if (f.escortRequested) {
    const missing = outstanding(f, guards(s, f));
    const blocked =
      missing.length && missing.every((k) => recruitmentError(s, f, k));
    f.escortStall = blocked ? (f.escortStall || 0) + 1 : 0;
    if (f.escortStall >= C.escortaEspera)
      if (
        say(
          "escolta",
          "Sem recursos para a escolta. Recue enquanto o reino junta mais.",
          null,
          45,
        )
      )
        return;
  } else f.escortStall = 0;

  // 3. Varkor desperto: o Coração vale a luta.
  const dragon = s.events[6];
  if (
    dragon &&
    dragon.owner < 0 &&
    dragon.guard?.hp > 0 &&
    announced(s, dragon) &&
    level(f) >= C.varkorNivel
  )
    if (
      say(
        "varkor",
        "Varkor despertou. Derrote-o e tome o Coração: +60% contra edifícios.",
        dragon,
        300,
      )
    )
      return;

  // 4. Salão rival fraco e conhecido.
  const weak = s.sites.find(
    (b) =>
      b.type === "salao" &&
      b.team !== f.id &&
      !s.teams[b.team].dead &&
      b.hp > 0 &&
      b.hp < hallHP * C.salaoFraco &&
      (inSight(lights, b) || f.known?.[b.team]),
  );
  if (weak)
    if (say("salao", "O Salão de " + names[weak.team] + " está fraco. Ataque agora!", weak, 120))
      return;

  // 5. Zona rica livre por perto (fora de combate).
  if (!close) {
    const zone = nearest(
      s.events.filter(
        (e) => isZone(e) && openSite(e) && e.owner < 0 && dist(e, h) < C.zonaRaio,
      ),
      h,
    );
    if (zone)
      if (
        say(
          "zona",
          "Liberte " + encounters[zone.index][0] + ": mais recursos para o reino.",
          zone,
          150,
        )
      )
        return;
  }

  // 6. Ouro e ponto prontos para uma técnica.
  const learnable = [2, 3].some(
    (i) =>
      (f.runes?.[i] || 0) < 4 &&
      level(f) >= nextUnlock(f, i) &&
      (f.coins || 0) >= techniquePrice(f, i),
  );
  if (skillPoints(f) > 0 && learnable)
    if (say("tecnica", "Ouro e ponto prontos: fortaleça uma técnica (I).", null, 180)) return;

  // 7. Começo da partida: caçar criaturas para evoluir.
  if (!close && s.time >= C.cacaDe && s.time <= C.cacaAte && level(f) < 4) {
    const den = nearest(
      s.events.filter((e) => isDen(e) && openSite(e) && dist(e, h) < C.tocaRaio),
      h,
    );
    if (den)
      if (
        say(
          "caca",
          "Cace as feras em " + encounters[den.index][0] + ": ouro e XP para você.",
          den,
          200,
        )
      )
        return;
  }

  // 8. Torre na fronteira, se o reino pode pagar e ainda não tem torre de campo.
  if (
    !close &&
    s.time >= C.torreDe &&
    !towersOf(s, f).some((b) => b.field) &&
    !towerError(s, f)
  )
    if (say("torre", "Erga uma torre na fronteira (Y) e abrigue arqueiros.", null, 400))
      return;

  // 9. Ouro sobrando sem técnica para evoluir: equipamento.
  if (!close && catalog.some((_, i) => !shopError(f, i)))
    say("loja", "Ouro de sobra: compre equipamento na loja (L).", null, 240);
}
