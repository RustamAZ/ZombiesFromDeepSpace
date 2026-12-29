import { observe } from '../../shared/combatProbe';
import { type AssetContainer, type PhysicsAggregate, Quaternion, type Scene, type TransformNode, Vector3 } from '@babylonjs/core';
import { attachPhysicalBlocker } from '../../systems/movement/physicalBlocker';
import type { CarryItem } from '../carry/CarrySlot';
import { onFirstFloorContact } from '../../systems/interaction/onFirstFloorContact';
import { AmmoCrateVisual } from './AmmoCrateVisual';
import { ammoCrateConfig, ammoCratePhysics, type AmmoCrateConfig } from './config';

export class AmmoCrate implements CarryItem {
  readonly type = 'ammo-crate';
  readonly placementType = 'ammo-crate';
  readonly visual: AmmoCrateVisual;
  private aggregate?: PhysicsAggregate;

  constructor(scene: Scene, model: AssetContainer, readonly config: AmmoCrateConfig = ammoCrateConfig) {
    this.visual = new AmmoCrateVisual(scene, model, config);
  }

  get isPlaced(): boolean { return !!this.aggregate; }
  get position(): Vector3 { return this.visual.root.position; }

  updateCarry(dt: number, speedRatio: number): void {
    this.visual.updateCarry(dt, speedRatio);
  }

  hold(anchor: TransformNode): void {
    this.aggregate?.dispose();
    this.aggregate = undefined;
    this.visual.hold(anchor);
    observe?.({kind:'crate',crate:this,action:'taken'});
  }

  place(floor: Vector3, yaw = 0) {
    const { body } = this.placeBody(floor.add(new Vector3(0, this.config.height / 2, 0)), yaw);
    observe?.({kind:'crate',crate:this,action:'placed'});
    return body;
  }

  eject(outlet: Vector3, forward: Vector3, onLanded: (point: Vector3) => void): void {
    const { body } = this.placeBody(outlet, Math.atan2(forward.x, forward.z));
    onFirstFloorContact(body, onLanded);
    body.setLinearVelocity(forward.scale(ammoCratePhysics.ejectionSpeed));
    observe?.({kind:'crate',crate:this,action:'dispensed'});
  }

  private placeBody(center: Vector3, yaw: number): PhysicsAggregate {
    this.aggregate?.dispose();
    this.visual.putInWorld();
    const root = this.visual.root;
    root.position.copyFrom(center);
    Quaternion.FromEulerAnglesToRef(0, yaw, 0, root.rotationQuaternion!);
    this.aggregate = attachPhysicalBlocker(root, ammoCratePhysics);
    return this.aggregate;
  }

  dispose(): void {
    this.aggregate?.dispose();
    this.visual.dispose();
  }
}
