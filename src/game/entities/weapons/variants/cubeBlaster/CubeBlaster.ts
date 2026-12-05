import { Weapon, type ShotContext } from '../../Weapon';
import { cubeBlasterConfig } from './config';
import type { ProjectileSpawner } from '../../../../systems/projectiles/ProjectileSpawner';
import type { CubeBlasterView } from './view/CubeBlasterView';

export class CubeBlaster extends Weapon<typeof cubeBlasterConfig> {
  private nextShotTime = 0;

  constructor(private readonly spawner: ProjectileSpawner, readonly view: CubeBlasterView,
    readonly config = cubeBlasterConfig) {
    super();
  }

  tryFire(context: ShotContext): boolean {
    if (context.timeSeconds < this.nextShotTime) return false;
    this.spawner.spawn(context.aimRay, this.config.createProjectile);
    this.nextShotTime = context.timeSeconds + this.config.shotIntervalSeconds;
    this.view.fired();
    return true;
  }
}
