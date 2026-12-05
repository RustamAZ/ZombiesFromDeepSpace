import type { WaveDefinition } from '../../systems/waves/config';

const enemyCounts = [3, 5, 5, 10, 10, 20, 20] as const;

export const defenseWaves: readonly WaveDefinition[] = enemyCounts.map((enemyCount, index) => ({
  enemyCount,
  spawnBatchSize: Math.min(5, enemyCount),
  maxSpawnsPerFrame: 2,
  spawnIntervalSeconds: 1.4,
  maxAlive: Math.min(15, enemyCount),
  preparationSeconds: index === 0 ? 15 : 0,
  intermissionSeconds: 20
}));
