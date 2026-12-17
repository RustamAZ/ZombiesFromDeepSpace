import type { LevelDefinition } from './LevelDefinition';
import { halfRoom, type ModuleDefinition, type Room } from './layout/workshopLayout';
import { createSurvivalScenario } from './scenarios/SurvivalScenario';
import { connectRooms } from '../systems/rooms/connectRooms';
import { arcadeConfig } from '../rooms/variants/arcade/config';
import { canteenConfig } from '../rooms/variants/canteen/config';
import sockets from './thirdLevel/reactorSockets.json';

export const arcade = {id: 'arcade-1', module: arcadeConfig};
export const canteen = {id: 'canteen-1', module: canteenConfig};

const core = {
  cell: [0, 0], accent: 'mint', halfSize: sockets.wallRadius,
  // Keep the entrance aligned with the corridor when resizing the reactor.
  centerOffset: [0, halfRoom - sockets.wallRadius], reactorCeiling: sockets.wallHeight
} as const satisfies Room;

export function reactorShip(order: readonly {id: string; module: ModuleDefinition}[]) {
  return {
    ...connectRooms(core, order),
    playerSpawn: [0, 0.01, 6.4], playerSpawnYaw: Math.PI,
    requiresTutorial: false, createScenario: createSurvivalScenario,
    trashAirlock: {roomId: 'core', side: 'reactor-bay'}, startingCoins: 100,
    maxPathBuildsPerFrame: 2, finishAfterLastWave: true,
    waveBoarding: true, sideWindowRoomIds: ['core'],
    turrets: sockets.turretPads.map(([x, y, z], index) => ({
      id: `core:pad-${index + 1}`, level: 1, fullyLoaded: true,
      position: [core.centerOffset[0] + x, y, core.centerOffset[1] + z] as const
    }))
  } satisfies Omit<LevelDefinition, 'id' | 'waves'>;
}
