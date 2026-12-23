import type { EnemyKind } from '../../entities/enemies/Enemy';
import { boardingSpawnIntervalSeconds, type WaveDefinition } from '../../systems/waves/config';
import { eliteSlots } from '../../systems/waves/eliteSlots';

import { defenseTiming, rosters } from './config';

export function boardingWave(index: number, enemyPattern: readonly EnemyKind[], enemyCount = enemyPattern.length): WaveDefinition {
  return {
    enemyCount, enemyPattern,
    spawnIntervalSeconds: boardingSpawnIntervalSeconds,
    maxAlive: enemyCount, preparationSeconds: index === 0 ? defenseTiming.preparationSeconds : 0,
    intermissionSeconds: defenseTiming.intermissionSeconds
  };
}

export function defenseWaves(eliteWaves: readonly number[]): readonly WaveDefinition[] {
  return rosters.map((counts, index) => {
    // Alternate types as they disembark, skipping exhausted groups.
    const kinds = Object.keys(counts) as EnemyKind[];
    const pattern: EnemyKind[] = [];
    const passes = Math.max(...Object.values(counts));
    for (let i = 0; i < passes; i++) {
      for (const kind of kinds) if (counts[kind] > i) pattern.push(kind);
    }
    return {...boardingWave(index, pattern),eliteIndices:eliteSlots(pattern.length,eliteWaves.includes(index+1) ? 1 : 0)};
  });
}
