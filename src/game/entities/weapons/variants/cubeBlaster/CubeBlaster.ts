import { observe } from '../../../../shared/combatProbe';
import type { AbstractMesh } from '@babylonjs/core';
import { Weapon, type ShotContext } from '../../Weapon';
import { cubeBlasterConfig } from './config';
import type { ProjectileSpawner } from '../../../../systems/projectiles/ProjectileSpawner';
import type { CubeBlasterView } from './view/CubeBlasterView';

export class CubeBlaster extends Weapon<typeof cubeBlasterConfig> {
  private nextShotTime = 0;
  private nextProbeTime = 0;

  constructor(private readonly spawner: ProjectileSpawner, readonly view: CubeBlasterView,
    private readonly isLivingEnemy: (mesh: AbstractMesh) => boolean, readonly config = cubeBlasterConfig) {
    super();
  }

  tryAutoFire(context: ShotContext): boolean {
    if (context.timeSeconds < this.nextShotTime || context.timeSeconds < this.nextProbeTime) return false;
    this.nextProbeTime = context.timeSeconds + this.config.autoFireProbeIntervalSeconds;
    return this.tryFire(context, this.isLivingEnemy);
  }

  tryFire(context: ShotContext, requireTarget?: (mesh: AbstractMesh) => boolean): boolean {
    if (context.timeSeconds < this.nextShotTime) return false;
    if (!this.spawner.spawn(context.aimRay, this.config.createProjectile, requireTarget)) return false;
    this.nextShotTime = context.timeSeconds + this.config.shotIntervalSeconds;
    observe?.({kind:'heroShot'});
    this.view.fired();
    return true;
  }
}
