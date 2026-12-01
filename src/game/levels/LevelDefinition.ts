import type { Room } from '../shooter/workshopLayout';
import type { WaveDefinition } from '../waves/config';

export type LevelId = 'tutorial' | 'firstLevel' | 'secondLevel' | 'thirdLevel';
export interface LevelDefinition {
  readonly id: LevelId;
  readonly rooms: Readonly<Record<string, Room>>;
  readonly roomShape?: 'octagon';
  readonly spawnRoomIds?: readonly [string, ...string[]];
  readonly sideWindowRoomIds?: readonly string[];
  readonly trashAirlock?:{readonly roomId:string;readonly side:'left'|'right';readonly offset:number};
  readonly ammoDepotPosition?:readonly [number,number,number];
  readonly turretLimits?: Readonly<Record<string, number>>;
  readonly tunnels: readonly (readonly [string, string])[];
  readonly playerSpawn: readonly [number, number, number];
  readonly zombieMannequins?:readonly (readonly [number,number,number])[];
  readonly turrets: readonly { id:string; position:readonly [number,number,number]; destroyed?:boolean; level?:number; fullyLoaded?:boolean }[];
  readonly singleTunnelDoor?: boolean;
  readonly startingCoins?: number;
  readonly finishAfterLastWave?: boolean;
  readonly maxPathBuildsPerFrame?: number;
  readonly waves: readonly WaveDefinition[];
}
