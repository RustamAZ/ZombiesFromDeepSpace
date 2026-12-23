import { type Scene, type TransformNode, Vector3 } from '@babylonjs/core';
import type { ManifestItem } from '../../systems/quests/QuestSystem';
import type { CarryItem } from '../carry/CarrySlot';
import { DeliveryTarget } from './DeliveryTarget';
import { parcelVisual } from './DeliveryVisual';
import { parcelConfig as cfg } from './config';

export class CargoCrate extends DeliveryTarget implements CarryItem {
  readonly type='cargo';
  readonly placementType='cargo';
  constructor(scene:Scene,item:ManifestItem,yaw:number) {
    super(parcelVisual(scene,item.cargoType),item,cfg.size/2,cfg.height);
    this.mesh.rotation.y=yaw;
  }
  hold(anchor:TransformNode){
    this.item.held=true;
    this.mesh.parent=anchor;
    this.mesh.renderingGroupId=1;
    this.mesh.position.set(.17,-.37,.68);
    this.mesh.scaling.setAll(cfg.handScale);
    this.mesh.rotation.set(.1,-.28,.05);
  }
  carriedAt(feet:Vector3){
    this.feet.copyFrom(feet);
    this.feet.toArray(this.item.point);
  }
  place(point:Vector3,yaw:number){
    this.item.held=false;
    this.mesh.parent=null;
    this.mesh.renderingGroupId=0;
    this.mesh.scaling.setAll(1);
    this.mesh.rotation.set(0,yaw,0);
    this.feet.copyFrom(point);
    this.sync();
  }
}
