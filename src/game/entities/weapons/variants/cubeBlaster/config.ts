import { defaultWeaponConfig, type WeaponConfig } from '../../config';
import { CubeProjectile } from '../../../projectiles/variants/cubeProjectile/CubeProjectile';
import { cubeProjectileConfig } from '../../../projectiles/variants/cubeProjectile/config';
import type { ProjectileFactory } from '../../../projectiles/Projectile';

export interface CubeBlasterConfig extends WeaponConfig {
  readonly createProjectile: ProjectileFactory;
  readonly autoFireProbeIntervalSeconds: number;
}

export const cubeBlasterConfig: CubeBlasterConfig = {
  ...defaultWeaponConfig,
  displayName: 'Бластер',
  damage: cubeProjectileConfig.damage,
  shotIntervalSeconds: 0.35,
  autoFireProbeIntervalSeconds: 0.1,
  createProjectile: (direction,source) => new CubeProjectile(direction,source)
};
