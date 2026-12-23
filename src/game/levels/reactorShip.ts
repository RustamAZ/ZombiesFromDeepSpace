import { reactorDefaults } from './layout/config';
import type { LevelDefinition } from './LevelDefinition';
import { halfRoom, type ModuleDefinition, type Room } from './layout/workshopLayout';
import { createSurvivalScenario } from './scenarios/SurvivalScenario';
import { connectRooms } from '../systems/rooms/connectRooms';
import { arcadeConfig } from '../rooms/variants/arcade/config';
import { canteenConfig } from '../rooms/variants/canteen/config';
import sockets from './thirdLevel/reactorSockets.json';

export const arcade = {id: 'arcade-1', module: arcadeConfig};
export const canteen = {id: 'canteen-1', module: canteenConfig};

const centerOffset = [0, halfRoom - sockets.wallRadius] as const;
const core = {
  cell: [0, 0], accent: 'mint', halfSize: sockets.wallRadius,
  // Keep the entrance aligned with the corridor when resizing the reactor.
  centerOffset, reactorCeiling: sockets.wallHeight,
  turretPads: {
    positions: sockets.turretPads.map(([x,y,z])=>[centerOffset[0]+x,y,centerOffset[1]+z] as const),
    yawRadians: reactorDefaults.turretYaw
  }
} as const satisfies Room;

export function reactorShip(order: readonly {id: string; module: ModuleDefinition}[]) {
  return {
    ...connectRooms(core, order),
    playerSpawn: [...reactorDefaults.playerSpawn], playerSpawnYaw: reactorDefaults.playerSpawnYaw,
    requiresTutorial: false, createScenario: createSurvivalScenario,
    trashAirlock: {roomId: 'core', side: 'reactor-bay'}, startingCoins: reactorDefaults.startingCoins,
    maxPathBuildsPerFrame: reactorDefaults.maxPathBuildsPerFrame, finishAfterLastWave: true,
    waveBoarding: true, sideWindowRoomIds: ['core'],
    turrets: core.turretPads.positions.map((position, index) => ({
      id: `core:pad-${index + 1}`, level: reactorDefaults.turretLevel, fullyLoaded: reactorDefaults.fullyLoaded, position
    }))
  } satisfies Omit<LevelDefinition, 'id' | 'waves'>;
}
