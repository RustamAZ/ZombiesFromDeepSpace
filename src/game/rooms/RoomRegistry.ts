import type { RoomModule, RoomMount } from './RoomModule';
import { AmmoStorageRoom } from './variants/ammoStorage/AmmoStorageRoom';
import { storageConfig } from './variants/ammoStorage/config';

export const roomRegistry=new Map<string,(mount:RoomMount)=>RoomModule>([
  [storageConfig.kind, mount=>new AmmoStorageRoom(mount)]
]);
