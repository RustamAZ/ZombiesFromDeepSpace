import type { EnemyKind } from '../../entities/enemies/Enemy';
import type { WaveDefinition } from '../waves/config';
import { contractConfig } from './config';

export const enemyKinds: readonly EnemyKind[] = ['Zombie','ChefZombie','FlyZombie','TankZombie'];

// A retry at the same planet keeps the composition, even after reloading the game.
export function contractWaves(danger: number, seed: number): WaveDefinition[] {
  const rank = contractConfig.ranks[danger-1];
  const random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0) / 4294967296;
  return rank.counts.map((enemyCount,i) => {
    const choices = Math.min(enemyKinds.length, danger+1+i);
    const enemyPattern = Array.from({length:enemyCount}, (_,j) =>
      j===0 || random()<.35 ? 'Zombie' : enemyKinds[1+Math.floor(random()*(choices-1))]);
    return {
      enemyCount, enemyPattern, elite: rank.eliteWaves.some(n=>n===i+1),
      spawnBatchSize: 1, maxSpawnsPerFrame: 1, spawnIntervalSeconds: .6, maxAlive: enemyCount,
      preparationSeconds: i===0 ? contractConfig.firstCountdownSeconds : 0,
      intermissionSeconds: contractConfig.nextCountdownSeconds
    };
  });
}
