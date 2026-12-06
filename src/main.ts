import * as THREE from 'three';
import { Game } from './core/Game';

const app = document.getElementById('app')!;
const game = new Game(app);
(window as unknown as { __game: Game }).__game = game;
// sondas de teste automatizado (raios contra as malhas): só com ?sonda
if (new URLSearchParams(location.search).has('sonda')) (window as unknown as { __THREE: typeof THREE }).__THREE = THREE;
game.init().catch(() => undefined);
