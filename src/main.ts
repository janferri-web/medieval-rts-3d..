import { Game } from './core/Game';

const app = document.getElementById('app')!;
const game = new Game(app);
(window as unknown as { __game: Game }).__game = game;
game.init().catch(() => undefined);
