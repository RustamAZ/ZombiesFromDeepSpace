import type { EnemyKind } from '../../entities/enemies/Enemy';

export const maxAliveEnemiesOnMap = 80;

export interface WaveDefinition {
  enemyCount: number;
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
