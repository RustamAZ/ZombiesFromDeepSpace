import type { Scene, Vector3 } from '@babylonjs/core';
import type { NavigationRoom } from '../../../levels/layout/RoomPassages';
import type { EnemyShots } from '../../../systems/projectiles/EnemyShots';
import type { EnemyTarget } from '../Enemy';
import type { ZombieWorld } from '../ZombieActor';
import { Zombie, type ZombieSpawnOptions } from '../Zombie/Zombie';
import type { ZombieSpawnModels } from '../Zombie/view/ZombieSpawnModels';
import { RangedZombieAttack } from '../services/RangedZombieAttack';
import { chefConfig } from './config';

export class ChefZombie extends Zombie {
  protected override readonly ranged:RangedZombieAttack;

  constructor(scene:Scene,spawn:Vector3,world:ZombieWorld,options:ZombieSpawnOptions,
    prepared:ZombieSpawnModels,shots:EnemyShots){
    super(scene,spawn,world,options,prepared.config,prepared);
    this.ranged=new RangedZombieAttack(world,shots,{...this.config,shot:chefConfig.shot});
  }

  override update(dt:number,player:EnemyTarget,animate=true,playerRoom?:NavigationRoom|null){
    // Use the authored release point even while animation is culled.
    const {x,y,z}=this.position;
    const sin=Math.sin(this.ai.yaw),cos=Math.cos(this.ai.yaw);
    const {side,height,forward}=chefConfig.release;
    const scale=this.config.cell/chefConfig.cell;
    this.ranged.origin.set(x+(side*cos+forward*sin)*scale,y+height*scale,z+(forward*cos-side*sin)*scale);
    super.update(dt,player,animate,playerRoom);
  }
}
