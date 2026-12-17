import type { Scene } from '@babylonjs/core';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import type { Enemy } from '../../entities/enemies/Enemy';
import type { VoxelDebrisController } from '../destruction/VoxelDebrisController';

export class SceneStatistics {
  constructor(private readonly scene: Scene, private readonly enemies: readonly Enemy[],
    private readonly debris: VoxelDebrisController) { }

  get livingEnemyCount(): number {
    let alive = 0;
    for (const enemy of this.enemies) if (enemy.state !== 'dead') alive++;
    return alive;
  }

  get debrisCount(){return this.debris.count;}
  get physicalDebrisCount(){return this.debris.physicalCount;}

  getDebugEntityCounts() {
    let alive = 0, dying = 0, retainedDead = 0;
    for (const enemy of this.enemies) {
      if (enemy.state !== 'dead') alive++;
      else if (enemy.deathComplete) retainedDead++;
      else dying++;
    }
    const plugin = this.scene.getPhysicsEngine()?.getPhysicsPlugin();
    const physicsBodies: number | undefined = plugin instanceof HavokPlugin ? plugin.numBodies : undefined;
    return { alive, dying, retainedDead, physicsBodies, debris: this.debris.getStats() };
  }
}
