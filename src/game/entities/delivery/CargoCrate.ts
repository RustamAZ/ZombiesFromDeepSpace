import { Mesh, type Scene, type TransformNode, Vector3 } from '@babylonjs/core';
import { incubatorHoursLeft, incubatorReady, type ManifestItem } from '../../systems/quests/QuestSystem';
import type { CarryItem } from '../carry/CarrySlot';
import type { PlayerBlockers } from '../../systems/movement/PlayerBlockers';
import { DeliveryTarget } from './DeliveryTarget';
import { parcelVisual } from './DeliveryVisual';
import { parcelConfig as cfg, incubatorConfig } from './config';
import { incubatorVisual } from './variants/alien/incubatorVisual';
import { BarrelVisual } from './variants/barrel/BarrelVisual';
import { barrelVisualConfig as drum } from './variants/barrel/visualConfig';

export class CargoCrate extends DeliveryTarget implements CarryItem {
  readonly type='cargo';
  readonly placementType='cargo';
  readonly barrel?:BarrelVisual;
  readonly incubator?:ReturnType<typeof incubatorVisual>;
  private wobbleSeconds=0;
  get readyToHatch(){
    return incubatorReady(this.item);
  }
  updateIncubator(dt:number){
    if(!this.incubator)return;
    this.incubator.showHours(incubatorHoursLeft(this.item));
    if(!this.readyToHatch)return;
    this.wobbleSeconds+=dt;
    this.incubator.wobble(this.wobbleSeconds);
  }
  constructor(scene:Scene,item:ManifestItem,yaw:number,blockers:PlayerBlockers) {
    const barrel=item.barrel ? new BarrelVisual(scene) : undefined;
    const size=item.incubator?incubatorConfig:cfg;
    const incubator=item.incubator?incubatorVisual(scene,item.incubator):undefined;
    const mesh=incubator?.root ?? barrel?.root ?? parcelVisual(scene,item.cargoType);
    super(mesh,item,(barrel?drum.diameterMeters:size.size)/2,barrel?drum.heightMeters:size.height,
      barrel || incubator ? blockers : undefined);
    this.barrel=barrel;
    this.incubator=incubator;
    incubator?.showHours(incubatorHoursLeft(item));
    this.mesh.rotation.y=Number.isFinite(item.yaw)?item.yaw!:yaw;
  }
  private renderIn(group:number){
    if(this.mesh instanceof Mesh)this.mesh.renderingGroupId=group;
    for(const child of this.mesh.getChildMeshes())child.renderingGroupId=group;
  }
  hold(anchor:TransformNode){
    this.wobbleSeconds=0;
    this.incubator?.wobble(0);
    this.item.held=true;
    this.mesh.parent=anchor;
    this.renderIn(1);
    this.mesh.position.set(.17,-.37,.68);
    this.mesh.scaling.setAll(this.item.incubator?incubatorConfig.handScale:this.barrel?drum.handScale:cfg.handScale);
    this.mesh.rotation.set(.1,-.28,.05);
  }
  carriedAt(feet:Vector3){
    this.feet.copyFrom(feet);
    this.feet.toArray(this.item.point);
  }
  place(point:Vector3,yaw:number){
    this.item.held=false;
    if(this.item.incubator)this.item.yaw=yaw;
    this.mesh.parent=null;
    this.renderIn(0);
    this.mesh.scaling.setAll(1);
    this.mesh.rotation.set(0,yaw,0);
    this.feet.copyFrom(point);
    this.sync();
  }
}
