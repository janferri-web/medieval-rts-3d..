import { sources, inSight } from "./sight.js";
const size = 320,
  cells = size * size;
const at = (p) => Math.floor(160 + p.x / 2) + size * Math.floor(160 + p.z / 2);
export class Vision {
  data = new Uint8Array(cells);
  memory = new Uint8Array(cells);
  refresh(s) {
    if (s === this.state && this.time === s.time && this.player === s.player)
      return false;
    if (s !== this.state || this.player !== s.player) {
      this.memory.fill(0);
      if (s.explored) {
        let saved = atob(s.explored);
        for (let i = 0; i < cells; i++)
          if (saved.charCodeAt(i >> 3) & (1 << (i % 8))) this.memory[i] = 91;
      }
      // 2.0 • Marcos avistados de longe (a cidade imperial) ficam mais claros.
      if (this.boost)
        for (let i = 0; i < cells; i++) if (this.memory[i]) this.memory[i] = Math.max(this.memory[i], this.boost[i]);
    }
    this.time = s.time;
    this.player = s.player;
    this.state = s;
    this.data.set(this.memory);
    this.lights = sources(s, s.player);
    for (const p of this.lights) this.light(p, p.r + 4);
    return true;
  }
  light(p, r) {
    const cx = 159.5 + p.x / 2,
      cz = 159.5 + p.z / 2,
      R = r / 2;
    for (
      let j = Math.max(0, Math.floor(cz - R));
      j <= Math.min(319, cz + R);
      j++
    )
      for (
        let i = Math.max(0, Math.floor(cx - R));
        i <= Math.min(319, cx + R);
        i++
      ) {
        let n = i + size * j,
          d = R - Math.sqrt((cx - i) ** 2 + (cz - j) ** 2);
        if (d <= 0) continue;
        if (d > 1) this.memory[n] = Math.max(this.memory[n], 91);
        this.data[n] = Math.max(this.data[n], Math.min(255, d * 75));
      }
  }
  visible(p) {
    return p.team === this.player || inSight(this.lights || [], p);
  }
  seen(p) {
    return !!this.memory[at(p)];
  }
  save() {
    const bytes = new Uint8Array(cells / 8);
    for (let i = 0; i < cells; i++)
      if (this.memory[i]) bytes[i >> 3] |= 1 << (i % 8);
    return btoa(String.fromCharCode(...bytes));
  }
}
