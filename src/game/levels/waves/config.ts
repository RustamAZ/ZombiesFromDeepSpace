import type { EnemyKind } from '../../entities/enemies/Enemy';

// Legacy level presets. The campaign uses systems/contracts/config.ts.
export const defenseTiming = { preparationSeconds:30, intermissionSeconds:20 } as const;

export const rosters: readonly Record<EnemyKind, number>[] = [
  {Zombie: 5, ChefZombie: 3, TankZombie: 0, FlyZombie: 0},
  {Zombie: 5, ChefZombie: 3, TankZombie: 3, FlyZombie: 0},
  {Zombie: 5, ChefZombie: 3, TankZombie: 3, FlyZombie: 3},
  {Zombie: 7, ChefZombie: 5, TankZombie: 5, FlyZombie: 5},
  {Zombie: 0, ChefZombie: 5, TankZombie: 8, FlyZombie: 5}
];
