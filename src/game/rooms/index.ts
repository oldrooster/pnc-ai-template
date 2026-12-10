// Every room: its data (<id>.ts) and its geometry (<id>.geo.json, saved by the in-game editor).
import type { GameData } from '../../engine/types';
import { garden } from './garden';
import gardenGeo from './garden.geo.json';
import { shed } from './shed';
import shedGeo from './shed.geo.json';

export const rooms: GameData['rooms'] = {
  garden: { room: garden, geo: gardenGeo as GameData['rooms'][string]['geo'] },
  shed: { room: shed, geo: shedGeo as GameData['rooms'][string]['geo'] },
};
