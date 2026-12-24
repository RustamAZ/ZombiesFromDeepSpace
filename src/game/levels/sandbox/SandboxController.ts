import { Vector3 } from '@babylonjs/core';
import type { Point3 } from '../../data/profile/RunCheckpoint';
import type { PlayerCharacter } from '../../entities/player/PlayerCharacter';
import type { Workshop } from '../../scenes/workshop/Workshop';
import type { RoomKind } from '../../systems/contracts/config';
import type { PlacementCell } from '../../systems/building/PlacementGrid';
import { AmmoStorageRoom } from '../../rooms/variants/ammoStorage/AmmoStorageRoom';
import { CryoStorageRoom } from '../../rooms/variants/cryoStorage/CryoStorageRoom';
import { GreenhouseRoom } from '../../rooms/variants/greenhouse/GreenhouseRoom';
import { storageConfig } from '../../rooms/variants/ammoStorage/config';
import { greenhouseConfig } from '../../rooms/variants/greenhouse/config';
import { WaveMeter } from './WaveReport';
import type { SandboxRun, Trial, Outcome } from './SandboxRun';

export type TurretAction='build'|'remove'|'repair'|'upgrade'|'refill'|'hp'|'ammo';

export class SandboxController {
  private meter?:WaveMeter;
  readonly slots:PlacementCell[];
  constructor(readonly run:SandboxRun,readonly world:Workshop,readonly player:PlayerCharacter,
    private readonly rebuild:()=>void){
    this.slots=[...world.defenses.slots];
    const trial=run.restore;
    if(trial){
      run.restore=undefined;
      const s=structuredClone(trial.ship);
      world.restoreState(s);
      player.setHealthMultiplier(world.buffs.healthMultiplier);
      player.health=s.hp;
      player.teleport(Vector3.FromArray(trial.feet));
      player.camera.rotation.copyFromFloats(...trial.rotation);
      trial.opened.forEach((open,i)=>{if(open)this.door(i,'open');});
      trial.yaw.forEach((yaw,i)=>world.defenses.turrets[i].visual.setYaw(yaw));
    }
    this.applyFlags();
    if(run.replay && trial)this.launch(trial);
    run.replay=false;
  }
  get active(){return !!this.meter;}
  get storage(){
    const room=this.world.rooms.get('ammoStorage');
    if(room instanceof AmmoStorageRoom)return room;
  }
  get cryo(){
    const room=this.world.rooms.get('cryoStorage');
    if(room instanceof CryoStorageRoom)return room;
  }
  get plants(){
    const room=this.world.rooms.get('greenhouse');
    return room instanceof GreenhouseRoom ? room.objectives : [];
  }
  get canEdit(){return !this.active && !this.run.report;}
  get canStart(){return this.canEdit && this.run.valid && !this.world.rooms.activeControl;}
  applyFlags(){
    const flags=this.run.flags;
    this.world.core.invulnerable=flags.core;
    this.player.invulnerable=flags.player;
    this.world.runProfile.unlimited=flags.free;
    for(const t of this.world.defenses.turrets)
      t.setSupply(this.world.buffs.ammoMultiplier,flags.ammo || this.world.rooms.supplies(t.position));
  }
  changeShip(order:RoomKind[]){
    if(!this.canEdit)return;
    this.run.modules=[...order];
    this.run.baseline=undefined;
    this.run.previous=undefined;
    this.rebuild();
  }
  go(id:string){
    if(this.world.rooms.activeControl)return;
    const point=this.world.recoveryPoint(this.world.layout.center(id));
    if(point)this.player.teleport(point);
  }
  allTurrets(action:'build'|'remove'|'upgrade'|'refill'){
    for(const cell of this.slots)this.turret(cell,action);
  }
  turret(cell:PlacementCell,action:TurretAction,value=0){
    if(!this.canEdit)return;
    const defenses=this.world.defenses;
    if(action==='remove')return defenses.remove(cell);
    const t=defenses.at(cell) ?? (action==='build'?defenses.build(cell):undefined);
    if(!t)return;
    if(action==='build'){
      t.setSupply(this.world.buffs.ammoMultiplier,this.run.flags.ammo || this.world.rooms.supplies(t.position));
      t.reload(t.maxAmmo);
    }
    switch(action){
      case 'upgrade': t.upgrade();break;
      case 'repair': t.repair(t.maxHealth);break;
      case 'refill': t.reload(t.maxAmmo);break;
      case 'hp': t.repair(t.maxHealth);t.takeDamage(t.maxHealth-value);break;
      case 'ammo': t.emptyAmmo();t.reload(value);break;
    }
  }
  door(i:number,action:'repair'|'open'|'break'|'close'){
    if(!this.canEdit)return;
    let d=this.world.placedDoors[i];
    if(action==='close' || (action==='break' && d.state!=='closed')){
      d.close();
      d.update(1,()=>false);
    }
    if(action==='repair')d=this.world.doors.repair(d);
    if(action==='break')this.world.doors.clearPanels(d);
    if(action==='open'){
      d.accessLocked=false;
      d.open();
      d.update(d.config.slideDurationSeconds,()=>false);
    }
  }
  toggleMachine(id:string){
    if(!this.canEdit)return;
    const machine=id==='ammoStorage'?this.storage?.conveyor:id==='cryoStorage'?this.cryo?.generator:undefined;
    if(!machine)return;
    if(machine.isAlive)machine.takeDamage(machine.health.maximum);
    else machine.health.restore();
    this.applyFlags();
  }
  wall(i:number,enabled:boolean){
    if(this.canEdit)this.storage?.bench.setInstalled(i,enabled);
  }
  walls(enabled:boolean){
    storageConfig.barricadeXZ.forEach((_,i)=>this.wall(i,enabled));
  }
  cyclePlant(i:number){
    if(!this.canEdit)return;
    const bed=this.plants[i];
    const cfg=greenhouseConfig.planter;
    const age={broken:0,sprout:cfg.formingAfter,forming:cfg.ripeAfter,ripe:-1}[bed.stage];
    bed.health.heal();
    bed.restoreState({age:Math.max(0,age),hp:age<0?0:bed.health.maximum});
  }
  repairAll(){
    if(!this.canEdit)return;
    this.player.healPoints(this.player.maxHealth);
    this.world.core.healPoints(this.world.core.maxHealth);
    this.storage?.conveyor.health.heal();
    this.cryo?.generator.health.heal();
    for(const bed of this.plants)bed.health.heal();
    this.world.placedDoors.forEach((d,i)=>{if(d.isDamaged)this.door(i,'repair');});
    for(const t of this.world.placedTurrets){t.repair(t.maxHealth);t.reload(t.maxAmmo);}
    this.applyFlags();
  }
  private snapshot(wave:Trial['wave']):Trial{
    return structuredClone({ship:this.world.snapshot(this.player.health),
      feet:this.player.feet.asArray() as Point3,rotation:this.player.camera.rotation.asArray() as Point3,
      opened:this.world.placedDoors.map(d=>d.state==='open'||d.state==='opening'),
      yaw:this.world.defenses.turrets.map(t=>t.visual.getYaw()),wave,flags:this.run.flags});
  }
  start(){
    if(!this.canStart)return;
    this.run.baseline=this.snapshot(this.run.createWave());
    this.launch(this.run.baseline);
  }
  private launch(trial:Trial){
    this.meter=new WaveMeter(this.world,this.player,trial.ship,trial.wave,this.run.budget.paid);
    this.world.waves.startContract([trial.wave]);
  }
  update(dt:number){
    if(!this.meter)return false;
    this.meter.update(dt);
    if(this.player.isDead || this.world.core.isDestroyed)this.finish('lost');
    else if(this.world.waves.status.phase==='complete')this.finish('won');
    return !this.meter;
  }
  finish(outcome:Outcome){
    if(!this.meter)return;
    this.run.report=this.meter.finish(outcome);
    this.meter=undefined;
  }
  reset(mode:'replay'|'edit'|'keep'){
    const trial=this.run.baseline;
    if(!trial)return;
    this.run.replay=mode==='replay';
    this.run.restore=mode==='keep'?this.snapshot(trial.wave):trial;
    this.run.flags={...this.run.restore.flags};
    if(this.run.report)this.run.previous=this.run.report;
    this.run.report=undefined;
    this.rebuild();
  }
}
