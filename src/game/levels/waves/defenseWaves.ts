import type { EnemyKind } from '../../entities/enemies/Enemy';
import { boardingSpawnIntervalSeconds, type WaveDefinition } from '../../systems/waves/config';
import { eliteSlots } from '../../systems/waves/eliteSlots';

const rosters: readonly Record<EnemyKind, number>[] = [
  {Zombie: 5, ChefZombie: 3, TankZombie: 0, FlyZombie: 0},
  {Zombie: 5, ChefZombie: 3, TankZombie: 3, FlyZombie: 0},
  {Zombie: 5, ChefZombie: 3, TankZombie: 3, FlyZombie: 3},
  {Zombie: 7, ChefZombie: 5, TankZombie: 5, FlyZombie: 5},
  {Zombie: 0, ChefZombie: 5, TankZombie: 8, FlyZombie: 5}
];

export function boardingWave(index: number, enemyPattern: readonly EnemyKind[], enemyCount = enemyPattern.length): WaveDefinition {
  return {
    enemyCount, enemyPattern,
    spawnIntervalSeconds: boardingSpawnIntervalSeconds,
    maxAlive: enemyCount, preparationSeconds: index === 0 ? 30 : 0, intermissionSeconds: 20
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
