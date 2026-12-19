import type { ShipState } from '../../data/profile/RunCheckpoint';
import { storageConfig } from '../../rooms/variants/ammoStorage/config';
import { cryoConfig } from '../../rooms/variants/cryoStorage/config';
import { greenhouseConfig } from '../../rooms/variants/greenhouse/config';
import { ammoCrateConfig } from '../../entities/ammo/config';
import type { Workshop } from '../../scenes/workshop/Workshop';
import type { PlayerCharacter } from '../../entities/player/PlayerCharacter';

import type { Outcome, WaveReport } from './SandboxRun';

export class WaveMeter {
  seconds=0;
  ammo=0;
  shots=0;
  damage={player:0,turrets:0,pumpkins:0};
  private readonly breached=new Set<number>();
  private readonly alreadyOpen=new Set<number>();
  constructor(private readonly world:Workshop,private readonly player:PlayerCharacter,
    private readonly before:ShipState,private readonly total:number){
    world.zombies.onDamage=(amount,source,area)=>{
      this.damage[area?'pumpkins':source && source!==player?'turrets':'player']+=amount;
    };
    world.defenses.onFire=paid=>{this.shots++;if(paid)this.ammo++;};
    world.placedDoors.forEach((d,i)=>{
      if(d.isDamaged && d.passage.passable)this.alreadyOpen.add(i);
    });
  }
  update(dt:number){
    this.seconds+=dt;
    this.world.placedDoors.forEach((door,i)=>{
      if(!door.passage.passable)this.alreadyOpen.delete(i);
      if(!this.alreadyOpen.has(i) && door.state==='closed' && door.isDamaged && door.passage.passable)this.breached.add(i);
    });
  }
  finish(outcome:Outcome):WaveReport{
    const w=this.world, start=this.before;
    w.zombies.onDamage=undefined;
    w.defenses.onFire=undefined;
    const rooms=w.rooms.snapshot();
    const broken=(id:string)=>!!start.rooms[id]?.health && rooms[id]?.health===0;
    const walls=(start.rooms.ammoStorage?.walls??[]).filter(old=>
      !rooms.ammoStorage?.walls?.some(current=>current.slot===old.slot)).length;
    const beds=(start.rooms.greenhouse?.beds??[]).filter((old,i)=>old.hp && !rooms.greenhouse?.beds?.[i].hp).length;
    const costs=walls*storageConfig.bench.price + beds*greenhouseConfig.planter.repairPrice
      +(broken('ammoStorage')?storageConfig.conveyor.repairPrice:0)
      +(broken('cryoStorage')?cryoConfig.generator.repairPrice:0)
      +Math.ceil(this.ammo/Math.round(ammoCrateConfig.ammo*w.buffs.ammoMultiplier))*ammoCrateConfig.price;
    return {outcome,seconds:this.seconds,total:this.total,kills:this.total-w.waves.enemiesRemaining,
      playerLoss:start.hp-this.player.health,coreLoss:start.core-w.core.health,
      machines:Number(broken('ammoStorage'))+Number(broken('cryoStorage')),
      turrets:w.placedTurrets.filter((t,i)=>t.isDestroyed && start.turrets[i]?.hp>0).length,
      doors:this.breached.size,walls,beds,ammo:this.ammo,shots:this.shots,damage:this.damage,
      coins:w.runProfile.serialize().coins-start.wallet.coins,costs};
  }
}
