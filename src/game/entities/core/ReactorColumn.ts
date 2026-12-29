import type { AbstractMesh, AnimationGroup, AssetContainer, TransformNode } from '@babylonjs/core';
import { Vector3 } from '@babylonjs/core';
import type { RoomVisibility } from '../../systems/rooms/RoomVisibility';
import { addStaticBlocker } from '../../systems/movement/physicalBlocker';
import { reactorBaseWidth, coreTargetConfig } from './config';

/** The room has one core. WorkshopAssets owns its GLB and the embedded idle clip. */
export class ReactorColumn {
  private readonly idle: AnimationGroup;
  private readonly crystal: AbstractMesh;
  private readonly period: number;

  constructor(root: TransformNode, model: AssetContainer) {
    const idle = model.animationGroups.find(group => group.name === 'ReactorIdle');
    const crystal = model.meshes.find(mesh => mesh.name === 'ReactorCrystal');
    if (!idle || !crystal) throw new Error('Missing reactor crystal or idle animation');
    this.idle = idle;
    this.crystal = crystal;
    this.period = idle.getLength();
    model.addAllToScene();
    model.meshes[0].parent = root;
    for (const mesh of model.meshes) mesh.isPickable = false;
    crystal.computeWorldMatrix(true);
    idle.start(true);
    idle.pause();
    addStaticBlocker(root, 'core-blocker', new Vector3(reactorBaseWidth, coreTargetConfig.blockerHeightMeters, reactorBaseWidth), coreTargetConfig.blockerHeightMeters / 2);
  }

  update(timeSeconds: number, visibility?: RoomVisibility): void {
    const bounds = this.crystal.getBoundingInfo().boundingSphere;
    if (visibility && !visibility.visible(bounds.centerWorld, bounds.radiusWorld)) return;
    // Sample the game clock so a hidden crystal needs no updates and resumes in phase.
    const phase = (timeSeconds % this.period) / this.period;
    this.idle.goToFrame(this.idle.from + phase * (this.idle.to - this.idle.from));
  }
}
