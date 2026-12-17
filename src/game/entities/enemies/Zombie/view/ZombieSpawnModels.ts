import { Color3, type Scene, Vector3 } from '@babylonjs/core';
import type { VoxelDebrisController } from '../../../../systems/destruction/VoxelDebrisController';
import { VoxelModel } from '../../../../systems/destruction/VoxelModel';
import type { VoxVoxel } from '../../../../systems/destruction/VoxAsset';
import type { VoxelZombieConfig } from '../config';
import type { ImportedZombieAsset, ImportedZombieVisual } from './ImportedZombieAsset';

/** Prepared visuals have no gameplay actor, collision body or damage registration. */
export class ZombieSpawnModels {
  private procedural?: VoxelModel;
  private importedModel?: VoxelModel;
  private visual?: ImportedZombieVisual;

  constructor(private readonly scene: Scene, private readonly config: VoxelZombieConfig,
    private readonly debris: VoxelDebrisController, readonly asset?: ImportedZombieAsset, readonly kind: 'Zombie'|'ChefZombie'|'TankZombie'='Zombie') {}

  get ready(): boolean { return !!this.procedural && (!this.asset || !!this.visual); }

  prepareNext(): void {
    const { config, scene, debris, asset } = this;
    if (!this.procedural) {
      const voxels: VoxVoxel[] = [];
      for (let x = 0; x < config.width; x++) for (let y = 0; y < config.depth; y++) for (let z = 0; z < config.height; z++)
        voxels.push({ x, y, z, colorIndex: z < 3 ? 0 : z < config.headStartRow ? 1 : 2 });
      this.procedural = VoxelModel.fromData(scene, {
        size: new Vector3(config.width, config.depth, config.height), voxels,
        palette: ['#374A64', '#625585', '#83BD78'].map(hex => Color3.FromHexString(hex))
      }, Vector3.Zero(), debris, config.cell);
      this.procedural.setIntactEnabled(false);
    } else if (asset && !this.importedModel) {
      const cell = config.height * config.cell / asset.voxels.size.z;
      this.importedModel = asset.usesWalkerRig
        ? VoxelModel.forSkinnedShell(scene,asset.voxels,debris,cell)
        : VoxelModel.fromData(scene, asset.voxels, Vector3.Zero(), debris, cell);
      if(asset.version==='v1')this.importedModel.setMirroredX(true);
      this.importedModel.setIntactEnabled(false);
    } else if (asset && !this.visual) {
      this.visual = asset.instantiate(scene, config);
    }
  }

  finish() {
    while (!this.ready) this.prepareNext();
    return { procedural: this.procedural!, importedModel: this.importedModel, visual: this.visual };
  }

  dispose(): void {
    this.procedural?.disposeAll();
    this.importedModel?.disposeAll();
    this.visual?.dispose();
  }
}
