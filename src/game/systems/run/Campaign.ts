import { economyConfig } from '../economy/config';
import type { PlayerProfile } from '../../data/profile/PlayerProfile';
import { RunRepository, type RunCheckpoint, type ShipState } from '../../data/profile/RunCheckpoint';
import { GalaxyTravel, type Destination } from '../galaxy/GalaxyTravel';
import { contractConfig, roomKinds, type RoomKind } from '../contracts/config';
import { contractWaves } from '../contracts/ContractWaves';
import { galaxyConfig } from '../galaxy/config';
import { coreConfig } from '../../entities/core/config';
import { playerConfig } from '../../entities/player/config';

import { recovered, rollRecovery, type RecoveryState } from '../moduleRecovery/ModuleRecovery';
import { reorderShip } from '../rooms/reorderShip';
import type { Room } from '../../levels/layout/workshopLayout';
import { QuestSystem } from '../quests/QuestSystem';

export class Campaign {
  recovery?:RecoveryState;
  readonly quests: QuestSystem;
  readonly travel:GalaxyTravel;
  readonly modules:RoomKind[];
  readonly cleared:Set<string>;
  private rewards:Record<string,RoomKind>={};
  private escapes=0;
  private origin?:string;
  private ended=false;
  private earnedXP=0;
  private pendingTrophies?:PlayerProfile['trophies'];
  get trophies(){return this.pendingTrophies ?? this.profile.trophies;}
  setTrophies(slots:readonly (string|null)[],pending:string|null){
    if(this.active)this.pendingTrophies={slots:[...slots],pending};
    else this.profile.setTrophies(slots,pending);
  }
  get sessionOnly(){return this.repo.sessionOnly;}
  private initialShip?:ShipState;
  get savedShip(){return this.initialShip;}
  releaseSavedShip(){this.initialShip=undefined;}
  constructor(private readonly profile:PlayerProfile,private readonly repo:RunRepository,
    saved?:RunCheckpoint, initial?:RoomKind) {
    this.initialShip=saved?.ship;
    this.modules=saved?[...saved.modules]:initial?[initial]:[];
    if (new Set(this.modules).size!==this.modules.length || this.modules.some(k=>!roomKinds.includes(k)) ||
        (initial && !profile.unlockedModules.includes(initial))) throw new Error('Invalid ship modules');
    this.travel=new GalaxyTravel(Math.random,saved?.galaxy,this.modules.length+1,
      {signal:!saved && QuestSystem.rollSignal()},saved?.quests?.signal);
    this.cleared=new Set(saved?.cleared ?? [this.travel.current.name]);
    if(saved){
      if(Object.values(saved.rewards).some(k=>!roomKinds.includes(k)))throw new Error('Invalid rewards');
      this.escapes=saved.escapes;
      this.rewards={...saved.rewards};
      this.recovery=saved.recovery;
      if(this.recovery && this.modules.at(-1)!==this.recovery.kind)throw new Error('Invalid pending module');
      for(const kind of this.modules)if(kind!==this.recovery?.kind)profile.unlockModule(kind);
    }else this.assignModules();
    this.quests=new QuestSystem(this.travel,this.cleared,profile,saved?.quests);
    if(saved && this.quests.migratedIncubator)this.repo.save({...saved,quests:this.quests.state});
  }
  private assignModules(){
    this.rewards={};
    const available=roomKinds.filter(k=>!this.modules.includes(k));
    for(const node of this.travel.system.nodes){
      if(node.kind!=='planet'|| !node.module || !available.length)continue;
      this.rewards[node.name]=available.splice(node.seed%available.length,1)[0];
    }
  }
  reward(name:string):RoomKind|undefined {return this.rewards[name];}
  get active(){return !!this.origin;}
  get safe(){return !this.active && !this.ended;}
  get canReorder(){return this.safe && !this.recovery && !this.quests.inAmbush && this.modules.length>1;}
  reorder(rooms:Readonly<Record<string,Room>>,order:readonly RoomKind[],ship:ShipState){
    if(!this.canReorder || ship.hp<=0 || ship.core<=0 || order.length!==this.modules.length ||
      !order.some((id,i)=>id!==this.modules[i]) || !order.every(id=>this.modules.includes(id)))return false;
    if(!reorderShip(rooms,order,ship,this.quests.current,this.quests.state.incubators,this.quests.state.pet?.point))return false;
    this.modules.splice(0,this.modules.length,...order);
    this.checkpoint(ship);
    return true;
  }
  get canEscape(){return this.active && !this.quests.inAmbush && this.escapes<contractConfig.freeEscapes;}
  checkpoint(ship:ShipState) {
    if(!this.safe || this.quests.inAmbush || ship.hp<=0 || ship.core<=0)return;
    if(this.pendingTrophies){
      const {slots,pending}=this.pendingTrophies;
      this.profile.setTrophies(slots,pending);
      this.pendingTrophies=undefined;
    }
    this.repo.save({version:1,recovery:this.recovery,quests:this.quests.state,galaxy:this.travel.snapshot(),modules:this.modules,ship,
      cleared:[...this.cleared],rewards:this.rewards,escapes:this.escapes});
  }
  jump(to:Destination,ship:ShipState,maxHp:number=playerConfig.maxHealth,abandonConfirmed=false) {
    if(!this.safe || this.recovery || this.quests.busy || (!abandonConfirmed && this.quests.abandons(to)) || !this.travel.canJump(to))return;
    this.checkpoint(ship);
    const from=this.travel.current;
    const signal=to.kind==='exit' && !this.quests.current && QuestSystem.rollSignal();
    if(!this.travel.jump(to,this.modules.length+1,{signal}))return;
    const planet=this.travel.current;
    if(to.kind==='exit'){
      const restore=(hp:number,max:number)=>Math.min(max,hp+Math.round(max*galaxyConfig.recoveryFraction));
      if(to.bonus==='player')ship.hp=restore(ship.hp,maxHp);
      if(to.bonus==='core')ship.core=restore(ship.core,coreConfig.maxHealth);
      this.cleared.clear();
      this.cleared.add(planet.name);
      this.assignModules();
      this.quests.enteredSystem(to);
    }
    if(!planet.attack || this.cleared.has(planet.name) || this.quests.state.signal===planet.name){
      this.cleared.add(planet.name);
      this.quests.arrivedSafely();
      this.checkpoint(ship);
      return;
    }
    this.origin=from.name;
    return contractWaves(planet.attack.scenario,planet.seed);
  }
  defeatedEnemy(){if(this.active)this.earnedXP+=economyConfig.experiencePerEnemy;}
  complete() {
    if(!this.active || this.ended)return;
    const {name,reward}=this.travel.current;
    this.origin=undefined;
    this.cleared.add(name);
    this.profile.addExperience(this.earnedXP);
    const xp=this.earnedXP;
    this.earnedXP=0;
    const module=this.reward(name);
    if(module){
      this.modules.push(module);
      this.recovery=rollRecovery(module);
    }else this.quests.arrivedSafely();
    return {name,coins:reward,xp,module};
  }
  finishRecovery(){
    const state=this.recovery;
    if(!this.safe || !state || !recovered(state))return;
    this.profile.unlockModule(state.kind);
    this.profile.addExperience(state.zombieCount*economyConfig.experiencePerEnemy);
    this.recovery=undefined;
    this.quests.arrivedSafely();
    return state.kind;
  }
  escape(ship:ShipState){
    if(!this.canEscape || this.ended)return false;
    const home=this.travel.system.nodes.find(n=>n.name===this.origin);
    if(!home || !this.travel.jump(home))return false;
    this.origin=undefined;
    this.earnedXP=0;
    ++this.escapes;
    this.checkpoint(ship);
    return true;
  }
  end(rescuable=false){
    let checkpoint:RunCheckpoint|undefined;
    if(rescuable && this.active){
      try {checkpoint=this.repo.load();}
      catch(error){console.warn('Cannot restore the last checkpoint after defeat',error);}
    }
    this.ended=true;
    this.repo.clear();
    if(checkpoint)return ()=>{
      this.ended=false;
      this.repo.save(checkpoint);
    };
  }
}
