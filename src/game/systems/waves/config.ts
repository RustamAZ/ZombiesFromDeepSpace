import type { EnemyKind } from '../../entities/enemies/Enemy';

export const maxAliveEnemiesOnMap = 80;
export const maxEnemiesBeforeBreach = 5;
export const maxEnemiesInBoardingPassage = 7;

export interface WaveDefinition {
  enemyCount: number;
  /** Promote one random member of the roster, without adding a spawn. */
  elite?: boolean;
  /** Repeated in landing order. Omit to use the level's default enemy. */
  enemyPattern?: readonly EnemyKind[];
  endless?: boolean;
  spawnBatchSize: number;
  maxSpawnsPerFrame?: number;
  spawnIntervalSeconds: number;
  maxAlive: number;
  preparationSeconds: number;
  intermissionSeconds: number;
}
