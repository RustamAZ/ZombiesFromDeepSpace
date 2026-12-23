import type { EnemyKind } from '../../entities/enemies/Enemy';

export const maxAliveEnemiesOnMap = 30;
export const maxEnemiesBeforeBreach = 5;
export const maxEnemiesInBoardingPassage = 5;
export const maxWaitingBeforeNextPack = 2;
export const boardingSpawnIntervalSeconds = 0.8;
export const waveRecoveryHp = { player: 10, core: 10 } as const;

export interface LandingPack {
  /** Half-open range of tickets in the wave's landing order. */
  start:number;
  end:number;
  intervalSeconds:number;
  pauseAfterSeconds:number;
}

export interface WaveDefinition {
  enemyCount: number;
  /** Zero-based positions in the landing queue, shared by preloading and spawning. */
  eliteIndices?: readonly number[];
  /** Repeated in landing order. Omit to use the level's default enemy. */
  enemyPattern?: readonly EnemyKind[];
  endless?: boolean;
  landings?: readonly LandingPack[];
  spawnIntervalSeconds: number;
  maxAlive: number;
  preparationSeconds: number;
  intermissionSeconds: number;
}

// Separation and landing grid, in metres from the docking port.
export const spawnConfig = {
  spacingMarginMeters: .3, retrySeconds: .2,
  boarding: { columns:3, rows:3, columnStepMeters:1.22, firstRowMeters:1.18 },
  room: { wallInsetMeters:.5, turretClearanceMeters:1.6, randomAttempts:48 }
} as const;
