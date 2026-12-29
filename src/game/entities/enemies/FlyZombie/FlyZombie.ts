import { type AbstractMesh, type Scene, Vector3 } from '@babylonjs/core';
import type { NavigationRoom } from '../../../levels/layout/RoomPassages';
import { VoxelDamageTarget } from '../../../systems/destruction/VoxelDamageTarget';
import type { EnemyShots } from '../../../systems/projectiles/EnemyShots';
import type { EnemyTarget } from '../Enemy';
import { ZombieActor, type ZombieOptions, type ZombieWorld } from '../ZombieActor';
import { ZombieCollisionBody } from '../services/ZombieCollisionBody';
import type { ZombieVisualMode } from '../view/ZombieVisualMode';
import { ZombieChill } from '../view/ZombieChill';
import type { FlyZombieConfig } from './config';
import { RangedZombieAttack } from '../services/RangedZombieAttack';
import { lidAt } from './view/anatomy';
import type { FlyZombieSpawnModels } from './view/FlyZombieVisual';

export class FlyZombie extends ZombieActor {
  readonly config:FlyZombieConfig;
  readonly target:VoxelDamageTarget;
  get visualHeight(){return this.config.hoverHeight+this.config.cell*this.config.flightTopCells;}
  protected readonly body:ZombieCollisionBody;
  private readonly visual;
  private readonly attack:RangedZombieAttack;
  private readonly meshes:readonly AbstractMesh[];
  private readonly center=Vector3.Zero();
  private readonly base=Vector3.Zero();
  private motionTime=0;
  private attackTime=Infinity;
  private disposed=false;

  constructor(scene:Scene,spawn:Vector3,world:ZombieWorld,private readonly options:ZombieOptions,
    prepared:FlyZombieSpawnModels,shots:EnemyShots) {
    const cfg=prepared.config;
    const grid=world.grid.forFlight(cfg.hoverHeight-cfg.collisionPadding,cfg.hoverHeight+cfg.cell*cfg.flightTopCells);
    super(spawn,{...world,grid},cfg);
    this.config=cfg;
    const {model,visual}=prepared.finish();
    this.visual=visual;
    this.attack=new RangedZombieAttack(this.world,shots,cfg);
    this.body=new ZombieCollisionBody(scene,spawn,cfg.width*cfg.cell,cfg.depth*cfg.cell,cfg);
    // Babylon ray picks use the bind pose of a skinned mesh. The hit box follows the animated head.
    this.body.enableProjectileHits();
    this.meshes=[this.body.mesh,...visual.meshes];
    ZombieChill.prepare(visual.meshes,cfg.elite);
    this.target=new VoxelDamageTarget(model,cfg.material,undefined,(_,normal,impact)=>{
      if(impact.knockbackSpeed)this.ai.applyKnockback(normal.negate(),impact.knockbackSpeed);
      this.ai.applyHitSlow(cfg.hitSlowSeconds);
      this.applyDamage(impact.damage,impact.source,impact.areaDamage);
    },()=>options.destructionEnabled && this.state!=='dead',undefined,false,{
      confirmedHitSearchRadius:Math.max(cfg.depth*cfg.cell*.5,cfg.lethalHitRadius),
      select:(cells,contact)=>{
        // A box hit can land in the hollow mouth, or between the remaining blocks.
        let nearest, distance=Infinity;
        for(const cell of cells){
          if(cell.indestructible)continue;
          const d=Vector3.DistanceSquared(cell.worldPosition,contact.contactPoint);
          if(d<distance){nearest=cell;distance=d;}
        }
        if(!nearest)return [];
        const radius=this.state==='dead' ? cfg.lethalHitRadius : cfg.hitRadius;
        const center=nearest.worldPosition;
        return cells.filter(c=>!c.indestructible && Vector3.DistanceSquared(c.worldPosition,center)<=radius**2);
      }
    });
    model.enableExplicitCoreSupport(color=>cfg.coreColorIndices.includes(color));
    this.target.setHitProfiler(world.profiler);
    this.target.setAfterDamage(()=>visual.rebuild(model.getActiveVoxels()));
    world.crowd.sync(this.position);
    this.syncPose(true);
  }

  // Area damage (e.g. a pumpkin) has no picked triangle. Project it onto the head.
  override takeDamage(amount:number,origin?:Vector3){
    const cfg=this.config;
    if(this.state==='dead' || amount<=0)return;
    const outward=origin?.subtract(this.center) ?? Vector3.Zero();
    if(outward.lengthSquared()<1e-6)outward.set(Math.sin(this.ai.yaw),0,Math.cos(this.ai.yaw));
    outward.normalize();
    const point=this.center.add(outward.scale(cfg.depth*cfg.cell*.5));
    this.target.hitConfirmed(point,outward,{damage:amount,penetration:1,impactRadius:cfg.hitRadius,areaDamage:!!origin});
  }

