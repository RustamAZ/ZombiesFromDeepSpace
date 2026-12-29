import type { Vector3 } from '@babylonjs/core';
import type { CargoCrate } from '../../entities/delivery/CargoCrate';
import { barrelJumpHeight, barrelVisualConfig as cfg } from '../../entities/delivery/variants/barrel/visualConfig';
import type { Zombie } from '../../entities/enemies/Zombie/Zombie';

export type SpawnAmbusher=(point:Vector3,player:Vector3)=>Zombie|undefined;

/** Owns the shells only. Spawned actors join the regular population outside the wave queue. */
export class BarrelAmbush {
  private readonly shells;
  private readonly enemies:Zombie[]=[];
  constructor(barrels:CargoCrate[],private readonly spawn:SpawnAmbusher){
    this.shells=barrels.map((crate,i)=>({crate,time:-cfg.shakeSeconds-i*cfg.staggerSeconds,spawned:false}));
  }

  update(dt:number,player:Vector3,canSpawn:boolean){
    for(let i=this.shells.length-1;i>=0;i--){
      const shell=this.shells[i];
      if(!shell.spawned && !canSpawn)continue;
      const {crate}=shell;
      const time=shell.time+dt;
      if(!shell.spawned && time>=0){
        const enemy=this.spawn(crate.feet,player);
        if(!enemy)continue;
        // Keep the shell solid through shaking and spawn retries, then let the zombie take over.
        crate.stopBlockingPlayer();
        enemy.playEntrance(cfg.jumpSeconds,barrelJumpHeight,
          Math.atan2(player.x-enemy.position.x,player.z-enemy.position.z));
        this.enemies.push(enemy);
        shell.spawned=true;
      }
      shell.time=time;
      if(time<cfg.burstSeconds)crate.barrel!.sample(time);
      else {
        crate.dispose();
        this.shells.splice(i,1);
      }
    }
    return !this.shells.length && this.enemies.every(enemy=>enemy.state==='dead');
  }
  dispose(){
    for(const {crate} of this.shells)crate.dispose();
    this.shells.length=this.enemies.length=0;
  }
}
