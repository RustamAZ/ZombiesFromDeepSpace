import type { RoomModule, RoomMount } from './RoomModule';
import { ArcadeRoom } from './variants/arcade/ArcadeRoom';
import { arcadeConfig } from './variants/arcade/config';
import { AmmoStorageRoom } from './variants/ammoStorage/AmmoStorageRoom';
import { storageConfig } from './variants/ammoStorage/config';

import { GreenhouseRoom } from './variants/greenhouse/GreenhouseRoom';
import { greenhouseConfig } from './variants/greenhouse/config';
import { CryoStorageRoom } from './variants/cryoStorage/CryoStorageRoom';
import { CanteenRoom } from './variants/canteen/CanteenRoom';
import { canteenConfig } from './variants/canteen/config';
import { cryoConfig } from './variants/cryoStorage/config';

export const roomRegistry=new Map<string,(mount:RoomMount)=>RoomModule>([
  [arcadeConfig.kind, mount=>new ArcadeRoom(mount)],
  [canteenConfig.kind, mount=>new CanteenRoom(mount)],
  [cryoConfig.kind, mount=>new CryoStorageRoom(mount)],
  [greenhouseConfig.kind, mount=>new GreenhouseRoom(mount)],
  [storageConfig.kind, mount=>new AmmoStorageRoom(mount)]
]);
