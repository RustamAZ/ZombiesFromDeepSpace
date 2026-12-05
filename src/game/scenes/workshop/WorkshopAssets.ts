import type { Scene } from '@babylonjs/core';
import { ModelAsset } from '../../shared/models/ModelAsset';
import { interactionHandConfig, vacuumButtonHandConfig } from '../../entities/player/interactionHand/config';
import { vacuumVisualConfig } from '../../entities/weapons/variants/vacuum/config';
import { blasterVisualConfig } from '../../entities/weapons/variants/cubeBlaster/view/visualConfig';
import { hammerVisualConfig } from '../../entities/weapons/variants/hammer/view/visualConfig';
import { ImportedTurretAsset } from '../../entities/turrets/variants/cubeTurret/view/ImportedTurretAsset';
import { ImportedZombieAsset } from '../../entities/enemies/variants/voxelZombie/view/ImportedZombieAsset';

export class WorkshopAssets {
  private constructor(readonly turret: ImportedTurretAsset, readonly zombie?: ImportedZombieAsset,
    readonly vacuum?: ModelAsset, readonly blaster?: ModelAsset, readonly hammer?: ModelAsset,
    readonly hand?: ModelAsset, readonly vacuumHand?: ModelAsset) { }

  static async load(scene: Scene): Promise<WorkshopAssets> {
    const assets = await Promise.all([
      ImportedTurretAsset.load(scene), ImportedZombieAsset.load(scene),
      ModelAsset.load(scene, vacuumVisualConfig.assetUrl, 'vacuum'),
      ModelAsset.load(scene, blasterVisualConfig.assetUrl, 'blaster'),
      ModelAsset.load(scene, hammerVisualConfig.assetUrl, 'hammer'),
      ModelAsset.load(scene, interactionHandConfig.assetUrl, 'interaction-hand'),
      ModelAsset.load(scene, vacuumButtonHandConfig.assetUrl, 'interaction-hand')
    ] as const);
    return new WorkshopAssets(...assets);
  }

  dispose(): void {
    this.turret.dispose();
    this.zombie?.dispose();
    for (const model of [this.vacuum, this.blaster, this.hammer, this.hand, this.vacuumHand]) model?.dispose();
  }
}