  getDamageMeshes(){return this.meshes;}
  ownsMesh(mesh:AbstractMesh){return this.meshes.includes(mesh) && !mesh.isDisposed();}
  aimPointToRef(out:Vector3){return out.copyFrom(this.center);}
  setVisualMode(mode:ZombieVisualMode){this.options.visualMode=mode;}
  setDestructionEnabled(enabled:boolean){this.options.destructionEnabled=enabled;}

  update(dt:number,player:EnemyTarget,animate=true,playerRoom?:NavigationRoom|null){
    const cfg=this.config;
    if(this.deathComplete)return;
    if(this.state==='dead'){
      const profiler=this.world.profiler, start=profiler?.stamp() ?? 0;
      if(this.deathTime===cfg.deathFallSeconds)this.startCollapse();
      this.target.model.prepareCollapse();
      this.deathTime-=dt;
      this.syncPose(animate);
      if(this.deathTime<=0)this.finishDeath();
      const elapsed=(profiler?.stamp() ?? 0)-start;
      profiler?.addZombie('death',elapsed);
      profiler?.add('zombieVisual',elapsed);
      return;
    }
    if(this.chill===3){this.updateLivingPose(animate);return;}
    this.updateVoice(dt, this.options.onVoice);
    this.motionTime+=dt*this.speedMultiplier;
    this.attackTime+=dt;
    const {ai,world}=this;
    const room=playerRoom===undefined ? world.passages.at(player.feet) : playerRoom ?? undefined;
    const seesPlayer=()=>this.attack.canShoot(player);
    const goal=this.priority.choose(ai.position,player,room,ai.yaw,cfg.attackRange,seesPlayer);
    const target=ai.state!=='recovery' && goal ? this.attack.choose(ai.position,goal.destination,goal.target,ai.breachCell) : undefined;
    const aiming=ai.state==='windup';
    ai.update(dt,target,player,seesPlayer,goal?.destination,goal?.scope,this.speedMultiplier,this.attack);
    if(!aiming && ai.state==='windup')this.attackTime=0;
    world.crowd.sync(ai.position,ai.assaultPosition);
    this.updateLivingPose(animate);
  }

  private updateLivingPose(animate:boolean){
    const profiler=this.world.profiler,start=profiler?.stamp() ?? 0;
    this.syncPose(animate);
    if(profiler){
      const elapsed=profiler.stamp()-start;
      profiler.addZombie('bodyPose',elapsed);
      profiler.add('zombieVisual',elapsed);
    }
  }

  private syncPose(animate:boolean){
    const cfg=this.config;
    const {position,yaw}=this.ai;
    const dead=this.state==='dead';
    this.base.copyFrom(position);
    this.base.y+=cfg.hoverHeight;
    const spitTime=this.attackTime<cfg.windup
      ? this.attackTime*cfg.spitClip.release/cfg.windup
      : cfg.spitClip.release+this.attackTime-cfg.windup;
    const spitting=spitTime<cfg.spitClip.end;
    const clip=dead?'Death':spitting?'Spit':this.state==='recovery'?'Idle':'Fly';
    const time=dead ? 1-this.deathTime/cfg.deathFallSeconds : spitting ? spitTime : this.motionTime;
    const head=this.visual.pose(this.base,yaw,clip,this.options.visualMode==='imported-static' && !dead ? 0 : time,animate);
    if(dead)return;
    if(head){
      this.base.copyFrom(head);
      this.base.y-=14*cfg.cell;
    }
    this.body.setPose(this.base,yaw,0);
    this.center.copyFrom(this.body.mesh.position);
    this.attack.origin.set(this.base.x,this.base.y+cfg.shotOriginHeightCells*cfg.cell,this.base.z);
    this.target.model.setPose(this.base,yaw+Math.PI);
  }

  private startCollapse(){
    const cfg=this.config;
    const model=this.target.model;
    model.setPose(this.position,this.ai.yaw+Math.PI);
    // At the last Death key the hands lie beside the head and the lids cover the whites.
    model.collapseRigidSegments([
      {name:'arm-r',select:x=>x<11,gridOffset:new Vector3(-19,-8,2).scale(cfg.cell),impulse:Vector3.Zero()},
      {name:'arm-l',select:x=>x>34,gridOffset:new Vector3(20,-8,5).scale(cfg.cell),impulse:Vector3.Zero()},
      {name:'head',select:(x,y,z)=>z!==0 && !(z===1 && lidAt(x,y)),gridOffset:Vector3.Zero(),impulse:Vector3.Zero()}
    ],true);
  }

  private finishDeath(){
    this.visual.dispose();
    this.target.model.finishCollapse();
    this.deathCollapsed=true;
    this.options.onDefeated(this.position.clone());
  }

  dispose(){
    if(this.disposed)return;
    this.disposed=true;
    if(this.state!=='dead'){
      this.body.dispose();
      this.world.crowd.remove(this.position);
    }
    if(!this.deathComplete)this.visual.dispose();
    this.target.model.disposeAll();
  }
}
