// Entry point: register this game's data with the engine, then start.
import { registerGame } from './engine/registry';
import { startGame } from './engine/game';
import { gameData } from './game';

registerGame(gameData);
startGame();
