import { type InstancedMesh, type Mesh, Vector3 } from '@babylonjs/core';
import { coinConfig } from './config';

export class CoinPickup {
  readonly mesh:InstancedMesh;
  private readonly hoverPosition:Vector3;
  private phase=Math.random()*Math.PI*2;
  private attracted=false;
  constructor(source:Mesh, position:Vector3) {
    this.mesh=source.createInstance('run-coin');
    this.mesh.isVisible=true;
    this.mesh.rotation.x=coinConfig.bundleTiltRadians;
    this.mesh.position.copyFrom(position);
    this.hoverPosition=position.clone();
    this.mesh.isPickable=false;
  }
  update(dt:number,playerPosition:Vector3):void {
    this.phase+=coinConfig.bobSpeed*dt;
    this.mesh.rotation.y+=coinConfig.spinSpeed*dt;
    const target=playerPosition.add(new Vector3(0,coinConfig.pickupHeight,0));
    if (!this.attracted && Vector3.DistanceSquared(this.mesh.position,target)<coinConfig.magnetRadius**2)
      this.attracted=true;
    if (this.attracted) {
      Vector3.LerpToRef(this.mesh.position,target,1-Math.exp(-coinConfig.magnetSpeed*dt),this.mesh.position);
    } else {
      this.mesh.position.y=this.hoverPosition.y+Math.sin(this.phase)*coinConfig.bobHeight;
    }
  }
  canPickUp(position:Vector3): boolean {
    return Vector3.DistanceSquared(this.mesh.position,position.add(new Vector3(0,coinConfig.pickupHeight,0)))<coinConfig.pickupRadius**2;
  }
  dispose(): void { this.mesh.dispose(); }
}
