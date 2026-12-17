import type { Scene, Vector3 } from '@babylonjs/core';
import type { NavigationRoom } from '../../../levels/layout/RoomPassages';
import type { EnemyTarget } from '../Enemy';
import type { ZombieWorld } from '../ZombieActor';
import { Zombie, type ZombieSpawnOptions } from '../Zombie/Zombie';
import type { ZombieSpawnModels } from '../Zombie/view/ZombieSpawnModels';
import { walkerRig } from '../Zombie/view/walkerRig';
import { tankConfig } from './config';

const rig=walkerRig('tank');

export class TankZombie extends Zombie {
  private shieldBroken=false;

  constructor(scene:Scene,spawn:Vector3,world:ZombieWorld,options:ZombieSpawnOptions,prepared:ZombieSpawnModels){
    super(scene,spawn,world,options,prepared.config,prepared);
  }

  override update(dt:number,player:EnemyTarget,animate=true,playerRoom?:NavigationRoom|null){
    // Finish the impact's normal voxel damage before splitting off the surviving plate.
    if(!this.shieldBroken && this.state!=='dead' && this.canDetachGear &&
      this.health<=this.config.maxHealth*tankConfig.shieldBreakFraction){
      this.shieldBroken=true;
      this.syncImportedHitPose();
      if(this.target.model.detachSection((x,y,z)=>rig.part(x,y,z)==='Shield'))this.refreshShell();
    }
    super.update(dt,player,animate,playerRoom);
  }
}
