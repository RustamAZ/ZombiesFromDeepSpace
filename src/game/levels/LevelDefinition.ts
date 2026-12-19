import type { PlayerProfile } from '../data/profile/PlayerProfile';
import type { LevelScenario, ScenarioContext } from './scenarios/LevelScenario';
import type { Room } from './layout/workshopLayout';
import type { EnemyKind } from '../entities/enemies/Enemy';
import type { WaveDefinition } from '../systems/waves/config';

export type LevelId = 'tutorial' | 'firstLevel' | 'secondLevel' | 'thirdLevel' | 'stressTest' | 'sandbox';
export interface LevelDefinition {
  readonly id: LevelId | 'campaign';
  readonly requiresTutorial: boolean;
  readonly nextLevel?: LevelId;
  recordCompletion?(profile: PlayerProfile): void;
  createScenario(context: ScenarioContext, finalWave?: number): LevelScenario;
  readonly rooms: Readonly<Record<string, Room>>;
  readonly roomShape?: 'octagon';
  readonly spawnRoomIds?: readonly [string, ...string[]];
  readonly waveBoarding?: boolean;
  readonly sideWindowRoomIds?: readonly string[];
  readonly trashAirlock?:{readonly roomId:string;readonly side:'left'|'right';readonly offset:number}
    | {readonly roomId:string;readonly side:'reactor-bay'};
  readonly ammoDepotPosition?:readonly [number,number,number];
  readonly turretLimits?: Readonly<Record<string, number>>;
  readonly prebuildDefenses?: boolean;
  readonly tunnels: readonly (readonly [string, string])[];
  readonly playerSpawn: readonly [number, number, number];
  readonly playerSpawnYaw?: number;
  readonly zombieMannequins?:readonly (readonly [number,number,number])[];
  readonly waveEnemy?: EnemyKind;
  readonly turrets: readonly { id:string; position:readonly [number,number,number]; destroyed?:boolean; level?:number; fullyLoaded?:boolean }[];
  readonly singleTunnelDoor?: boolean;
  readonly startingCoins?: number;
  readonly finishAfterLastWave?: boolean;
  readonly maxPathBuildsPerFrame?: number;
  readonly waves: readonly WaveDefinition[];
  readonly campaign?:import('../systems/run/Campaign').Campaign;
  readonly sandbox?:import('./sandbox/SandboxRun').SandboxRun;
}
