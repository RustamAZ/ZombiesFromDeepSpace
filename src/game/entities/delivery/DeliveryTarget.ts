import { type TransformNode, Vector3 } from '@babylonjs/core';
import type { ManifestItem } from '../../systems/quests/QuestSystem';
import type { EnemyTarget } from '../enemies/Enemy';

export abstract class DeliveryTarget implements EnemyTarget {
  readonly feet: Vector3;
  readonly movementBlocker: { position: Vector3; radius: number };
  private disposed=false;
  constructor(protected readonly mesh:TransformNode, readonly item:ManifestItem, readonly visibilityRadius:number,
    readonly visibilityHeight:number) {
    this.feet=Vector3.FromArray(item.point);
    this.movementBlocker={position:this.feet,radius:visibilityRadius};
    this.mesh.position.copyFrom(this.feet);
  }
  get eyes(){ return this.feet.add(new Vector3(0,this.visibilityHeight*.6,0)); }
  get isAlive(){ return !this.disposed && this.item.hp>0; }
  takeDamage(amount:number){ if(this.isAlive)this.item.hp=Math.max(0,this.item.hp-amount); }
  protected sync(){
    this.mesh.position.copyFrom(this.feet);
    this.feet.toArray(this.item.point);
  }
  dispose(){
    this.disposed=true;
    this.mesh.dispose(false,true);
  }
}
