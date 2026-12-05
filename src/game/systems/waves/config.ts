export const maxAliveEnemiesOnMap = 80;

export interface WaveDefinition {
  enemyCount: number;
  endless?: boolean;
  spawnBatchSize: number;
  maxSpawnsPerFrame?: number;
  spawnIntervalSeconds: number;
  maxAlive: number;
  preparationSeconds: number;
  intermissionSeconds: number;
}
