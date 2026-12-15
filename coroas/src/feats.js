// Melhoria 10 — contadores da partida usados pela carreira (nenhum altera o
// combate). Uma emboscada começa quando dispara (f.intercepts sobe) e termina
// na primeira baixa inimiga causada pelo reino (conta) ou depois de
// CARREIRA.emboscadaJanela segundos (não conta). Janelas não se sobrepõem.
import { CARREIRA } from "./config/melhorias.js";

export function featsStep(s) {
  for (const f of s.teams) {
    const n = f.intercepts || 0;
    if (n > (f.seenIntercepts ?? n)) {
      if (!f.ambushOpen)
        f.ambushOpen = { at: s.time, kills: f.kills || 0 };
    }
    f.seenIntercepts = n;
    const o = f.ambushOpen;
    if (!o) continue;
    if ((f.kills || 0) > o.kills) {
      f.ambushWins = (f.ambushWins || 0) + 1;
      delete f.ambushOpen;
    } else if (s.time - o.at >= CARREIRA.emboscadaJanela) delete f.ambushOpen;
  }
}
